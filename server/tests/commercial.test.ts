import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'vitest';

import Fastify from 'fastify';

import {
  type AdminAuditLogRow,
  type AdminStore,
  type AdminUserRow,
  registerAdminRoutes,
} from '../admin/routes.js';
import { registerAccountRoutes } from '../api/account/routes.js';
import type { AccountExportData, AccountStore, ErrorReportInput } from '../api/account/store.js';
import { signAccessToken } from '../api/auth/crypto.js';

const SESSION_SECRET = 'test-session-secret-must-be-at-least-32-chars-long';
const ADMIN_SECRET = 'test-admin-secret-must-be-at-least-32-chars-long';

class MemoryAccountStore implements AccountStore {
  public deletedUsers = new Set<string>();
  public errorReports: Array<ErrorReportInput & { id: string }> = [];
  public dbHealthy = true;

  async exportUserData(userId: string): Promise<AccountExportData | null> {
    if (this.deletedUsers.has(userId)) return null;
    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: userId,
        email: 'user@cactusclaw.test',
        name: 'Test User',
        role: 'member',
        plan: 'pro',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      sessions: [
        {
          id: crypto.randomUUID(),
          userAgent: 'CactusClaw/1.0',
          createdAt: '2026-01-02T00:00:00.000Z',
          expiresAt: '2026-02-02T00:00:00.000Z',
        },
      ],
      creditBalanceCents: 1500,
      usageSummary: {
        totalRequests: 12,
        totalInputTokens: 4000,
        totalOutputTokens: 1200,
        totalCostCents: 45,
      },
    };
  }

  async deleteUserAccount(userId: string): Promise<boolean> {
    if (this.deletedUsers.has(userId)) return false;
    this.deletedUsers.add(userId);
    return true;
  }

  async recordErrorReport(input: ErrorReportInput): Promise<{ id: string }> {
    const id = crypto.randomUUID();
    this.errorReports.push({ ...input, id });
    return { id };
  }

  async checkDatabase(): Promise<boolean> {
    if (!this.dbHealthy) throw new Error('DB down');
    return true;
  }
}

