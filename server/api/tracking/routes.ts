import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { coarsenUserAgent, sanitizeReferrer, truncateIp } from '../../shared/privacy.js';
import { verifyAccessToken } from '../auth/crypto.js';
import { normalizeDownloadPlatform, type TrackingStore } from './store.js';

export interface TrackingRoutesOptions {
  store: TrackingStore;
  sessionSecret: string;
}

export interface ClientDeviceHeaders {
  deviceId: string;
  appVersion: string;
  os: string;
  osVersion: string;
  arch: string;
  buildHash: string;
  asarHash: string;
}

function readSingleHeader(value: string | string[] | undefined, maxLen = 256): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function extractClientDeviceHeaders(req: FastifyRequest): ClientDeviceHeaders {
  return {
    deviceId: readSingleHeader(req.headers['x-cactus-device-id'], 128),
    appVersion: readSingleHeader(req.headers['x-cactus-version'], 64),
    os:
      readSingleHeader(req.headers['x-cactus-os'], 64)
      || readSingleHeader(req.headers['x-cactus-platform'], 64),
    osVersion:
      readSingleHeader(req.headers['x-cactus-os-release'], 64)
      || readSingleHeader(req.headers['x-cactus-os-version'], 64),
    arch: readSingleHeader(req.headers['x-cactus-arch'], 32),
    buildHash: readSingleHeader(req.headers['x-cactus-build-hash'], 128),
    asarHash: readSingleHeader(req.headers['x-cactus-asar-hash'], 128),
  };
}

export function readDownloadCookie(req: FastifyRequest): string {
  const rawCookie = req.headers.cookie;
  if (typeof rawCookie !== 'string' || !rawCookie.trim()) return '';
  for (const part of rawCookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'cactus_dl') {
      const val = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val).slice(0, 256);
      } catch {
        return val.slice(0, 256);
      }
    }
  }
  return '';
}

export async function trackClientPresenceFromRequest(
  store: TrackingStore | undefined,
  req: FastifyRequest,
  userId?: string | null,
): Promise<void> {
  if (!store) return;
  const headers = extractClientDeviceHeaders(req);
  const downloadToken = readDownloadCookie(req);
  if (headers.deviceId) {
    await store.touchDeviceFromHeaders({
      deviceId: headers.deviceId,
      userId: userId ?? null,
      os: headers.os,
      osVersion: headers.osVersion,
      arch: headers.arch,
      appVersion: headers.appVersion,
      buildHash: headers.buildHash,
      asarHash: headers.asarHash,
      downloadToken: downloadToken || undefined,
      ipTruncated: truncateIp(req.ip),
    });
  } else if (userId && downloadToken) {
    await store.linkDownloadTokenToUser(downloadToken, userId);
  }
}

const DownloadParamsSchema = z.object({
  platform: z.string().trim().min(1).max(32).regex(/^[a-z0-9_-]+$/i),
});

const DownloadQuerySchema = z.object({
  version: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9._+-]+$/).optional(),
  campaign: z.string().trim().max(128).optional(),
  utm_campaign: z.string().trim().max(128).optional(),
  ref: z.string().trim().max(256).optional(),
});

const InstallOrDeviceBodySchema = z.object({
  deviceId: z.string().trim().min(1).max(128).optional(),
  device_id: z.string().trim().min(1).max(128).optional(),
  os: z.string().trim().max(64).optional(),
  platform: z.string().trim().max(64).optional(),
  osVersion: z.string().trim().max(64).optional(),
  os_version: z.string().trim().max(64).optional(),
  arch: z.string().trim().max(32).optional(),
  appVersion: z.string().trim().max(64).optional(),
  app_version: z.string().trim().max(64).optional(),
  version: z.string().trim().max(64).optional(),
  buildHash: z.string().trim().max(128).optional(),
  build_hash: z.string().trim().max(128).optional(),
  asarHash: z.string().trim().max(128).optional(),
  asar_hash: z.string().trim().max(128).optional(),
  downloadToken: z.string().trim().max(256).optional(),
  download_token: z.string().trim().max(256).optional(),
  campaign: z.string().trim().max(128).optional(),
});

function sanitizeQueryReferrer(rawRef: string | undefined, headerReferer: string | string[] | undefined): string {
  const candidate = (rawRef ?? '').trim();
  if (candidate) {
    if (/^https?:\/\//i.test(candidate)) {
      return sanitizeReferrer(candidate);
    }
    if (/^[a-zA-Z0-9._-]{1,64}$/.test(candidate)) {
      return candidate;
    }
    return '';
  }
  const hdr = typeof headerReferer === 'string' ? headerReferer : '';
  return sanitizeReferrer(hdr);
}

function sanitizeCampaign(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/[\r\n\t<>]/g, '').trim().slice(0, 128);
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

