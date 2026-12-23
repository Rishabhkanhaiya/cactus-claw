import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

import { Redis } from 'ioredis';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { registerAccountRoutes } from '../api/account/routes.js';
import { PgAccountStore } from '../api/account/store.js';
import { signAccessToken } from '../api/auth/crypto.js';
import { registerAuthRoutes } from '../api/auth/routes.js';
import { PgAuthStore } from '../api/auth/store.js';
import { RedisRateLimiter } from '../api/proxy/rateLimiter.js';
import { registerProxyRoutes } from '../api/proxy/routes.js';
import { PgProxyStore } from '../api/proxy/store.js';
import { registerTrackingRoutes } from '../api/tracking/routes.js';
import {
  type DownloadEventInput,
  type DownloadRelease,
  type InstallTelemetryInput,
  PgTrackingStore,
  type TrackingStore,
} from '../api/tracking/store.js';
import { assertDedicatedDatabase } from '../shared/db.js';
import { createServiceApp } from '../shared/health.js';

const SECRET = 't'.repeat(32);

class MemoryTrackingStore implements TrackingStore {
  releases: DownloadRelease[] = [];
  downloads: Array<DownloadEventInput & { id: string; createdAt: Date }> = [];
  devices = new Map<
    string,
    {
      deviceId: string;
      userId: string | null;
      os: string;
      osVersion: string;
      arch: string;
      appVersion: string;
      buildHash: string;
      asarHash: string;
    }
  >();
  installs: Array<InstallTelemetryInput & { id: string; downloadEventId: string | null }> = [];

  async findActiveReleaseForDownload(platform: string, version?: string): Promise<DownloadRelease | null> {
    const lower = platform.trim().toLowerCase();
    const aliases =
      lower === 'windows' || lower === 'win32'
        ? ['win32', 'windows', 'all']
        : lower === 'mac' || lower === 'macos' || lower === 'darwin'
          ? ['darwin', 'macos', 'mac', 'all']
          : [lower, 'all'];
    const candidates = this.releases.filter(
      (r) => aliases.includes(r.platform.toLowerCase()) && (!version || r.version === version),
    );
    candidates.sort((a, b) => (a.platform === 'all' ? 1 : 0) - (b.platform === 'all' ? 1 : 0));
    return candidates[0] ?? null;
  }

  async recordDownloadEvent(input: DownloadEventInput): Promise<{ id: string }> {
    const id = randomUUID();
    this.downloads.push({ ...input, id, createdAt: new Date() });
    return { id };
  }

  async recordInstallAndUpsertDevice(input: InstallTelemetryInput) {
    const existingDevice = this.devices.get(input.deviceId);
    this.devices.set(input.deviceId, {
      deviceId: input.deviceId,
      userId: input.userId ?? existingDevice?.userId ?? null,
      os: input.os || existingDevice?.os || '',
      osVersion: input.osVersion || existingDevice?.osVersion || '',
      arch: input.arch || existingDevice?.arch || '',
      appVersion: input.appVersion || existingDevice?.appVersion || '',
      buildHash: input.buildHash || existingDevice?.buildHash || '',
      asarHash: input.asarHash || existingDevice?.asarHash || '',
    });

    const existingInstall = this.installs.find((i) => i.deviceId === input.deviceId);
    if (existingInstall) {
      if (input.userId && !existingInstall.userId) {
        existingInstall.userId = input.userId;
      }
      return {
        deviceId: input.deviceId,
        firstInstall: false,
        installEventId: existingInstall.id,
        downloadEventId: existingInstall.downloadEventId,
      };
    }

    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    let dl = input.downloadToken
      ? this.downloads.find((d) => d.downloadToken === input.downloadToken)
      : undefined;
    if (!dl && input.ipTruncated) {
      dl = [...this.downloads]
        .reverse()
        .find(
          (d) =>
            d.ipTruncated === input.ipTruncated
            && d.createdAt.getTime() >= cutoff
            && (d.platform === input.os || d.platform === 'all'),
        );
    }

    const installId = randomUUID();
    this.installs.push({
      ...input,
      id: installId,
      downloadEventId: dl?.id ?? null,
    });
    if (input.userId && dl && !dl.linkedUserId) {
      dl.linkedUserId = input.userId;
    }
    return {
      deviceId: input.deviceId,
      firstInstall: true,
      installEventId: installId,
      downloadEventId: dl?.id ?? null,
    };
  }

