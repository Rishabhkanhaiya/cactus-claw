import { randomUUID } from 'node:crypto';

import type pg from 'pg';

export interface DownloadRelease {
  id: string;
  version: string;
  platform: string;
  downloadUrl: string;
}

export interface DownloadEventInput {
  releaseId: string | null;
  downloadToken: string;
  version: string;
  platform: string;
  referrer: string;
  campaign: string;
  ipTruncated: string;
  userAgentCoarse: string;
  linkedUserId?: string | null;
}

export interface InstallTelemetryInput {
  deviceId: string;
  userId?: string | null;
  os: string;
  osVersion: string;
  arch: string;
  appVersion: string;
  buildHash: string;
  asarHash: string;
  downloadToken?: string;
  campaign?: string;
  ipTruncated: string;
}

export interface InstallTelemetryResult {
  deviceId: string;
  firstInstall: boolean;
  installEventId: string | null;
  downloadEventId: string | null;
}

export interface DeviceTouchInput {
  deviceId: string;
  userId?: string | null;
  os?: string;
  osVersion?: string;
  arch?: string;
  appVersion?: string;
  buildHash?: string;
  asarHash?: string;
  downloadToken?: string;
  ipTruncated?: string;
}

export interface TrackingStore {
  findActiveReleaseForDownload(platform: string, version?: string): Promise<DownloadRelease | null>;
  recordDownloadEvent(input: DownloadEventInput): Promise<{ id: string }>;
  recordInstallAndUpsertDevice(input: InstallTelemetryInput): Promise<InstallTelemetryResult>;
  touchDeviceFromHeaders(input: DeviceTouchInput): Promise<void>;
  linkDownloadTokenToUser(downloadToken: string, userId: string): Promise<void>;
}

export function normalizeDownloadPlatform(raw: string): { canonical: string; aliases: string[] } {
  const lower = raw.trim().toLowerCase();
  if (lower === 'win32' || lower === 'windows' || lower === 'win') {
    return { canonical: 'win32', aliases: ['win32', 'windows', 'win', 'all'] };
  }
  if (lower === 'darwin' || lower === 'macos' || lower === 'mac') {
    return { canonical: 'darwin', aliases: ['darwin', 'macos', 'mac', 'all'] };
  }
  if (lower === 'linux') {
    return { canonical: 'linux', aliases: ['linux', 'all'] };
  }
  return { canonical: lower, aliases: lower ? [lower, 'all'] : ['all'] };
}

export function expandOsMatchAliases(rawOs: string): string[] {
  const lower = rawOs.trim().toLowerCase();
  if (!lower) return [];
  if (lower.includes('win')) return ['win32', 'windows', 'win', 'all'];
  if (lower.includes('darwin') || lower.includes('mac')) return ['darwin', 'macos', 'mac', 'all'];
  if (lower.includes('linux')) return ['linux', 'all'];
  return [lower, 'all'];
}

export class PgTrackingStore implements TrackingStore {
  constructor(private readonly pool: pg.Pool) {}