async function resolveOptionalBearerUser(
  req: FastifyRequest,
  reply: FastifyReply,
  sessionSecret: string,
): Promise<{ ok: true; userId: string | null } | { ok: false }> {
  const authHeader = req.headers.authorization;
  if (!authHeader) return { ok: true, userId: null };
  if (!authHeader.startsWith('Bearer ')) {
    await reply.code(401).send({ error: 'unauthorized' });
    return { ok: false };
  }
  const claims = await verifyAccessToken(authHeader.slice(7).trim(), sessionSecret);
  if (!claims) {
    await reply.code(401).send({ error: 'invalid_token' });
    return { ok: false };
  }
  return { ok: true, userId: claims.sub };
}

export async function registerTrackingRoutes(
  app: FastifyInstance,
  opts: TrackingRoutesOptions,
): Promise<void> {
  async function handleDownloadRedirect(req: FastifyRequest, reply: FastifyReply) {
    const paramsParsed = DownloadParamsSchema.safeParse(req.params);
    if (!paramsParsed.success) {
      return reply.code(400).send({ error: 'invalid_platform' });
    }
    const queryParsed = DownloadQuerySchema.safeParse(req.query ?? {});
    if (!queryParsed.success) {
      return reply.code(400).send({ error: 'invalid_query', issues: queryParsed.error.issues });
    }

    const { canonical } = normalizeDownloadPlatform(paramsParsed.data.platform);
    const release = await opts.store.findActiveReleaseForDownload(
      paramsParsed.data.platform,
      queryParsed.data.version,
    );
    if (!release || !isSafeHttpUrl(release.downloadUrl)) {
      return reply.code(404).send({ error: 'release_not_found' });
    }

    const downloadToken = randomBytes(24).toString('base64url');
    const campaign = sanitizeCampaign(queryParsed.data.campaign || queryParsed.data.utm_campaign);
    const referrer = sanitizeQueryReferrer(queryParsed.data.ref, req.headers.referer);

    await opts.store.recordDownloadEvent({
      releaseId: release.id,
      downloadToken,
      version: release.version,
      platform: canonical,
      referrer,
      campaign,
      ipTruncated: truncateIp(req.ip),
      userAgentCoarse: coarsenUserAgent(req.headers['user-agent']),
    });

    const cookieParts = [
      `cactus_dl=${encodeURIComponent(downloadToken)}`,
      'Path=/',
      'Max-Age=86400',
      'SameSite=Lax',
      'HttpOnly',
    ];
    if (req.protocol === 'https') {
      cookieParts.push('Secure');
    }

    reply.header('set-cookie', cookieParts.join('; '));
    reply.header('x-cactus-download-token', downloadToken);
    reply.header('cache-control', 'no-store');
    return reply.redirect(release.downloadUrl, 302);
  }

  app.get('/download/:platform', handleDownloadRedirect);
  app.get('/v1/public/download/:platform', handleDownloadRedirect);

  async function parseAndRecordInstallOrDevice(req: FastifyRequest, reply: FastifyReply) {
    const auth = await resolveOptionalBearerUser(req, reply, opts.sessionSecret);
    if (!auth.ok) return null;

    const parsed = InstallOrDeviceBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      await reply.code(400).send({ error: 'invalid_input', issues: parsed.error.issues });
      return null;
    }

    const headers = extractClientDeviceHeaders(req);
    const b = parsed.data;
    const deviceId = (b.deviceId ?? b.device_id ?? headers.deviceId).trim();
    if (!deviceId) {
      await reply.code(400).send({ error: 'device_id_required' });
      return null;
    }

    const os = (b.os ?? b.platform ?? headers.os).trim();
    const osVersion = (b.osVersion ?? b.os_version ?? headers.osVersion).trim();
    const arch = (b.arch ?? headers.arch).trim();
    const appVersion = (b.appVersion ?? b.app_version ?? b.version ?? headers.appVersion).trim();
    const buildHash = (b.buildHash ?? b.build_hash ?? headers.buildHash).trim();
    const asarHash = (b.asarHash ?? b.asar_hash ?? headers.asarHash).trim();
    const downloadToken = (b.downloadToken ?? b.download_token ?? readDownloadCookie(req)).trim();
    const campaign = sanitizeCampaign(b.campaign);

    return opts.store.recordInstallAndUpsertDevice({
      deviceId,
      userId: auth.userId,
      os,
      osVersion,
      arch,
      appVersion,
      buildHash,
      asarHash,
      downloadToken: downloadToken || undefined,
      campaign: campaign || undefined,
      ipTruncated: truncateIp(req.ip),
    });
  }

  app.post('/v1/telemetry/install', async (req, reply) => {
    const result = await parseAndRecordInstallOrDevice(req, reply);
    if (!result) return;
    return reply.code(result.firstInstall ? 201 : 200).send({
      ok: true,
      recorded: true,
      ...result,
    });
  });

  app.post('/api/devices/register', async (req, reply) => {
    const result = await parseAndRecordInstallOrDevice(req, reply);
    if (!result) return;
    return reply.code(200).send({
      code: 0,
      ok: true,
      data: result,
    });
  });
}