  async touchDeviceFromHeaders(input: {
    deviceId: string;
    userId?: string | null;
    os?: string;
    osVersion?: string;
    arch?: string;
    appVersion?: string;
    buildHash?: string;
    asarHash?: string;
    downloadToken?: string;
  }) {
    const existing = this.devices.get(input.deviceId);
    this.devices.set(input.deviceId, {
      deviceId: input.deviceId,
      userId: input.userId ?? existing?.userId ?? null,
      os: input.os || existing?.os || '',
      osVersion: input.osVersion || existing?.osVersion || '',
      arch: input.arch || existing?.arch || '',
      appVersion: input.appVersion || existing?.appVersion || '',
      buildHash: input.buildHash || existing?.buildHash || '',
      asarHash: input.asarHash || existing?.asarHash || '',
    });
    if (input.userId) {
      for (const inst of this.installs) {
        if (inst.deviceId === input.deviceId && !inst.userId) {
          inst.userId = input.userId;
          if (inst.downloadEventId) {
            const dl = this.downloads.find((d) => d.id === inst.downloadEventId);
            if (dl && !dl.linkedUserId) dl.linkedUserId = input.userId;
          }
        }
      }
      if (input.downloadToken) {
        await this.linkDownloadTokenToUser(input.downloadToken, input.userId);
      }
    }
  }

  async linkDownloadTokenToUser(downloadToken: string, userId: string) {
    for (const dl of this.downloads) {
      if (dl.downloadToken === downloadToken && !dl.linkedUserId) {
        dl.linkedUserId = userId;
      }
    }
  }
}

