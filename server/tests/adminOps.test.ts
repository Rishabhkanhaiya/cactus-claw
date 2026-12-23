import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import Fastify from 'fastify';
import { describe, it } from 'vitest';

import {
  type Admin2faRecoveryRequestRow,
  type AdminAuditLogRow,
  type AdminAuthUser,
  type AdminInviteCodeRow,
  type AdminOverviewStats,
  type AdminRole,
  type AdminSessionRecord,
  type AdminSessionRow,
  type AdminStore,
  type AdminUserLimitsResult,
  type AdminUserRow,
  type AdminUsersFilter,
  assertProductionSuperAdminQuorum,
  type ClientReleaseRow,
  type DailyMetricRow,
  type DeviceRow,
  type DownloadEventRow,
  type ErrorReportRow,
  escapeCsvCell,
  type InstallEventRow,
  type InviteOnlyPolicy,
  isIpAllowed,
  isVercelSsoHostAllowed,
  parseAllowedIps,
  registerAdminRoutes,
  type SignInEventRow,
  type StarterCreditsPolicy,
  type TamperLogRow,
  type UsageEventRow,
} from '../admin/routes.js';
import { hashPassword } from '../api/auth/crypto.js';
import {
  buildOtpAuthUri,
  buildTotpKeyRing,
  computeTotpCode,
  decryptTotpSecret,
  decryptTotpSecretWithRotation,
  encryptTotpSecret,
  generateTotpSecret,
  verifyTotpCode,
} from '../shared/totp.js';

const SESSION_SECRET = 'test-session-secret-must-be-at-least-32-chars-long';
const ADMIN_SECRET = 'test-admin-secret-must-be-at-least-32-chars-long';

