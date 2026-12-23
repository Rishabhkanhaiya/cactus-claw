import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import pg from 'pg';
import Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { PgAdminStore, registerAdminRoutes } from '../admin/routes.js';
import { PgAccountStore } from '../api/account/store.js';
import { hashPassword, signAccessToken } from '../api/auth/crypto.js';
import { registerAuthRoutes } from '../api/auth/routes.js';
import { PgAuthStore } from '../api/auth/store.js';
import { registerBillingRoutes } from '../api/billing/routes.js';
import { PgBillingStore } from '../api/billing/store.js';
import { registerPilotReportRoutes } from '../api/pilotReportRoutes.js';
import { PgProxyStore } from '../api/proxy/store.js';
import { migrateDown, migrateUp } from '../db/migrate.js';
import {
  assertDedicatedDatabase,
  CACTUSCLAW_OWNED_TABLES,
  CACTUSCLAW_SCHEMA,
  createDedicatedPool,
  runRetentionCleanup,
} from '../shared/db.js';
import { createServiceApp } from '../shared/health.js';
import { PILOT_REPORT_ESTIMATE_MICROS, verifyPilotReport } from '../shared/pilotReport.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';
import {
  coarsenUserAgent,
  sanitizeErrorMessage,
  sanitizeReferrer,
  truncateIp,
} from '../shared/privacy.js';

const connectionString = process.env.CACTUS_TEST_DATABASE_URL;

