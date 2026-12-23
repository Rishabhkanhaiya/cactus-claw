import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

import { truncateIp } from '../../shared/privacy.js';
import { verifyAccessToken } from '../auth/crypto.js';

export type ClientReleaseStatus = 'active' | 'deprecated' | 'revoked';

export interface TamperAuditEntry {
  userId: string;
  ipAddress: string;
  deviceId: string;
  clientVersion: string;
  buildHash: string;
  asarHash: string;
  reason: string;
  path: string;
}

export interface ClientIntegrityStore {
  findRelease(
    version: string,
    buildHash: string,
    asarHash: string,
  ): Promise<{ status: ClientReleaseStatus } | null>;
  recordTamperAttempt(entry: TamperAuditEntry): Promise<void>;
}

export class PgClientIntegrityStore implements ClientIntegrityStore {
  constructor(private readonly pool: pg.Pool) {}

  async findRelease(
    version: string,
    buildHash: string,
    asarHash: string,
  ): Promise<{ status: ClientReleaseStatus } | null> {
    const res = await this.pool.query<{ status: ClientReleaseStatus }>(
      `SELECT status
       FROM client_releases
       WHERE version = $1 AND build_hash = $2 AND asar_hash = $3
       LIMIT 1`,
      [version, buildHash, asarHash],
    );
    return res.rows[0] ?? null;
  }

  async recordTamperAttempt(entry: TamperAuditEntry): Promise<void> {
    await this.pool.query(
      `INSERT INTO tamper_audit_logs
         (id, user_id, ip_address, device_id, client_version, build_hash, asar_hash, reason, path)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        crypto.randomUUID(),
        entry.userId,
        truncateIp(entry.ipAddress),
        entry.deviceId,
        entry.clientVersion,
        entry.buildHash,
        entry.asarHash,
        entry.reason,
        entry.path,
      ],
    );
  }
}

export function parseSemver(version: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(a: string, b: string): number | null {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function readHeader(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

async function resolveOptionalUserId(
  authHeader: string | string[] | undefined,
  sessionSecret: string,
): Promise<string> {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return '';
  }
  const claims = await verifyAccessToken(authHeader.slice(7).trim(), sessionSecret);
  return claims?.sub ?? '';
}

export interface ClientIntegrityOptions {
  store: ClientIntegrityStore;
  enforce: boolean;
  minVersion: string;
  sessionSecret: string;
}

export function registerClientIntegrityHook(
  app: FastifyInstance,
  opts: ClientIntegrityOptions,
): void {
  app.addHook('onRequest', async (req, reply) => {
    if (!opts.enforce) return;
    const pathname = req.url.split('?')[0];
    if (!pathname.startsWith('/v1/') && !pathname.startsWith('/api/proxy/v1/')) return;
    // Third-party webhooks (e.g. Stripe) and health checks do not carry CactusClaw client headers.
    if (
      pathname.startsWith('/v1/billing/webhook')
      || pathname === '/healthz'
      || pathname === '/readyz'
      || pathname === '/status'
    ) {
      return;
    }

    const clientVersion = readHeader(req.headers['x-cactus-version']);
    const buildHash = readHeader(req.headers['x-cactus-build-hash']);
    const asarHash = readHeader(req.headers['x-cactus-asar-hash']);
    const deviceId = readHeader(req.headers['x-cactus-device-id']);

    const cmp = clientVersion ? compareSemver(clientVersion, opts.minVersion) : null;
    if (cmp === null || cmp < 0) {
      return reply.status(426).send({
        error: 'please update',
        code: 'CLIENT_UPDATE_REQUIRED',
      });
    }

    if (!buildHash || !asarHash) {
      const userId = await resolveOptionalUserId(req.headers.authorization, opts.sessionSecret);
      await opts.store.recordTamperAttempt({
        userId,
        ipAddress: req.ip,
        deviceId,
        clientVersion,
        buildHash,
        asarHash,
        reason: 'missing_integrity_headers',
        path: req.url,
      });
      return reply.status(403).send({
        error: 'Client integrity verification failed',
        code: 'CLIENT_TAMPER_DETECTED',
      });
    }

    const release = await opts.store.findRelease(clientVersion, buildHash, asarHash);
    if (!release) {
      const userId = await resolveOptionalUserId(req.headers.authorization, opts.sessionSecret);
      await opts.store.recordTamperAttempt({
        userId,
        ipAddress: req.ip,
        deviceId,
        clientVersion,
        buildHash,
        asarHash,
        reason: 'unrecognized_release_hash',
        path: req.url,
      });
      return reply.status(403).send({
        error: 'Client integrity verification failed',
        code: 'CLIENT_TAMPER_DETECTED',
      });
    }

    if (release.status === 'revoked') {
      const userId = await resolveOptionalUserId(req.headers.authorization, opts.sessionSecret);
      await opts.store.recordTamperAttempt({
        userId,
        ipAddress: req.ip,
        deviceId,
        clientVersion,
        buildHash,
        asarHash,
        reason: 'revoked_release',
        path: req.url,
      });
      return reply.status(403).send({
        error: 'Client release has been revoked',
        code: 'CLIENT_REVOKED',
      });
    }

    if (release.status === 'deprecated') {
      return reply.status(426).send({
        error: 'please update',
        code: 'CLIENT_UPDATE_REQUIRED',
      });
    }
  });
}