describe('tracking routes (unit)', () => {
  test('GET /download/:platform returns 404 JSON when missing, and records event + sets cactus_dl + 302 when active', async () => {
    const store = new MemoryTrackingStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerTrackingRoutes(app, { store, sessionSecret: SECRET });

    const missing = await app.inject({ method: 'GET', url: '/download/win32' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error).toBe('release_not_found');

    store.releases.push({
      id: 'rel-win-1',
      version: '2026.12.16',
      platform: 'win32',
      downloadUrl: 'https://releases.cactusclaw.dev/CactusClaw-Setup-2026.12.16.exe',
    });

    const res = await app.inject({
      method: 'GET',
      url: '/download/windows?version=2026.12.16&campaign=launch_2026&ref=https://cactusclaw.dev/pricing?utm=secret',
      remoteAddress: '203.0.113.42',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
      },
    });

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('https://releases.cactusclaw.dev/CactusClaw-Setup-2026.12.16.exe');
    expect(String(res.headers['set-cookie'])).toContain('cactus_dl=');
    const dlToken = String(res.headers['x-cactus-download-token'] || '');
    expect(dlToken).toBeTruthy();

    expect(store.downloads).toHaveLength(1);
    expect(store.downloads[0]).toMatchObject({
      releaseId: 'rel-win-1',
      downloadToken: dlToken,
      version: '2026.12.16',
      platform: 'win32',
      referrer: 'https://cactusclaw.dev/pricing',
      campaign: 'launch_2026',
      ipTruncated: '203.0.113.0',
      userAgentCoarse: 'Windows | Chrome 131',
    });

    await app.close();
  });

  test('POST /v1/telemetry/install and POST /api/devices/register are idempotent and link download events via token or IP+OS', async () => {
    const store = new MemoryTrackingStore();
    store.releases.push({
      id: 'rel-mac-1',
      version: '2026.12.16',
      platform: 'darwin',
      downloadUrl: 'https://releases.cactusclaw.dev/CactusClaw-2026.12.16.dmg',
    });

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerTrackingRoutes(app, { store, sessionSecret: SECRET });

    // Download 1 (matched by token)
    const dlRes1 = await app.inject({
      method: 'GET',
      url: '/v1/public/download/darwin?campaign=producthunt',
      remoteAddress: '198.51.100.77',
    });
    const token1 = String(dlRes1.headers['x-cactus-download-token']);

    const install1 = await app.inject({
      method: 'POST',
      url: '/v1/telemetry/install',
      remoteAddress: '198.51.100.88',
      payload: {
        deviceId: 'dev-mac-1',
        os: 'darwin',
        osVersion: '15.2',
        arch: 'arm64',
        appVersion: '2026.12.16',
        downloadToken: token1,
      },
    });
    expect(install1.statusCode).toBe(201);
    expect(install1.json().firstInstall).toBe(true);
    expect(install1.json().downloadEventId).toBe(store.downloads[0].id);

    // Repeat install call for same device -> idempotent (200, firstInstall: false, still 1 install row)
    const installRepeat = await app.inject({
      method: 'POST',
      url: '/v1/telemetry/install',
      remoteAddress: '198.51.100.88',
      payload: {
        deviceId: 'dev-mac-1',
        os: 'darwin',
        appVersion: '2026.12.16',
      },
    });
    expect(installRepeat.statusCode).toBe(200);
    expect(installRepeat.json().firstInstall).toBe(false);
    expect(store.installs).toHaveLength(1);

    // Download 2 without token -> matched by truncated IP + OS within 24h
    await app.inject({
      method: 'GET',
      url: '/download/darwin?campaign=organic',
      remoteAddress: '192.0.2.55',
    });

    const userToken = await signAccessToken({ sub: 'user-mac-2', sid: 'sess-2', email: 'm@test.dev', role: 'user' }, SECRET);
    const devReg = await app.inject({
      method: 'POST',
      url: '/api/devices/register',
      remoteAddress: '192.0.2.99', // same /24 (192.0.2.0)
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        deviceId: 'dev-mac-2',
        os: 'darwin',
        osVersion: '15.2',
        arch: 'arm64',
        appVersion: '2026.12.16',
        buildHash: 'b'.repeat(64),
        asarHash: 'a'.repeat(64),
      },
    });
    expect(devReg.statusCode).toBe(200);
    expect(devReg.json().data.firstInstall).toBe(true);
    expect(devReg.json().data.downloadEventId).toBe(store.downloads[1].id);
    expect(store.downloads[1].linkedUserId).toBe('user-mac-2');
    expect(store.devices.get('dev-mac-2')?.userId).toBe('user-mac-2');

    await app.close();
  });
});

const pgUrl = process.env.CACTUS_TEST_DATABASE_URL;
const redisUrl = process.env.CACTUS_TEST_REDIS_URL;

