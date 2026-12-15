import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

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
import { createServiceApp } from '../shared/health.js';
import { PILOT_REPORT_ESTIMATE_MICROS, verifyPilotReport } from '../shared/pilotReport.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';

const connectionString = process.env.CACTUS_TEST_DATABASE_URL;

describe.skipIf(!connectionString)('migrated PostgreSQL customer flows', () => {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  let control: pg.Pool;
  let pool: pg.Pool;
  let ownSchema = false;
  const paidUser = randomUUID();
  const legacyUser = randomUUID();

  beforeAll(async () => {
    control = new pg.Pool({ connectionString });
    await control.query(`CREATE SCHEMA ${schema}`);
    ownSchema = true;
    pool = new pg.Pool({ connectionString, options: `-c search_path=${schema}` });
    const dir = new URL('../db/migrations/', import.meta.url);
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
      if (file === '0009_consolidate_user_plans.sql') {
        await pool.query("INSERT INTO users (id, email, plan) VALUES ($1, 'paid@example.test', 'team'), ($2, 'legacy@example.test', 'pro')", [paidUser, legacyUser]);
        await pool.query("INSERT INTO user_plans (user_id, plan_id) VALUES ($1, 'pro')", [paidUser]);
      }
      await pool.query(readFileSync(new URL(file, dir), 'utf8'));
    }
  }, 20_000);

  afterAll(async () => {
    await pool?.end();
    if (ownSchema) await control.query(`DROP SCHEMA ${schema} CASCADE`);
    await control?.end();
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
      // Limit this fixture to one report to force two concurrent admissions to contend for credit.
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