class FullMemoryAdminStore implements AdminStore {
  public users: AdminUserRow[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'customer@cactusclaw.test',
      name: 'Customer',
      role: 'user',
      adminRole: null,
      status: 'active',
      suspendedAt: null,
      suspendedReason: null,
      plan: 'free',
      creditBalanceCents: 0,
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'pro@cactusclaw.test',
      name: '=cmd|calc',
      role: 'user',
      adminRole: null,
      status: 'active',
      suspendedAt: null,
      suspendedReason: null,
      plan: 'pro',
      creditBalanceCents: 1200,
      createdAt: '2026-12-10T10:00:00.000Z',
    },
  ];
  public admins: AdminAuthUser[] = [];
  public adminSessions: AdminSessionRecord[] = [];
  public backupCodes = new Map<string, Array<{ id: string; codeHash: string; usedAt: string | null }>>();
  public recoveryRequests: Admin2faRecoveryRequestRow[] = [];
  public inviteCodes: AdminInviteCodeRow[] = [];
  public inviteOnlyPolicy: InviteOnlyPolicy | null = null;
  public starterCreditsPolicy: StarterCreditsPolicy | null = null;
  public auditLogs: AdminAuditLogRow[] = [];
  public releases: ClientReleaseRow[] = [];
  public sessions: AdminSessionRow[] = [
    {
      id: '33333333-3333-4333-8333-333333333333',
      userId: '11111111-1111-4111-8111-111111111111',
      userEmail: 'customer@cactusclaw.test',
      deviceName: 'MacBook Pro',
      deviceId: 'dev-1',
      userAgent: 'macOS | Electron 34 | CactusClaw 2026.12.11',
      ipAddress: '203.0.113.0',
      lastSeenAt: '2026-12-15T12:00:00.000Z',
      expiresAt: '2030-01-01T00:00:00.000Z',
      revokedAt: null,
      createdAt: '2026-12-10T12:00:00.000Z',
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      userId: '22222222-2222-4222-8222-222222222222',
      userEmail: 'pro@cactusclaw.test',
      deviceName: 'Windows PC',
      deviceId: 'dev-2',
      userAgent: 'Windows | Electron 34 | CactusClaw 2026.12.11',
      ipAddress: '198.51.100.0',
      lastSeenAt: '2026-12-15T12:00:00.000Z',
      expiresAt: '2030-01-01T00:00:00.000Z',
      revokedAt: null,
      createdAt: '2026-12-10T12:00:00.000Z',
    },
  ];
  public signIns: SignInEventRow[] = [
    {
      id: crypto.randomUUID(),
      userId: '11111111-1111-4111-8111-111111111111',
      emailAttempted: 'customer@cactusclaw.test',
      method: 'password',
      success: true,
      failureReason: null,
      deviceId: 'dev-1',
      ipTruncated: '203.0.113.0',
      userAgentCoarse: 'macOS | Electron 34',
      createdAt: '2026-12-15T09:00:00.000Z',
    },
    {
      id: crypto.randomUUID(),
      userId: null,
      emailAttempted: '+bad@attacker.test',
      method: 'password',
      success: false,
      failureReason: 'invalid_password',
      deviceId: '',
      ipTruncated: '198.51.100.0',
      userAgentCoarse: 'Linux | curl 8',
      createdAt: '2026-12-15T09:05:00.000Z',
    },
  ];
  public devices: DeviceRow[] = [
    {
      id: crypto.randomUUID(),
      deviceId: 'dev-1',
      userId: '11111111-1111-4111-8111-111111111111',
      userEmail: 'customer@cactusclaw.test',
      os: 'darwin',
      osVersion: '15.1',
      arch: 'arm64',
      appVersion: '2026.12.11',
      buildHash: 'a'.repeat(64),
      asarHash: 'b'.repeat(64),
      firstSeenAt: '2026-12-10T00:00:00.000Z',
      lastSeenAt: '2026-12-15T09:00:00.000Z',
    },
  ];
  public downloads: DownloadEventRow[] = [
    {
      id: crypto.randomUUID(),
      releaseId: null,
      downloadToken: 'tok-1',
      version: '2026.12.11',
      platform: 'darwin',
      referrer: 'https://cactusclaw.ai/',
      campaign: 'launch-q4',
      ipTruncated: '203.0.113.0',
      userAgentCoarse: 'macOS | Safari 18',
      linkedUserId: '11111111-1111-4111-8111-111111111111',
      linkedUserEmail: 'customer@cactusclaw.test',
      createdAt: '2026-12-10T08:00:00.000Z',
    },
  ];
  public installs: InstallEventRow[] = [
    {
      id: crypto.randomUUID(),
      deviceId: 'dev-1',
      userId: '11111111-1111-4111-8111-111111111111',
      userEmail: 'customer@cactusclaw.test',
      downloadEventId: null,
      downloadToken: 'tok-1',
      os: 'darwin',
      appVersion: '2026.12.11',
      campaign: 'launch-q4',
      ipTruncated: '203.0.113.0',
      createdAt: '2026-12-10T08:15:00.000Z',
    },
  ];
  public usage: UsageEventRow[] = [
    {
      id: crypto.randomUUID(),
      userId: '22222222-2222-4222-8222-222222222222',
      userEmail: 'pro@cactusclaw.test',
      planId: 'pro',
      provider: 'anthropic',
      model: 'claude-sonnet-4-5',
      inputTokens: 1000,
      outputTokens: 500,
      costMicros: 250_000,
      costCents: 25,
      estimated: false,
      aborted: false,
      createdAt: '2026-12-15T10:00:00.000Z',
    },
  ];
  public tamperLogs: TamperLogRow[] = [];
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

  async savePendingTotpSecret(userId: string, encryptedSecret: string): Promise<void> {
    const a = this.admins.find((x) => x.id === userId);
    if (a) a.totpSecretEncrypted = encryptedSecret;
  }

  async enableTotp(userId: string): Promise<void> {
    const a = this.admins.find((x) => x.id === userId);
    if (a) {
      a.totpEnabled = true;
      a.totpVerifiedAt = new Date().toISOString();
    }
  }

  async createAdminSession(input: {
    id: string;
    userId: string;
    adminEmail: string;
    adminRole: AdminRole;
    ipTruncated: string;
    totpVerified: boolean;
    now: Date;
    idleExpiresAt: Date;
    absoluteExpiresAt: Date;
  }): Promise<AdminSessionRecord> {
    const rec: AdminSessionRecord = {
      id: input.id,
      userId: input.userId,
      adminEmail: input.adminEmail,
      adminRole: input.adminRole,
      ipTruncated: input.ipTruncated,
      totpVerified: input.totpVerified,
      lastActivityAt: input.now.toISOString(),
      idleExpiresAt: input.idleExpiresAt.toISOString(),
      absoluteExpiresAt: input.absoluteExpiresAt.toISOString(),
      revokedAt: null,
    };
    this.adminSessions.push(rec);
    return rec;
  }

  async getAndTouchAdminSession(
    sessionId: string,
    now: Date,
    nextIdleExpiresAt: Date,
  ): Promise<AdminSessionRecord | null> {
    const rec = this.adminSessions.find((s) => s.id === sessionId);
    if (!rec || rec.revokedAt) return null;
    const nowMs = now.getTime();
    const idleMs = Date.parse(rec.idleExpiresAt);
    const absMs = Date.parse(rec.absoluteExpiresAt);
    if (nowMs >= idleMs || nowMs >= absMs) return null;
    rec.lastActivityAt = now.toISOString();
    rec.idleExpiresAt = new Date(Math.min(nextIdleExpiresAt.getTime(), absMs)).toISOString();
    return rec;
  }

  async promoteAdminSessionTotp(sessionId: string, now: Date, nextIdleExpiresAt: Date): Promise<void> {
    const rec = this.adminSessions.find((s) => s.id === sessionId);
    if (rec && !rec.revokedAt) {
      rec.totpVerified = true;
      rec.lastActivityAt = now.toISOString();
      rec.idleExpiresAt = new Date(
        Math.min(nextIdleExpiresAt.getTime(), Date.parse(rec.absoluteExpiresAt)),
      ).toISOString();
    }
  }

  async revokeAdminSession(sessionId: string): Promise<void> {
    const rec = this.adminSessions.find((s) => s.id === sessionId);
    if (rec) rec.revokedAt = rec.revokedAt ?? new Date().toISOString();
  }

  async getStarterCreditsPolicy(): Promise<StarterCreditsPolicy | null> {
    return this.starterCreditsPolicy;
  }

  async updateStarterCreditsPolicy(
    policy: { enabled: boolean; starterCreditsMicros: number; dailyGlobalCapMicros: number },
    updatedBy: string,
  ): Promise<StarterCreditsPolicy> {
    this.starterCreditsPolicy = {
      ...policy,
      updatedBy,
      updatedAt: new Date().toISOString(),
    };
    return this.starterCreditsPolicy;
  }

  async replaceAdminBackupCodes(userId: string, codeHashes: string[]): Promise<void> {
    this.backupCodes.set(
      userId,
      codeHashes.map((codeHash) => ({ id: crypto.randomUUID(), codeHash, usedAt: null })),
    );
  }

  async consumeAdminBackupCode(userId: string, codeHash: string): Promise<boolean> {
    const list = this.backupCodes.get(userId) ?? [];
    const match = list.find((c) => c.codeHash === codeHash && c.usedAt === null);
    if (!match) return false;
    match.usedAt = new Date().toISOString();
    return true;
  }

  async countRemainingBackupCodes(userId: string): Promise<number> {
    const list = this.backupCodes.get(userId) ?? [];
    return list.filter((c) => c.usedAt === null).length;
  }

  async create2faRecoveryRequest(input: {
    targetUserId: string;
    requestedById: string;
    requestedByEmail: string;
    reason: string;
    expiresAt: Date;
  }): Promise<Admin2faRecoveryRequestRow | null> {
    const target = this.admins.find((a) => a.id === input.targetUserId);
    if (!target) return null;
    const rec: Admin2faRecoveryRequestRow = {
      id: crypto.randomUUID(),
      targetUserId: input.targetUserId,
      targetUserEmail: target.email,
      requestedById: input.requestedById,
      requestedByEmail: input.requestedByEmail,
      approvedById: null,
      approvedByEmail: null,
      reason: input.reason,
      status: 'pending',
      expiresAt: input.expiresAt.toISOString(),
      createdAt: new Date().toISOString(),
      decidedAt: null,
    };
    this.recoveryRequests.unshift(rec);
    return rec;
  }

  async list2faRecoveryRequests(limit = 50): Promise<Admin2faRecoveryRequestRow[]> {
    return this.recoveryRequests.slice(0, limit);
  }

  async approve2faRecoveryRequest(input: {
    targetUserId: string;
    requestId: string;
    approverId: string;
    approverEmail: string;
    now: Date;
  }): Promise<
    | { ok: true; request: Admin2faRecoveryRequestRow }
    | { ok: false; code: 'not_found' | 'dual_control_violation' | 'not_pending' | 'expired' }
  > {
    const req = this.recoveryRequests.find(
      (r) => r.id === input.requestId && r.targetUserId === input.targetUserId,
    );
    if (!req) return { ok: false, code: 'not_found' };
    if (input.approverId === req.requestedById || input.approverId === req.targetUserId) {
      return { ok: false, code: 'dual_control_violation' };
    }
    if (req.status !== 'pending') return { ok: false, code: 'not_pending' };
    if (input.now.getTime() >= Date.parse(req.expiresAt)) {
      req.status = 'expired';
      req.decidedAt = input.now.toISOString();
      return { ok: false, code: 'expired' };
    }
    req.status = 'approved';
    req.approvedById = input.approverId;
    req.approvedByEmail = input.approverEmail;
    req.decidedAt = input.now.toISOString();

    const target = this.admins.find((a) => a.id === input.targetUserId);
    if (target) {
      target.totpEnabled = false;
      target.totpSecretEncrypted = null;
      target.totpVerifiedAt = null;
    }
    this.backupCodes.delete(input.targetUserId);
    for (const s of this.adminSessions) {
      if (s.userId === input.targetUserId && !s.revokedAt) {
        s.revokedAt = input.now.toISOString();
      }
    }
    return { ok: true, request: req };
  }

  async getInviteOnlyPolicy(): Promise<InviteOnlyPolicy | null> {
    return this.inviteOnlyPolicy;
  }

  async updateInviteOnlyPolicy(
    policy: { requireInviteCode: boolean; tieStarterCreditsToInvite: boolean },
    updatedBy: string,
  ): Promise<InviteOnlyPolicy> {
    this.inviteOnlyPolicy = {
      ...policy,
      updatedBy,
      updatedAt: new Date().toISOString(),
    };
    return this.inviteOnlyPolicy;
  }

  async listInviteCodes(limit = 100): Promise<AdminInviteCodeRow[]> {
    return this.inviteCodes.slice(0, limit);
  }

  async createInviteCode(input: {
    codeHash: string;
    codePrefix: string;
    note: string;
    maxUses: number | null;
    starterCreditsMicros: number | null;
    expiresAt: Date | null;
    createdBy: string;
  }): Promise<AdminInviteCodeRow> {
    const row: AdminInviteCodeRow = {
      id: crypto.randomUUID(),
      codePrefix: input.codePrefix,
      note: input.note,
      maxUses: input.maxUses,
      usesCount: 0,
      starterCreditsMicros: input.starterCreditsMicros,
      expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
      revokedAt: null,
      createdBy: input.createdBy,
      createdAt: new Date().toISOString(),
      redemptions: [],
    };
    this.inviteCodes.unshift(row);
    return row;
  }

  async revokeInviteCode(inviteId: string): Promise<AdminInviteCodeRow | null> {
    const row = this.inviteCodes.find((i) => i.id === inviteId);
    if (!row) return null;
    row.revokedAt = row.revokedAt ?? new Date().toISOString();
    return row;
  }

  async countActiveSuperAdmins(): Promise<number> {
    return this.admins.filter(
      (a) =>
        a.role === 'admin' &&
        (a.adminRole ?? 'super_admin') === 'super_admin' &&
        (a.status ?? 'active') !== 'suspended',
    ).length;
  }

  async getOverview(): Promise<AdminOverviewStats> {
    return {
      totalUsers: this.users.length,
      planBreakdown: { free: 1, pro: 1 },
      totalRequests: 42,
      totalTokens: 12000,
      totalCostCents: 85,
      totalCreditsIssuedCents: this.users.reduce((acc, u) => acc + (u.creditBalanceCents ?? 0), 0),
      errorReportsCount: this.errors.length,
      tamperBlocksCount: this.tamperLogs.length,
      activeReleasesCount: this.releases.filter((r) => r.status === 'active').length,
    };
  }

  async listUsers(limit = 50, searchOrFilter: string | AdminUsersFilter = ''): Promise<AdminUserRow[]> {
    const f: AdminUsersFilter =
      typeof searchOrFilter === 'string' ? { q: searchOrFilter, limit } : searchOrFilter;
    const q = (f.q ?? '').trim().toLowerCase();
    return this.users
      .filter((u) => !q || u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q))
      .filter((u) => !f.plan || u.plan === f.plan)
      .filter((u) => !f.status || (u.status ?? 'active') === f.status)
      .filter((u) => !f.from || u.createdAt >= `${f.from}`)
      .filter((u) => !f.to || u.createdAt <= `${f.to}T23:59:59.999Z`)
      .slice(0, f.limit ?? limit);
  }

  async updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    u.plan = plan;
    return u;
  }

  async updateUserLimits(
    userId: string,
    limits: { monthlySpendCapMicros?: number | null; maxRequestCostMicros?: number | null },
  ): Promise<AdminUserLimitsResult | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    return {
      ...u,
      monthlySpendCapMicros: limits.monthlySpendCapMicros ?? null,
      maxRequestCostMicros: limits.maxRequestCostMicros ?? null,
    };
  }

  async updateUserAdminRole(userId: string, adminRole: AdminRole | null): Promise<AdminUserRow | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    u.adminRole = adminRole;
    u.role = adminRole ? 'admin' : 'user';
    return u;
  }

  async suspendUser(
    userId: string,
    reason: string,
  ): Promise<{ user: AdminUserRow; revokedSessionsCount: number } | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    u.status = 'suspended';
    u.suspendedAt = new Date().toISOString();
    u.suspendedReason = reason;
    let revoked = 0;
    for (const s of this.sessions) {
      if (s.userId === userId && !s.revokedAt) {
        s.revokedAt = new Date().toISOString();
        revoked += 1;
      }
    }
    return { user: u, revokedSessionsCount: revoked };
  }

  async reactivateUser(userId: string): Promise<AdminUserRow | null> {
    const u = this.users.find((x) => x.id === userId);
    if (!u) return null;
    u.status = 'active';
    u.suspendedAt = null;
    u.suspendedReason = null;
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

  async listSessions(filter: { userId?: string; activeOnly?: boolean; limit?: number }): Promise<AdminSessionRow[]> {
    return this.sessions
      .filter((s) => !filter.userId || s.userId === filter.userId)
      .filter((s) => !filter.activeOnly || !s.revokedAt)
      .slice(0, filter.limit ?? 50);
  }

  async revokeSession(sessionId: string): Promise<{ id: string; userId: string } | null> {
    const s = this.sessions.find((x) => x.id === sessionId);
    if (!s) return null;
    s.revokedAt = s.revokedAt ?? new Date().toISOString();
    return { id: s.id, userId: s.userId };
  }

  async listSignIns(filter: {
    q?: string;
    success?: boolean;
    method?: string;
    limit?: number;
  }): Promise<SignInEventRow[]> {
    const q = (filter.q ?? '').toLowerCase();
    return this.signIns
      .filter((x) => !q || x.emailAttempted.toLowerCase().includes(q))
      .filter((x) => filter.success === undefined || x.success === filter.success)
      .filter((x) => !filter.method || x.method === filter.method)
      .slice(0, filter.limit ?? 50);
  }

  async listDevices(filter: { os?: string; appVersion?: string; q?: string; limit?: number }): Promise<DeviceRow[]> {
    const q = (filter.q ?? '').toLowerCase();
    return this.devices
      .filter((d) => !filter.os || d.os === filter.os)
      .filter((d) => !filter.appVersion || d.appVersion === filter.appVersion)
      .filter((d) => !q || d.deviceId.toLowerCase().includes(q) || (d.userEmail ?? '').toLowerCase().includes(q))
      .slice(0, filter.limit ?? 50);
  }

  async listDownloads(filter: { platform?: string; version?: string; campaign?: string; limit?: number }): Promise<DownloadEventRow[]> {
    return this.downloads
      .filter((d) => !filter.platform || d.platform === filter.platform)
      .filter((d) => !filter.version || d.version === filter.version)
      .filter((d) => !filter.campaign || d.campaign.includes(filter.campaign))
      .slice(0, filter.limit ?? 50);
  }

  async listInstalls(filter: { os?: string; appVersion?: string; linkedOnly?: boolean; limit?: number }): Promise<InstallEventRow[]> {
    return this.installs
      .filter((i) => !filter.os || i.os === filter.os)
      .filter((i) => !filter.appVersion || i.appVersion === filter.appVersion)
      .filter((i) => !filter.linkedOnly || Boolean(i.userId || i.downloadEventId))
      .slice(0, filter.limit ?? 50);
  }

  async listUsage(filter: { userId?: string; model?: string; provider?: string; limit?: number }): Promise<UsageEventRow[]> {
    return this.usage
      .filter((u) => !filter.userId || u.userId === filter.userId)
      .filter((u) => !filter.model || u.model.includes(filter.model))
      .filter((u) => !filter.provider || u.provider === filter.provider)
      .slice(0, filter.limit ?? 50);
  }

  async getDailyMetrics(days = 30): Promise<DailyMetricRow[]> {
    return [
      {
        date: '2026-12-15',
        signups: 2,
        signInsSucceeded: 1,
        signInsFailed: 1,
        downloads: 1,
        installs: 1,
        aiRequests: 1,
        tokens: 1500,
        costCents: 25,
      },
    ].slice(0, days);
  }

  async recordAuditLog(entry: {
    adminEmail: string;
    adminRole?: AdminRole;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    this.auditLogs.unshift({
      id: crypto.randomUUID(),
      adminEmail: entry.adminEmail,
      adminRole: entry.adminRole ?? 'super_admin',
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

  async listTamperLogs(limit = 50): Promise<TamperLogRow[]> {
    return this.tamperLogs.slice(0, limit);
  }
}

async function loginAs(
  app: ReturnType<typeof Fastify>,
  email: string,
  password: string,
  remoteAddress = '127.0.0.1',
  totpCode?: string,
): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/admin/auth/login',
    remoteAddress,
    payload: { email, password, ...(totpCode ? { totpCode } : {}) },
  });
  assert.equal(res.statusCode, 200);
  const setCookie = String(res.headers['set-cookie']);
  return setCookie.split(';')[0];
}

describe('Admin operations dashboard APIs & security', () => {
  it('enforces argon2id login, TOTP, HttpOnly cookie, CSRF header, lockout, and operations actions', async () => {
    const app = Fastify();
    const store = new FullMemoryAdminStore();
    const superSecret = generateTotpSecret();
    store.admins.push({
      id: '99999999-9999-4999-8999-999999999999',
      email: 'ceo@vibeguard.treliotech.com',
      name: 'Founder',
      role: 'admin',
      adminRole: 'super_admin',
      totpEnabled: true,
      totpSecretEncrypted: encryptTotpSecret(superSecret, SESSION_SECRET),
      passwordHash: await hashPassword('SuperSecurePass123!'),
    });

    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      allowedIps: '127.0.0.1,::1',
    });

    // 1. Login with valid credentials + TOTP -> sets HttpOnly SameSite=Strict cookie
    const loginRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '127.0.0.1',
      payload: {
        email: 'ceo@vibeguard.treliotech.com',
        password: 'SuperSecurePass123!',
        totpCode: computeTotpCode(superSecret),
      },
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.json().admin.adminRole, 'super_admin');
    assert.equal(loginRes.json().requires2faSetup, false);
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

    // 3b. Admin sets monthly and per-request spend limits with CSRF protection
    const limitsRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/limits',
      remoteAddress: '127.0.0.1',
      headers: { cookie: cookiePair, 'x-cactus-csrf': '1' },
      payload: { monthlySpendCapMicros: 5_000_000, maxRequestCostMicros: 300_000 },
    });
    assert.equal(limitsRes.statusCode, 200);
    assert.equal(limitsRes.json().user.monthlySpendCapMicros, 5_000_000);
    assert.equal(limitsRes.json().user.maxRequestCostMicros, 300_000);

    // 4. Overview & error reports
    const overviewRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '127.0.0.1',
      headers: { cookie: cookiePair },
    });
    assert.equal(overviewRes.statusCode, 200);
    assert.equal(overviewRes.json().overview.totalCreditsIssuedCents, 1700);
    assert.equal(overviewRes.json().overview.errorReportsCount, 1);

    // 5. Rate limit after 5 failed logins -> 429 + admin.auth.locked_out audited
    for (let i = 0; i < 5; i += 1) {
      await app.inject({
        method: 'POST',
        url: '/admin/auth/login',
        remoteAddress: '127.0.0.1',
        payload: { email: 'ceo@vibeguard.treliotech.com', password: 'wrong' },
      });
    }
    assert.ok(store.auditLogs.some((l) => l.action === 'admin.auth.locked_out'));
    const lockedRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '127.0.0.1',
      payload: {
        email: 'ceo@vibeguard.treliotech.com',
        password: 'SuperSecurePass123!',
        totpCode: computeTotpCode(superSecret),
      },
    });
    assert.equal(lockedRes.statusCode, 429);

    store.admins[0].role = 'user';
    const revoked = await app.inject({ url: '/admin/overview', remoteAddress: '127.0.0.1', headers: { cookie: cookiePair } });
    assert.equal(revoked.statusCode, 401);

    await app.close();
  });

  it('enforces RBAC for analyst and support, logs all GET views and 403 denials, and truncates admin IPs', async () => {
    const app = Fastify();
    const store = new FullMemoryAdminStore();
    const passwordHash = await hashPassword('RolePass123!');
    const superSecret = generateTotpSecret();

    store.admins.push(
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        email: 'analyst@cactusclaw.test',
        name: 'Analyst',
        role: 'admin',
        adminRole: 'analyst',
        totpEnabled: false,
        passwordHash,
      },
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
        email: 'support@cactusclaw.test',
        name: 'Support',
        role: 'admin',
        adminRole: 'support',
        totpEnabled: false,
        passwordHash,
      },
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
        email: 'super@cactusclaw.test',
        name: 'Super',
        role: 'admin',
        adminRole: 'super_admin',
        totpEnabled: true,
        totpSecretEncrypted: encryptTotpSecret(superSecret, SESSION_SECRET),
        passwordHash,
      },
    );

    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      allowedIps: '127.0.0.1,203.0.113.42',
    });

    const analystCookie = await loginAs(app, 'analyst@cactusclaw.test', 'RolePass123!', '203.0.113.42');
    const supportCookie = await loginAs(app, 'support@cactusclaw.test', 'RolePass123!', '203.0.113.42');
    const superCookie = await loginAs(
      app,
      'super@cactusclaw.test',
      'RolePass123!',
      '203.0.113.42',
      computeTotpCode(superSecret),
    );

    // Analyst can read ALL GET endpoints + CSV exports + starter-credits GET, and EVERY view writes to audit logs with truncated IP
    const getRoutes = [
      '/admin/overview',
      '/admin/settings/starter-credits',
      '/admin/users',
      '/admin/sessions',
      '/admin/sign-ins',
      '/admin/devices',
      '/admin/downloads',
      '/admin/installs',
      '/admin/usage',
      '/admin/tamper-logs',
      '/admin/error-reports',
      '/admin/releases',
      '/admin/audit-logs',
      '/admin/metrics/daily?days=30',
      '/admin/export/users.csv',
    ];
    for (const url of getRoutes) {
      const res = await app.inject({
        method: 'GET',
        url,
        remoteAddress: '203.0.113.42',
        headers: { cookie: analystCookie },
      });
      assert.equal(res.statusCode, 200, `Expected 200 for analyst GET ${url}`);
    }

    const viewActions = store.auditLogs.map((l) => l.action);
    for (const expectedAction of [
      'admin.overview.view',
      'admin.settings.starter_credits.view',
      'admin.users.list',
      'admin.sessions.list',
      'admin.sign_ins.list',
      'admin.devices.list',
      'admin.downloads.list',
      'admin.installs.list',
      'admin.usage.list',
      'admin.tamper_logs.list',
      'admin.error_reports.list',
      'admin.releases.list',
      'admin.audit_logs.list',
      'admin.metrics.daily.view',
      'admin.export.csv',
    ]) {
      assert.ok(viewActions.includes(expectedAction), `Missing audit log action: ${expectedAction}`);
    }
    assert.ok(store.auditLogs.every((l) => l.ipAddress === '203.0.113.0'));

    // Analyst is blocked 403 on ALL mutations (including support ones and starter credits) and 403s are audited
    const analystBlockedMutations: Array<{ method: 'POST' | 'PATCH' | 'DELETE'; url: string; payload?: unknown }> = [
      {
        method: 'POST',
        url: '/admin/users/11111111-1111-4111-8111-111111111111/suspend',
        payload: { reason: 'test' },
      },
      {
        method: 'POST',
        url: '/admin/users/11111111-1111-4111-8111-111111111111/credits',
        payload: { amountCents: 100, reason: 'bonus' },
      },
      {
        method: 'POST',
        url: '/admin/users/11111111-1111-4111-8111-111111111111/plan',
        payload: { plan: 'pro' },
      },
      {
        method: 'POST',
        url: '/admin/settings/starter-credits',
        payload: { enabled: false, starterCreditsMicros: 0, dailyGlobalCapMicros: 0 },
      },
      {
        method: 'DELETE',
        url: '/admin/sessions/33333333-3333-4333-8333-333333333333',
      },
    ];
    for (const mut of analystBlockedMutations) {
      const res = await app.inject({
        method: mut.method,
        url: mut.url,
        remoteAddress: '203.0.113.42',
        headers: { cookie: analystCookie, 'x-cactus-csrf': '1' },
        payload: mut.payload as Record<string, unknown> | undefined,
      });
      assert.equal(res.statusCode, 403, `Expected 403 for analyst ${mut.method} ${mut.url}`);
    }
    assert.equal(
      store.auditLogs.filter((l) => l.action === 'admin.rbac.denied' && l.adminRole === 'analyst').length,
      analystBlockedMutations.length,
    );

    // Support CAN suspend, reactivate, adjust credits, revoke session
    const suspendRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/suspend',
      remoteAddress: '203.0.113.42',
      headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
      payload: { reason: 'Chargeback review' },
    });
    assert.equal(suspendRes.statusCode, 200);
    assert.equal(suspendRes.json().user.status, 'suspended');
    assert.equal(suspendRes.json().revokedSessionsCount, 1);

    const reactivateRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/reactivate',
      remoteAddress: '203.0.113.42',
      headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(reactivateRes.statusCode, 200);

    const supportCreditsRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/credits',
      remoteAddress: '203.0.113.42',
      headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
      payload: { amountCents: 250, reason: 'Support goodwill' },
    });
    assert.equal(supportCreditsRes.statusCode, 200);

    const revokeSessRes = await app.inject({
      method: 'DELETE',
      url: '/admin/sessions/44444444-4444-4444-8444-444444444444',
      remoteAddress: '203.0.113.42',
      headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
    });
    assert.equal(revokeSessRes.statusCode, 200);

    // Support is BLOCKED 403 from plan, admin-role, releases, and starter-credits POST
    const supportBlocked = [
      { method: 'POST' as const, url: '/admin/users/11111111-1111-4111-8111-111111111111/plan', payload: { plan: 'team' } },
      { method: 'POST' as const, url: '/admin/users/11111111-1111-4111-8111-111111111111/admin-role', payload: { adminRole: 'super_admin' } },
      { method: 'POST' as const, url: '/admin/settings/starter-credits', payload: { enabled: false, starterCreditsMicros: 0, dailyGlobalCapMicros: 0 } },
      {
        method: 'POST' as const,
        url: '/admin/releases',
        payload: {
          version: '2026.12.16',
          platform: 'win32',
          buildHash: 'a'.repeat(64),
          asarHash: 'b'.repeat(64),
        },
      },
    ];
    for (const mut of supportBlocked) {
      const res = await app.inject({
        method: mut.method,
        url: mut.url,
        remoteAddress: '203.0.113.42',
        headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
        payload: mut.payload,
      });
      assert.equal(res.statusCode, 403, `Expected 403 for support ${mut.method} ${mut.url}`);
    }

    // Super admin CAN update starter credits policy, publish releases, and revoke releases
    const scPost = await app.inject({
      method: 'POST',
      url: '/admin/settings/starter-credits',
      remoteAddress: '203.0.113.42',
      headers: { cookie: superCookie, 'x-cactus-csrf': '1' },
      payload: { enabled: false, starterCreditsMicros: 250_000, dailyGlobalCapMicros: 10_000_000 },
    });
    assert.equal(scPost.statusCode, 200);
    assert.equal(scPost.json().policy.enabled, false);
    assert.equal(scPost.json().policy.starterCreditsMicros, 250_000);
    assert.equal(scPost.json().policy.updatedBy, 'super@cactusclaw.test');

    const scGet = await app.inject({
      method: 'GET',
      url: '/admin/settings/starter-credits',
      remoteAddress: '203.0.113.42',
      headers: { cookie: analystCookie },
    });
    assert.equal(scGet.statusCode, 200);
    assert.equal(scGet.json().policy.enabled, false);
    assert.equal(scGet.json().policy.dailyGlobalCapMicros, 10_000_000);

    const pubRes = await app.inject({
      method: 'POST',
      url: '/admin/releases',
      remoteAddress: '203.0.113.42',
      headers: { cookie: superCookie, 'x-cactus-csrf': '1' },
      payload: {
        version: '2026.12.16',
        platform: 'win32',
        buildHash: 'a'.repeat(64),
        asarHash: 'b'.repeat(64),
        status: 'active',
      },
    });
    assert.equal(pubRes.statusCode, 201);
    const relId = pubRes.json().release.id;

    const patchRelRes = await app.inject({
      method: 'PATCH',
      url: `/admin/releases/${relId}/status`,
      remoteAddress: '203.0.113.42',
      headers: { cookie: superCookie, 'x-cactus-csrf': '1' },
      payload: { status: 'revoked' },
    });
    assert.equal(patchRelRes.statusCode, 200);
    assert.equal(patchRelRes.json().release.status, 'revoked');

    // CI x-admin-secret stays super_admin even if x-admin-role header is set for audit
    const ciRes = await app.inject({
      method: 'POST',
      url: '/admin/users/11111111-1111-4111-8111-111111111111/plan',
      remoteAddress: '203.0.113.42',
      headers: {
        'x-admin-secret': ADMIN_SECRET,
        'x-admin-email': 'ci@cactusclaw.test',
        'x-admin-role': 'analyst',
      },
      payload: { plan: 'team' },
    });
    assert.equal(ciRes.statusCode, 200);
    assert.equal(ciRes.json().user.plan, 'team');
    assert.equal(store.auditLogs[0].adminRole, 'analyst');

    await app.close();
  });

  it('enforces CIDR IP allowlist, TOTP 2FA mandatory enrollment, idle/absolute timeouts, logout revocation, and secret lockout', async () => {
    // 1. Unit checks for TOTP & CIDR helpers
    const rawSecret = generateTotpSecret();
    const encrypted = encryptTotpSecret(rawSecret, SESSION_SECRET);
    assert.equal(decryptTotpSecret(encrypted, SESSION_SECRET), rawSecret);
    const t0 = 1_765_000_000_000;
    const code = computeTotpCode(rawSecret, t0);
    assert.equal(code.length, 6);
    assert.equal(verifyTotpCode(rawSecret, code, { timestampMs: t0 }), true);
    assert.equal(verifyTotpCode(rawSecret, code, { timestampMs: t0 + 30_000 }), true); // +1 window
    assert.equal(verifyTotpCode(rawSecret, code, { timestampMs: t0 + 90_000 }), false);
    const uri = buildOtpAuthUri({ issuer: 'CactusClaw Ops', accountName: 'boss@test.dev', secret: rawSecret });
    assert.ok(uri.startsWith('otpauth://totp/CactusClaw%20Ops:boss%40test.dev?'));

    const matcher = parseAllowedIps('127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16');
    assert.equal(isIpAllowed('10.42.9.100', matcher), true);
    assert.equal(isIpAllowed('172.20.1.5', matcher), true);
    assert.equal(isIpAllowed('::ffff:192.168.55.12', matcher), true);
    assert.equal(isIpAllowed('172.32.0.1', matcher), false);
    assert.equal(isIpAllowed('203.0.113.55', matcher), false);

    // 2. Integration test with injectable clock for TOTP enrollment + timeouts + logout + secret lockout
    let currentTime = 1_765_000_000_000;
    const app = Fastify();
    const store = new FullMemoryAdminStore();
    store.admins.push({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      email: 'newsuper@cactusclaw.test',
      name: 'New Super',
      role: 'admin',
      adminRole: 'super_admin',
      totpEnabled: false,
      passwordHash: await hashPassword('EnrollmentPass123!'),
    });

    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      allowedIps: '10.0.0.0/8,192.168.0.0/16,127.0.0.1',
      require2fa: true,
      idleTimeoutMinutes: 30,
      sessionMaxHours: 8,
      lockoutMaxAttempts: 5,
      lockoutMinutes: 15,
      now: () => currentTime,
    });

    // CIDR blocked vs allowed
    const outsideRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '203.0.113.99',
      headers: { 'x-admin-secret': ADMIN_SECRET },
    });
    assert.equal(outsideRes.statusCode, 403);

    // Login as super_admin WITHOUT 2FA enabled -> creates setup-only session
    const setupLoginRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '10.12.34.56',
      payload: { email: 'newsuper@cactusclaw.test', password: 'EnrollmentPass123!' },
    });
    assert.equal(setupLoginRes.statusCode, 200);
    assert.equal(setupLoginRes.json().requires2faSetup, true);
    const setupCookie = String(setupLoginRes.headers['set-cookie']).split(';')[0];

    // Setup-only session is blocked 403 from operations endpoints
    const blockedOverview = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie },
    });
    assert.equal(blockedOverview.statusCode, 403);
    assert.equal(blockedOverview.json().code, 'admin_2fa_setup_required');

    // Allowed on /admin/auth/me and /admin/auth/2fa/setup
    const meSetupRes = await app.inject({
      method: 'GET',
      url: '/admin/auth/me',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie },
    });
    assert.equal(meSetupRes.statusCode, 200);
    assert.equal(meSetupRes.json().requires2faSetup, true);

    const start2faRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/2fa/setup',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(start2faRes.statusCode, 200);
    const { secret, otpauthUri } = start2faRes.json();
    assert.ok(typeof secret === 'string' && secret.length >= 16);
    assert.ok(otpauthUri.includes('otpauth://totp/'));

    // Invalid code rejected 401
    const badEnableRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/2fa/enable',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie, 'x-cactus-csrf': '1' },
      payload: { totpCode: '000000' },
    });
    assert.equal(badEnableRes.statusCode, 401);

    // Valid code promotes session & marks totpEnabled = true
    const enableRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/2fa/enable',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie, 'x-cactus-csrf': '1' },
      payload: { totpCode: computeTotpCode(secret, currentTime) },
    });
    assert.equal(enableRes.statusCode, 200);
    assert.equal(enableRes.json().totpVerified, true);
    assert.equal(store.admins[0].totpEnabled, true);

    // Promoted session now accesses /admin/overview
    const okOverview = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie },
    });
    assert.equal(okOverview.statusCode, 200);

    // Idle timeout test: +20m still works and slides idle window
    currentTime += 20 * 60 * 1000;
    const slidRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie },
    });
    assert.equal(slidRes.statusCode, 200);

    // +31m without activity -> idle timeout -> 401
    currentTime += 31 * 60 * 1000;
    const idleExpiredRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '10.12.34.56',
      headers: { cookie: setupCookie },
    });
    assert.equal(idleExpiredRes.statusCode, 401);

    // Next login requires TOTP code
    const missingTotpRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '10.12.34.56',
      payload: { email: 'newsuper@cactusclaw.test', password: 'EnrollmentPass123!' },
    });
    assert.equal(missingTotpRes.statusCode, 401);
    assert.equal(missingTotpRes.json().code, 'totp_required');

    const freshCookie = await loginAs(
      app,
      'newsuper@cactusclaw.test',
      'EnrollmentPass123!',
      '10.12.34.56',
      computeTotpCode(secret, currentTime),
    );

    // Keep sliding every 20m past 8h absolute cap -> expires at 8h
    for (let i = 0; i < 23; i += 1) {
      currentTime += 20 * 60 * 1000;
      const r = await app.inject({
        method: 'GET',
        url: '/admin/overview',
        remoteAddress: '10.12.34.56',
        headers: { cookie: freshCookie },
      });
      assert.equal(r.statusCode, 200);
    }
    currentTime += 25 * 60 * 1000; // > 8h total
    const absExpiredRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '10.12.34.56',
      headers: { cookie: freshCookie },
    });
    assert.equal(absExpiredRes.statusCode, 401);

    // Logout revocation test
    const logoutCookie = await loginAs(
      app,
      'newsuper@cactusclaw.test',
      'EnrollmentPass123!',
      '10.12.34.56',
      computeTotpCode(secret, currentTime),
    );
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/logout',
      remoteAddress: '10.12.34.56',
      headers: { cookie: logoutCookie },
    });
    assert.equal(logoutRes.statusCode, 200);
    const postLogoutRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '10.12.34.56',
      headers: { cookie: logoutCookie },
    });
    assert.equal(postLogoutRes.statusCode, 401);

    // Bad x-admin-secret lockout after 5 attempts -> 429 even with valid secret
    for (let i = 0; i < 5; i += 1) {
      const r = await app.inject({
        method: 'GET',
        url: '/admin/overview',
        remoteAddress: '192.168.1.99',
        headers: { 'x-admin-secret': 'wrong-secret' },
      });
      assert.equal(r.statusCode, 401);
    }
    assert.ok(store.auditLogs.some((l) => l.action === 'admin.auth.locked_out' && l.ipAddress === '192.168.1.0'));
    const lockedSecretRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '192.168.1.99',
      headers: { 'x-admin-secret': ADMIN_SECRET },
    });
    assert.equal(lockedSecretRes.statusCode, 429);

    await app.close();
  });

  it('supports user/telemetry filters, daily metrics, and CSV export RFC4180 + formula-injection escaping', async () => {
    const app = Fastify();
    const store = new FullMemoryAdminStore();
    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      allowedIps: '127.0.0.1',
    });

    const headers = { 'x-admin-secret': ADMIN_SECRET };

    const filteredUsers = await app.inject({
      method: 'GET',
      url: '/admin/users?plan=pro&status=active',
      remoteAddress: '127.0.0.1',
      headers,
    });
    assert.equal(filteredUsers.statusCode, 200);
    assert.equal(filteredUsers.json().users.length, 1);
    assert.equal(filteredUsers.json().users[0].email, 'pro@cactusclaw.test');

    const dailyRes = await app.inject({
      method: 'GET',
      url: '/admin/metrics/daily?days=7',
      remoteAddress: '127.0.0.1',
      headers,
    });
    assert.equal(dailyRes.statusCode, 200);
    assert.equal(dailyRes.json().metrics[0].signInsSucceeded, 1);
    assert.equal(dailyRes.json().metrics[0].costCents, 25);

    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+1-800'), "'+1-800");
    assert.equal(escapeCsvCell('-cmd'), "'-cmd");
    assert.equal(escapeCsvCell('@evil'), "'@evil");
    assert.equal(escapeCsvCell('hello, "world"'), '"hello, ""world"""');

    const usersCsv = await app.inject({
      method: 'GET',
      url: '/admin/export/users.csv',
      remoteAddress: '127.0.0.1',
      headers,
    });
    assert.equal(usersCsv.statusCode, 200);
    assert.ok(String(usersCsv.headers['content-type']).includes('text/csv'));
    assert.ok(usersCsv.body.includes("'=cmd|calc"));

    for (const resName of ['sign-ins', 'downloads', 'installs', 'devices', 'usage']) {
      const csvRes = await app.inject({
        method: 'GET',
        url: `/admin/export/${resName}.csv`,
        remoteAddress: '127.0.0.1',
        headers,
      });
      assert.equal(csvRes.statusCode, 200, `Expected 200 for ${resName}.csv`);
      assert.ok(String(csvRes.headers['content-type']).includes('text/csv'));
    }

    const signInsCsv = await app.inject({
      method: 'GET',
      url: '/admin/export/sign-ins.csv',
      remoteAddress: '127.0.0.1',
      headers,
    });
    assert.ok(signInsCsv.body.includes("'+bad@attacker.test"));

    await app.close();
  });

  it('supports CIDR edge cases, TOTP key rotation, backup codes, and dual-super_admin break-glass recovery', async () => {
    // 1. CIDR edge cases (valid ranges, /32, /0, .0/.255 boundaries, ::ffff:, invalid CIDR rejected safely)
    const edgeMatcher = parseAllowedIps('192.168.1.0/24,10.0.0.5/32,10.0.0.0/,10.0.0.0/33,not-an-ip/24,10.0.0.0/abc');
    assert.equal(isIpAllowed('192.168.1.0', edgeMatcher), true);
    assert.equal(isIpAllowed('192.168.1.255', edgeMatcher), true);
    assert.equal(isIpAllowed('::ffff:192.168.1.42', edgeMatcher), true);
    assert.equal(isIpAllowed('192.168.2.1', edgeMatcher), false);
    assert.equal(isIpAllowed('10.0.0.5', edgeMatcher), true);
    assert.equal(isIpAllowed('10.0.0.6', edgeMatcher), false);
    assert.equal(isIpAllowed('10.0.0.0/', edgeMatcher), false);
    assert.equal(isIpAllowed('not-an-ip/24', edgeMatcher), false);

    const slashZero = parseAllowedIps('0.0.0.0/0');
    assert.equal(isIpAllowed('203.0.113.5', slashZero), true);

    // 2. TOTP key rotation & backup codes & dual-control break-glass
    const keyOld = 'old-totp-encryption-key-must-be-32-chars-min!!';
    const keyNew = 'new-totp-encryption-key-must-be-32-chars-min!!';
    const targetSecret = generateTotpSecret();
    const superASecret = generateTotpSecret();
    const superBSecret = generateTotpSecret();

    const store = new FullMemoryAdminStore();
    const pwHash = await hashPassword('Phase3Pass123!');

    // Encrypt target's TOTP secret with OLD key to test ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS rotation
    store.admins.push(
      {
        id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
        email: 'target-admin@cactusclaw.test',
        name: 'Target Admin',
        role: 'admin',
        adminRole: 'super_admin',
        totpEnabled: true,
        totpSecretEncrypted: encryptTotpSecret(targetSecret, keyOld),
        passwordHash: pwHash,
      },
      {
        id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
        email: 'super-a@cactusclaw.test',
        name: 'Super A',
        role: 'admin',
        adminRole: 'super_admin',
        totpEnabled: true,
        totpSecretEncrypted: encryptTotpSecret(superASecret, keyNew),
        passwordHash: pwHash,
      },
      {
        id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
        email: 'super-b@cactusclaw.test',
        name: 'Super B',
        role: 'admin',
        adminRole: 'super_admin',
        totpEnabled: true,
        totpSecretEncrypted: encryptTotpSecret(superBSecret, keyNew),
        passwordHash: pwHash,
      },
      {
        id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4',
        email: 'support3@cactusclaw.test',
        name: 'Support 3',
        role: 'admin',
        adminRole: 'support',
        totpEnabled: false,
        passwordHash: pwHash,
      },
    );

    const nowMs = Date.now();
    const app = Fastify();
    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      totpEncryptionKey: keyNew,
      totpEncryptionKeyPrevious: keyOld,
      allowedIps: '192.168.1.0/24,127.0.0.1',
      now: () => nowMs,
    });

    // Out-of-range IP rejected 403
    const outOfRange = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '192.168.2.50',
      headers: { 'x-admin-secret': ADMIN_SECRET },
    });
    assert.equal(outOfRange.statusCode, 403);

    // Target logs in -> decrypts via keyOld and auto-rotates ciphertext to keyNew!
    const targetCookie = await loginAs(
      app,
      'target-admin@cactusclaw.test',
      'Phase3Pass123!',
      '192.168.1.10',
      computeTotpCode(targetSecret, nowMs),
    );
    assert.ok(store.auditLogs.some((l) => l.action === 'admin.auth.totp_key_rotated'));
    const rotated = decryptTotpSecretWithRotation(
      store.admins[0].totpSecretEncrypted!,
      buildTotpKeyRing({ encryptionKey: keyNew }),
    );
    assert.equal(rotated.usedPreviousKey, false);
    assert.equal(rotated.secret, targetSecret);

    // Target regenerates 8 single-use backup codes
    const regenRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/2fa/backup-codes/regenerate',
      remoteAddress: '192.168.1.10',
      headers: { cookie: targetCookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(regenRes.statusCode, 200);
    const codes: string[] = regenRes.json().backupCodes;
    assert.equal(codes.length, 8);

    // Login with backup code #1 succeeds once
    const backupLoginRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '192.168.1.10',
      payload: {
        email: 'target-admin@cactusclaw.test',
        password: 'Phase3Pass123!',
        backupCode: codes[0],
      },
    });
    assert.equal(backupLoginRes.statusCode, 200);
    assert.ok(store.auditLogs.some((l) => l.action === 'admin.auth.backup_code_used'));

    // Reusing backup code #1 is rejected 401
    const reuseRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '192.168.1.10',
      payload: {
        email: 'target-admin@cactusclaw.test',
        password: 'Phase3Pass123!',
        backupCode: codes[0],
      },
    });
    assert.equal(reuseRes.statusCode, 401);
    assert.equal(reuseRes.json().code, 'invalid_backup_code');

    // Break-glass dual-control recovery
    const superACookie = await loginAs(
      app,
      'super-a@cactusclaw.test',
      'Phase3Pass123!',
      '192.168.1.11',
      computeTotpCode(superASecret, nowMs),
    );
    const superBCookie = await loginAs(
      app,
      'super-b@cactusclaw.test',
      'Phase3Pass123!',
      '192.168.1.12',
      computeTotpCode(superBSecret, nowMs),
    );
    const supportCookie = await loginAs(app, 'support3@cactusclaw.test', 'Phase3Pass123!', '192.168.1.13');

    // Support cannot request recovery -> 403
    const supportReq = await app.inject({
      method: 'POST',
      url: '/admin/users/cccccccc-cccc-4ccc-8ccc-ccccccccccc1/2fa/recovery/request',
      remoteAddress: '192.168.1.13',
      headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
      payload: { reason: 'Lost phone' },
    });
    assert.equal(supportReq.statusCode, 403);

    // Super A requests recovery for Target Admin -> 201
    const reqRes = await app.inject({
      method: 'POST',
      url: '/admin/users/cccccccc-cccc-4ccc-8ccc-ccccccccccc1/2fa/recovery/request',
      remoteAddress: '192.168.1.11',
      headers: { cookie: superACookie, 'x-cactus-csrf': '1' },
      payload: { reason: 'Lost authenticator device' },
    });
    assert.equal(reqRes.statusCode, 201);
    const requestId = reqRes.json().request.id;

    // Super A cannot self-approve their own request -> 403 dual_control_violation
    const selfApproveRes = await app.inject({
      method: 'POST',
      url: `/admin/users/cccccccc-cccc-4ccc-8ccc-ccccccccccc1/2fa/recovery/${requestId}/approve`,
      remoteAddress: '192.168.1.11',
      headers: { cookie: superACookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(selfApproveRes.statusCode, 403);
    assert.equal(selfApproveRes.json().code, 'dual_control_violation');

    // Support cannot approve -> 403
    const supportApproveRes = await app.inject({
      method: 'POST',
      url: `/admin/users/cccccccc-cccc-4ccc-8ccc-ccccccccccc1/2fa/recovery/${requestId}/approve`,
      remoteAddress: '192.168.1.13',
      headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(supportApproveRes.statusCode, 403);

    // Super B (distinct second super_admin) approves -> 200, clears TOTP & revokes target sessions
    const approveRes = await app.inject({
      method: 'POST',
      url: `/admin/users/cccccccc-cccc-4ccc-8ccc-ccccccccccc1/2fa/recovery/${requestId}/approve`,
      remoteAddress: '192.168.1.12',
      headers: { cookie: superBCookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(approveRes.statusCode, 200);
    assert.equal(approveRes.json().request.status, 'approved');
    assert.equal(store.admins[0].totpEnabled, false);
    assert.equal(store.admins[0].totpSecretEncrypted, null);
    assert.ok(store.auditLogs.some((l) => l.action === 'admin.auth.break_glass_approved'));

    // Target's existing cookie is now revoked (401)
    const revokedTargetRes = await app.inject({
      method: 'GET',
      url: '/admin/overview',
      remoteAddress: '192.168.1.10',
      headers: { cookie: targetCookie },
    });
    assert.equal(revokedTargetRes.statusCode, 401);

    // Target logging in again is forced to re-enroll 2FA (`requires2faSetup: true`)
    const reEnrollLogin = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      remoteAddress: '192.168.1.10',
      payload: { email: 'target-admin@cactusclaw.test', password: 'Phase3Pass123!' },
    });
    assert.equal(reEnrollLogin.statusCode, 200);
    assert.equal(reEnrollLogin.json().requires2faSetup, true);

    await app.close();
  });

  it('supports invite-only policy controls, invite creation/revocation, and redemption listing', async () => {
    const app = Fastify();
    const store = new FullMemoryAdminStore();
    const superSecret = generateTotpSecret();
    const pwHash = await hashPassword('InvitePass123!');

    store.admins.push(
      {
        id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
        email: 'inv-super@cactusclaw.test',
        name: 'Inv Super',
        role: 'admin',
        adminRole: 'super_admin',
        totpEnabled: true,
        totpSecretEncrypted: encryptTotpSecret(superSecret, SESSION_SECRET),
        passwordHash: pwHash,
      },
      {
        id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
        email: 'inv-support@cactusclaw.test',
        name: 'Inv Support',
        role: 'admin',
        adminRole: 'support',
        totpEnabled: false,
        passwordHash: pwHash,
      },
    );

    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      allowedIps: '127.0.0.1',
    });

    const superCookie = await loginAs(
      app,
      'inv-super@cactusclaw.test',
      'InvitePass123!',
      '127.0.0.1',
      computeTotpCode(superSecret),
    );
    const supportCookie = await loginAs(app, 'inv-support@cactusclaw.test', 'InvitePass123!', '127.0.0.1');

    // Support can GET invite settings and list invites, but blocked 403 from POST create/revoke/settings
    assert.equal(
      (await app.inject({ method: 'GET', url: '/admin/settings/invites', remoteAddress: '127.0.0.1', headers: { cookie: supportCookie } })).statusCode,
      200,
    );
    assert.equal(
      (await app.inject({ method: 'GET', url: '/admin/invites', remoteAddress: '127.0.0.1', headers: { cookie: supportCookie } })).statusCode,
      200,
    );
    assert.equal(
      (await app.inject({
        method: 'POST',
        url: '/admin/invites',
        remoteAddress: '127.0.0.1',
        headers: { cookie: supportCookie, 'x-cactus-csrf': '1' },
        payload: { note: 'blocked' },
      })).statusCode,
      403,
    );

    // Super admin updates invite policy
    const polRes = await app.inject({
      method: 'POST',
      url: '/admin/settings/invites',
      remoteAddress: '127.0.0.1',
      headers: { cookie: superCookie, 'x-cactus-csrf': '1' },
      payload: { requireInviteCode: true, tieStarterCreditsToInvite: true },
    });
    assert.equal(polRes.statusCode, 200);
    assert.equal(polRes.json().policy.requireInviteCode, true);
    assert.equal(polRes.json().policy.tieStarterCreditsToInvite, true);

    // Super admin creates invite code (plaintext returned ONCE)
    const createRes = await app.inject({
      method: 'POST',
      url: '/admin/invites',
      remoteAddress: '127.0.0.1',
      headers: { cookie: superCookie, 'x-cactus-csrf': '1' },
      payload: { note: 'Beta cohort 1', maxUses: 5, starterCreditsMicros: 750_000 },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json();
    assert.ok(created.code.startsWith('CACTUS-'));
    const inviteId = created.invite.id;

    // Simulate redemption recorded on invite and verify GET /admin/invites returns who redeemed
    store.inviteCodes[0].usesCount = 1;
    store.inviteCodes[0].redemptions.push({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'customer@cactusclaw.test',
      redeemedAt: '2026-12-16T10:00:00.000Z',
    });

    const listRes = await app.inject({
      method: 'GET',
      url: '/admin/invites',
      remoteAddress: '127.0.0.1',
      headers: { cookie: superCookie },
    });
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.json().invites[0].redemptions[0].email, 'customer@cactusclaw.test');

    // Revoke invite
    const revokeRes = await app.inject({
      method: 'POST',
      url: `/admin/invites/${inviteId}/revoke`,
      remoteAddress: '127.0.0.1',
      headers: { cookie: superCookie, 'x-cactus-csrf': '1' },
      payload: {},
    });
    assert.equal(revokeRes.statusCode, 200);
    assert.ok(revokeRes.json().invite.revokedAt !== null);

    await app.close();
  });

  it('enforces dedicated TOTP encryption key in production/staging and >=2 active super_admin quorum in production', async () => {
    // 1. buildTotpKeyRing refuses SESSION_SECRET fallback when requireDedicatedKey=true
    assert.throws(
      () =>
        buildTotpKeyRing({
          encryptionKey: undefined,
          sessionSecret: SESSION_SECRET,
          requireDedicatedKey: true,
        }),
      /ADMIN_TOTP_ENCRYPTION_KEY is required/,
    );

    const key1 = 'dedicated-totp-key-1-must-be-at-least-32-chars!!';
    const key2 = 'dedicated-totp-key-2-must-be-at-least-32-chars!!';
    const prodRing = buildTotpKeyRing({
      encryptionKey: key1,
      previousEncryptionKey: key2,
      sessionSecret: SESSION_SECRET,
      requireDedicatedKey: true,
    });
    assert.equal(prodRing.primaryKey, key1);
    assert.deepEqual(prodRing.previousKeys, [key2]); // SESSION_SECRET excluded in prod/staging

    // 2. registerAdminRoutes refuses startup when isProduction=true without totpEncryptionKey
    const prodApp = Fastify();
    await assert.rejects(
      () =>
        registerAdminRoutes(prodApp, {
          store: new FullMemoryAdminStore(),
          adminApiSecret: ADMIN_SECRET,
          sessionSecret: SESSION_SECRET,
          allowedIps: '127.0.0.1',
          isProduction: true,
        }),
      /ADMIN_TOTP_ENCRYPTION_KEY is required/,
    );
    await prodApp.close();

    // 3. assertProductionSuperAdminQuorum enforces >=2 active non-suspended super_admins in production
    const store = new FullMemoryAdminStore();
    const pwHash = await hashPassword('QuorumPass123!');

    // 0 super_admins -> rejects in production, allowed in staging/test
    await assert.rejects(() => assertProductionSuperAdminQuorum(store, 'production'), /found 0 active non-suspended super_admin/);
    await assertProductionSuperAdminQuorum(store, 'staging');
    await assertProductionSuperAdminQuorum(store, 'test');

    // 1 active super_admin + 1 suspended super_admin + 1 active support -> still only 1 active super_admin -> rejects
    store.admins.push(
      {
        id: crypto.randomUUID(),
        email: 's1@cactusclaw.test',
        name: 'S1',
        role: 'admin',
        adminRole: 'super_admin',
        status: 'active',
        passwordHash: pwHash,
      },
      {
        id: crypto.randomUUID(),
        email: 's2-suspended@cactusclaw.test',
        name: 'S2',
        role: 'admin',
        adminRole: 'super_admin',
        status: 'suspended',
        passwordHash: pwHash,
      },
      {
        id: crypto.randomUUID(),
        email: 'sup@cactusclaw.test',
        name: 'Sup',
        role: 'admin',
        adminRole: 'support',
        status: 'active',
        passwordHash: pwHash,
      },
    );
    await assert.rejects(() => assertProductionSuperAdminQuorum(store, 'production'), /found 1 active non-suspended super_admin/);

    // Adding a 2nd active non-suspended super_admin -> passes
    store.admins.push({
      id: crypto.randomUUID(),
      email: 's3@cactusclaw.test',
      name: 'S3',
      role: 'admin',
      adminRole: 'super_admin',
      status: 'active',
      passwordHash: pwHash,
    });
    await assertProductionSuperAdminQuorum(store, 'production');
  });

  it('enforces protected .vercel.app host matching in vercel_sso access mode', async () => {
    assert.equal(isVercelSsoHostAllowed('cactus-claw-admin.vercel.app', 'cactus-claw-admin.vercel.app'), true);
    assert.equal(
      isVercelSsoHostAllowed('cactus-claw-admin-abc123-trelio-tech.vercel.app', 'cactus-claw-admin.vercel.app,cactus-claw-admin-*-trelio-tech.vercel.app'),
      true,
    );
    // Reject custom domains, empty hosts, and non-allowlisted .vercel.app projects
    assert.equal(isVercelSsoHostAllowed('vibeguard.treliotech.com', 'cactus-claw-admin.vercel.app,vibeguard.treliotech.com'), false);
    assert.equal(isVercelSsoHostAllowed('other-app.vercel.app', 'cactus-claw-admin.vercel.app'), false);
    assert.equal(isVercelSsoHostAllowed(undefined, 'cactus-claw-admin.vercel.app'), false);

    const store = new FullMemoryAdminStore();
    const app = Fastify();
    await registerAdminRoutes(app, {
      store,
      adminApiSecret: ADMIN_SECRET,
      sessionSecret: SESSION_SECRET,
      totpEncryptionKey: 'd'.repeat(64),
      allowedIps: '127.0.0.1',
      accessMode: 'vercel_sso',
      ssoAllowedHosts: 'cactus-claw-admin.vercel.app',
      isVercelRuntime: true,
      serveStaticAdminUi: false,
      isProduction: true,
      require2fa: true,
    });

    const badHostRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      headers: { 'x-forwarded-host': 'vibeguard.treliotech.com' },
      payload: { email: 'a@b.com', password: 'pw' },
    });
    assert.equal(badHostRes.statusCode, 403);

    const okHostRes = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      headers: { 'x-forwarded-host': 'cactus-claw-admin.vercel.app' },
      payload: { email: 'missing@cactusclaw.test', password: 'wrongpassword' },
    });
    assert.equal(okHostRes.statusCode, 401);
    await app.close();
  });
});