function replaceDatabaseName(url: string, dbName: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${dbName}`;
  return parsed.toString();
}

function walkTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.endsWith('.ts') && !entry.endsWith('.test.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('privacy minimization and schema isolation invariants', () => {
  test('truncateIp zeroes IPv4 last octet and IPv6 beyond /48', () => {
    expect(truncateIp('203.0.113.42')).toBe('203.0.113.0');
    expect(truncateIp('203.0.113.42:54321')).toBe('203.0.113.0');
    expect(truncateIp('::ffff:198.51.100.77')).toBe('198.51.100.0');
    expect(truncateIp('2001:db8:85a3:8d3:1319:8a2e:370:7348')).toBe('2001:db8:85a3::');
    expect(truncateIp('[2001:0db8:0001::99]:443')).toBe('2001:db8:1::');
    expect(truncateIp('::1')).toBe('::');
    expect(truncateIp('')).toBe('');
    expect(truncateIp('not-an-ip')).toBe('');
  });

  test('coarsenUserAgent extracts coarse OS, runtime/browser, and CactusClaw version', () => {
    expect(
      coarsenUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7_1) AppleWebKit/537.36 (KHTML, like Gecko) CactusClaw/2026.12.11 Chrome/130.0.0.0 Electron/33.2.0 Safari/537.36'),
    ).toBe('macOS | Electron 33 | CactusClaw 2026.12.11');
    expect(
      coarsenUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.6778.86 Safari/537.36'),
    ).toBe('Windows | Chrome 131');
    expect(coarsenUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Linux | Firefox 133');
    expect(coarsenUserAgent('')).toBe('');
  });

  test('sanitizeErrorMessage scrubs secrets, emails, URLs, and OS usernames/paths', () => {
    const raw = [
      'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig',
      'key=sk-ant-api03-secretvalue1234',
      'postgres://cactus:secretpass@localhost:5432/cactus_dev',
      'user alice.smith@example.com failed at',
      'C:\\Users\\AliceSmith\\Documents\\secret.txt',
      '/Users/bob/Desktop/key.pem',
      '/home/charlie/.ssh/id_rsa',
    ].join(' ');
    const cleaned = sanitizeErrorMessage(raw);
    expect(cleaned).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(cleaned).not.toContain('sk-ant-api03-secretvalue1234');
    expect(cleaned).not.toContain('secretpass');
    expect(cleaned).not.toContain('alice.smith@example.com');
    expect(cleaned).not.toContain('AliceSmith');
    expect(cleaned).not.toContain('/Users/bob');
    expect(cleaned).not.toContain('/home/charlie');
    expect(cleaned).toContain('[REDACTED_EMAIL]');
    expect(cleaned).toContain('[USER_HOME]');
    expect(sanitizeReferrer('https://cactusclaw.dev/download?token=secret123#frag')).toBe('https://cactusclaw.dev/download');
  });

  test('all migrations 0001..0016 have reversible down files and strict cactusclaw table creation', () => {
    const dir = path.resolve(import.meta.dirname, '../db/migrations');
    const files = readdirSync(dir);
    const upFiles = files.filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql')).sort();
    expect(upFiles).toHaveLength(18);

    for (const upFile of upFiles) {
      const downFile = upFile.replace(/\.sql$/, '.down.sql');
      expect(files).toContain(downFile);
      const sql = readFileSync(path.join(dir, upFile), 'utf8');
      if (upFile !== '0001_init.sql') {
        expect(sql).not.toMatch(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS/i);
        if (/CREATE\s+TABLE/i.test(sql)) {
          expect(sql).toMatch(/CREATE\s+TABLE\s+cactusclaw\./i);
        }
        if (/ALTER\s+TABLE/i.test(sql)) {
          expect(sql).toMatch(/ALTER\s+TABLE\s+cactusclaw\./i);
        }
      }
    }
  });

  test('no server code reads outside cactusclaw schema or references banned shared Supabase/Redis hosts', () => {
    const serverRoot = path.resolve(import.meta.dirname, '..');
    const sourceDirs = ['api', 'admin', 'worker', 'shared', 'db'];
    const files = sourceDirs.flatMap((d) => walkTsFiles(path.join(serverRoot, d)));

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(/svqiyxjbfxllkbzvcpyq/i);
      expect(content).not.toMatch(/pleasant-monkfish-254879/i);
      if (!file.endsWith(path.join('shared', 'db.ts'))) {
        expect(content).not.toMatch(/\bFROM\s+public\./i);
        expect(content).not.toMatch(/\bJOIN\s+public\./i);
      }
    }
  });
});

describe.skipIf(!connectionString)('migrated PostgreSQL customer flows', () => {
  const testDbName = `cactus_test_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
  let control: pg.Pool;
  let pool: pg.Pool;
  let createdDb = false;
  const paidUser = randomUUID();
  const legacyUser = randomUUID();

  beforeAll(async () => {
    if (!connectionString) return;
    control = new pg.Pool({ connectionString });
    await control.query(`CREATE DATABASE "${testDbName}"`);
    createdDb = true;
    const testDbUrl = replaceDatabaseName(connectionString, testDbName);
    pool = createDedicatedPool(testDbUrl, { max: 10 });

    // Full cycle test: up (0001..0016) -> down all (0016..0001) -> up (0001..0008) -> seed 0009 fixture -> up (0009..0016)
    const firstUp = await migrateUp(pool);
    expect(firstUp).toHaveLength(16);
    await assertDedicatedDatabase(pool);

    const allDown = await migrateDown(pool, Infinity);
    expect(allDown).toHaveLength(16);

    const emptyTables = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM information_schema.tables WHERE table_schema IN ('public', $1)`,
      [CACTUSCLAW_SCHEMA],
    );
    expect(Number(emptyTables.rows[0].count)).toBe(0);

    // Re-apply all migrations, then step down 8 migrations to 0008 so we can test 0009 backfill fixture
    expect(await migrateUp(pool)).toHaveLength(16);
    expect(await migrateDown(pool, 8)).toHaveLength(8);

    await pool.query(
      "INSERT INTO users (id, email, plan) VALUES ($1, 'paid@example.test', 'team'), ($2, 'legacy@example.test', 'pro')",
      [paidUser, legacyUser],
    );
    await pool.query("INSERT INTO user_plans (user_id, plan_id) VALUES ($1, 'pro')", [paidUser]);

    const remainingUp = await migrateUp(pool);
    expect(remainingUp).toHaveLength(8);
  }, 30_000);

  afterAll(async () => {
    await pool?.end();
    if (createdDb && control) {
      await control.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [testDbName],
      ).catch(() => {});
      await control.query(`DROP DATABASE IF EXISTS "${testDbName}"`);
    }
    await control?.end();
  });

  test('startup guard enforces dedicated cactusclaw schema and rejects foreign tables in public or cactusclaw', async () => {
    const sp = await pool.query<{ search_path: string }>('SHOW search_path');
    expect(sp.rows[0].search_path).toBe(CACTUSCLAW_SCHEMA);

    const schemaTablesRes = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name`,
      [CACTUSCLAW_SCHEMA],
    );
    const actualTables = new Set(schemaTablesRes.rows.map((r) => r.table_name));
    expect(actualTables).toEqual(CACTUSCLAW_OWNED_TABLES);

    await expect(assertDedicatedDatabase(pool)).resolves.toBeUndefined();

    // Colliding table creation in cactusclaw fails loudly rather than silently skipping
    await expect(pool.query('CREATE TABLE cactusclaw.users (id UUID PRIMARY KEY)')).rejects.toThrow(/already exists/i);

    // Foreign table in public must trigger loud startup guard failure
    await pool.query('CREATE TABLE public.supabase_foreign_profiles (id INT)');
    try {
      await expect(assertDedicatedDatabase(pool)).rejects.toThrow(/public\.supabase_foreign_profiles/);
    } finally {
      await pool.query('DROP TABLE IF EXISTS public.supabase_foreign_profiles');
    }

    // Unowned table inside cactusclaw must also fail loudly
    await pool.query('CREATE TABLE cactusclaw.unowned_scratch (id INT)');
    try {
      await expect(assertDedicatedDatabase(pool)).rejects.toThrow(/cactusclaw\.unowned_scratch/);
    } finally {
      await pool.query('DROP TABLE IF EXISTS cactusclaw.unowned_scratch');
    }

    await expect(assertDedicatedDatabase(pool)).resolves.toBeUndefined();
  });

  test('retention cleanup purges expired telemetry rows and admin sessions while preserving active/recent rows', async () => {
    const oldId = randomUUID();
    const freshId = randomUUID();
    await pool.query(
      `INSERT INTO sign_in_events (id, email_attempted, method, success, ip_truncated, user_agent_coarse, created_at)
       VALUES ($1, 'old@example.test', 'password', true, '203.0.113.0', 'Windows | Chrome 131', NOW() - INTERVAL '120 days'),
              ($2, 'fresh@example.test', 'password', true, '203.0.113.0', 'Windows | Chrome 131', NOW() - INTERVAL '5 days')`,
      [oldId, freshId],
    );

    const adminUserId = randomUUID();
    const oldAdminSess = randomUUID();
    const activeAdminSess = randomUUID();
    await pool.query(
      "INSERT INTO users (id, email, role, admin_role) VALUES ($1, 'admin-ret@example.test', 'admin', 'super_admin')",
      [adminUserId],
    );
    await pool.query(
      `INSERT INTO admin_sessions (id, user_id, admin_email, admin_role, totp_verified, idle_expires_at, absolute_expires_at, created_at)
       VALUES ($1, $3, 'admin-ret@example.test', 'super_admin', true, NOW() - INTERVAL '40 days', NOW() - INTERVAL '39 days', NOW() - INTERVAL '40 days'),
              ($2, $3, 'admin-ret@example.test', 'super_admin', true, NOW() + INTERVAL '30 minutes', NOW() + INTERVAL '8 hours', NOW())`,
      [oldAdminSess, activeAdminSess, adminUserId],
    );

    const result = await runRetentionCleanup(pool, {
      signInDays: 90,
      downloadDays: 90,
      installDays: 90,
      tamperDays: 90,
      errorDays: 90,
      sessionDays: 30,
    });
    expect(result.signInEvents).toBeGreaterThanOrEqual(1);
    expect(result.adminSessions).toBeGreaterThanOrEqual(1);

    const remaining = await pool.query<{ id: string }>(
      'SELECT id FROM sign_in_events WHERE id = ANY($1)',
      [[oldId, freshId]],
    );
    expect(remaining.rows.map((r) => r.id)).toEqual([freshId]);

    const remainingAdminSess = await pool.query<{ id: string }>(
      'SELECT id FROM admin_sessions WHERE id = ANY($1)',
      [[oldAdminSess, activeAdminSess]],
    );
    expect(remainingAdminSess.rows.map((r) => r.id)).toEqual([activeAdminSess]);
  });

  test('admin, account export, usage and billing share plans and units', async () => {
    const admin = new PgAdminStore(pool);
    const billing = new PgBillingStore(pool);
    const proxy = new PgProxyStore(pool);
    const account = new PgAccountStore(pool);
    expect((await proxy.getUserPlan(legacyUser)).planId).toBe('pro');
    expect((await proxy.getUserPlan(paidUser)).planId).toBe('pro');
    expect((await admin.updateUserPlan(paidUser, 'team'))?.plan).toBe('team');
    expect((await proxy.getUserPlan(paidUser)).planId).toBe('team');
    expect((await new PgAuthStore(pool).findUserById(paidUser))?.plan).toBe('team');
    expect(await admin.adjustUserCredits(paidUser, 125, 'credit test')).toEqual({ creditBalanceCents: 125 });
    await proxy.recordUsage({ userId: paidUser, planId: 'team', provider: 'openai', model: 'gpt-4o', inputTokens: 20, outputTokens: 30, costMicros: 12_500 });
    expect(await billing.getBillingSummary(paidUser)).toMatchObject({ planId: 'team', creditBalanceMicros: 1_250_000 });
    expect(await admin.listUsers(50, 'paid@example.test')).toMatchObject([{ plan: 'team', creditBalanceCents: 125 }]);
    expect(await admin.getOverview()).toMatchObject({ totalRequests: 1, totalTokens: 50, totalCostCents: 1.25, totalCreditsIssuedCents: 125 });
    expect(await account.exportUserData(paidUser)).toMatchObject({ user: { plan: 'team' }, creditBalanceCents: 125, usageSummary: { totalCostCents: 1.25 } });
  });

  test('webhook failure rolls back both the event receipt and its effects', async () => {
    const billing = new PgBillingStore(pool);
    const entry = { userId: legacyUser, deltaMicros: 1000, reason: 'subscription_grant' as const, idempotencyKey: 'test:invoice' };
    await expect(billing.processWebhookEvent('evt_test', 'invoice.paid', 'cus_test', async (store) => {
      await store.appendCreditEntry(entry);
      throw new Error('invoice write failed');
    })).rejects.toThrow('invoice write failed');
    expect((await billing.getBillingSummary(legacyUser)).creditBalanceMicros).toBe(0);
    const results = await Promise.all([1, 2].map(() => billing.processWebhookEvent('evt_test', 'invoice.paid', 'cus_test', async (store) => {
      expect(await store.appendCreditEntry(entry)).toBe(true);
    })));
    expect(results.sort()).toEqual([false, true]);
    expect((await billing.getBillingSummary(legacyUser)).creditBalanceMicros).toBe(1000);
  });

  test('concurrent model calls reserve against one budget and release unused estimates', async () => {
    const userId = randomUUID();
    await pool.query("INSERT INTO users (id, email) VALUES ($1, 'budget@example.test')", [userId]);
    const proxy = new PgProxyStore(pool);
    const reservations = await Promise.all([1, 2].map(() => proxy.reserveUsage(userId, 600, 1000)));
    const accepted = reservations.filter((id): id is string => id !== null);
    expect(accepted).toHaveLength(1);
    await proxy.recordUsage({ userId, planId: 'free', provider: 'openai', model: 'gpt-4o-mini', inputTokens: 100, outputTokens: 200, costMicros: 450 }, accepted[0]);
    expect(await proxy.reserveUsage(userId, 600, 1000)).toBeNull();
    const next = await proxy.reserveUsage(userId, 550, 1000);
    expect(next).toBeTruthy();
    if (!next) throw new Error('Expected reservation');
    await proxy.releaseUsage(next);
    expect(await proxy.reserveUsage(userId, 550, 1000)).toBeTruthy();
  });

  test('signed test invoice funds a tenant-scoped report, with recovery and one verified settlement', async () => {
    const secret = 'a'.repeat(32);
    const stripeSecret = 'whsec_fixture_only';
    const stripe = new Stripe('sk_test_fixture_only');
    const auth = new PgAuthStore(pool);
    const billing = new PgBillingStore(pool);
    const reports = new PilotReportStore(pool);
    const customer = await auth.createUser({ email: 'report@example.test', passwordHash: await hashPassword('fixture-passphrase') });
    await billing.saveStripeCustomerId(customer.id, 'cus_pilot_fixture');
    const api = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    const admin = createServiceApp('admin', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    try {
      await registerAuthRoutes(api, { store: auth, sessionSecret: secret });
      await registerBillingRoutes(api, {
        store: billing, stripeClient: stripe, sessionSecret: secret, stripeWebhookSecret: stripeSecret,
        stripePrices: { pro: 'price_fixture' }, pilotTestBilling: true,
      });
      registerPilotReportRoutes(api, reports, secret);
      const adminSecret = 'restricted-admin-fixture';
      await registerAdminRoutes(admin, {
        store: new PgAdminStore(pool), adminApiSecret: adminSecret, allowedIps: '127.0.0.1', pilotReports: reports,
      });
      const login = await api.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: customer.email, password: 'fixture-passphrase' } });
      expect(login.statusCode).toBe(200);
      const headers = { authorization: `Bearer ${login.json().accessToken}` };
      const outsider = await signAccessToken({ sub: paidUser, sid: 'fixture-session', email: 'paid@example.test', role: 'user' }, secret);
      const outsiderHeaders = { authorization: `Bearer ${outsider}` };
      const sendInvoice = async (livemode: boolean) => {
        const payload = JSON.stringify({
          id: 'evt_pilot_invoice', livemode, type: 'invoice.paid', data: { object: {
            id: 'inv_pilot_fixture', customer: 'cus_pilot_fixture', currency: 'usd', billing_reason: 'subscription_create',
            amount_paid: 2000, parent: { subscription_details: { subscription: 'sub_pilot_fixture' } },
            lines: { data: [{ pricing: { price_details: { price: 'price_fixture' } } }] },
          } },
        });
        return api.inject({ method: 'POST', url: '/v1/billing/webhook', payload, headers: {
          'content-type': 'application/json', 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret: stripeSecret }),
        } });
      };
      const submit = (requestKey: string, maxMicros = PILOT_REPORT_ESTIMATE_MICROS) => api.inject({
        method: 'POST', url: '/v1/pilot/reports', headers, payload: { requestKey, maxMicros },
      });
      const key = randomUUID();
      expect((await submit(key)).json().error).toBe('paid_test_subscription_required');
      expect((await sendInvoice(true)).statusCode).toBe(400);
      expect((await sendInvoice(false)).statusCode).toBe(200);
      expect((await sendInvoice(false)).json().duplicate).toBe(true);
      expect((await submit(key, 1)).json().error).toBe('estimate_exceeds_approved_maximum');
      await billing.appendCreditEntry({ userId: customer.id, deltaMicros: PILOT_REPORT_ESTIMATE_MICROS - 25_000_000,
        reason: 'pilot_refund', idempotencyKey: 'fixture:single-report-balance' });
      const keys = [key, randomUUID()];
      const tries = await Promise.all(keys.map((requestKey) => submit(requestKey)));
      expect(tries.map((response) => response.statusCode).sort()).toEqual([202, 402]);
      const successful = tries.findIndex((response) => response.statusCode === 202);
      const { id } = tries[successful].json().job;
      expect((await submit(keys[successful])).json().job.id).toBe(id);
      expect((await api.inject({ url: '/v1/pilot/reports', headers: outsiderHeaders })).json().jobs).toEqual([]);
      expect((await api.inject({ method: 'POST', url: `/v1/pilot/reports/${id}/cancel`, headers: outsiderHeaders })).statusCode).toBe(404);
      await reports.runNext(() => 'unverified data');
      expect((await reports.view(customer.id)).wallet).toMatchObject({ balanceMicros: PILOT_REPORT_ESTIMATE_MICROS, chargedMicros: 0, reservedMicros: 0 });
      expect((await admin.inject({ url: '/admin/pilot/reports', headers: outsiderHeaders })).statusCode).toBe(401);
      const adminHeaders = { 'x-admin-secret': adminSecret };
      await reports.heartbeat();
      const adminState = await admin.inject({ url: '/admin/pilot/reports', headers: adminHeaders });
      expect(adminState.json().worker.healthy).toBe(true);
      expect(adminState.json().jobs).toMatchObject([{ id, failureCode: 'report_verification_failed' }]);
      const retry = () => admin.inject({ method: 'POST', url: `/admin/pilot/reports/${id}/retry`, headers: adminHeaders });
      expect((await Promise.all([retry(), retry()])).map((response) => response.statusCode).sort()).toEqual([200, 409]);
      const workers = await Promise.all([reports.runNext(), reports.runNext()]);
      expect(workers.sort()).toEqual([false, true]);
      const view = await reports.view(customer.id);
      expect(view.wallet).toMatchObject({ balanceMicros: 0, chargedMicros: PILOT_REPORT_ESTIMATE_MICROS, reservedMicros: 0 });
      expect(view.jobs).toMatchObject([{ id, status: 'completed', attempts: 2 }]);
      const file = await api.inject({ url: `/v1/pilot/reports/${id}/file`, headers });
      expect(file.statusCode).toBe(200);
      expect(verifyPilotReport(file.body)).toBe(view.jobs[0].reportHash);
      expect((await api.inject({ url: `/v1/pilot/reports/${id}/file`, headers: outsiderHeaders })).statusCode).toBe(404);
      const logs = await new PgAdminStore(pool).listAuditLogs();
      expect(logs.filter((log) => log.action === 'admin.pilot.report.retry')).toHaveLength(1);
    } finally {
      await api.close();
      await admin.close();
    }
  }, 15_000);

  test('pilot cancellation and exhausted retries release the hold without a usage debit', async () => {
    const auth = new PgAuthStore(pool);
    const billing = new PgBillingStore(pool);
    const reports = new PilotReportStore(pool);
    const user = await auth.createUser({ email: 'cancel-report@example.test', passwordHash: null });
    await billing.setEffectivePlan(user.id, 'pro');
    await billing.upsertSubscription({ userId: user.id, planId: 'pro', stripeSubscriptionId: 'sub_cancel_fixture', status: 'active', currentPeriodEnd: null });
    await billing.appendCreditEntry({ userId: user.id, reason: 'pilot_subscription_grant', deltaMicros: PILOT_REPORT_ESTIMATE_MICROS, idempotencyKey: 'fixture:cancel' });
    const first = (await reports.enqueue(user.id, randomUUID(), PILOT_REPORT_ESTIMATE_MICROS)).job!;
    expect(await reports.cancel(user.id, first.id)).toBe(true);
    expect(await reports.retry(first.id, 'admin@example.test', '127.0.0.1')).toBe(false);
    const second = (await reports.enqueue(user.id, randomUUID(), PILOT_REPORT_ESTIMATE_MICROS)).job!;
    for (const attempt of [1, 2, 3]) {
      await reports.runNext(() => 'invalid');
      expect(await reports.retry(second.id, 'admin@example.test', '127.0.0.1')).toBe(attempt < 3);
    }
    expect((await reports.view(user.id)).wallet).toMatchObject({ balanceMicros: PILOT_REPORT_ESTIMATE_MICROS, reservedMicros: 0, chargedMicros: 0 });
  });

  test('expired queued reports never execute and their released credits can fund an audited retry', async () => {
    const auth = new PgAuthStore(pool);
    const billing = new PgBillingStore(pool);
    const reports = new PilotReportStore(pool);
    const user = await auth.createUser({ email: 'expired-report@example.test', passwordHash: null });
    await billing.setEffectivePlan(user.id, 'pro');
    await billing.upsertSubscription({ userId: user.id, planId: 'pro', stripeSubscriptionId: 'sub_deadline_fixture', status: 'active', currentPeriodEnd: null });
    await billing.appendCreditEntry({ userId: user.id, reason: 'pilot_subscription_grant', deltaMicros: PILOT_REPORT_ESTIMATE_MICROS, idempotencyKey: 'fixture:deadline' });
    const result = await reports.enqueue(user.id, randomUUID(), PILOT_REPORT_ESTIMATE_MICROS);
    const job = result.job!;
    expect((await reports.view(user.id)).wallet.reservedMicros).toBe(PILOT_REPORT_ESTIMATE_MICROS);
    await pool.query("UPDATE pilot_report_jobs SET updated_at = NOW() - INTERVAL '1 hour' WHERE id = $1", [job.id]);

    let generated = 0;
    const workers = await Promise.all([1, 2].map(() => reports.runNext(() => { generated++; return 'must not generate'; })));
    expect(workers.filter(Boolean)).toHaveLength(1);
    expect(generated).toBe(0);
    expect(await reports.view(user.id)).toMatchObject({
      jobs: [{ id: job.id, status: 'failed', failureCode: 'queue_timeout', attempts: 1 }],
      wallet: { balanceMicros: PILOT_REPORT_ESTIMATE_MICROS, reservedMicros: 0, chargedMicros: 0 },
    });
    expect(await reports.retry(job.id, 'admin@example.test', '127.0.0.1')).toBe(true);
    expect(await reports.runNext()).toBe(true);
    expect(await reports.view(user.id)).toMatchObject({
      jobs: [{ id: job.id, status: 'completed', attempts: 2 }],
      wallet: { balanceMicros: 0, reservedMicros: 0, chargedMicros: PILOT_REPORT_ESTIMATE_MICROS },
    });
    expect(await reports.runNext()).toBe(false);
  });
});
