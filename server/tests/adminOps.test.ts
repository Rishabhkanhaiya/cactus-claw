import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import Fastify from 'fastify';
import { describe, it } from 'vitest';

import {
  type AdminAuditLogRow,
  type AdminAuthUser,
  type AdminOverviewStats,
  type AdminStore,
  type AdminUserRow,
  type ClientReleaseRow,
  type ErrorReportRow,
  registerAdminRoutes,
} from '../admin/routes.js';
import { hashPassword } from '../api/auth/crypto.js';

const SESSION_SECRET = 'test-session-secret-must-be-at-least-32-chars-long';
const ADMIN_SECRET = 'test-admin-secret-must-be-at-least-32-chars-long';

class FullMemoryAdminStore implements AdminStore {
  public users: AdminUserRow[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'customer@cactusclaw.test',
      name: 'Customer',
      role: 'user',
      plan: 'free',
      creditBalanceCents: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  public admins: AdminAuthUser[] = [];
  public auditLogs: AdminAuditLogRow[] = [];
  public releases: ClientReleaseRow[] = [];
  public errors: ErrorReportRow[] = [
    {
      id: crypto.randomUUID(),
      userId: null,
      appVersion: '2026.12.11',
      platform: 'win32',
      errorName: 'NetworkError',
      errorMessage: 'Timeout',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  async findAdminByEmail(email: string): Promise<AdminAuthUser | null> {
    return this.admins.find((a) => a.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async getOverview(): Promise<AdminOverviewStats> {
    return {
      totalUsers: this.users.length,
      planBreakdown: { free: 1 },
      totalRequests: 42,
      totalTokens: 12000,
      totalCostCents: 85,
      totalCreditsIssuedCents: this.users[0].creditBalanceCents ?? 0,
      errorReportsCount: this.errors.length,
      tamperBlocksCount: 0,
      activeReleasesCount: this.releases.filter((r) => r.status === 'active').length,
    };
  }

  async listUsers(limit = 50, search = ''): Promise<AdminUserRow[]> {
    const q = search.trim().toLowerCase();
    return this.users
      .filter((u) => !q || u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q))
      .slice(0, limit);
  }

  async updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    u.plan = plan;
    return u;
  }

  async adjustUserCredits(
    userId: string,
    amountCents: number,
  ): Promise<{ creditBalanceCents: number } | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    u.creditBalanceCents = (u.creditBalanceCents ?? 0) + amountCents;
    return { creditBalanceCents: u.creditBalanceCents };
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

  async listErrorReports(limit = 50): Promise<ErrorReportRow[]> {
    return this.errors.slice(0, limit);
  }

  async listReleases(limit = 50): Promise<ClientReleaseRow[]> {
    return this.releases.slice(0, limit);
  }

  async publishRelease(input: {
    version: string;
    platform: string;
    buildHash: string;
    asarHash: string;
    downloadUrl?: string;
    sha256?: string;
    releaseNotes?: string;
    status: 'active' | 'deprecated' | 'revoked';
  }): Promise<ClientReleaseRow> {
    const rel: ClientReleaseRow = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.releases.unshift(rel);
    return rel;
  }

  async updateReleaseStatus(
    releaseId: string,
    status: 'active' | 'deprecated' | 'revoked',
  ): Promise<ClientReleaseRow | null> {
    const rel = this.releases.find((r) => r.id === releaseId);
    if (!rel) return null;
    rel.status = status;
    return rel;
  }
}

describe('Admin operations dashboard APIs & security', () => {
  it('enforces argon2id login, HttpOnly cookie, CSRF header, rate limit, and operations actions', async () => {
    const app = Fastify();
    const store = new FullMemoryAdminStore();
    store.admins.push({
      id: '99999999-9999-4999-8999-999999999999',
      email: 'ceo@vibeguard.treliotech.com',
      name: 'Founder',
      role: 'admin',
      passwordHash: await hashPassword('SuperSecurePass123!'),
    });

    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      allowedIps: '127.0.0.1,::1',
    });

    // 1. Login with valid credentials -> sets HttpOnly SameSite=Strict cookie
    const loginRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '127.0.0.1',
      payload: { email: 'ceo@vibeguard.treliotech.com', password: 'SuperSecurePass123!' },
    });
    assert.equal(loginRes.statusCode, 200);
    const setCookie = String(loginRes.headers['set-cookie']);
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    const cookiePair = setCookie.split(';')[0];

    // 2. Mutation with cookie but WITHOUT x-cactus-csrf header -> 403
    const noCsrfRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/credits',
      remoteAddress: '127.0.0.1',
      headers: { cookie: cookiePair },
      payload: { amountCents: 500, reason: 'Promo grant' },
    });
    assert.equal(noCsrfRes.statusCode, 403);

    // 3. Mutation WITH x-cactus-csrf: 1 -> 200 and updates balance
    const creditRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/credits',
      remoteAddress: '127.0.0.1',
      headers: { cookie: cookiePair, 'x-cactus-csrf': '1' },
      payload: { amountCents: 500, reason: 'Promo grant' },
    });
    assert.equal(creditRes.statusCode, 200);
    assert.equal(creditRes.json().creditBalanceCents, 500);

    // 4. Overview & error reports
    const overviewRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '127.0.0.1',
      headers: { cookie: cookiePair },
    });
    assert.equal(overviewRes.statusCode, 200);
    assert.equal(overviewRes.json().overview.totalCreditsIssuedCents, 500);
    assert.equal(overviewRes.json().overview.errorReportsCount, 1);

    // 5. Rate limit after 5 failed logins -> 429
    for (let i = 0; i < 5; i += 1) {
      await app.inject({
        method: 'POST',
        url: '/admin/auth/login',
        remoteAddress: '127.0.0.1',
        payload: { email: 'ceo@vibeguard.treliotech.com', password: 'wrong' },
      });
    }
    const lockedRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '127.0.0.1',
      payload: { email: 'ceo@vibeguard.treliotech.com', password: 'SuperSecurePass123!' },
    });
    assert.equal(lockedRes.statusCode, 429);

    store.admins[0].role = 'user';
    const revoked = await app.inject({ url: '/admin/overview', remoteAddress: '127.0.0.1', headers: { cookie: cookiePair } });
    assert.equal(revoked.statusCode, 401);

    await app.close();
  });
});