  async findActiveReleaseForDownload(platform: string, version?: string): Promise<DownloadRelease | null> {
    const { aliases } = normalizeDownloadPlatform(platform);
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      download_url: string;
    }>(
      `SELECT id, version, platform, download_url
       FROM client_releases
       WHERE status = 'active'
         AND download_url <> ''
         AND ($1::text IS NULL OR version = $1)
         AND platform = ANY($2::text[])
       ORDER BY CASE WHEN platform = 'all' THEN 1 ELSE 0 END ASC, created_at DESC
       LIMIT 1`,
      [version ?? null, aliases],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      version: row.version,
      platform: row.platform,
      downloadUrl: row.download_url,
    };
  }

  async recordDownloadEvent(input: DownloadEventInput): Promise<{ id: string }> {
    const id = randomUUID();
    await this.pool.query(
      `INSERT INTO download_events
         (id, release_id, download_token, version, platform, referrer, campaign, ip_truncated, user_agent_coarse, linked_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        input.releaseId,
        input.downloadToken,
        input.version,
        input.platform,
        input.referrer,
        input.campaign,
        input.ipTruncated,
        input.userAgentCoarse,
        input.linkedUserId ?? null,
      ],
    );
    return { id };
  }

  async recordInstallAndUpsertDevice(input: InstallTelemetryInput): Promise<InstallTelemetryResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [input.deviceId]);

      await client.query(
        `INSERT INTO devices
           (id, device_id, user_id, os, os_version, arch, app_version, build_hash, asar_hash, first_seen_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
         ON CONFLICT (device_id) DO UPDATE SET
           user_id = COALESCE(EXCLUDED.user_id, devices.user_id),
           os = CASE WHEN EXCLUDED.os <> '' THEN EXCLUDED.os ELSE devices.os END,
           os_version = CASE WHEN EXCLUDED.os_version <> '' THEN EXCLUDED.os_version ELSE devices.os_version END,
           arch = CASE WHEN EXCLUDED.arch <> '' THEN EXCLUDED.arch ELSE devices.arch END,
           app_version = CASE WHEN EXCLUDED.app_version <> '' THEN EXCLUDED.app_version ELSE devices.app_version END,
           build_hash = CASE WHEN EXCLUDED.build_hash <> '' THEN EXCLUDED.build_hash ELSE devices.build_hash END,
           asar_hash = CASE WHEN EXCLUDED.asar_hash <> '' THEN EXCLUDED.asar_hash ELSE devices.asar_hash END,
           last_seen_at = NOW()`,
        [
          randomUUID(),
          input.deviceId,
          input.userId ?? null,
          input.os,
          input.osVersion,
          input.arch,
          input.appVersion,
          input.buildHash,
          input.asarHash,
        ],
      );

      const existingRes = await client.query<{
        id: string;
        download_event_id: string | null;
        user_id: string | null;
      }>(
        `SELECT id, download_event_id, user_id
         FROM install_events
         WHERE device_id = $1
         ORDER BY created_at ASC
         LIMIT 1`,
        [input.deviceId],
      );

      const existing = existingRes.rows[0];
      if (existing) {
        if (input.userId) {
          if (!existing.user_id) {
            await client.query(
              'UPDATE install_events SET user_id = $2 WHERE device_id = $1 AND user_id IS NULL',
              [input.deviceId, input.userId],
            );
          }
          if (existing.download_event_id) {
            await client.query(
              'UPDATE download_events SET linked_user_id = $2 WHERE id = $1 AND linked_user_id IS NULL',
              [existing.download_event_id, input.userId],
            );
          }
        }
        await client.query('COMMIT');
        return {
          deviceId: input.deviceId,
          firstInstall: false,
          installEventId: existing.id,
          downloadEventId: existing.download_event_id,
        };
      }

      let matchedDownload: { id: string; campaign: string; linked_user_id: string | null } | undefined;
      const cleanToken = (input.downloadToken ?? '').trim();
      if (cleanToken) {
        const dlByToken = await client.query<{ id: string; campaign: string; linked_user_id: string | null }>(
          `SELECT id, campaign, linked_user_id
           FROM download_events
           WHERE download_token = $1
           ORDER BY created_at DESC
           LIMIT 1`,
          [cleanToken],
        );
        matchedDownload = dlByToken.rows[0];
      }

      if (!matchedDownload && input.ipTruncated) {
        const osAliases = expandOsMatchAliases(input.os);
        if (osAliases.length > 0) {
          const dlByIpOs = await client.query<{ id: string; campaign: string; linked_user_id: string | null }>(
            `SELECT id, campaign, linked_user_id
             FROM download_events
             WHERE ip_truncated = $1
               AND ip_truncated <> ''
               AND platform = ANY($2::text[])
               AND created_at >= NOW() - INTERVAL '24 hours'
             ORDER BY CASE WHEN platform = 'all' THEN 1 ELSE 0 END ASC, created_at DESC
             LIMIT 1`,
            [input.ipTruncated, osAliases],
          );
          matchedDownload = dlByIpOs.rows[0];
        }
      }

      const installEventId = randomUUID();
      await client.query(
        `INSERT INTO install_events
           (id, device_id, user_id, download_event_id, download_token, os, app_version, campaign, ip_truncated)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          installEventId,
          input.deviceId,
          input.userId ?? null,
          matchedDownload?.id ?? null,
          cleanToken,
          input.os,
          input.appVersion,
          (input.campaign ?? '').trim() || matchedDownload?.campaign || '',
          input.ipTruncated,
        ],
      );

      if (input.userId && matchedDownload?.id && !matchedDownload.linked_user_id) {
        await client.query(
          'UPDATE download_events SET linked_user_id = $2 WHERE id = $1 AND linked_user_id IS NULL',
          [matchedDownload.id, input.userId],
        );
      }

      await client.query('COMMIT');
      return {
        deviceId: input.deviceId,
        firstInstall: true,
        installEventId,
        downloadEventId: matchedDownload?.id ?? null,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async touchDeviceFromHeaders(input: DeviceTouchInput): Promise<void> {
    const deviceId = input.deviceId.trim();
    if (!deviceId) return;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO devices
           (id, device_id, user_id, os, os_version, arch, app_version, build_hash, asar_hash, first_seen_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
         ON CONFLICT (device_id) DO UPDATE SET
           user_id = COALESCE(EXCLUDED.user_id, devices.user_id),
           os = CASE WHEN EXCLUDED.os <> '' THEN EXCLUDED.os ELSE devices.os END,
           os_version = CASE WHEN EXCLUDED.os_version <> '' THEN EXCLUDED.os_version ELSE devices.os_version END,
           arch = CASE WHEN EXCLUDED.arch <> '' THEN EXCLUDED.arch ELSE devices.arch END,
           app_version = CASE WHEN EXCLUDED.app_version <> '' THEN EXCLUDED.app_version ELSE devices.app_version END,
           build_hash = CASE WHEN EXCLUDED.build_hash <> '' THEN EXCLUDED.build_hash ELSE devices.build_hash END,
           asar_hash = CASE WHEN EXCLUDED.asar_hash <> '' THEN EXCLUDED.asar_hash ELSE devices.asar_hash END,
           last_seen_at = NOW()`,
        [
          randomUUID(),
          deviceId,
          input.userId ?? null,
          (input.os ?? '').trim(),
          (input.osVersion ?? '').trim(),
          (input.arch ?? '').trim(),
          (input.appVersion ?? '').trim(),
          (input.buildHash ?? '').trim(),
          (input.asarHash ?? '').trim(),
        ],
      );

      if (input.userId) {
        await client.query(
          'UPDATE install_events SET user_id = $2 WHERE device_id = $1 AND user_id IS NULL',
          [deviceId, input.userId],
        );
        await client.query(
          `UPDATE download_events
           SET linked_user_id = $2
           WHERE id IN (
             SELECT download_event_id FROM install_events
             WHERE device_id = $1 AND download_event_id IS NOT NULL
           )
             AND linked_user_id IS NULL`,
          [deviceId, input.userId],
        );
        if (input.downloadToken) {
          await client.query(
            'UPDATE download_events SET linked_user_id = $2 WHERE download_token = $1 AND linked_user_id IS NULL',
            [input.downloadToken, input.userId],
          );
        } else if (input.ipTruncated) {
          const osAliases = expandOsMatchAliases(input.os ?? '');
          if (osAliases.length > 0) {
            await client.query(
              `UPDATE download_events
               SET linked_user_id = $1
               WHERE id = (
                 SELECT id FROM download_events
                 WHERE linked_user_id IS NULL
                   AND ip_truncated = $2
                   AND ip_truncated <> ''
                   AND platform = ANY($3::text[])
                   AND created_at >= NOW() - INTERVAL '24 hours'
                 ORDER BY CASE WHEN platform = 'all' THEN 1 ELSE 0 END ASC, created_at DESC
                 LIMIT 1
               )`,
              [input.userId, input.ipTruncated, osAliases],
            );
          }
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async linkDownloadTokenToUser(downloadToken: string, userId: string): Promise<void> {
    const clean = downloadToken.trim();
    if (!clean) return;
    await this.pool.query(
      'UPDATE download_events SET linked_user_id = $2 WHERE download_token = $1 AND linked_user_id IS NULL',
      [clean, userId],
    );
  }
}
