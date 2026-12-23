import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { Redis } from 'ioredis';
import pg from 'pg';

import { PgAdminStore, registerAdminRoutes } from '../admin/routes.js';
import { registerAccountRoutes } from '../api/account/routes.js';
import { PgAccountStore } from '../api/account/store.js';
import { registerAuthRoutes } from '../api/auth/routes.js';
import { PgAuthStore } from '../api/auth/store.js';
import { RedisRateLimiter } from '../api/proxy/rateLimiter.js';
import { registerProxyRoutes } from '../api/proxy/routes.js';
import { PgProxyStore } from '../api/proxy/store.js';
import { registerTrackingRoutes } from '../api/tracking/routes.js';
import { PgTrackingStore } from '../api/tracking/store.js';
import { migrateUp } from '../db/migrate.js';
import { assertDedicatedDatabase, createDedicatedPool } from '../shared/db.js';
import { createServiceApp } from '../shared/health.js';

function loadDotEnvIfPresent(envPath: string): void {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

async function main(): Promise<void> {
  loadDotEnvIfPresent(path.resolve(process.cwd(), '.env'));

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run smoke-test in NODE_ENV=production');
  }

  const databaseUrl = process.env.CACTUS_TEST_DATABASE_URL || process.env.DATABASE_URL;
  const redisUrl = process.env.CACTUS_TEST_REDIS_URL || process.env.REDIS_URL;
  if (!databaseUrl || !redisUrl) {
    throw new Error('DATABASE_URL (or CACTUS_TEST_DATABASE_URL) and REDIS_URL (or CACTUS_TEST_REDIS_URL) are required');
  }

  const tempDbName = `cactus_smoke_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const adminUrl = new URL(databaseUrl);
  const controlPool = new pg.Pool({ connectionString: databaseUrl });
  const tempUrl = new URL(databaseUrl);
  tempUrl.pathname = `/${tempDbName}`;

  let createdTempDb = false;
  let tempPool: pg.Pool | null = null;
  let redis: Redis | null = null;

  const sessionSecret = `smoke-session-secret-${randomUUID()}-0123456789`;
  const adminSecret = `smoke-admin-secret-${randomUUID()}-0123456789`;
  const runNs = `smoke:${randomUUID().slice(0, 8)}:`;

  const apiApp = createServiceApp('smoke-api', 'silent', {
    checkDb: async () => { await tempPool?.query('SELECT 1'); },
    checkRedis: async () => { await redis?.ping(); },
  });
  const adminApp = createServiceApp('smoke-admin', 'silent', {
    checkDb: async () => { await tempPool?.query('SELECT 1'); },
    checkRedis: async () => { await redis?.ping(); },
  });

  try {
    await controlPool.query(`CREATE DATABASE ${tempDbName}`);
    createdTempDb = true;

    tempPool = createDedicatedPool(tempUrl.toString(), { max: 5 });
    await migrateUp(tempPool);
    await assertDedicatedDatabase(tempPool);

    redis = new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
    await redis.connect();
    assert.equal(await redis.ping(), 'PONG');

    let lastVerifyToken = '';
    const starterPolicy = {
      enabled: true,
      starterCreditsMicros: 500_000,
      dailyGlobalCapMicros: 25_000_000,
    };

    const trackingStore = new PgTrackingStore(tempPool);
    const authStore = new PgAuthStore(tempPool, starterPolicy);
    const proxyStore = new PgProxyStore(tempPool, starterPolicy);
    const accountStore = new PgAccountStore(tempPool);
    const adminStore = new PgAdminStore(tempPool);

    await registerTrackingRoutes(apiApp, { store: trackingStore, sessionSecret });
    await registerAuthRoutes(apiApp, {
      store: authStore,
      sessionSecret,
      redis,
      rateLimitNamespace: `${runNs}auth:`,
      trackingStore,
      mailer: {
        sendVerificationEmail: async (_email, token) => { lastVerifyToken = token; },
        sendPasswordResetEmail: async () => {},
      },
    });
    await registerProxyRoutes(apiApp, {
      store: proxyStore,
      sessionSecret,
      providerKeys: { openai: 'sk-smoke-mock' },
      tavilyApiKey: 'tvly-smoke-mock',
      modelCatalog: [
        {
          id: 'smoke-gpt',
          provider: 'openai',
          inputMicrosPer1M: 100_000,
          outputMicrosPer1M: 200_000,
          plans: ['free', 'pro', 'team'],
        },
      ],
      rateLimiter: new RedisRateLimiter(redis, { keyPrefix: `${runNs}proxy:` }),
      fetchImpl: async () =>
        new Response(JSON.stringify({ id: 'smoke_1', usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 }),
    });
    await registerAccountRoutes(apiApp, {
      store: accountStore,
      sessionSecret,
      proxyStore,
      trackingStore,
      checkRedis: async () => { await redis!.ping(); },
    });

    await registerAdminRoutes(adminApp, {
      store: adminStore,
      adminApiSecret: adminSecret,
      sessionSecret,
      allowedIps: '127.0.0.1,::1,::ffff:127.0.0.1',
    });

    const apiAddr = await apiApp.listen({ port: 0, host: '127.0.0.1' });
    const adminAddr = await adminApp.listen({ port: 0, host: '127.0.0.1' });

    const email = `smoke-${randomUUID().slice(0, 8)}@cactusclaw.test`;
    const password = 'smoke-test-password-123';
    const deviceId = `smoke-dev-${randomUUID().slice(0, 8)}`;

    // 1. Register
    const regResp = await fetch(`${apiAddr}/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, name: 'Smoke Tester' }),
    });
    assert.equal(regResp.status, 201);
    const regJson = (await regResp.json()) as { id: string; name: string };
    assert.equal(regJson.name, 'Smoke Tester');
    assert.ok(lastVerifyToken, 'Expected verification token');

    // 2. Login before verification -> proxy must reject unverified account
    const preLoginResp = await fetch(`${apiAddr}/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(preLoginResp.status, 200);
    const preLoginJson = (await preLoginResp.json()) as { accessToken: string };
    const unverifiedProxyResp = await fetch(`${apiAddr}/v1/ai/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${preLoginJson.accessToken}` },
      body: JSON.stringify({ model: 'smoke-gpt', messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(unverifiedProxyResp.status, 403);
    assert.equal(((await unverifiedProxyResp.json()) as { error: string }).error, 'email_verification_required');

    // 3. Verify email -> grants starter credits -> sign in -> AI proxy succeeds
    const verifyResp = await fetch(`${apiAddr}/v1/auth/verify-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: lastVerifyToken }),
    });
    assert.equal(verifyResp.status, 200);

    const loginResp = await fetch(`${apiAddr}/v1/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cactus-device-id': deviceId,
        'x-cactus-os': 'win32',
        'x-cactus-version': '2026.12.16',
      },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(loginResp.status, 200);
    const loginJson = (await loginResp.json()) as { accessToken: string };

    const verifiedProxyResp = await fetch(`${apiAddr}/v1/ai/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${loginJson.accessToken}` },
      body: JSON.stringify({ model: 'smoke-gpt', messages: [{ role: 'user', content: 'hello' }] }),
    });
    assert.equal(verifiedProxyResp.status, 200);

    // 4. Desktop exchange
    const codeResp = await fetch(`${apiAddr}/v1/auth/desktop-code`, {
      method: 'POST',
      headers: { authorization: `Bearer ${loginJson.accessToken}` },
    });
    assert.equal(codeResp.status, 200);
    const { code } = (await codeResp.json()) as { code: string };
    const exchangeResp = await fetch(`${apiAddr}/api/auth/exchange`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cactus-device-id': deviceId },
      body: JSON.stringify({ authCode: code }),
    });
    assert.equal(exchangeResp.status, 200);

    // 5. Device registration
    const devRegResp = await fetch(`${apiAddr}/api/devices/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${loginJson.accessToken}` },
      body: JSON.stringify({
        deviceId,
        os: 'win32',
        osVersion: '10.0.22631',
        arch: 'x64',
        appVersion: '2026.12.16',
        buildHash: 'b'.repeat(64),
        asarHash: 'a'.repeat(64),
      }),
    });
    assert.equal(devRegResp.status, 200);

    // 6. Publish release + tracked /download/win32 302 redirect + install event
    const adminHeaders = { 'x-admin-secret': adminSecret, 'x-admin-email': 'smoke@cactusclaw.test' };
    const pubRel = await fetch(`${adminAddr}/admin/releases`, {
      method: 'POST',
      headers: { ...adminHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({
        version: '2026.12.16',
        platform: 'win32',
        buildHash: 'b'.repeat(64),
        asarHash: 'a'.repeat(64),
        downloadUrl: 'https://releases.cactusclaw.dev/CactusClaw-2026.12.16.exe',
        status: 'active',
      }),
    });
    assert.equal(pubRel.status, 201);

    const dlResp = await fetch(`${apiAddr}/download/win32?campaign=smoke`, { redirect: 'manual' });
    assert.equal(dlResp.status, 302);
    const dlToken = dlResp.headers.get('x-cactus-download-token') ?? '';
    assert.ok(dlToken);

    const installDev = `smoke-inst-${randomUUID().slice(0, 8)}`;
    const instResp = await fetch(`${apiAddr}/v1/telemetry/install`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        deviceId: installDev,
        os: 'win32',
        osVersion: '10.0.22631',
        arch: 'x64',
        appVersion: '2026.12.16',
        downloadToken: dlToken,
      }),
    });
    assert.equal(instResp.status, 201);

    // 7. Admin list views & CSV export
    for (const p of ['/admin/users', '/admin/devices', '/admin/downloads', '/admin/installs', '/admin/sign-ins']) {
      const r = await fetch(`${adminAddr}${p}`, { headers: adminHeaders });
      assert.equal(r.status, 200, `Expected 200 on ${p}`);
    }
    const csvResp = await fetch(`${adminAddr}/admin/export/users.csv`, { headers: adminHeaders });
    assert.equal(csvResp.status, 200);
    assert.ok((await csvResp.text()).includes(email));

    // 8. Suspend -> reject login & proxy -> reactivate
    const suspResp = await fetch(`${adminAddr}/admin/users/${regJson.id}/suspend`, {
      method: 'POST',
      headers: { ...adminHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ reason: 'smoke test' }),
    });
    assert.equal(suspResp.status, 200);

    const suspLogin = await fetch(`${apiAddr}/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(suspLogin.status, 403);

    const suspProxy = await fetch(`${apiAddr}/v1/ai/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${loginJson.accessToken}` },
      body: JSON.stringify({ model: 'smoke-gpt', messages: [{ role: 'user', content: 'blocked' }] }),
    });
    assert.equal(suspProxy.status, 403);

    const reactivateResp = await fetch(`${adminAddr}/admin/users/${regJson.id}/reactivate`, {
      method: 'POST',
      headers: adminHeaders,
    });
    assert.equal(reactivateResp.status, 200);

    // 9. Export & Delete Account
    const exportResp = await fetch(`${apiAddr}/v1/account/export`, {
      headers: { authorization: `Bearer ${loginJson.accessToken}` },
    });
    assert.equal(exportResp.status, 200);
    const exported = (await exportResp.json()) as { user: { email: string }; organizations: unknown[] };
    assert.equal(exported.user.email, email);
    assert.equal(exported.organizations.length, 1);

    const delResp = await fetch(`${apiAddr}/v1/account`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${loginJson.accessToken}` },
    });
    assert.equal(delResp.status, 200);
    assert.equal(((await delResp.json()) as { deleted: boolean }).deleted, true);

    const postDelExport = await fetch(`${apiAddr}/v1/account/export`, {
      headers: { authorization: `Bearer ${loginJson.accessToken}` },
    });
    assert.equal(postDelExport.status, 404);

    console.log(JSON.stringify({ ok: true, smokeDb: tempDbName, host: adminUrl.host, stepsVerified: 9 }));
  } finally {
    await apiApp.close().catch(() => {});
    await adminApp.close().catch(() => {});
    if (redis) {
      try {
        const keys = await redis.keys(`${runNs}*`);
        if (keys.length > 0) await redis.del(...keys);
      } catch {
        // Ignore cleanup failure
      }
      await redis.quit().catch(() => {});
    }
    await tempPool?.end().catch(() => {});
    if (createdTempDb) {
      await controlPool.query(`DROP DATABASE IF EXISTS ${tempDbName} WITH (FORCE)`).catch(() => {});
    }
    await controlPool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