class MemoryAdminStore implements AdminStore {
  public users: AdminUserRow[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'alice@cactusclaw.test',
      name: 'Alice',
      role: 'member',
      plan: 'free',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  public auditLogs: AdminAuditLogRow[] = [];

  async listUsers(limit = 50): Promise<AdminUserRow[]> {
    return this.users.slice(0, limit);
  }

  async updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null> {
    const user = this.users.find((u) => u.id === userId);
    if (!user) return null;
    user.plan = plan;
    return user;
  }

  async recordAuditLog(entry: {
    adminEmail: string;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    this.auditLogs.unshift({
      id: crypto.randomUUID(),
      adminEmail: entry.adminEmail,
      action: entry.action,
      targetUserId: entry.targetUserId ?? '',
      ipAddress: entry.ipAddress,
      metadata: entry.metadata ?? {},
      createdAt: new Date().toISOString(),
    });
  }

  async listAuditLogs(limit = 50): Promise<AdminAuditLogRow[]> {
    return this.auditLogs.slice(0, limit);
  }
}

describe('STEP G commercial readiness routes', () => {
  it('returns operational /status and degraded 503 when Redis is down', async () => {
    const app = Fastify();
    const store = new MemoryAccountStore();
    let redisOk = true;

    await registerAccountRoutes(app, {
      store,
      sessionSecret: SESSION_SECRET,
      checkRedis: async () => {
        if (!redisOk) throw new Error('Redis down');
      },
    });

    const okRes = await app.inject({ method: 'GET', url: '/status' });
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.json().status, 'operational');

    redisOk = false;
    const degradedRes = await app.inject({ method: 'GET', url: '/status' });
    assert.equal(degradedRes.statusCode, 503);
    assert.equal(degradedRes.json().status, 'degraded');
    assert.equal(degradedRes.json().services.redis, 'down');

    await app.close();
  });

  it('exports and deletes authenticated user account data', async () => {
    const app = Fastify();
    const store = new MemoryAccountStore();
    await registerAccountRoutes(app, {
      store,
      sessionSecret: SESSION_SECRET,
      checkRedis: async () => undefined,
    });

    const userId = '22222222-2222-4222-8222-222222222222';
    const token = await signAccessToken(
      { sub: userId, sid: 'sess-1', email: 'user@cactusclaw.test', role: 'member' },
      SESSION_SECRET,
    );

    const unauthRes = await app.inject({ method: 'GET', url: '/v1/account/export' });
    assert.equal(unauthRes.statusCode, 401);

    const exportRes = await app.inject({
      method: 'GET',
      url: '/v1/account/export',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(exportRes.statusCode, 200);
    const exported = exportRes.json();
    assert.equal(exported.user.id, userId);
    assert.equal(exported.creditBalanceCents, 1500);
    assert.equal(exported.usageSummary.totalRequests, 12);

    const delRes = await app.inject({
      method: 'DELETE',
      url: '/v1/account',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(delRes.statusCode, 200);
    assert.equal(delRes.json().deleted, true);

    const afterDeleteRes = await app.inject({
      method: 'GET',
      url: '/v1/account/export',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(afterDeleteRes.statusCode, 404);

    await app.close();
  });

  it('enforces opt-in, rejects prompt fields, and redacts secrets in error telemetry', async () => {
    const app = Fastify();
    const store = new MemoryAccountStore();
    await registerAccountRoutes(app, {
      store,
      sessionSecret: SESSION_SECRET,
      checkRedis: async () => undefined,
    });

    const optOutRes = await app.inject({
      method: 'POST',
      url: '/v1/telemetry/error',
      payload: {
        optIn: false,
        appVersion: '1.0.0',
        platform: 'win32',
        errorName: 'TypeError',
        errorMessage: 'Cannot read property',
      },
    });
    assert.equal(optOutRes.statusCode, 400);

    const promptLeakRes = await app.inject({
      method: 'POST',
      url: '/v1/telemetry/error',
      payload: {
        optIn: true,
        appVersion: '1.0.0',
        platform: 'win32',
        errorName: 'TypeError',
        errorMessage: 'Failed',
        prompt: 'secret user prompt',
      },
    });
    assert.equal(promptLeakRes.statusCode, 400);

    const validRes = await app.inject({
      method: 'POST',
      url: '/v1/telemetry/error',
      payload: {
        optIn: true,
        appVersion: '1.0.0',
        platform: 'win32',
        errorName: 'NetworkError',
        errorMessage: 'Auth failed with Bearer abc.def.ghi and key sk-ant-secretkey123456 for alice@secret.test at C:\\Users\\Alice\\app.log and /Users/bob/app.log and /home/carol/app.log',
      },
    });
    assert.equal(validRes.statusCode, 201);
    assert.equal(store.errorReports.length, 1);
    assert.ok(!store.errorReports[0].errorMessage.includes('abc.def.ghi'));
    assert.ok(!store.errorReports[0].errorMessage.includes('sk-ant-secretkey123456'));
    assert.ok(!store.errorReports[0].errorMessage.includes('alice@secret.test'));
    assert.ok(!store.errorReports[0].errorMessage.includes('Alice'));
    assert.ok(!store.errorReports[0].errorMessage.includes('bob'));
    assert.ok(!store.errorReports[0].errorMessage.includes('carol'));
    assert.ok(store.errorReports[0].errorMessage.includes('Bearer [REDACTED]'));
    assert.ok(store.errorReports[0].errorMessage.includes('[REDACTED_KEY]'));
    assert.ok(store.errorReports[0].errorMessage.includes('[REDACTED_EMAIL]'));
    assert.ok(store.errorReports[0].errorMessage.includes('[USER_HOME]'));

    await app.close();
  });

  it('serves /api/user/profile, /api/user/quota, /api/user/profile-summary, /api/models/available, and /api/models/pricing-catalog', async () => {
    const app = Fastify();
    const store = new MemoryAccountStore();
    await registerAccountRoutes(app, {
      store,
      sessionSecret: SESSION_SECRET,
      checkRedis: async () => undefined,
      modelCatalog: [
        { id: 'test-free-model', provider: 'openai', displayName: 'Test Free', inputMicrosPer1M: 100_000, outputMicrosPer1M: 200_000, plans: ['free', 'pro'] },
        { id: 'test-pro-model', provider: 'anthropic', displayName: 'Test Pro', inputMicrosPer1M: 3_000_000, outputMicrosPer1M: 15_000_000, plans: ['pro'] },
      ],
    });

    const token = await signAccessToken(
      { sub: '33333333-3333-4333-8333-333333333333', sid: 'sess-2', email: 'user@cactusclaw.test', role: 'member' },
      SESSION_SECRET,
    );
    const unauth = await app.inject({ method: 'GET', url: '/api/user/quota' });
    assert.equal(unauth.statusCode, 401);

    const quotaRes = await app.inject({
      method: 'GET',
      url: '/api/user/quota',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(quotaRes.statusCode, 200);
    assert.equal(quotaRes.json().code, 0);
    assert.equal(quotaRes.json().data.plan, 'pro');

    const summaryRes = await app.inject({
      method: 'GET',
      url: '/api/user/profile-summary',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(summaryRes.statusCode, 200);
    assert.equal(summaryRes.json().data.user.email, 'user@cactusclaw.test');
    assert.equal(summaryRes.json().data.quota.planId, 'pro');

    const availRes = await app.inject({
      method: 'GET',
      url: '/api/models/available',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(availRes.statusCode, 200);
    assert.equal(availRes.json().data.length, 2);
    assert.equal(availRes.json().data[1].apiFormat, 'anthropic');
    assert.equal(availRes.json().data[1].accessible, true);

    const pricingRes = await app.inject({ method: 'GET', url: '/api/models/pricing-catalog' });
    assert.equal(pricingRes.statusCode, 200);
    assert.equal(pricingRes.json().data.textModels.length, 2);

    await app.close();
  });

  it('enforces IP allow-list, admin secret auth, and writes audit logs', async () => {
    const app = Fastify();
    const adminStore = new MemoryAdminStore();
    await registerAdminRoutes(app, {
      store: adminStore,
      adminApiSecret: ADMIN_SECRET,
      allowedIps: '127.0.0.1,::1',
    });

    const blockedIpRes = await app.inject({
      method: 'GET',
      url: '/admin/users',
      remoteAddress: '203.0.113.55',
      headers: { 'x-admin-secret': ADMIN_SECRET },
    });
    assert.equal(blockedIpRes.statusCode, 403);

    const badSecretRes = await app.inject({
      method: 'GET',
      url: '/admin/users',
      remoteAddress: '127.0.0.1',
      headers: { 'x-admin-secret': 'wrong-secret' },
    });
    assert.equal(badSecretRes.statusCode, 401);

    const planRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/plan',
      remoteAddress: '127.0.0.1',
      headers: {
        'x-admin-secret': ADMIN_SECRET,
        'x-admin-email': 'founder@cactusclaw.test',
      },
      payload: { plan: 'team' },
    });
    assert.equal(planRes.statusCode, 200);
    assert.equal(planRes.json().user.plan, 'team');

    const logsRes = await app.inject({
      method: 'GET',
      url: '/admin/audit-logs',
      remoteAddress: '127.0.0.1',
      headers: { 'x-admin-secret': ADMIN_SECRET },
    });
    assert.equal(logsRes.statusCode, 200);
    assert.equal(logsRes.json().logs.length, 1);
    assert.equal(logsRes.json().logs[0].action, 'admin.user.plan.update');
    assert.equal(logsRes.json().logs[0].adminEmail, 'founder@cactusclaw.test');

    await app.close();
  });
});