describe.skipIf(!pgUrl)('PostgreSQL full tracking, registration defaults, sign-ins, and account deletion', () => {
  const schema = `test_trk_${randomUUID().replaceAll('-', '')}`;
  let control: pg.Pool;
  let pool: pg.Pool;
  let ownSchema = false;

  beforeAll(async () => {
    control = new pg.Pool({ connectionString: pgUrl });
    await control.query(`CREATE SCHEMA ${schema}`);
    ownSchema = true;
    pool = new pg.Pool({ connectionString: pgUrl, options: `-c search_path=${schema}` });
    const dir = new URL('../db/migrations/', import.meta.url);
    const files = readdirSync(dir)
      .filter((name) => name.endsWith('.sql') && !name.endsWith('.down.sql'))
      .sort();
    for (const file of files) {
      let sql = readFileSync(new URL(file, dir), 'utf8');
      sql = sql.replaceAll('cactusclaw.', `${schema}.`);
      await pool.query(sql);
    }
  }, 25_000);

  afterAll(async () => {
    await pool?.end();
    if (ownSchema) await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await control?.end();
  });

  test('startup guard rejects a polluted public schema', async () => {
    const tempTable = `foreign_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    await control.query(`CREATE TABLE public.${tempTable} (id INT)`);
    try {
      await assert.rejects(
        () => assertDedicatedDatabase(pool, { schema }),
        new RegExp(`public\\.${tempTable}`),
      );
    } finally {
      await control.query(`DROP TABLE IF EXISTS public.${tempTable}`);
    }
  });

  test('end-to-end download -> install -> register (with name+org+plan+ledger) -> concurrent login -> export -> full PII delete', async () => {
    const authStore = new PgAuthStore(pool);
    const trackingStore = new PgTrackingStore(pool);
    const accountStore = new PgAccountStore(pool);
    const proxyStore = new PgProxyStore(pool);

    let capturedVerifyToken = '';
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerTrackingRoutes(app, { store: trackingStore, sessionSecret: SECRET });
    await registerAuthRoutes(app, {
      store: authStore,
      sessionSecret: SECRET,
      trackingStore,
      mailer: {
        sendVerificationEmail: async (_email, token) => { capturedVerifyToken = token; },
        sendPasswordResetEmail: async () => {},
      },
    });
    await registerAccountRoutes(app, { store: accountStore, sessionSecret: SECRET, proxyStore, trackingStore, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store: proxyStore,
      sessionSecret: SECRET,
      providerKeys: { openai: 'sk-test' },
      tavilyApiKey: 'tvly-test',
      modelCatalog: [{ id: 'gpt-test', provider: 'openai', inputMicrosPer1M: 100, outputMicrosPer1M: 100, plans: ['free'] }],
    });

    const releaseId = randomUUID();
    await pool.query(
      `INSERT INTO client_releases (id, version, platform, build_hash, asar_hash, download_url, status)
       VALUES ($1, '2026.12.16', 'win32', $2, $3, 'https://releases.cactusclaw.dev/setup.exe', 'active')`,
      [releaseId, 'b'.repeat(64), 'a'.repeat(64)],
    );

    // 1. Download redirect + cookie
    const dlRes = await app.inject({
      method: 'GET',
      url: '/download/win32?campaign=spring_launch&ref=https://example.com/blog?secret=1',
      remoteAddress: '203.0.113.55',
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130.0.0.0' },
    });
    expect(dlRes.statusCode).toBe(302);
    const dlToken = String(dlRes.headers['x-cactus-download-token']);

    // 2. Concurrent first install telemetry -> only 1 install_events row
    const deviceId = `dev-${randomUUID()}`;
    const installBodies = [1, 2].map(() =>
      app.inject({
        method: 'POST',
        url: '/v1/telemetry/install',
        remoteAddress: '203.0.113.88',
        payload: {
          deviceId,
          os: 'win32',
          osVersion: '10.0.22631',
          arch: 'x64',
          appVersion: '2026.12.16',
          downloadToken: dlToken,
        },
      }),
    );
    const installResults = await Promise.all(installBodies);
    expect(installResults.filter((r) => r.statusCode === 201)).toHaveLength(1);
    expect(installResults.filter((r) => r.statusCode === 200)).toHaveLength(1);

    // 3. Registration with name -> atomic user + personal org + owner seat + free plan + credit_ledger
    const email = `ada-${randomUUID().slice(0, 8)}@cactusclaw.test`;
    const reg = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { email, password: 'super-secure-password', name: 'Ada Lovelace' },
    });
    expect(reg.statusCode).toBe(201);
    const userId = reg.json().id as string;
    expect(reg.json().name).toBe('Ada Lovelace');

    const orgRows = await pool.query(
      `SELECT o.name, o.plan_id, om.seat_role FROM organization_members om
       JOIN organizations o ON o.id = om.org_id WHERE om.user_id = $1`,
      [userId],
    );
    expect(orgRows.rows).toMatchObject([{ name: "Ada Lovelace's Workspace", plan_id: 'free', seat_role: 'owner' }]);

    const planRow = await pool.query('SELECT plan_id FROM user_plans WHERE user_id = $1', [userId]);
    expect(planRow.rows[0]?.plan_id).toBe('free');

    // Unverified user has 0 starter credits until email verification
    const unverifiedLedger = await pool.query('SELECT delta_micros, reason FROM credit_ledger WHERE user_id = $1', [userId]);
    expect(unverifiedLedger.rows).toHaveLength(0);

    const verRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/verify-email',
      payload: { token: capturedVerifyToken },
    });
    expect(verRes.statusCode).toBe(200);

    const ledgerRow = await pool.query('SELECT delta_micros, reason FROM credit_ledger WHERE user_id = $1', [userId]);
    expect(ledgerRow.rows).toHaveLength(1);
    expect(Number(ledgerRow.rows[0].delta_micros)).toBe(500_000);

    // 4. Failed sign-in + concurrent successful sign-ins with client headers
    const badLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: '198.51.100.42',
      headers: { 'x-cactus-device-id': deviceId, 'x-cactus-os': 'win32', 'x-cactus-version': '2026.12.16' },
      payload: { email, password: 'wrong-password' },
    });
    expect(badLogin.statusCode).toBe(401);

    const [login1, login2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        remoteAddress: '198.51.100.42',
        headers: {
          'x-cactus-device-id': deviceId,
          'x-cactus-os': 'win32',
          'x-cactus-version': '2026.12.16',
          'user-agent': 'CactusClaw/2026.12.16 Electron/34.0.0 Windows NT 10.0',
        },
        payload: { email, password: 'super-secure-password' },
      }),
      app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        remoteAddress: '198.51.100.42',
        headers: {
          'x-cactus-device-id': deviceId,
          'x-cactus-os': 'win32',
          'x-cactus-version': '2026.12.16',
          'user-agent': 'CactusClaw/2026.12.16 Electron/34.0.0 Windows NT 10.0',
        },
        payload: { email, password: 'super-secure-password' },
      }),
    ]);
    expect(login1.statusCode).toBe(200);
    expect(login2.statusCode).toBe(200);
    const accessToken = login1.json().accessToken as string;

    // Verify truncated IP in sessions and sign_in_events
    const sessionRow = await pool.query('SELECT ip_address, user_agent, device_id FROM sessions WHERE user_id = $1 LIMIT 1', [userId]);
    expect(sessionRow.rows[0].ip_address).toBe('198.51.100.0');
    expect(sessionRow.rows[0].device_id).toBe(deviceId);

    const signIns = await pool.query('SELECT success, failure_reason, ip_truncated FROM sign_in_events WHERE user_id = $1 ORDER BY created_at ASC', [userId]);
    expect(signIns.rows.filter((r) => !r.success)).toHaveLength(1);
    expect(signIns.rows.filter((r) => r.success)).toHaveLength(2);
    expect(signIns.rows[0].ip_truncated).toBe('198.51.100.0');

    // Verify device, install_event, and download_event linked to user
    const dlLinked = await pool.query('SELECT linked_user_id FROM download_events WHERE download_token = $1', [dlToken]);
    expect(dlLinked.rows[0].linked_user_id).toBe(userId);

    // 4b. Verify x-cactus-* device headers act on /api/auth/refresh, /api/user/profile, /v1/auth/pkce/token, and /api/auth/exchange
    const headerDev2 = `dev-hdr-${randomUUID()}`;
    const refreshWithHeaders = await app.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      remoteAddress: '198.51.100.43',
      headers: {
        'x-cactus-device-id': headerDev2,
        'x-cactus-version': '2026.12.17',
        'x-cactus-os': 'darwin',
        'x-cactus-build-hash': 'b'.repeat(64),
        'x-cactus-asar-hash': 'a'.repeat(64),
      },
      payload: { refreshToken: login2.json().refreshToken },
    });
    expect(refreshWithHeaders.statusCode).toBe(200);
    const refreshedToken = refreshWithHeaders.json().data.accessToken as string;

    const profileWithHeaders = await app.inject({
      method: 'GET',
      url: '/api/user/profile',
      headers: {
        authorization: `Bearer ${refreshedToken}`,
        'x-cactus-device-id': headerDev2,
        'x-cactus-version': '2026.12.18',
        'x-cactus-platform': 'darwin',
      },
    });
    expect(profileWithHeaders.statusCode).toBe(200);

    const pkceVerifier = 'v'.repeat(64);
    const pkceChallenge = createHash('sha256').update(pkceVerifier).digest('base64url');
    const pkceAuth = await app.inject({
      method: 'POST',
      url: '/v1/auth/pkce/authorize',
      headers: { authorization: `Bearer ${refreshedToken}` },
      payload: { codeChallenge: pkceChallenge, redirectUri: 'cactusclaw://auth/callback' },
    });
    const pkceDev = `dev-pkce-${randomUUID()}`;
    const pkceTok = await app.inject({
      method: 'POST',
      url: '/v1/auth/pkce/token',
      headers: {
        'x-cactus-device-id': pkceDev,
        'x-cactus-version': '2026.12.18',
        'x-cactus-os': 'linux',
      },
      payload: { code: pkceAuth.json().code, codeVerifier: pkceVerifier, redirectUri: 'cactusclaw://auth/callback' },
    });
    expect(pkceTok.statusCode).toBe(200);

    const deskCode = await app.inject({
      method: 'POST',
      url: '/v1/auth/desktop-code',
      headers: { authorization: `Bearer ${refreshedToken}` },
    });
    const exchDev = `dev-exch-${randomUUID()}`;
    const exchRes = await app.inject({
      method: 'POST',
      url: '/api/auth/exchange',
      headers: {
        'x-cactus-device-id': exchDev,
        'x-cactus-version': '2026.12.18',
        'x-cactus-os': 'win32',
      },
      payload: { authCode: deskCode.json().code },
    });
    expect(exchRes.statusCode).toBe(200);

    const trackedDevs = await pool.query(
      'SELECT device_id, user_id, os, app_version FROM devices WHERE device_id = ANY($1::text[])',
      [[headerDev2, pkceDev, exchDev]],
    );
    expect(trackedDevs.rows).toHaveLength(3);
    expect(trackedDevs.rows.every((r) => r.user_id === userId)).toBe(true);
    expect(trackedDevs.rows.find((r) => r.device_id === headerDev2)?.app_version).toBe('2026.12.18');

    // 5. Suspended user blocked (403 account_suspended) on login, refresh, exchange, proxy
    await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [userId]);
    const suspLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email, password: 'super-secure-password' },
    });
    expect(suspLogin.statusCode).toBe(403);
    expect(suspLogin.json().error).toBe('account_suspended');

    const suspRefresh = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      payload: { refreshToken: login1.json().refreshToken },
    });
    expect(suspRefresh.statusCode).toBe(403);
    expect(suspRefresh.json().error).toBe('account_suspended');

    const suspProxy = await app.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { query: 'hello' },
    });
    expect(suspProxy.statusCode).toBe(403);
    expect(suspProxy.json().error).toBe('account_suspended');

    const suspChat = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { model: 'gpt-test', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(suspChat.statusCode).toBe(403);
    expect(suspChat.json().error).toBe('account_suspended');

    await pool.query("UPDATE users SET status = 'active' WHERE id = $1", [userId]);

    // 6. Account export includes orgs, active sessions (no token hashes), devices, signInEvents
    const exportRes = await app.inject({
      method: 'GET',
      url: '/v1/account/export',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(exportRes.statusCode).toBe(200);
    const exported = exportRes.json();
    expect(exported.organizations).toHaveLength(1);
    expect(exported.devices).toHaveLength(4);
    expect(exported.signInEvents.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(exported)).not.toContain('refreshTokenHash');
    expect(exported.sessions.some((s: { ipTruncated: string }) => s.ipTruncated === '198.51.100.0')).toBe(true);
    expect(exported.sessions.every((s: { ipTruncated: string }) => s.ipTruncated.endsWith('.0'))).toBe(true);

    // Seed tamper_audit_logs, admin_audit_logs, and error_reports for deletion anonymization test
    await pool.query(
      `INSERT INTO tamper_audit_logs (id, user_id, ip_address, device_id, reason, path)
       VALUES ($1, $2, '198.51.100.0', $3, 'test_reason', '/v1/ping')`,
      [randomUUID(), userId, deviceId],
    );
    const adminLogId = randomUUID();
    await pool.query(
      `INSERT INTO admin_audit_logs (id, admin_email, action, target_user_id, ip_address, metadata_json)
       VALUES ($1, 'admin@cactusclaw.test', 'admin.user.plan.update', $2, '127.0.0.1', $3::jsonb)`,
      [adminLogId, userId, JSON.stringify({ targetEmail: email, note: `Updated ${email}` })],
    );
    await app.inject({
      method: 'POST',
      url: '/v1/telemetry/error',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        optIn: true,
        appVersion: '2026.12.16',
        platform: 'win32',
        errorName: 'TestErr',
        errorMessage: `Error in C:\\Users\\Ada\\secret.txt for ${email}`,
      },
    });

    // 7. Account deletion removes/anonymizes all PII
    const delRes = await app.inject({
      method: 'DELETE',
      url: '/v1/account',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().deleted).toBe(true);

    expect((await pool.query('SELECT 1 FROM users WHERE id = $1', [userId])).rowCount).toBe(0);
    expect((await pool.query('SELECT 1 FROM sessions WHERE user_id = $1', [userId])).rowCount).toBe(0);
    expect((await pool.query('SELECT 1 FROM sign_in_events WHERE user_id = $1', [userId])).rowCount).toBe(0);
    expect((await pool.query('SELECT 1 FROM error_reports WHERE user_id = $1', [userId])).rowCount).toBe(0);
    expect((await pool.query('SELECT 1 FROM organization_members WHERE user_id = $1', [userId])).rowCount).toBe(0);
    expect((await pool.query('SELECT user_id FROM devices WHERE device_id = $1', [deviceId])).rows[0].user_id).toBeNull();
    expect((await pool.query('SELECT user_id FROM install_events WHERE device_id = $1', [deviceId])).rows[0].user_id).toBeNull();
    expect((await pool.query('SELECT linked_user_id FROM download_events WHERE download_token = $1', [dlToken])).rows[0].linked_user_id).toBeNull();

    const tamperAfter = await pool.query('SELECT user_id, ip_address, device_id FROM tamper_audit_logs WHERE id IS NOT NULL');
    expect(tamperAfter.rows[0]).toEqual({ user_id: '[deleted]', ip_address: '', device_id: '' });

    const adminAfter = await pool.query('SELECT target_user_id, metadata_json FROM admin_audit_logs WHERE id = $1', [adminLogId]);
    expect(adminAfter.rows[0].target_user_id).toBe('[deleted]');
    expect(JSON.stringify(adminAfter.rows[0].metadata_json)).not.toContain(email);

    await app.close();
  });
});

describe.skipIf(!redisUrl)('Redis rate limiting across two instances', () => {
  let redis: Redis;

  beforeAll(async () => {
    redis = new Redis(redisUrl!, { maxRetriesPerRequest: 2, lazyConnect: true });
    await redis.connect();
  });

  afterAll(async () => {
    await redis?.quit();
  });

  test('shares proxy and auth rate limits across two separate Fastify instances', async () => {
    const ns = `test:auth:rl:${randomUUID()}:`;
    const proxyPrefix = `test:proxy:rl:${randomUUID()}:`;
    const userId = `u-${randomUUID()}`;

    const limiter1 = new RedisRateLimiter(redis, { keyPrefix: proxyPrefix, windowMs: 60_000 });
    const limiter2 = new RedisRateLimiter(redis, { keyPrefix: proxyPrefix, windowMs: 60_000 });

    // Free plan has rpmLimit = 10; split across two instances (5 + 5 = 10 allowed, 11th blocked)
    for (let i = 0; i < 5; i++) {
      expect(await limiter1.consume(userId, 10)).toBe(true);
      expect(await limiter2.consume(userId, 10)).toBe(true);
    }
    expect(await limiter1.consume(userId, 10)).toBe(false);
    expect(await limiter2.consume(userId, 10)).toBe(false);

    // Two Fastify apps sharing auth rate limit via Redis
    const stubStore: PgAuthStore = {
      findUserByEmail: async () => null,
      findUserById: async () => null,
      createUser: async () => { throw new Error('unused'); },
      markEmailVerified: async () => {},
      updatePasswordHash: async () => {},
      upsertOAuthUser: async () => { throw new Error('unused'); },
      createVerificationToken: async () => {},
      consumeVerificationToken: async () => null,
      createSession: async () => { throw new Error('unused'); },
      findSessionByRefreshHash: async () => null,
      rotateSessionRefreshHash: async () => {},
      revokeSession: async () => false,
      revokeAllUserSessions: async () => {},
      listUserSessions: async () => [],
      createPkceCode: async () => {},
      consumePkceCode: async () => null,
    } as unknown as PgAuthStore;

    const app1 = createServiceApp('api-1', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    const app2 = createServiceApp('api-2', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerAuthRoutes(app1, { store: stubStore, sessionSecret: SECRET, redis, rateLimitMax: 3, rateLimitNamespace: ns });
    await registerAuthRoutes(app2, { store: stubStore, sessionSecret: SECRET, redis, rateLimitMax: 3, rateLimitNamespace: ns });

    expect((await app1.inject({ method: 'POST', url: '/v1/auth/login', remoteAddress: '203.0.113.10', payload: { email: 'a@b.co', password: 'x' } })).statusCode).toBe(401);
    expect((await app2.inject({ method: 'POST', url: '/v1/auth/login', remoteAddress: '203.0.113.10', payload: { email: 'a@b.co', password: 'x' } })).statusCode).toBe(401);
    expect((await app1.inject({ method: 'POST', url: '/v1/auth/login', remoteAddress: '203.0.113.10', payload: { email: 'a@b.co', password: 'x' } })).statusCode).toBe(401);
    const limited = await app2.inject({ method: 'POST', url: '/v1/auth/login', remoteAddress: '203.0.113.10', payload: { email: 'a@b.co', password: 'x' } });
    expect(limited.statusCode).toBe(429);

    await app1.close();
    await app2.close();

    // Simulate process restart with a fresh Fastify app + Redis connection sharing the same namespace
    const redisRestarted = new Redis(redisUrl!, { maxRetriesPerRequest: 2, lazyConnect: true });
    await redisRestarted.connect();
    try {
      const app3 = createServiceApp('api-restarted', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
      await registerAuthRoutes(app3, { store: stubStore, sessionSecret: SECRET, redis: redisRestarted, rateLimitMax: 3, rateLimitNamespace: ns });
      const stillLimited = await app3.inject({ method: 'POST', url: '/v1/auth/login', remoteAddress: '203.0.113.10', payload: { email: 'a@b.co', password: 'x' } });
      expect(stillLimited.statusCode).toBe(429);
      await app3.close();

      const limiterRestarted = new RedisRateLimiter(redisRestarted, { keyPrefix: proxyPrefix, windowMs: 60_000 });
      expect(await limiterRestarted.consume(userId, 10)).toBe(false);
    } finally {
      await redisRestarted.quit();
    }
  });
});
