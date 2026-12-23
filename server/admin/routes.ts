import crypto from 'node:crypto';
import { isIP } from 'node:net';
import path from 'node:path';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import { z } from 'zod';

import { signAccessToken, verifyAccessToken, verifyPassword } from '../api/auth/crypto.js';
import type { LeadStore } from '../shared/leadStore.js';
import type { PilotReportStore } from '../shared/pilotReportStore.js';
import { truncateIp } from '../shared/privacy.js';
import { applySecurityHeaders, registerSpaFallback } from '../shared/staticServe.js';
import {
  buildOtpAuthUri,
  buildTotpKeyRing,
  encryptTotpSecret,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCode,
  rotateTotpSecretEncryption,
  type TotpKeyRing,
  verifyTotpCode,
} from '../shared/totp.js';

export type AdminRole = 'super_admin' | 'support' | 'analyst';

export interface StarterCreditsPolicy {
  enabled: boolean;
  starterCreditsMicros: number;
  dailyGlobalCapMicros: number;
  updatedBy?: string;
  updatedAt?: string | null;
}

export interface InviteOnlyPolicy {
  requireInviteCode: boolean;
  tieStarterCreditsToInvite: boolean;
  updatedBy?: string;
  updatedAt?: string | null;
}

export interface InviteRedemptionRow {
  userId: string;
  email: string;
  redeemedAt: string;
}

export interface AdminInviteCodeRow {
  id: string;
  codePrefix: string;
  note: string;
  maxUses: number | null;
  usesCount: number;
  starterCreditsMicros: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdBy: string;
  createdAt: string;
  redemptions: InviteRedemptionRow[];
}

export interface Admin2faRecoveryRequestRow {
  id: string;
  targetUserId: string;
  targetUserEmail?: string;
  requestedById: string;
  requestedByEmail: string;
  approvedById: string | null;
  approvedByEmail: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  expiresAt: string;
  createdAt: string;
  decidedAt: string | null;
}

export interface AdminSessionRecord {
  id: string;
  userId: string;
  adminEmail: string;
  adminRole: AdminRole;
  ipTruncated: string;
  totpVerified: boolean;
  lastActivityAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
  revokedAt: string | null;
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  adminRole?: AdminRole | null;
  status?: 'active' | 'suspended';
  suspendedAt?: string | null;
  suspendedReason?: string | null;
  plan: string;
  creditBalanceCents?: number;
  createdAt: string;
}

export interface AdminUsersFilter {
  q?: string;
  plan?: 'free' | 'pro' | 'team';
  status?: 'active' | 'suspended';
  from?: string;
  to?: string;
  limit?: number;
}

export interface AdminOrgRow {
  id: string;
  name: string;
  slug: string;
  planId: string;
  seatLimit: number;
  memberCount: number;
  createdAt: string;
}

export interface AdminSessionRow {
  id: string;
  userId: string;
  userEmail: string;
  deviceName: string;
  deviceId?: string;
  userAgent: string;
  ipAddress: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface SignInEventRow {
  id: string;
  userId: string | null;
  emailAttempted: string;
  method: string;
  success: boolean;
  failureReason: string | null;
  deviceId: string;
  ipTruncated: string;
  userAgentCoarse: string;
  createdAt: string;
}

export interface DeviceRow {
  id: string;
  deviceId: string;
  userId: string | null;
  userEmail: string | null;
  os: string;
  osVersion: string;
  arch: string;
  appVersion: string;
  buildHash: string;
  asarHash: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface DownloadEventRow {
  id: string;
  releaseId: string | null;
  downloadToken: string;
  version: string;
  platform: string;
  referrer: string;
  campaign: string;
  ipTruncated: string;
  userAgentCoarse: string;
  linkedUserId: string | null;
  linkedUserEmail: string | null;
  createdAt: string;
}

export interface InstallEventRow {
  id: string;
  deviceId: string;
  userId: string | null;
  userEmail: string | null;
  downloadEventId: string | null;
  downloadToken: string;
  os: string;
  appVersion: string;
  campaign: string;
  ipTruncated: string;
  createdAt: string;
}

export interface UsageEventRow {
  id: string;
  userId: string;
  userEmail: string;
  planId: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  costCents: number;
  estimated: boolean;
  aborted: boolean;
  createdAt: string;
}

export interface DailyMetricRow {
  date: string;
  signups: number;
  signInsSucceeded: number;
  signInsFailed: number;
  downloads: number;
  installs: number;
  aiRequests: number;
  tokens: number;
  costCents: number;
}

export interface AdminAuditLogRow {
  id: string;
  adminEmail: string;
  adminRole?: AdminRole;
  action: string;
  targetUserId: string;
  ipAddress: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ClientReleaseRow {
  id: string;
  version: string;
  platform: string;
  buildHash: string;
  asarHash: string;
  downloadUrl?: string;
  sha256?: string;
  releaseNotes?: string;
  status: 'active' | 'deprecated' | 'revoked';
  createdAt: string;
}

export interface TamperLogRow {
  id: string;
  userId: string;
  ipAddress: string;
  deviceId: string;
  clientVersion: string;
  buildHash: string;
  asarHash: string;
  reason: string;
  path: string;
  createdAt: string;
}

export interface ErrorReportRow {
  id: string;
  userId: string | null;
  appVersion: string;
  platform: string;
  errorName: string;
  errorMessage: string;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  planBreakdown: Record<string, number>;
  totalRequests: number;
  totalTokens: number;
  totalCostCents: number;
  totalCreditsIssuedCents: number;
  errorReportsCount: number;
  tamperBlocksCount: number;
  activeReleasesCount: number;
}

export interface AdminAuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  adminRole?: AdminRole | null;
  status?: 'active' | 'suspended';
  totpEnabled?: boolean;
  totpSecretEncrypted?: string | null;
  totpVerifiedAt?: string | null;
  passwordHash: string;
}

export interface AdminUserLimitsResult extends AdminUserRow {
  monthlySpendCapMicros: number | null;
  maxRequestCostMicros: number | null;
}

export interface AdminStore {
  listUsers(limit?: number, searchOrFilter?: string | AdminUsersFilter): Promise<AdminUserRow[]>;
  updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null>;
  updateUserLimits?(
    userId: string,
    limits: { monthlySpendCapMicros?: number | null; maxRequestCostMicros?: number | null },
  ): Promise<AdminUserLimitsResult | null>;
  updateUserAdminRole?(userId: string, adminRole: AdminRole | null): Promise<AdminUserRow | null>;
  suspendUser?(
    userId: string,
    reason: string,
  ): Promise<{ user: AdminUserRow; revokedSessionsCount: number } | null>;
  reactivateUser?(userId: string): Promise<AdminUserRow | null>;
  listOrganizations?(limit?: number): Promise<AdminOrgRow[]>;
  listSessions?(filter: { userId?: string; activeOnly?: boolean; limit?: number }): Promise<AdminSessionRow[]>;
  revokeSession?(sessionId: string): Promise<{ id: string; userId: string } | null>;
  listSignIns?(filter: {
    q?: string;
    success?: boolean;
    method?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<SignInEventRow[]>;
  listDevices?(filter: {
    os?: string;
    appVersion?: string;
    userId?: string;
    q?: string;
    limit?: number;
  }): Promise<DeviceRow[]>;
  listDownloads?(filter: {
    platform?: string;
    version?: string;
    campaign?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<DownloadEventRow[]>;
  listInstalls?(filter: {
    os?: string;
    appVersion?: string;
    linkedOnly?: boolean;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<InstallEventRow[]>;
  listUsage?(filter: {
    userId?: string;
    model?: string;
    provider?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<UsageEventRow[]>;
  getDailyMetrics?(days?: number): Promise<DailyMetricRow[]>;
  recordAuditLog(entry: {
    adminEmail: string;
    adminRole?: AdminRole;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
  listAuditLogs(limit?: number): Promise<AdminAuditLogRow[]>;
  findAdminByEmail?(email: string): Promise<AdminAuthUser | null>;
  savePendingTotpSecret?(userId: string, encryptedSecret: string): Promise<void>;
  enableTotp?(userId: string): Promise<void>;
  replaceAdminBackupCodes?(userId: string, codeHashes: string[]): Promise<void>;
  consumeAdminBackupCode?(userId: string, codeHash: string): Promise<boolean>;
  countRemainingBackupCodes?(userId: string): Promise<number>;
  create2faRecoveryRequest?(input: {
    targetUserId: string;
    requestedById: string;
    requestedByEmail: string;
    reason: string;
    expiresAt: Date;
  }): Promise<Admin2faRecoveryRequestRow | null>;
  list2faRecoveryRequests?(limit?: number): Promise<Admin2faRecoveryRequestRow[]>;
  approve2faRecoveryRequest?(input: {
    targetUserId: string;
    requestId: string;
    approverId: string;
    approverEmail: string;
    now: Date;
  }): Promise<
    | { ok: true; request: Admin2faRecoveryRequestRow }
    | { ok: false; code: 'not_found' | 'dual_control_violation' | 'not_pending' | 'expired' }
  >;
  createAdminSession?(input: {
    id: string;
    userId: string;
    adminEmail: string;
    adminRole: AdminRole;
    ipTruncated: string;
    totpVerified: boolean;
    now: Date;
    idleExpiresAt: Date;
    absoluteExpiresAt: Date;
  }): Promise<AdminSessionRecord>;
  getAndTouchAdminSession?(
    sessionId: string,
    now: Date,
    nextIdleExpiresAt: Date,
  ): Promise<AdminSessionRecord | null>;
  promoteAdminSessionTotp?(sessionId: string, now: Date, nextIdleExpiresAt: Date): Promise<void>;
  revokeAdminSession?(sessionId: string): Promise<void>;
  getStarterCreditsPolicy?(): Promise<StarterCreditsPolicy | null>;
  updateStarterCreditsPolicy?(
    policy: { enabled: boolean; starterCreditsMicros: number; dailyGlobalCapMicros: number },
    updatedBy: string,
  ): Promise<StarterCreditsPolicy>;
  getInviteOnlyPolicy?(): Promise<InviteOnlyPolicy | null>;
  updateInviteOnlyPolicy?(
    policy: { requireInviteCode: boolean; tieStarterCreditsToInvite: boolean },
    updatedBy: string,
  ): Promise<InviteOnlyPolicy>;
  listInviteCodes?(limit?: number): Promise<AdminInviteCodeRow[]>;
  createInviteCode?(input: {
    codeHash: string;
    codePrefix: string;
    note: string;
    maxUses: number | null;
    starterCreditsMicros: number | null;
    expiresAt: Date | null;
    createdBy: string;
  }): Promise<AdminInviteCodeRow>;
  revokeInviteCode?(inviteId: string): Promise<AdminInviteCodeRow | null>;
  countActiveSuperAdmins?(): Promise<number>;
  getOverview?(): Promise<AdminOverviewStats>;
  adjustUserCredits?(
    userId: string,
    amountCents: number,
    reason: string,
  ): Promise<{ creditBalanceCents: number } | null>;
  listErrorReports?(limit?: number): Promise<ErrorReportRow[]>;
  listReleases?(limit?: number): Promise<ClientReleaseRow[]>;
  publishRelease?(input: {
    version: string;
    platform: string;
    buildHash: string;
    asarHash: string;
    downloadUrl?: string;
    sha256?: string;
    releaseNotes?: string;
    status: 'active' | 'deprecated' | 'revoked';
  }): Promise<ClientReleaseRow>;
  updateReleaseStatus?(
    releaseId: string,
    status: 'active' | 'deprecated' | 'revoked',
  ): Promise<ClientReleaseRow | null>;
  listTamperLogs?(limit?: number): Promise<TamperLogRow[]>;
  getBillingOverview?(): Promise<{
    totalRevenueCents: number;
    activeSubscriptions: number;
    paidOrdersCount: number;
    subscriptions: Array<{
      id: string;
      userId: string;
      userEmail: string;
      externalId: string;
      planId: string;
      status: string;
      currentPeriodEnd: string | null;
      updatedAt: string;
    }>;
    invoices: Array<{
      id: string;
      userId: string;
      userEmail: string;
      invoiceId: string;
      amountPaidCents: number;
      currency: string;
      status: string;
      createdAt: string;
    }>;
    orders: Array<{
      id: string;
      userId: string;
      userEmail: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      kind: string;
      amountCents: number;
      currency: string;
      creditsMicros: number;
      status: string;
      createdAt: string;
    }>;
  }>;
}

const VALID_ADMIN_ROLES = new Set<AdminRole>(['super_admin', 'support', 'analyst']);
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function resolveAdminRole(raw: unknown): AdminRole | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim() as AdminRole;
  return VALID_ADMIN_ROLES.has(trimmed) ? trimmed : null;
}

function generateReadableInviteCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i += 1) {
    raw += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
  }
  return `CACTUS-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function hashInviteCode(code: string): { normalized: string; codeHash: string; codePrefix: string } {
  const normalized = code.trim().toUpperCase();
  const codeHash = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
  const codePrefix = normalized.length >= 10 ? normalized.slice(0, 9) : normalized.slice(0, 4);
  return { normalized, codeHash, codePrefix };
}

function parseDateBounds(
  fromRaw?: string,
  toRaw?: string,
): { valid: boolean; fromIso?: string; toExclusiveIso?: string; toInclusiveIso?: string } {
  let fromIso: string | undefined;
  let toExclusiveIso: string | undefined;
  let toInclusiveIso: string | undefined;

  if (fromRaw) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(fromRaw)) {
      fromIso = `${fromRaw}T00:00:00.000Z`;
    } else {
      const parsed = Date.parse(fromRaw);
      if (Number.isNaN(parsed)) return { valid: false };
      fromIso = new Date(parsed).toISOString();
    }
  }

  if (toRaw) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(toRaw)) {
      const nextDay = new Date(`${toRaw}T00:00:00.000Z`);
      if (Number.isNaN(nextDay.getTime())) return { valid: false };
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      toExclusiveIso = nextDay.toISOString();
    } else {
      const parsed = Date.parse(toRaw);
      if (Number.isNaN(parsed)) return { valid: false };
      toInclusiveIso = new Date(parsed).toISOString();
    }
  }

  return { valid: true, fromIso, toExclusiveIso, toInclusiveIso };
}

function appendDateConditions(
  conditions: string[],
  params: unknown[],
  column: string,
  bounds: { fromIso?: string; toExclusiveIso?: string; toInclusiveIso?: string },
): void {
  if (bounds.fromIso) {
    params.push(bounds.fromIso);
    conditions.push(`${column} >= $${params.length}::timestamptz`);
  }
  if (bounds.toExclusiveIso) {
    params.push(bounds.toExclusiveIso);
    conditions.push(`${column} < $${params.length}::timestamptz`);
  } else if (bounds.toInclusiveIso) {
    params.push(bounds.toInclusiveIso);
    conditions.push(`${column} <= $${params.length}::timestamptz`);
  }
}

export function escapeCsvCell(value: unknown): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export class PgAdminStore implements AdminStore {
  constructor(private readonly pool: pg.Pool) {}

  private async fetchUserRow(db: pg.Pool | pg.PoolClient, userId: string): Promise<AdminUserRow | null> {
    const res = await db.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      admin_role: AdminRole | null;
      status: 'active' | 'suspended';
      suspended_at: Date | null;
      suspended_reason: string | null;
      plan: string;
      credit_balance_cents: string;
      created_at: Date;
    }>(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role, u.admin_role,
              COALESCE(u.status, 'active') AS status, u.suspended_at, u.suspended_reason,
              COALESCE(p.plan_id, 'free') AS plan,
              (COALESCE((SELECT SUM(cl.delta_micros) FROM credit_ledger cl WHERE cl.user_id = u.id), 0) / 10000.0)::text AS credit_balance_cents,
              u.created_at
       FROM users u
       LEFT JOIN user_plans p ON p.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [userId],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      adminRole: r.admin_role ?? (r.role === 'admin' ? 'super_admin' : null),
      status: r.status,
      suspendedAt: r.suspended_at ? new Date(r.suspended_at).toISOString() : null,
      suspendedReason: r.suspended_reason ?? null,
      plan: r.plan,
      creditBalanceCents: Number(r.credit_balance_cents ?? 0),
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async findAdminByEmail(email: string): Promise<AdminAuthUser | null> {
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      admin_role: string | null;
      status: 'active' | 'suspended';
      totp_enabled: boolean;
      totp_secret_encrypted: string | null;
      totp_verified_at: Date | null;
      password_hash: string | null;
    }>(
      `SELECT id, email, COALESCE(name, '') AS name, role, admin_role,
              COALESCE(status, 'active') AS status,
              COALESCE(totp_enabled, FALSE) AS totp_enabled,
              totp_secret_encrypted,
              totp_verified_at,
              password_hash
       FROM users
       WHERE LOWER(email) = LOWER($1) AND role = 'admin'
       LIMIT 1`,
      [email],
    );
    const row = res.rows[0];
    if (!row || !row.password_hash) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      adminRole: resolveAdminRole(row.admin_role) ?? 'super_admin',
      status: row.status,
      totpEnabled: Boolean(row.totp_enabled),
      totpSecretEncrypted: row.totp_secret_encrypted ?? null,
      totpVerifiedAt: row.totp_verified_at ? new Date(row.totp_verified_at).toISOString() : null,
      passwordHash: row.password_hash,
    };
  }

  async savePendingTotpSecret(userId: string, encryptedSecret: string): Promise<void> {
    await this.pool.query(
      `UPDATE users SET totp_secret_encrypted = $2, updated_at = NOW() WHERE id = $1`,
      [userId, encryptedSecret],
    );
  }

  async enableTotp(userId: string): Promise<void> {
    await this.pool.query(
      `UPDATE users SET totp_enabled = TRUE, totp_verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [userId],
    );
  }

  async replaceAdminBackupCodes(userId: string, codeHashes: string[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM admin_backup_codes WHERE user_id = $1`, [userId]);
      for (const codeHash of codeHashes) {
        await client.query(
          `INSERT INTO admin_backup_codes (id, user_id, code_hash) VALUES ($1, $2, $3)`,
          [crypto.randomUUID(), userId, codeHash],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async consumeAdminBackupCode(userId: string, codeHash: string): Promise<boolean> {
    const res = await this.pool.query<{ id: string }>(
      `UPDATE admin_backup_codes
       SET used_at = NOW()
       WHERE id = (
         SELECT id
         FROM admin_backup_codes
         WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL
         ORDER BY created_at ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       RETURNING id`,
      [userId, codeHash],
    );
    return (res.rowCount ?? 0) === 1;
  }

  async countRemainingBackupCodes(userId: string): Promise<number> {
    const res = await this.pool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM admin_backup_codes WHERE user_id = $1 AND used_at IS NULL`,
      [userId],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  async create2faRecoveryRequest(input: {
    targetUserId: string;
    requestedById: string;
    requestedByEmail: string;
    reason: string;
    expiresAt: Date;
  }): Promise<Admin2faRecoveryRequestRow | null> {
    const target = await this.pool.query<{ id: string; email: string }>(
      `SELECT id, email FROM users WHERE id = $1 AND role = 'admin' LIMIT 1`,
      [input.targetUserId],
    );
    if (!target.rows[0]) return null;

    const id = crypto.randomUUID();
    const res = await this.pool.query<{
      id: string;
      target_user_id: string;
      requested_by_id: string;
      requested_by_email: string;
      approved_by_id: string | null;
      approved_by_email: string | null;
      reason: string;
      status: 'pending' | 'approved' | 'rejected' | 'expired';
      expires_at: Date;
      created_at: Date;
      decided_at: Date | null;
    }>(
      `INSERT INTO admin_2fa_recovery_requests
         (id, target_user_id, requested_by_id, requested_by_email, reason, status, expires_at)
       VALUES ($1, $2, $3, $4, $5, 'pending', $6)
       RETURNING id, target_user_id, requested_by_id, requested_by_email, approved_by_id,
                 approved_by_email, reason, status, expires_at, created_at, decided_at`,
      [id, input.targetUserId, input.requestedById, input.requestedByEmail, input.reason, input.expiresAt.toISOString()],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      targetUserId: r.target_user_id,
      targetUserEmail: target.rows[0].email,
      requestedById: r.requested_by_id,
      requestedByEmail: r.requested_by_email,
      approvedById: r.approved_by_id,
      approvedByEmail: r.approved_by_email,
      reason: r.reason,
      status: r.status,
      expiresAt: new Date(r.expires_at).toISOString(),
      createdAt: new Date(r.created_at).toISOString(),
      decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : null,
    };
  }

  async list2faRecoveryRequests(limit = 50): Promise<Admin2faRecoveryRequestRow[]> {
    const res = await this.pool.query<{
      id: string;
      target_user_id: string;
      target_user_email: string;
      requested_by_id: string;
      requested_by_email: string;
      approved_by_id: string | null;
      approved_by_email: string | null;
      reason: string;
      status: 'pending' | 'approved' | 'rejected' | 'expired';
      expires_at: Date;
      created_at: Date;
      decided_at: Date | null;
    }>(
      `SELECT r.id, r.target_user_id, COALESCE(u.email, '') AS target_user_email,
              r.requested_by_id, r.requested_by_email, r.approved_by_id, r.approved_by_email,
              r.reason, r.status, r.expires_at, r.created_at, r.decided_at
       FROM admin_2fa_recovery_requests r
       LEFT JOIN users u ON u.id = r.target_user_id
       ORDER BY r.created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      targetUserId: r.target_user_id,
      targetUserEmail: r.target_user_email,
      requestedById: r.requested_by_id,
      requestedByEmail: r.requested_by_email,
      approvedById: r.approved_by_id,
      approvedByEmail: r.approved_by_email,
      reason: r.reason,
      status: r.status,
      expiresAt: new Date(r.expires_at).toISOString(),
      createdAt: new Date(r.created_at).toISOString(),
      decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : null,
    }));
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
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<{
        id: string;
        target_user_id: string;
        requested_by_id: string;
        requested_by_email: string;
        reason: string;
        status: 'pending' | 'approved' | 'rejected' | 'expired';
        expires_at: Date;
        created_at: Date;
      }>(
        `SELECT id, target_user_id, requested_by_id, requested_by_email, reason, status, expires_at, created_at
         FROM admin_2fa_recovery_requests
         WHERE id = $1 AND target_user_id = $2
         FOR UPDATE`,
        [input.requestId, input.targetUserId],
      );
      const row = existing.rows[0];
      if (!row) {
        await client.query('ROLLBACK');
        return { ok: false, code: 'not_found' };
      }
      if (input.approverId === row.requested_by_id || input.approverId === row.target_user_id) {
        await client.query('ROLLBACK');
        return { ok: false, code: 'dual_control_violation' };
      }
      if (row.status !== 'pending') {
        await client.query('ROLLBACK');
        return { ok: false, code: 'not_pending' };
      }
      if (input.now.getTime() >= new Date(row.expires_at).getTime()) {
        await client.query(
          `UPDATE admin_2fa_recovery_requests SET status = 'expired', decided_at = $2 WHERE id = $1`,
          [row.id, input.now.toISOString()],
        );
        await client.query('COMMIT');
        return { ok: false, code: 'expired' };
      }

      const upd = await client.query<{ decided_at: Date }>(
        `UPDATE admin_2fa_recovery_requests
         SET status = 'approved',
             approved_by_id = $2,
             approved_by_email = $3,
             decided_at = $4
         WHERE id = $1
         RETURNING decided_at`,
        [row.id, input.approverId, input.approverEmail, input.now.toISOString()],
      );

      await client.query(
        `UPDATE users
         SET totp_enabled = FALSE,
             totp_secret_encrypted = NULL,
             totp_verified_at = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [input.targetUserId],
      );
      await client.query(`DELETE FROM admin_backup_codes WHERE user_id = $1`, [input.targetUserId]);
      await client.query(
        `UPDATE admin_sessions SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_id = $1 AND revoked_at IS NULL`,
        [input.targetUserId],
      );

      await client.query('COMMIT');
      return {
        ok: true,
        request: {
          id: row.id,
          targetUserId: row.target_user_id,
          requestedById: row.requested_by_id,
          requestedByEmail: row.requested_by_email,
          approvedById: input.approverId,
          approvedByEmail: input.approverEmail,
          reason: row.reason,
          status: 'approved',
          expiresAt: new Date(row.expires_at).toISOString(),
          createdAt: new Date(row.created_at).toISOString(),
          decidedAt: new Date(upd.rows[0].decided_at).toISOString(),
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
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
    const res = await this.pool.query<{
      id: string;
      user_id: string;
      admin_email: string;
      admin_role: AdminRole;
      ip_truncated: string;
      totp_verified: boolean;
      last_activity_at: Date;
      idle_expires_at: Date;
      absolute_expires_at: Date;
      revoked_at: Date | null;
    }>(
      `INSERT INTO admin_sessions
         (id, user_id, admin_email, admin_role, ip_truncated, totp_verified, last_activity_at, idle_expires_at, absolute_expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, user_id, admin_email, admin_role, ip_truncated, totp_verified,
                 last_activity_at, idle_expires_at, absolute_expires_at, revoked_at`,
      [
        input.id,
        input.userId,
        input.adminEmail,
        input.adminRole,
        input.ipTruncated,
        input.totpVerified,
        input.now.toISOString(),
        input.idleExpiresAt.toISOString(),
        input.absoluteExpiresAt.toISOString(),
      ],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      userId: r.user_id,
      adminEmail: r.admin_email,
      adminRole: r.admin_role,
      ipTruncated: r.ip_truncated,
      totpVerified: Boolean(r.totp_verified),
      lastActivityAt: new Date(r.last_activity_at).toISOString(),
      idleExpiresAt: new Date(r.idle_expires_at).toISOString(),
      absoluteExpiresAt: new Date(r.absolute_expires_at).toISOString(),
      revokedAt: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
    };
  }

  async getAndTouchAdminSession(
    sessionId: string,
    now: Date,
    nextIdleExpiresAt: Date,
  ): Promise<AdminSessionRecord | null> {
    const res = await this.pool.query<{
      id: string;
      user_id: string;
      admin_email: string;
      admin_role: AdminRole;
      ip_truncated: string;
      totp_verified: boolean;
      last_activity_at: Date;
      idle_expires_at: Date;
      absolute_expires_at: Date;
      revoked_at: Date | null;
    }>(
      `SELECT id, user_id, admin_email, admin_role, ip_truncated, totp_verified,
              last_activity_at, idle_expires_at, absolute_expires_at, revoked_at
       FROM admin_sessions
       WHERE id = $1
       LIMIT 1`,
      [sessionId],
    );
    const r = res.rows[0];
    if (!r || r.revoked_at) return null;

    const nowMs = now.getTime();
    const idleMs = new Date(r.idle_expires_at).getTime();
    const absMs = new Date(r.absolute_expires_at).getTime();
    if (nowMs >= idleMs || nowMs >= absMs) {
      return null;
    }

    const clampedIdle = new Date(Math.min(nextIdleExpiresAt.getTime(), absMs));
    await this.pool.query(
      `UPDATE admin_sessions SET last_activity_at = $2, idle_expires_at = $3 WHERE id = $1`,
      [sessionId, now.toISOString(), clampedIdle.toISOString()],
    );

    return {
      id: r.id,
      userId: r.user_id,
      adminEmail: r.admin_email,
      adminRole: resolveAdminRole(r.admin_role) ?? 'super_admin',
      ipTruncated: r.ip_truncated,
      totpVerified: Boolean(r.totp_verified),
      lastActivityAt: now.toISOString(),
      idleExpiresAt: clampedIdle.toISOString(),
      absoluteExpiresAt: new Date(r.absolute_expires_at).toISOString(),
      revokedAt: null,
    };
  }

  async promoteAdminSessionTotp(sessionId: string, now: Date, nextIdleExpiresAt: Date): Promise<void> {
    await this.pool.query(
      `UPDATE admin_sessions
       SET totp_verified = TRUE,
           last_activity_at = $2,
           idle_expires_at = LEAST(absolute_expires_at, $3::timestamptz)
       WHERE id = $1 AND revoked_at IS NULL`,
      [sessionId, now.toISOString(), nextIdleExpiresAt.toISOString()],
    );
  }

  async revokeAdminSession(sessionId: string): Promise<void> {
    await this.pool.query(
      `UPDATE admin_sessions SET revoked_at = COALESCE(revoked_at, NOW()) WHERE id = $1`,
      [sessionId],
    );
  }

  async getStarterCreditsPolicy(): Promise<StarterCreditsPolicy | null> {
    const res = await this.pool.query<{
      value_json: {
        enabled?: unknown;
        starterCreditsMicros?: unknown;
        dailyGlobalCapMicros?: unknown;
      };
      updated_by: string;
      updated_at: Date;
    }>(
      `SELECT value_json, updated_by, updated_at
       FROM system_settings
       WHERE key = 'starter_credits_policy'
       LIMIT 1`,
    );
    const row = res.rows[0];
    if (!row || !row.value_json) return null;
    return {
      enabled: Boolean(row.value_json.enabled),
      starterCreditsMicros: Number(row.value_json.starterCreditsMicros ?? 0),
      dailyGlobalCapMicros: Number(row.value_json.dailyGlobalCapMicros ?? 0),
      updatedBy: row.updated_by,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async updateStarterCreditsPolicy(
    policy: { enabled: boolean; starterCreditsMicros: number; dailyGlobalCapMicros: number },
    updatedBy: string,
  ): Promise<StarterCreditsPolicy> {
    const res = await this.pool.query<{
      value_json: {
        enabled: boolean;
        starterCreditsMicros: number;
        dailyGlobalCapMicros: number;
      };
      updated_by: string;
      updated_at: Date;
    }>(
      `INSERT INTO system_settings (key, value_json, updated_by, updated_at)
       VALUES ('starter_credits_policy', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value_json = EXCLUDED.value_json,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING value_json, updated_by, updated_at`,
      [JSON.stringify(policy), updatedBy],
    );
    const row = res.rows[0];
    return {
      enabled: Boolean(row.value_json.enabled),
      starterCreditsMicros: Number(row.value_json.starterCreditsMicros),
      dailyGlobalCapMicros: Number(row.value_json.dailyGlobalCapMicros),
      updatedBy: row.updated_by,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async getInviteOnlyPolicy(): Promise<InviteOnlyPolicy | null> {
    const res = await this.pool.query<{
      value_json: {
        requireInviteCode?: unknown;
        tieStarterCreditsToInvite?: unknown;
      };
      updated_by: string;
      updated_at: Date;
    }>(
      `SELECT value_json, updated_by, updated_at
       FROM system_settings
       WHERE key = 'invite_only_policy'
       LIMIT 1`,
    );
    const row = res.rows[0];
    if (!row || !row.value_json) return null;
    return {
      requireInviteCode: Boolean(row.value_json.requireInviteCode),
      tieStarterCreditsToInvite: Boolean(row.value_json.tieStarterCreditsToInvite),
      updatedBy: row.updated_by,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async updateInviteOnlyPolicy(
    policy: { requireInviteCode: boolean; tieStarterCreditsToInvite: boolean },
    updatedBy: string,
  ): Promise<InviteOnlyPolicy> {
    const res = await this.pool.query<{
      value_json: {
        requireInviteCode: boolean;
        tieStarterCreditsToInvite: boolean;
      };
      updated_by: string;
      updated_at: Date;
    }>(
      `INSERT INTO system_settings (key, value_json, updated_by, updated_at)
       VALUES ('invite_only_policy', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value_json = EXCLUDED.value_json,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING value_json, updated_by, updated_at`,
      [JSON.stringify(policy), updatedBy],
    );
    const row = res.rows[0];
    return {
      requireInviteCode: Boolean(row.value_json.requireInviteCode),
      tieStarterCreditsToInvite: Boolean(row.value_json.tieStarterCreditsToInvite),
      updatedBy: row.updated_by,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async listInviteCodes(limit = 100): Promise<AdminInviteCodeRow[]> {
    const res = await this.pool.query<{
      id: string;
      code_prefix: string;
      note: string;
      max_uses: number | null;
      uses_count: number;
      starter_credits_micros: string | null;
      expires_at: Date | null;
      revoked_at: Date | null;
      created_by: string;
      created_at: Date;
    }>(
      `SELECT id, code_prefix, note, max_uses, uses_count, starter_credits_micros::text,
              expires_at, revoked_at, created_by, created_at
       FROM invite_codes
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    if (res.rows.length === 0) return [];
    const ids = res.rows.map((r) => r.id);
    const redRes = await this.pool.query<{
      invite_code_id: string;
      user_id: string;
      email: string;
      redeemed_at: Date;
    }>(
      `SELECT ir.invite_code_id, ir.user_id, COALESCE(u.email, '') AS email, ir.redeemed_at
       FROM invite_redemptions ir
       LEFT JOIN users u ON u.id = ir.user_id
       WHERE ir.invite_code_id = ANY($1::uuid[])
       ORDER BY ir.redeemed_at DESC`,
      [ids],
    );
    const byInvite = new Map<string, InviteRedemptionRow[]>();
    for (const r of redRes.rows) {
      const list = byInvite.get(r.invite_code_id) ?? [];
      list.push({
        userId: r.user_id,
        email: r.email,
        redeemedAt: new Date(r.redeemed_at).toISOString(),
      });
      byInvite.set(r.invite_code_id, list);
    }

    return res.rows.map((r) => ({
      id: r.id,
      codePrefix: r.code_prefix,
      note: r.note,
      maxUses: r.max_uses,
      usesCount: Number(r.uses_count ?? 0),
      starterCreditsMicros: r.starter_credits_micros != null ? Number(r.starter_credits_micros) : null,
      expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
      revokedAt: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
      createdBy: r.created_by,
      createdAt: new Date(r.created_at).toISOString(),
      redemptions: byInvite.get(r.id) ?? [],
    }));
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
    const id = crypto.randomUUID();
    const res = await this.pool.query<{
      id: string;
      code_prefix: string;
      note: string;
      max_uses: number | null;
      uses_count: number;
      starter_credits_micros: string | null;
      expires_at: Date | null;
      revoked_at: Date | null;
      created_by: string;
      created_at: Date;
    }>(
      `INSERT INTO invite_codes
         (id, code_hash, code_prefix, note, max_uses, starter_credits_micros, expires_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, code_prefix, note, max_uses, uses_count, starter_credits_micros::text,
                 expires_at, revoked_at, created_by, created_at`,
      [
        id,
        input.codeHash,
        input.codePrefix,
        input.note,
        input.maxUses,
        input.starterCreditsMicros,
        input.expiresAt ? input.expiresAt.toISOString() : null,
        input.createdBy,
      ],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      codePrefix: r.code_prefix,
      note: r.note,
      maxUses: r.max_uses,
      usesCount: Number(r.uses_count ?? 0),
      starterCreditsMicros: r.starter_credits_micros != null ? Number(r.starter_credits_micros) : null,
      expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
      revokedAt: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
      createdBy: r.created_by,
      createdAt: new Date(r.created_at).toISOString(),
      redemptions: [],
    };
  }

  async revokeInviteCode(inviteId: string): Promise<AdminInviteCodeRow | null> {
    const res = await this.pool.query<{
      id: string;
      code_prefix: string;
      note: string;
      max_uses: number | null;
      uses_count: number;
      starter_credits_micros: string | null;
      expires_at: Date | null;
      revoked_at: Date | null;
      created_by: string;
      created_at: Date;
    }>(
      `UPDATE invite_codes
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE id = $1
       RETURNING id, code_prefix, note, max_uses, uses_count, starter_credits_micros::text,
                 expires_at, revoked_at, created_by, created_at`,
      [inviteId],
    );
    const r = res.rows[0];
    if (!r) return null;
    const redRes = await this.pool.query<{
      user_id: string;
      email: string;
      redeemed_at: Date;
    }>(
      `SELECT ir.user_id, COALESCE(u.email, '') AS email, ir.redeemed_at
       FROM invite_redemptions ir
       LEFT JOIN users u ON u.id = ir.user_id
       WHERE ir.invite_code_id = $1
       ORDER BY ir.redeemed_at DESC`,
      [r.id],
    );
    return {
      id: r.id,
      codePrefix: r.code_prefix,
      note: r.note,
      maxUses: r.max_uses,
      usesCount: Number(r.uses_count ?? 0),
      starterCreditsMicros: r.starter_credits_micros != null ? Number(r.starter_credits_micros) : null,
      expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
      revokedAt: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
      createdBy: r.created_by,
      createdAt: new Date(r.created_at).toISOString(),
      redemptions: redRes.rows.map((x) => ({
        userId: x.user_id,
        email: x.email,
        redeemedAt: new Date(x.redeemed_at).toISOString(),
      })),
    };
  }

  async countActiveSuperAdmins(): Promise<number> {
    const res = await this.pool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM users
       WHERE role = 'admin'
         AND COALESCE(admin_role, 'super_admin') = 'super_admin'
         AND COALESCE(status, 'active') <> 'suspended'`,
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  async getOverview(): Promise<AdminOverviewStats> {
    const client = await this.pool.connect();
    try {
      const usersRes = await client.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users');
      const planRes = await client.query<{ plan: string; count: string }>(
        `SELECT COALESCE(p.plan_id, 'free') AS plan, COUNT(*)::text AS count
         FROM users u LEFT JOIN user_plans p ON p.user_id = u.id GROUP BY 1`,
      );
      const usageRes = await client.query<{ reqs: string; tokens: string; cost: string }>(
        `SELECT COUNT(*)::text AS reqs,
                COALESCE(SUM(input_tokens + output_tokens), 0)::text AS tokens,
                (COALESCE(SUM(cost_micros), 0) / 10000.0)::text AS cost
         FROM usage_events`,
      );
      const ledgerRes = await client.query<{ total: string }>(
        `SELECT (COALESCE(SUM(delta_micros) FILTER (WHERE delta_micros > 0), 0) / 10000.0)::text AS total
         FROM credit_ledger`,
      );
      const errRes = await client.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM error_reports');
      const tamperRes = await client.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM tamper_audit_logs');
      const relRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM client_releases WHERE status = 'active'`,
      );

      const planBreakdown: Record<string, number> = {};
      for (const r of planRes.rows) {
        planBreakdown[r.plan] = Number(r.count);
      }

      return {
        totalUsers: Number(usersRes.rows[0]?.count ?? 0),
        planBreakdown,
        totalRequests: Number(usageRes.rows[0]?.reqs ?? 0),
        totalTokens: Number(usageRes.rows[0]?.tokens ?? 0),
        totalCostCents: Number(usageRes.rows[0]?.cost ?? 0),
        totalCreditsIssuedCents: Number(ledgerRes.rows[0]?.total ?? 0),
        errorReportsCount: Number(errRes.rows[0]?.count ?? 0),
        tamperBlocksCount: Number(tamperRes.rows[0]?.count ?? 0),
        activeReleasesCount: Number(relRes.rows[0]?.count ?? 0),
      };
    } finally {
      client.release();
    }
  }

  async listUsers(limit = 50, searchOrFilter: string | AdminUsersFilter = ''): Promise<AdminUserRow[]> {
    const filter: AdminUsersFilter =
      typeof searchOrFilter === 'string'
        ? { q: searchOrFilter, limit }
        : { ...searchOrFilter, limit: searchOrFilter.limit ?? limit };
    const effectiveLimit = filter.limit ?? 50;
    const conditions: string[] = [];
    const params: unknown[] = [];

    const trimmedQ = (filter.q ?? '').trim();
    if (trimmedQ) {
      params.push(trimmedQ);
      conditions.push(`(u.email ILIKE '%' || $${params.length} || '%' OR COALESCE(u.name, '') ILIKE '%' || $${params.length} || '%')`);
    }
    if (filter.plan) {
      params.push(filter.plan);
      conditions.push(`COALESCE(p.plan_id, 'free') = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conditions.push(`COALESCE(u.status, 'active') = $${params.length}`);
    }
    const bounds = parseDateBounds(filter.from, filter.to);
    if (!bounds.valid) {
      throw new Error('Invalid date filter');
    }
    appendDateConditions(conditions, params, 'u.created_at', bounds);

    params.push(effectiveLimit);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      admin_role: AdminRole | null;
      status: 'active' | 'suspended';
      suspended_at: Date | null;
      suspended_reason: string | null;
      plan: string;
      credit_balance_cents: string;
      created_at: Date;
    }>(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role, u.admin_role,
              COALESCE(u.status, 'active') AS status, u.suspended_at, u.suspended_reason,
              COALESCE(p.plan_id, 'free') AS plan,
              (COALESCE((SELECT SUM(cl.delta_micros) FROM credit_ledger cl WHERE cl.user_id = u.id), 0) / 10000.0)::text AS credit_balance_cents,
              u.created_at
       FROM users u
       LEFT JOIN user_plans p ON p.user_id = u.id
       ${whereClause}
       ORDER BY u.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      adminRole: r.admin_role ?? (r.role === 'admin' ? 'super_admin' : null),
      status: r.status,
      suspendedAt: r.suspended_at ? new Date(r.suspended_at).toISOString() : null,
      suspendedReason: r.suspended_reason ?? null,
      plan: r.plan,
      creditBalanceCents: Number(r.credit_balance_cents ?? 0),
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null> {
    const res = await this.pool.query<{ id: string }>(
      `INSERT INTO user_plans (user_id, plan_id)
       SELECT id, $2 FROM users WHERE id = $1
       ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, updated_at = NOW()
       RETURNING user_id AS id`,
      [userId, plan],
    );
    if (!res.rows[0]) return null;
    return this.fetchUserRow(this.pool, userId);
  }

  async updateUserLimits(
    userId: string,
    limits: { monthlySpendCapMicros?: number | null; maxRequestCostMicros?: number | null },
  ): Promise<AdminUserLimitsResult | null> {
    const updateMonthly = limits.monthlySpendCapMicros !== undefined;
    const updateRequestCap = limits.maxRequestCostMicros !== undefined;
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      admin_role: AdminRole | null;
      status: 'active' | 'suspended';
      plan: string;
      monthly_spend_cap_micros: string | null;
      max_request_cost_micros: string | null;
      created_at: Date;
    }>(
      `WITH updated AS (
         INSERT INTO user_plans (user_id, plan_id, monthly_spend_cap_micros, max_request_cost_micros)
         SELECT id, 'free', $2, $3 FROM users WHERE id = $1
         ON CONFLICT (user_id) DO UPDATE SET
           monthly_spend_cap_micros = CASE WHEN $4::boolean THEN $2 ELSE user_plans.monthly_spend_cap_micros END,
           max_request_cost_micros = CASE WHEN $5::boolean THEN $3 ELSE user_plans.max_request_cost_micros END,
           updated_at = NOW()
         RETURNING user_id, plan_id, monthly_spend_cap_micros, max_request_cost_micros
       )
       SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role, u.admin_role, COALESCE(u.status, 'active') AS status,
              p.plan_id AS plan, p.monthly_spend_cap_micros, p.max_request_cost_micros, u.created_at
       FROM updated p JOIN users u ON u.id = p.user_id`,
      [
        userId,
        limits.monthlySpendCapMicros ?? null,
        limits.maxRequestCostMicros ?? null,
        updateMonthly,
        updateRequestCap,
      ],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      adminRole: row.admin_role ?? (row.role === 'admin' ? 'super_admin' : null),
      status: row.status,
      plan: row.plan,
      monthlySpendCapMicros: row.monthly_spend_cap_micros != null ? Number(row.monthly_spend_cap_micros) : null,
      maxRequestCostMicros: row.max_request_cost_micros != null ? Number(row.max_request_cost_micros) : null,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async updateUserAdminRole(userId: string, adminRole: AdminRole | null): Promise<AdminUserRow | null> {
    const res = await this.pool.query<{ id: string }>(
      adminRole
        ? `UPDATE users SET role = 'admin', admin_role = $2, updated_at = NOW() WHERE id = $1 RETURNING id`
        : `UPDATE users SET role = 'user', admin_role = NULL, updated_at = NOW() WHERE id = $1 RETURNING id`,
      adminRole ? [userId, adminRole] : [userId],
    );
    if (!res.rows[0]) return null;
    return this.fetchUserRow(this.pool, userId);
  }

  async suspendUser(
    userId: string,
    reason: string,
  ): Promise<{ user: AdminUserRow; revokedSessionsCount: number } | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const upd = await client.query<{ id: string }>(
        `UPDATE users
         SET status = 'suspended',
             suspended_at = NOW(),
             suspended_reason = $2,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [userId, reason],
      );
      if (!upd.rows[0]) {
        await client.query('ROLLBACK');
        return null;
      }
      const sessRes = await client.query(
        `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId],
      );
      const user = await this.fetchUserRow(client, userId);
      await client.query('COMMIT');
      if (!user) return null;
      return { user, revokedSessionsCount: sessRes.rowCount ?? 0 };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async reactivateUser(userId: string): Promise<AdminUserRow | null> {
    const upd = await this.pool.query<{ id: string }>(
      `UPDATE users
       SET status = 'active',
           suspended_at = NULL,
           suspended_reason = NULL,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [userId],
    );
    if (!upd.rows[0]) return null;
    return this.fetchUserRow(this.pool, userId);
  }

  async adjustUserCredits(
    userId: string,
    amountCents: number,
    reason: string,
  ): Promise<{ creditBalanceCents: number } | null> {
    const exists = await this.pool.query<{ id: string }>('SELECT id FROM users WHERE id = $1', [userId]);
    if (!exists.rows[0]) return null;

    const id = crypto.randomUUID();
    const idempotencyKey = `admin_adjust:${id}`;
    await this.pool.query(
      `INSERT INTO credit_ledger (id, user_id, delta_micros, reason, idempotency_key, reference_id)
       VALUES ($1, $2, $3, 'adjustment', $4, $5)`,
      [id, userId, amountCents * 10_000, idempotencyKey, reason],
    );
    const bal = await this.pool.query<{ balance: string }>(
      `SELECT (COALESCE(SUM(delta_micros), 0) / 10000.0)::text AS balance FROM credit_ledger WHERE user_id = $1`,
      [userId],
    );
    return { creditBalanceCents: Number(bal.rows[0]?.balance ?? 0) };
  }

  async listOrganizations(limit = 50): Promise<AdminOrgRow[]> {
    const res = await this.pool.query<{
      id: string;
      name: string;
      slug: string;
      plan_id: string;
      seat_limit: number;
      member_count: string;
      created_at: Date;
    }>(
      `SELECT o.id, o.name, o.slug, o.plan_id, o.seat_limit,
              COUNT(m.user_id)::text AS member_count, o.created_at
       FROM organizations o
       LEFT JOIN organization_members m ON m.org_id = o.id
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      planId: r.plan_id,
      seatLimit: Number(r.seat_limit),
      memberCount: Number(r.member_count ?? 0),
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listSessions(filter: { userId?: string; activeOnly?: boolean; limit?: number }): Promise<AdminSessionRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.userId) {
      params.push(filter.userId);
      conditions.push(`s.user_id = $${params.length}`);
    }
    if (filter.activeOnly) {
      conditions.push(`s.revoked_at IS NULL AND s.expires_at > NOW()`);
    }

    params.push(filter.limit ?? 50);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string;
      user_id: string;
      user_email: string;
      device_name: string;
      device_id: string;
      user_agent: string;
      ip_address: string;
      last_seen_at: Date;
      expires_at: Date;
      revoked_at: Date | null;
      created_at: Date;
    }>(
      `SELECT s.id, s.user_id, u.email AS user_email, s.device_name,
              COALESCE(s.device_id, '') AS device_id, s.user_agent, s.ip_address,
              s.last_seen_at, s.expires_at, s.revoked_at, s.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       ${whereClause}
       ORDER BY s.last_seen_at DESC, s.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userEmail: r.user_email,
      deviceName: r.device_name,
      deviceId: r.device_id,
      userAgent: r.user_agent,
      ipAddress: r.ip_address,
      lastSeenAt: new Date(r.last_seen_at).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
      revokedAt: r.revoked_at ? new Date(r.revoked_at).toISOString() : null,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async revokeSession(sessionId: string): Promise<{ id: string; userId: string } | null> {
    const res = await this.pool.query<{ id: string; user_id: string }>(
      `UPDATE sessions
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE id = $1
       RETURNING id, user_id`,
      [sessionId],
    );
    const row = res.rows[0];
    if (!row) return null;
    return { id: row.id, userId: row.user_id };
  }

  async listSignIns(filter: {
    q?: string;
    success?: boolean;
    method?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<SignInEventRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    const trimmedQ = (filter.q ?? '').trim();
    if (trimmedQ) {
      params.push(trimmedQ);
      conditions.push(`(s.email_attempted ILIKE '%' || $${params.length} || '%' OR COALESCE(u.email, '') ILIKE '%' || $${params.length} || '%')`);
    }
    if (filter.success !== undefined) {
      params.push(filter.success);
      conditions.push(`s.success = $${params.length}`);
    }
    if (filter.method) {
      params.push(filter.method);
      conditions.push(`s.method = $${params.length}`);
    }
    const bounds = parseDateBounds(filter.from, filter.to);
    if (!bounds.valid) throw new Error('Invalid date filter');
    appendDateConditions(conditions, params, 's.created_at', bounds);

    params.push(filter.limit ?? 50);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string;
      user_id: string | null;
      email_attempted: string;
      method: string;
      success: boolean;
      failure_reason: string | null;
      device_id: string;
      ip_truncated: string;
      user_agent_coarse: string;
      created_at: Date;
    }>(
      `SELECT s.id, s.user_id, s.email_attempted, s.method, s.success, s.failure_reason,
              s.device_id, s.ip_truncated, s.user_agent_coarse, s.created_at
       FROM sign_in_events s
       LEFT JOIN users u ON u.id = s.user_id
       ${whereClause}
       ORDER BY s.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      emailAttempted: r.email_attempted,
      method: r.method,
      success: r.success,
      failureReason: r.failure_reason,
      deviceId: r.device_id,
      ipTruncated: r.ip_truncated,
      userAgentCoarse: r.user_agent_coarse,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listDevices(filter: {
    os?: string;
    appVersion?: string;
    userId?: string;
    q?: string;
    limit?: number;
  }): Promise<DeviceRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.os) {
      params.push(filter.os);
      conditions.push(`d.os = $${params.length}`);
    }
    if (filter.appVersion) {
      params.push(filter.appVersion);
      conditions.push(`d.app_version = $${params.length}`);
    }
    if (filter.userId) {
      params.push(filter.userId);
      conditions.push(`d.user_id = $${params.length}`);
    }
    const trimmedQ = (filter.q ?? '').trim();
    if (trimmedQ) {
      params.push(trimmedQ);
      conditions.push(
        `(d.device_id ILIKE '%' || $${params.length} || '%' OR COALESCE(u.email, '') ILIKE '%' || $${params.length} || '%' OR d.os_version ILIKE '%' || $${params.length} || '%')`,
      );
    }

    params.push(filter.limit ?? 50);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string;
      device_id: string;
      user_id: string | null;
      user_email: string | null;
      os: string;
      os_version: string;
      arch: string;
      app_version: string;
      build_hash: string;
      asar_hash: string;
      first_seen_at: Date;
      last_seen_at: Date;
    }>(
      `SELECT d.id, d.device_id, d.user_id, u.email AS user_email, d.os, d.os_version,
              d.arch, d.app_version, d.build_hash, d.asar_hash, d.first_seen_at, d.last_seen_at
       FROM devices d
       LEFT JOIN users u ON u.id = d.user_id
       ${whereClause}
       ORDER BY d.last_seen_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      userId: r.user_id,
      userEmail: r.user_email,
      os: r.os,
      osVersion: r.os_version,
      arch: r.arch,
      appVersion: r.app_version,
      buildHash: r.build_hash,
      asarHash: r.asar_hash,
      firstSeenAt: new Date(r.first_seen_at).toISOString(),
      lastSeenAt: new Date(r.last_seen_at).toISOString(),
    }));
  }

  async listDownloads(filter: {
    platform?: string;
    version?: string;
    campaign?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<DownloadEventRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.platform) {
      params.push(filter.platform);
      conditions.push(`d.platform = $${params.length}`);
    }
    if (filter.version) {
      params.push(filter.version);
      conditions.push(`d.version = $${params.length}`);
    }
    if (filter.campaign) {
      params.push(filter.campaign);
      conditions.push(`d.campaign ILIKE '%' || $${params.length} || '%'`);
    }
    const bounds = parseDateBounds(filter.from, filter.to);
    if (!bounds.valid) throw new Error('Invalid date filter');
    appendDateConditions(conditions, params, 'd.created_at', bounds);

    params.push(filter.limit ?? 50);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string;
      release_id: string | null;
      download_token: string;
      version: string;
      platform: string;
      referrer: string;
      campaign: string;
      ip_truncated: string;
      user_agent_coarse: string;
      linked_user_id: string | null;
      linked_user_email: string | null;
      created_at: Date;
    }>(
      `SELECT d.id, d.release_id, d.download_token, d.version, d.platform, d.referrer,
              d.campaign, d.ip_truncated, d.user_agent_coarse, d.linked_user_id,
              u.email AS linked_user_email, d.created_at
       FROM download_events d
       LEFT JOIN users u ON u.id = d.linked_user_id
       ${whereClause}
       ORDER BY d.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      releaseId: r.release_id,
      downloadToken: r.download_token,
      version: r.version,
      platform: r.platform,
      referrer: r.referrer,
      campaign: r.campaign,
      ipTruncated: r.ip_truncated,
      userAgentCoarse: r.user_agent_coarse,
      linkedUserId: r.linked_user_id,
      linkedUserEmail: r.linked_user_email,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listInstalls(filter: {
    os?: string;
    appVersion?: string;
    linkedOnly?: boolean;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<InstallEventRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.os) {
      params.push(filter.os);
      conditions.push(`i.os = $${params.length}`);
    }
    if (filter.appVersion) {
      params.push(filter.appVersion);
      conditions.push(`i.app_version = $${params.length}`);
    }
    if (filter.linkedOnly) {
      conditions.push(`(i.user_id IS NOT NULL OR i.download_event_id IS NOT NULL)`);
    }
    const bounds = parseDateBounds(filter.from, filter.to);
    if (!bounds.valid) throw new Error('Invalid date filter');
    appendDateConditions(conditions, params, 'i.created_at', bounds);

    params.push(filter.limit ?? 50);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string;
      device_id: string;
      user_id: string | null;
      user_email: string | null;
      download_event_id: string | null;
      download_token: string;
      os: string;
      app_version: string;
      campaign: string;
      ip_truncated: string;
      created_at: Date;
    }>(
      `SELECT i.id, i.device_id, i.user_id, u.email AS user_email, i.download_event_id,
              i.download_token, i.os, i.app_version, i.campaign, i.ip_truncated, i.created_at
       FROM install_events i
       LEFT JOIN users u ON u.id = i.user_id
       ${whereClause}
       ORDER BY i.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      userId: r.user_id,
      userEmail: r.user_email,
      downloadEventId: r.download_event_id,
      downloadToken: r.download_token,
      os: r.os,
      appVersion: r.app_version,
      campaign: r.campaign,
      ipTruncated: r.ip_truncated,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listUsage(filter: {
    userId?: string;
    model?: string;
    provider?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<UsageEventRow[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.userId) {
      params.push(filter.userId);
      conditions.push(`ue.user_id = $${params.length}`);
    }
    if (filter.model) {
      params.push(filter.model);
      conditions.push(`ue.model ILIKE '%' || $${params.length} || '%'`);
    }
    if (filter.provider) {
      params.push(filter.provider);
      conditions.push(`ue.provider = $${params.length}`);
    }
    const bounds = parseDateBounds(filter.from, filter.to);
    if (!bounds.valid) throw new Error('Invalid date filter');
    appendDateConditions(conditions, params, 'ue.created_at', bounds);

    params.push(filter.limit ?? 50);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.pool.query<{
      id: string;
      user_id: string;
      user_email: string;
      plan_id: string;
      provider: string;
      model: string;
      input_tokens: number;
      output_tokens: number;
      cost_micros: string;
      estimated: boolean;
      aborted: boolean;
      created_at: Date;
    }>(
      `SELECT ue.id, ue.user_id, COALESCE(u.email, '') AS user_email, ue.plan_id,
              ue.provider, ue.model, ue.input_tokens, ue.output_tokens, ue.cost_micros::text,
              COALESCE(ue.estimated, FALSE) AS estimated, COALESCE(ue.aborted, FALSE) AS aborted,
              ue.created_at
       FROM usage_events ue
       LEFT JOIN users u ON u.id = ue.user_id
       ${whereClause}
       ORDER BY ue.created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => {
      const costMicros = Number(r.cost_micros ?? 0);
      return {
        id: r.id,
        userId: r.user_id,
        userEmail: r.user_email,
        planId: r.plan_id,
        provider: r.provider,
        model: r.model,
        inputTokens: Number(r.input_tokens ?? 0),
        outputTokens: Number(r.output_tokens ?? 0),
        costMicros,
        costCents: costMicros / 10_000,
        estimated: Boolean(r.estimated),
        aborted: Boolean(r.aborted),
        createdAt: new Date(r.created_at).toISOString(),
      };
    });
  }

  async getDailyMetrics(days = 30): Promise<DailyMetricRow[]> {
    const res = await this.pool.query<{
      date: string;
      signups: number;
      sign_ins_succeeded: number;
      sign_ins_failed: number;
      downloads: number;
      installs: number;
      ai_requests: number;
      tokens: string;
      cost_cents: number;
    }>(
      `WITH days AS (
         SELECT gs::date AS day
         FROM generate_series(
           (NOW() AT TIME ZONE 'UTC')::date - ($1::int - 1),
           (NOW() AT TIME ZONE 'UTC')::date,
           INTERVAL '1 day'
         ) AS gs
       ),
       signups AS (
         SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*)::int AS cnt
         FROM users
         WHERE created_at >= ((NOW() AT TIME ZONE 'UTC')::date - ($1::int - 1))::timestamp AT TIME ZONE 'UTC'
         GROUP BY 1
       ),
       signins AS (
         SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
                COUNT(*) FILTER (WHERE success = TRUE)::int AS ok_cnt,
                COUNT(*) FILTER (WHERE success = FALSE)::int AS fail_cnt
         FROM sign_in_events
         WHERE created_at >= ((NOW() AT TIME ZONE 'UTC')::date - ($1::int - 1))::timestamp AT TIME ZONE 'UTC'
         GROUP BY 1
       ),
       downloads AS (
         SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*)::int AS cnt
         FROM download_events
         WHERE created_at >= ((NOW() AT TIME ZONE 'UTC')::date - ($1::int - 1))::timestamp AT TIME ZONE 'UTC'
         GROUP BY 1
       ),
       installs AS (
         SELECT (created_at AT TIME ZONE 'UTC')::date AS day, COUNT(*)::int AS cnt
         FROM install_events
         WHERE created_at >= ((NOW() AT TIME ZONE 'UTC')::date - ($1::int - 1))::timestamp AT TIME ZONE 'UTC'
         GROUP BY 1
       ),
       usage AS (
         SELECT (created_at AT TIME ZONE 'UTC')::date AS day,
                COUNT(*)::int AS reqs,
                COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS tokens,
                (COALESCE(SUM(cost_micros), 0) / 10000.0)::float8 AS cost_cents
         FROM usage_events
         WHERE created_at >= ((NOW() AT TIME ZONE 'UTC')::date - ($1::int - 1))::timestamp AT TIME ZONE 'UTC'
         GROUP BY 1
       )
       SELECT TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
              COALESCE(su.cnt, 0) AS signups,
              COALESCE(si.ok_cnt, 0) AS sign_ins_succeeded,
              COALESCE(si.fail_cnt, 0) AS sign_ins_failed,
              COALESCE(dl.cnt, 0) AS downloads,
              COALESCE(inst.cnt, 0) AS installs,
              COALESCE(u.reqs, 0) AS ai_requests,
              COALESCE(u.tokens, 0)::text AS tokens,
              COALESCE(u.cost_cents, 0) AS cost_cents
       FROM days d
       LEFT JOIN signups su ON su.day = d.day
       LEFT JOIN signins si ON si.day = d.day
       LEFT JOIN downloads dl ON dl.day = d.day
       LEFT JOIN installs inst ON inst.day = d.day
       LEFT JOIN usage u ON u.day = d.day
       ORDER BY d.day DESC`,
      [days],
    );
    return res.rows.map((r) => ({
      date: r.date,
      signups: Number(r.signups ?? 0),
      signInsSucceeded: Number(r.sign_ins_succeeded ?? 0),
      signInsFailed: Number(r.sign_ins_failed ?? 0),
      downloads: Number(r.downloads ?? 0),
      installs: Number(r.installs ?? 0),
      aiRequests: Number(r.ai_requests ?? 0),
      tokens: Number(r.tokens ?? 0),
      costCents: Number(r.cost_cents ?? 0),
    }));
  }

  async recordAuditLog(entry: {
    adminEmail: string;
    adminRole?: AdminRole;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO admin_audit_logs (id, admin_email, admin_role, action, target_user_id, ip_address, metadata_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        crypto.randomUUID(),
        entry.adminEmail,
        entry.adminRole ?? 'super_admin',
        entry.action,
        entry.targetUserId ?? '',
        entry.ipAddress,
        JSON.stringify(entry.metadata ?? {}),
      ],
    );
  }

  async listAuditLogs(limit = 50): Promise<AdminAuditLogRow[]> {
    const res = await this.pool.query<{
      id: string;
      admin_email: string;
      admin_role: AdminRole;
      action: string;
      target_user_id: string;
      ip_address: string;
      metadata_json: Record<string, unknown>;
      created_at: Date;
    }>(
      `SELECT id, admin_email, admin_role, action, target_user_id, ip_address, metadata_json, created_at
       FROM admin_audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      adminEmail: r.admin_email,
      adminRole: resolveAdminRole(r.admin_role) ?? 'super_admin',
      action: r.action,
      targetUserId: r.target_user_id,
      ipAddress: r.ip_address,
      metadata: r.metadata_json ?? {},
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listErrorReports(limit = 50): Promise<ErrorReportRow[]> {
    const res = await this.pool.query<{
      id: string;
      user_id: string | null;
      app_version: string;
      platform: string;
      error_name: string;
      error_message: string;
      created_at: Date;
    }>(
      `SELECT id, user_id, app_version, platform, error_name, error_message, created_at
       FROM error_reports
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      appVersion: r.app_version,
      platform: r.platform,
      errorName: r.error_name,
      errorMessage: r.error_message,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listReleases(limit = 50): Promise<ClientReleaseRow[]> {
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `SELECT id, version, platform, build_hash, asar_hash,
              COALESCE(download_url, '') AS download_url,
              COALESCE(sha256, '') AS sha256,
              COALESCE(release_notes, '') AS release_notes,
              status, created_at
       FROM client_releases
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      version: r.version,
      platform: r.platform,
      buildHash: r.build_hash,
      asarHash: r.asar_hash,
      downloadUrl: r.download_url,
      sha256: r.sha256,
      releaseNotes: r.release_notes,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
    }));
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
    const id = crypto.randomUUID();
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `INSERT INTO client_releases (id, version, platform, build_hash, asar_hash, download_url, sha256, release_notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (version, platform, build_hash, asar_hash)
       DO UPDATE SET status = EXCLUDED.status,
                     download_url = COALESCE(NULLIF(EXCLUDED.download_url, ''), client_releases.download_url),
                     sha256 = COALESCE(NULLIF(EXCLUDED.sha256, ''), client_releases.sha256),
                     release_notes = COALESCE(NULLIF(EXCLUDED.release_notes, ''), client_releases.release_notes)
       RETURNING id, version, platform, build_hash, asar_hash, download_url, sha256, release_notes, status, created_at`,
      [
        id,
        input.version,
        input.platform,
        input.buildHash,
        input.asarHash,
        input.downloadUrl ?? '',
        input.sha256 ?? '',
        input.releaseNotes ?? '',
        input.status,
      ],
    );
    const row = res.rows[0];
    return {
      id: row.id,
      version: row.version,
      platform: row.platform,
      buildHash: row.build_hash,
      asarHash: row.asar_hash,
      downloadUrl: row.download_url,
      sha256: row.sha256,
      releaseNotes: row.release_notes,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async updateReleaseStatus(
    releaseId: string,
    status: 'active' | 'deprecated' | 'revoked',
  ): Promise<ClientReleaseRow | null> {
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `UPDATE client_releases SET status = $2 WHERE id = $1
       RETURNING id, version, platform, build_hash, asar_hash, download_url, sha256, release_notes, status, created_at`,
      [releaseId, status],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      version: row.version,
      platform: row.platform,
      buildHash: row.build_hash,
      asarHash: row.asar_hash,
      downloadUrl: row.download_url,
      sha256: row.sha256,
      releaseNotes: row.release_notes,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async listTamperLogs(limit = 50): Promise<TamperLogRow[]> {
    const res = await this.pool.query<{
      id: string;
      user_id: string;
      ip_address: string;
      device_id: string;
      client_version: string;
      build_hash: string;
      asar_hash: string;
      reason: string;
      path: string;
      created_at: Date;
    }>(
      `SELECT id, user_id, ip_address, device_id, client_version, build_hash, asar_hash, reason, path, created_at
       FROM tamper_audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      ipAddress: r.ip_address,
      deviceId: r.device_id,
      clientVersion: r.client_version,
      buildHash: r.build_hash,
      asarHash: r.asar_hash,
      reason: r.reason,
      path: r.path,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async getBillingOverview() {
    const client = await this.pool.connect();
    try {
      const [subsRes, invRes, totalsRes] = await Promise.all([
        client.query<{
          id: string;
          user_id: string;
          email: string | null;
          stripe_subscription_id: string;
          plan_id: string;
          status: string;
          current_period_end: Date | null;
          updated_at: Date;
        }>(
          `SELECT s.id, s.user_id, u.email, s.stripe_subscription_id, s.plan_id, s.status, s.current_period_end, s.updated_at
           FROM subscriptions s
           LEFT JOIN users u ON u.id = s.user_id
           ORDER BY s.updated_at DESC
           LIMIT 50`,
        ),
        client.query<{
          id: string;
          user_id: string;
          email: string | null;
          stripe_invoice_id: string;
          amount_paid_cents: number;
          currency: string;
          status: string;
          created_at: Date;
        }>(
          `SELECT i.id, i.user_id, u.email, i.stripe_invoice_id, i.amount_paid_cents, i.currency, i.status, i.created_at
           FROM billing_invoices i
           LEFT JOIN users u ON u.id = i.user_id
           ORDER BY i.created_at DESC
           LIMIT 50`,
        ),
        client.query<{ total_revenue_cents: string; active_subs: string }>(
          `SELECT
             COALESCE((SELECT SUM(amount_paid_cents) FROM billing_invoices WHERE status = 'paid'), 0)::text AS total_revenue_cents,
             COALESCE((SELECT COUNT(*) FROM subscriptions WHERE status = 'active'), 0)::text AS active_subs`,
        ),
      ]);

      let orders: Array<{
        id: string;
        userId: string;
        userEmail: string;
        razorpayOrderId: string;
        razorpayPaymentId: string;
        kind: string;
        amountCents: number;
        currency: string;
        creditsMicros: number;
        status: string;
        createdAt: string;
      }> = [];
      let paidOrdersCount = 0;

      try {
        const ordersRes = await client.query<{
          id: string;
          user_id: string;
          email: string | null;
          razorpay_order_id: string;
          razorpay_payment_id: string;
          kind: string;
          amount_cents: number;
          currency: string;
          credits_micros: string;
          status: string;
          created_at: Date;
        }>(
          `SELECT o.id, o.user_id, u.email, o.razorpay_order_id, o.razorpay_payment_id, o.kind, o.amount_cents, o.currency, o.credits_micros, o.status, o.created_at
           FROM razorpay_orders o
           LEFT JOIN users u ON u.id = o.user_id
           ORDER BY o.created_at DESC
           LIMIT 50`,
        );
        orders = ordersRes.rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          userEmail: r.email ?? r.user_id,
          razorpayOrderId: r.razorpay_order_id,
          razorpayPaymentId: r.razorpay_payment_id ?? '',
          kind: r.kind,
          amountCents: Number(r.amount_cents),
          currency: r.currency,
          creditsMicros: Number(r.credits_micros),
          status: r.status,
          createdAt: new Date(r.created_at).toISOString(),
        }));
        paidOrdersCount = orders.filter((o) => o.status === 'paid').length;
      } catch {
        // Migration 0018_razorpay_billing.sql not applied yet.
      }

      return {
        totalRevenueCents: Number(totalsRes.rows[0]?.total_revenue_cents ?? 0),
        activeSubscriptions: Number(totalsRes.rows[0]?.active_subs ?? 0),
        paidOrdersCount,
        subscriptions: subsRes.rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          userEmail: r.email ?? r.user_id,
          externalId: r.stripe_subscription_id,
          planId: r.plan_id,
          status: r.status,
          currentPeriodEnd: r.current_period_end ? new Date(r.current_period_end).toISOString() : null,
          updatedAt: new Date(r.updated_at).toISOString(),
        })),
        invoices: invRes.rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          userEmail: r.email ?? r.user_id,
          invoiceId: r.stripe_invoice_id,
          amountPaidCents: Number(r.amount_paid_cents),
          currency: r.currency,
          status: r.status,
          createdAt: new Date(r.created_at).toISOString(),
        })),
        orders,
      };
    } finally {
      client.release();
    }
  }
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

function ipv4ToUint32(ip: string): number | null {
  if (isIP(ip) !== 4) return null;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null;
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

interface CidrRange {
  networkInt: number;
  maskInt: number;
}

interface AllowlistMatcher {
  exact: Set<string>;
  cidrs: CidrRange[];
}

export function parseAllowedIps(raw: string): AllowlistMatcher {
  const exact = new Set<string>();
  const cidrs: CidrRange[] = [];

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const slashIdx = trimmed.indexOf('/');
    if (slashIdx !== -1) {
      const ipPart = normalizeIp(trimmed.slice(0, slashIdx));
      const prefixStr = trimmed.slice(slashIdx + 1).trim();
      if (/^\d{1,2}$/.test(prefixStr)) {
        const prefix = Number(prefixStr);
        const ipInt = ipv4ToUint32(ipPart);
        if (ipInt !== null && Number.isInteger(prefix) && prefix >= 0 && prefix <= 32) {
          const maskInt = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
          cidrs.push({ networkInt: (ipInt & maskInt) >>> 0, maskInt });
        }
      }
      continue;
    }

    exact.add(trimmed);
    exact.add(normalizeIp(trimmed));
  }

  return { exact, cidrs };
}

export function isIpAllowed(clientIp: string, matcher: AllowlistMatcher): boolean {
  const normalized = normalizeIp(clientIp);
  if (matcher.exact.has(clientIp) || matcher.exact.has(normalized)) {
    return true;
  }
  const ipInt = ipv4ToUint32(normalized);
  if (ipInt === null) return false;
  return matcher.cidrs.some(({ networkInt, maskInt }) => ((ipInt & maskInt) >>> 0) === networkInt);
}

/**
 * Verify that an incoming request arrived on an explicitly allowlisted `.vercel.app`
 * host protected by Vercel Authentication (never a custom domain or arbitrary host).
 */
export function isVercelSsoHostAllowed(
  hostHeader: string | string[] | undefined,
  allowedHostsRaw?: string,
): boolean {
  const raw = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  if (!raw || typeof raw !== 'string') return false;
  const host = raw.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  if (!host || !host.endsWith('.vercel.app')) return false;

  const entries = (allowedHostsRaw ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (entries.length === 0) return false;

  return entries.some((pattern) => {
    if (!pattern.endsWith('.vercel.app')) return false;
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+');
      return new RegExp(`^${escaped}$`).test(host);
    }
    return host === pattern;
  });
}

class AdminLockoutTracker {
  private readonly mem = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly redis: Redis | undefined,
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly nowFn: () => number,
  ) {}

  private redisKey(scope: string): string {
    return `cactusclaw:admin:lockout:${scope}`;
  }

  async isLocked(scopes: string[]): Promise<boolean> {
    for (const scope of scopes) {
      if (this.redis) {
        const raw = await this.redis.get(this.redisKey(scope));
        if (raw && Number(raw) >= this.maxAttempts) {
          return true;
        }
      } else {
        const entry = this.mem.get(scope);
        if (entry && entry.resetAt > this.nowFn() && entry.count >= this.maxAttempts) {
          return true;
        }
      }
    }
    return false;
  }

  async recordFailure(scopes: string[]): Promise<{ newlyLocked: boolean; count: number }> {
    let newlyLocked = false;
    let maxCount = 0;

    for (const scope of scopes) {
      if (this.redis) {
        const key = this.redisKey(scope);
        const count = await this.redis.incr(key);
        if (count === 1) {
          await this.redis.pexpire(key, this.windowMs);
        }
        maxCount = Math.max(maxCount, count);
        if (count === this.maxAttempts) newlyLocked = true;
      } else {
        const now = this.nowFn();
        const existing = this.mem.get(scope);
        const count = existing && existing.resetAt > now ? existing.count + 1 : 1;
        const resetAt = existing && existing.resetAt > now ? existing.resetAt : now + this.windowMs;
        this.mem.set(scope, { count, resetAt });
        maxCount = Math.max(maxCount, count);
        if (count === this.maxAttempts) newlyLocked = true;
      }
    }

    return { newlyLocked, count: maxCount };
  }

  async clear(scopes: string[]): Promise<void> {
    if (scopes.length === 0) return;
    if (this.redis) {
      await this.redis.del(...scopes.map((s) => this.redisKey(s)));
    } else {
      for (const scope of scopes) {
        this.mem.delete(scope);
      }
    }
  }
}

function timingSafeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function isMutationAllowedForRole(role: AdminRole, method: string, pathname: string): boolean {
  if (
    method === 'POST' &&
    (pathname === '/admin/auth/2fa/setup' ||
      pathname === '/admin/auth/2fa/enable' ||
      pathname === '/admin/auth/2fa/backup-codes/regenerate')
  ) {
    return true;
  }
  if (role === 'super_admin') return true;
  if (role === 'analyst') return false;
  if (method === 'POST' && /^\/admin\/users\/[^/]+\/(suspend|reactivate|credits)$/.test(pathname)) {
    return true;
  }
  if (method === 'DELETE' && /^\/admin\/sessions\/[^/]+$/.test(pathname)) {
    return true;
  }
  return false;
}

function isAllowedDuring2faSetup(method: string, pathname: string): boolean {
  if (method === 'GET' && pathname === '/admin/auth/me') return true;
  if (method === 'POST' && (
    pathname === '/admin/auth/logout' ||
    pathname === '/admin/auth/2fa/setup' ||
    pathname === '/admin/auth/2fa/enable'
  )) {
    return true;
  }
  return false;
}

function extractTargetIdFromPath(pathname: string): string {
  const match = pathname.match(/^\/admin\/(?:users|sessions|releases|invites)\/([^/]+)/);
  return match?.[1] ?? '';
}

interface AdminRequestContext {
  adminId?: string;
  adminSessionId?: string;
  adminEmail?: string;
  adminRole?: AdminRole;
  auditAdminRole?: AdminRole;
  totpVerified?: boolean;
  totpEnabled?: boolean;
  requires2faSetup?: boolean;
}

function getAdminCtx(req: FastifyRequest): {
  adminId: string;
  adminSessionId: string;
  adminEmail: string;
  adminRole: AdminRole;
  auditAdminRole: AdminRole;
  totpVerified: boolean;
  totpEnabled: boolean;
  requires2faSetup: boolean;
} {
  const ctx = req as unknown as AdminRequestContext;
  const adminRole = ctx.adminRole ?? 'super_admin';
  return {
    adminId: ctx.adminId ?? '',
    adminSessionId: ctx.adminSessionId ?? '',
    adminEmail: ctx.adminEmail ?? 'admin@internal',
    adminRole,
    auditAdminRole: ctx.auditAdminRole ?? adminRole,
    totpVerified: ctx.totpVerified ?? true,
    totpEnabled: ctx.totpEnabled ?? false,
    requires2faSetup: ctx.requires2faSetup ?? false,
  };
}

const ADMIN_COOKIE_NAME = 'cactus_admin_session';

const optStr = (max = 120) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().max(max).optional());

const optBoolStr = z.preprocess(
  (v) => (v === '' || v === undefined ? undefined : v === true || v === 'true' ? true : v === false || v === 'false' ? false : v),
  z.boolean().optional(),
);

const usersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  q: optStr(120),
  plan: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['free', 'pro', 'team']).optional()),
  status: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['active', 'suspended']).optional()),
  from: optStr(64),
  to: optStr(64),
});

const sessionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  userId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
  activeOnly: optBoolStr,
});

const signInsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  q: optStr(120),
  email: optStr(120),
  success: optBoolStr,
  method: optStr(64),
  from: optStr(64),
  to: optStr(64),
});

const devicesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  os: optStr(64),
  appVersion: optStr(64),
  userId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
  q: optStr(120),
});

const downloadsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  platform: optStr(64),
  version: optStr(64),
  campaign: optStr(120),
  from: optStr(64),
  to: optStr(64),
});

const installsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  os: optStr(64),
  appVersion: optStr(64),
  linkedOnly: optBoolStr,
  from: optStr(64),
  to: optStr(64),
});

const usageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  userId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
  model: optStr(120),
  provider: optStr(64),
  from: optStr(64),
  to: optStr(64),
});

const dailyMetricsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

const limitQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

const recoveryApproveParamsSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
});

const updatePlanBodySchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
});

const suspendBodySchema = z.object({
  reason: z.string().trim().min(1).max(500).default('Suspended by administrator'),
});

const updateAdminRoleBodySchema = z.object({
  adminRole: z.enum(['super_admin', 'support', 'analyst']).nullable(),
});

const starterCreditsBodySchema = z.object({
  enabled: z.boolean(),
  starterCreditsMicros: z.number().int().min(0).max(100_000_000),
  dailyGlobalCapMicros: z.number().int().min(0).max(10_000_000_000),
});

const invitePolicyBodySchema = z.object({
  requireInviteCode: z.boolean(),
  tieStarterCreditsToInvite: z.boolean(),
});

const createInviteBodySchema = z.object({
  code: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().min(6).max(64).optional()),
  note: z.string().trim().max(200).default(''),
  maxUses: z.number().int().min(1).max(100_000).nullable().optional(),
  starterCreditsMicros: z.number().int().min(0).max(100_000_000).nullable().optional(),
  expiresAt: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), z.string().trim().nullable().optional()),
});

const recoveryRequestBodySchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

const adjustCreditsBodySchema = z.object({
  amountCents: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0),
  reason: z.string().trim().min(3).max(200),
});

const updateLimitsBodySchema = z
  .object({
    monthlySpendCapMicros: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
    maxRequestCostMicros: z.number().int().min(0).max(1_000_000_000_000).nullable().optional(),
  })
  .refine((v) => v.monthlySpendCapMicros !== undefined || v.maxRequestCostMicros !== undefined, {
    message: 'At least one limit field must be specified',
  });

const adminLoginBodySchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
  totpCode: z.string().trim().max(16).optional(),
  backupCode: z.string().trim().max(32).optional(),
});

const enableTotpBodySchema = z.object({
  totpCode: z.string().trim().min(6).max(16),
});

const hex64Optional = z.string().trim().toLowerCase().regex(/^[a-f0-9]{64}$/).or(z.literal('')).optional().default('');

const publishReleaseBodySchema = z.object({
  version: z.string().trim().min(1).max(64),
  platform: z.enum(['win32', 'darwin', 'linux', 'all']).default('all'),
  buildHash: hex64Optional,
  asarHash: hex64Optional,
  downloadUrl: z.string().trim().url().or(z.literal('')).optional(),
  sha256: hex64Optional,
  releaseNotes: z.string().trim().max(2000).optional(),
  status: z.enum(['active', 'deprecated', 'revoked']).default('active'),
});

const updateReleaseStatusBodySchema = z.object({
  status: z.enum(['active', 'deprecated', 'revoked']),
});

export interface AdminRouteDeps {
  store: AdminStore;
  redis?: Redis;
  adminApiSecret: string | undefined;
  sessionSecret?: string;
  totpEncryptionKey?: string;
  totpEncryptionKeyPrevious?: string;
  allowedIps: string;
  accessMode?: 'ip_allowlist' | 'vercel_sso';
  ssoAllowedHosts?: string;
  isVercelRuntime?: boolean;
  serveStaticAdminUi?: boolean;
  isProduction?: boolean;
  require2fa?: boolean;
  idleTimeoutMinutes?: number;
  sessionMaxHours?: number;
  lockoutMaxAttempts?: number;
  lockoutMinutes?: number;
  starterCreditsDefaults?: {
    enabled: boolean;
    starterCreditsMicros: number;
    dailyGlobalCapMicros: number;
  };
  inviteDefaults?: {
    requireInviteCode: boolean;
    tieStarterCreditsToInvite: boolean;
  };
  now?: () => number;
  adminUiDistDir?: string;
  pilotReports?: PilotReportStore;
  leadStore?: LeadStore;
}

export async function assertProductionSuperAdminQuorum(
  store: Pick<AdminStore, 'countActiveSuperAdmins'>,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): Promise<void> {
  if (nodeEnv !== 'production') return;
  const count = (await store.countActiveSuperAdmins?.()) ?? 0;
  if (count < 1) {
    throw new Error(
      `[AdminQuorum] Refusing to start in production: found ${count} active non-suspended super_admin account(s) in cactusclaw.users. ` +
      `At least 1 super_admin account is required.`,
    );
  }
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps,
): Promise<void> {
  const allowedIpMatcher = parseAllowedIps(deps.allowedIps);
  const nowFn = deps.now ?? Date.now;
  const idleTimeoutMs = (deps.idleTimeoutMinutes ?? 30) * 60 * 1000;
  const sessionMaxMs = (deps.sessionMaxHours ?? 8) * 60 * 60 * 1000;
  const lockoutMaxAttempts = deps.lockoutMaxAttempts ?? 5;
  const lockoutWindowMs = (deps.lockoutMinutes ?? 15) * 60 * 1000;
  const lockout = new AdminLockoutTracker(deps.redis, lockoutMaxAttempts, lockoutWindowMs, nowFn);

  const totpKeyRing: TotpKeyRing | null =
    deps.isProduction || deps.totpEncryptionKey || deps.sessionSecret
      ? buildTotpKeyRing({
          encryptionKey: deps.totpEncryptionKey,
          previousEncryptionKey: deps.totpEncryptionKeyPrevious,
          sessionSecret: deps.sessionSecret,
          requireDedicatedKey: deps.isProduction,
        })
      : null;

  // Fallback in-memory stores for minimal unit-test mocks
  const fallbackSessions = new Map<string, AdminSessionRecord>();
  let fallbackStarterPolicy: StarterCreditsPolicy | null = null;
  let fallbackInvitePolicy: InviteOnlyPolicy | null = null;
  const starterDefaults = deps.starterCreditsDefaults ?? {
    enabled: true,
    starterCreditsMicros: 500_000,
    dailyGlobalCapMicros: 25_000_000,
  };
  const inviteDefaults = deps.inviteDefaults ?? {
    requireInviteCode: false,
    tieStarterCreditsToInvite: false,
  };

  async function createSession(input: {
    id: string;
    userId: string;
    adminEmail: string;
    adminRole: AdminRole;
    ipTruncated: string;
    totpVerified: boolean;
  }): Promise<AdminSessionRecord> {
    const nowMs = nowFn();
    const now = new Date(nowMs);
    const idleExpiresAt = new Date(nowMs + idleTimeoutMs);
    const absoluteExpiresAt = new Date(nowMs + sessionMaxMs);
    if (deps.store.createAdminSession) {
      return deps.store.createAdminSession({
        ...input,
        now,
        idleExpiresAt,
        absoluteExpiresAt,
      });
    }
    const rec: AdminSessionRecord = {
      ...input,
      lastActivityAt: now.toISOString(),
      idleExpiresAt: idleExpiresAt.toISOString(),
      absoluteExpiresAt: absoluteExpiresAt.toISOString(),
      revokedAt: null,
    };
    fallbackSessions.set(rec.id, rec);
    return rec;
  }

  async function validateAndTouchSession(sessionId: string): Promise<AdminSessionRecord | null> {
    const nowMs = nowFn();
    const now = new Date(nowMs);
    const nextIdle = new Date(nowMs + idleTimeoutMs);
    if (deps.store.getAndTouchAdminSession) {
      return deps.store.getAndTouchAdminSession(sessionId, now, nextIdle);
    }
    const rec = fallbackSessions.get(sessionId);
    if (!rec || rec.revokedAt) return null;
    const idleMs = Date.parse(rec.idleExpiresAt);
    const absMs = Date.parse(rec.absoluteExpiresAt);
    if (nowMs >= idleMs || nowMs >= absMs) return null;
    rec.lastActivityAt = now.toISOString();
    rec.idleExpiresAt = new Date(Math.min(nextIdle.getTime(), absMs)).toISOString();
    return rec;
  }

  async function promoteSessionTotp(sessionId: string): Promise<void> {
    const nowMs = nowFn();
    const now = new Date(nowMs);
    const nextIdle = new Date(nowMs + idleTimeoutMs);
    if (deps.store.promoteAdminSessionTotp) {
      await deps.store.promoteAdminSessionTotp(sessionId, now, nextIdle);
      return;
    }
    const rec = fallbackSessions.get(sessionId);
    if (rec && !rec.revokedAt) {
      rec.totpVerified = true;
      rec.lastActivityAt = now.toISOString();
      rec.idleExpiresAt = new Date(Math.min(nextIdle.getTime(), Date.parse(rec.absoluteExpiresAt))).toISOString();
    }
  }

  async function revokeSessionRecord(sessionId: string): Promise<void> {
    if (deps.store.revokeAdminSession) {
      await deps.store.revokeAdminSession(sessionId);
      return;
    }
    const rec = fallbackSessions.get(sessionId);
    if (rec) {
      rec.revokedAt = new Date(nowFn()).toISOString();
    }
  }

  async function audit(
    req: FastifyRequest,
    action: string,
    opts?: { targetUserId?: string; metadata?: Record<string, unknown> },
  ): Promise<void> {
    const { adminEmail, auditAdminRole } = getAdminCtx(req);
    await deps.store.recordAuditLog({
      adminEmail,
      adminRole: auditAdminRole,
      action,
      targetUserId: opts?.targetUserId,
      ipAddress: truncateIp(req.ip),
      metadata: opts?.metadata,
    });
  }

  async function enforceRbac(
    req: FastifyRequest,
    reply: FastifyReply,
  ): Promise<boolean> {
    const { adminRole } = getAdminCtx(req);
    if (req.method === 'GET' || req.method === 'HEAD') return true;
    const pathname = req.url.split('?')[0];
    if (isMutationAllowedForRole(adminRole, req.method, pathname)) return true;

    await audit(req, 'admin.rbac.denied', {
      targetUserId: extractTargetIdFromPath(pathname),
      metadata: { method: req.method, path: pathname, adminRole },
    });
    void reply.status(403).send({
      error: `Forbidden: ${adminRole} role is not permitted to perform ${req.method} ${pathname}`,
    });
    return false;
  }

  app.addHook('onRequest', async (req, reply) => {
    applySecurityHeaders(reply);
    if (!req.url.startsWith('/admin')) return;

    const clientIp = req.ip;
    if (deps.accessMode === 'vercel_sso') {
      const inVercel = deps.isVercelRuntime ?? process.env.VERCEL === '1';
      const ssoHost = req.headers['x-forwarded-host'] ?? req.headers.host;
      if (!inVercel || !isVercelSsoHostAllowed(ssoHost, deps.ssoAllowedHosts)) {
        return reply.status(403).send({ error: 'Forbidden: Vercel SSO protected host required' });
      }
    } else if (!isIpAllowed(clientIp, allowedIpMatcher)) {
      return reply.status(403).send({ error: 'Forbidden: IP address not allow-listed' });
    }

    const pathname = req.url.split('?')[0];

    // Public-within-IP-allowlist static admin UI & login/logout endpoints
    if (
      req.method === 'GET' &&
      (pathname === '/admin' ||
        pathname === '/admin/' ||
        pathname === '/admin/auth/google/config' ||
        pathname.startsWith('/admin/assets/') ||
        pathname === '/admin/favicon.ico')
    ) {
      return;
    }
    if (
      req.method === 'POST' &&
      (pathname === '/admin/auth/login' || pathname === '/admin/auth/google' || pathname === '/admin/auth/logout')
    ) {
      return;
    }

    // 1. Machine/CI auth via x-admin-secret (treated as super_admin, never downgrading; optional x-admin-role header overrides audit label)
    const secretHeader = req.headers['x-admin-secret'];
    const providedSecret = typeof secretHeader === 'string' ? secretHeader : '';
    const rawIp = normalizeIp(clientIp);
    if (providedSecret) {
      const secretScope = [`secret:${rawIp}`];
      if (await lockout.isLocked(secretScope)) {
        return reply.status(429).send({ error: 'Too many invalid admin secret attempts. Try again later.' });
      }
      if (deps.adminApiSecret && timingSafeSecretEqual(providedSecret, deps.adminApiSecret)) {
        await lockout.clear(secretScope);
        const ctx = req as unknown as AdminRequestContext;
        ctx.adminEmail =
          typeof req.headers['x-admin-email'] === 'string' && req.headers['x-admin-email'].trim()
            ? req.headers['x-admin-email'].trim()
            : 'admin@internal';
        ctx.adminRole = 'super_admin';
        ctx.auditAdminRole = resolveAdminRole(req.headers['x-admin-role']) ?? 'super_admin';
        ctx.totpVerified = true;
        ctx.totpEnabled = true;
        ctx.requires2faSetup = false;
        return;
      }
      const failRes = await lockout.recordFailure(secretScope);
      if (failRes.newlyLocked) {
        await deps.store.recordAuditLog({
          adminEmail: 'secret-auth@internal',
          adminRole: 'super_admin',
          action: 'admin.auth.locked_out',
          ipAddress: truncateIp(req.ip),
          metadata: { reason: 'invalid_admin_secret', attempts: failRes.count },
        });
      }
      return reply.status(401).send({ error: 'Unauthorized: invalid admin secret' });
    }

    // 2. Browser UI auth via HttpOnly signed session cookie + server-side session + CSRF header on mutations
    if (deps.sessionSecret) {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[ADMIN_COOKIE_NAME];
      if (token) {
        const claims = await verifyAccessToken(token, deps.sessionSecret);
        if (claims && claims.role === 'admin') {
          let resolvedRole: AdminRole = 'super_admin';
          let totpEnabled = false;
          if (deps.store.findAdminByEmail) {
            const current = await deps.store.findAdminByEmail(claims.email);
            if (!current || current.id !== claims.sub || current.role !== 'admin' || current.status === 'suspended') {
              return reply.status(401).send({ error: 'Unauthorized: admin authentication required' });
            }
            resolvedRole = current.adminRole ?? 'super_admin';
            totpEnabled = Boolean(current.totpEnabled);
          }

          const session = await validateAndTouchSession(claims.sid);
          if (!session || session.userId !== claims.sub) {
            return reply.status(401).send({ error: 'Session expired or revoked' });
          }

          const requires2faSetup = !session.totpVerified;
          const ctx = req as unknown as AdminRequestContext;
          ctx.adminId = claims.sub;
          ctx.adminSessionId = claims.sid;
          ctx.adminEmail = claims.email;
          ctx.adminRole = resolvedRole;
          ctx.auditAdminRole = resolvedRole;
          ctx.totpVerified = session.totpVerified;
          ctx.totpEnabled = totpEnabled;
          ctx.requires2faSetup = requires2faSetup;

          if (req.method !== 'GET' && req.method !== 'HEAD') {
            if (req.headers['x-cactus-csrf'] !== '1') {
              await audit(req, 'admin.auth.csrf_denied', {
                targetUserId: extractTargetIdFromPath(pathname),
                metadata: { method: req.method, path: pathname },
              });
              return reply.status(403).send({ error: 'CSRF check failed' });
            }
          }

          if (requires2faSetup && !isAllowedDuring2faSetup(req.method, pathname)) {
            await audit(req, 'admin.auth.2fa_setup_required', {
              metadata: { method: req.method, path: pathname },
            });
            return reply.status(403).send({
              error: '2FA enrollment required before accessing admin operations',
              code: 'admin_2fa_setup_required',
            });
          }

          if (!(await enforceRbac(req, reply))) return;
          return;
        }
      }
    }

    return reply.status(401).send({ error: 'Unauthorized: admin authentication required' });
  });

  app.post('/admin/auth/login', async (req, reply) => {
    const rawIp = normalizeIp(req.ip);
    const truncIp = truncateIp(req.ip);

    const body = adminLoginBodySchema.safeParse(req.body);
    if (!body.success || !deps.store.findAdminByEmail || !deps.sessionSecret) {
      return reply.status(400).send({ error: 'Invalid credentials payload' });
    }

    const emailKey = body.data.email.toLowerCase();
    const scopes = [`ip:${rawIp}`, `email:${emailKey}`];

    if (await lockout.isLocked(scopes)) {
      return reply.status(429).send({ error: 'Too many failed login attempts. Try again later.' });
    }

    const admin = await deps.store.findAdminByEmail(body.data.email);
    const passwordValid =
      admin && admin.status !== 'suspended'
        ? await verifyPassword(admin.passwordHash, body.data.password)
        : false;

    if (!admin || !passwordValid) {
      const failRes = await lockout.recordFailure(scopes);
      if (failRes.newlyLocked) {
        await deps.store.recordAuditLog({
          adminEmail: body.data.email,
          adminRole: admin?.adminRole ?? 'analyst',
          action: 'admin.auth.locked_out',
          ipAddress: truncIp,
          metadata: { reason: 'password_failures', attempts: failRes.count },
        });
      }
      await deps.store.recordAuditLog({
        adminEmail: body.data.email,
        adminRole: admin?.adminRole ?? 'analyst',
        action: 'admin.auth.login_failed',
        ipAddress: truncIp,
      });
      return reply.status(401).send({ error: 'Invalid email or password' });
    }

    const adminRole: AdminRole = admin.adminRole ?? 'super_admin';
    let usedBackupCode = false;

    if (admin.totpEnabled) {
      const providedBackup = (body.data.backupCode ?? '').trim();
      const providedCode = (body.data.totpCode ?? '').trim();

      if (providedBackup) {
        let consumed = false;
        if (deps.store.consumeAdminBackupCode) {
          try {
            const hash = hashBackupCode(providedBackup);
            consumed = await deps.store.consumeAdminBackupCode(admin.id, hash);
          } catch {
            consumed = false;
          }
        }
        if (!consumed) {
          const failRes = await lockout.recordFailure(scopes);
          if (failRes.newlyLocked) {
            await deps.store.recordAuditLog({
              adminEmail: admin.email,
              adminRole,
              action: 'admin.auth.locked_out',
              ipAddress: truncIp,
              metadata: { reason: 'invalid_backup_code', attempts: failRes.count },
            });
          }
          await deps.store.recordAuditLog({
            adminEmail: admin.email,
            adminRole,
            action: 'admin.auth.totp_failed',
            ipAddress: truncIp,
            metadata: { reason: 'invalid_backup_code' },
          });
          return reply.status(401).send({
            error: 'Invalid or already used backup code',
            code: 'invalid_backup_code',
          });
        }
        usedBackupCode = true;
      } else {
        let totpValid = false;
        let rotatedCiphertext: string | null = null;
        if (providedCode && admin.totpSecretEncrypted && totpKeyRing) {
          try {
            const rot = rotateTotpSecretEncryption(admin.totpSecretEncrypted, totpKeyRing);
            totpValid = verifyTotpCode(rot.secret, providedCode, { timestampMs: nowFn() });
            if (totpValid && rot.rotated) {
              rotatedCiphertext = rot.encryptedSecret;
            }
          } catch {
            totpValid = false;
          }
        }

        if (!totpValid) {
          const failRes = await lockout.recordFailure(scopes);
          const failureCode = providedCode ? 'invalid_totp' : 'totp_required';
          if (failRes.newlyLocked) {
            await deps.store.recordAuditLog({
              adminEmail: admin.email,
              adminRole,
              action: 'admin.auth.locked_out',
              ipAddress: truncIp,
              metadata: { reason: failureCode, attempts: failRes.count },
            });
          }
          await deps.store.recordAuditLog({
            adminEmail: admin.email,
            adminRole,
            action: 'admin.auth.totp_failed',
            ipAddress: truncIp,
            metadata: { reason: failureCode },
          });
          return reply.status(401).send({
            error: failureCode === 'totp_required' ? 'TOTP verification code required' : 'Invalid TOTP verification code',
            code: failureCode,
          });
        }

        if (rotatedCiphertext && deps.store.savePendingTotpSecret) {
          await deps.store.savePendingTotpSecret(admin.id, rotatedCiphertext);
          await deps.store.recordAuditLog({
            adminEmail: admin.email,
            adminRole,
            action: 'admin.auth.totp_key_rotated',
            ipAddress: truncIp,
          });
        }
      }
    }

    await lockout.clear(scopes);

    const totpRequired = adminRole === 'super_admin' || Boolean(deps.require2fa) || Boolean(deps.isProduction);
    const requires2faSetup = totpRequired && !admin.totpEnabled;
    const totpVerified = !requires2faSetup;

    const sid = crypto.randomUUID();
    await createSession({
      id: sid,
      userId: admin.id,
      adminEmail: admin.email,
      adminRole,
      ipTruncated: truncIp,
      totpVerified,
    });

    const maxSeconds = Math.floor(sessionMaxMs / 1000);
    const sessionJwt = await signAccessToken(
      { sub: admin.id, sid, email: admin.email, role: 'admin' },
      deps.sessionSecret,
      maxSeconds,
    );

    const cookieParts = [
      `${ADMIN_COOKIE_NAME}=${encodeURIComponent(sessionJwt)}`,
      'HttpOnly',
      'Path=/admin',
      'SameSite=Strict',
      `Max-Age=${maxSeconds}`,
    ];
    if (deps.isProduction) cookieParts.push('Secure');

    if (usedBackupCode) {
      await deps.store.recordAuditLog({
        adminEmail: admin.email,
        adminRole,
        action: 'admin.auth.backup_code_used',
        ipAddress: truncIp,
      });
    }

    await deps.store.recordAuditLog({
      adminEmail: admin.email,
      adminRole,
      action: 'admin.auth.login',
      ipAddress: truncIp,
      metadata: { totpVerified, requires2faSetup, usedBackupCode },
    });

    reply.header('Set-Cookie', cookieParts.join('; '));
    return reply.send({
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        adminRole,
        totpEnabled: Boolean(admin.totpEnabled),
      },
      requires2faSetup,
    });
  });

  app.get('/admin/auth/google/config', async (_req, reply) => {
    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
    return reply.send({ enabled: Boolean(clientId), clientId: clientId || null });
  });

  app.post('/admin/auth/google', async (req, reply) => {
    const rawIp = normalizeIp(req.ip);
    const truncIp = truncateIp(req.ip);
    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
    if (!clientId || !deps.store.findAdminByEmail || !deps.sessionSecret) {
      return reply.status(501).send({ error: 'Google admin sign-in is not configured.' });
    }

    const body = z
      .object({
        idToken: z.string().min(20),
        totpCode: z.string().trim().min(6).max(16).optional(),
        backupCode: z.string().trim().min(6).max(16).optional(),
      })
      .safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid Google sign-in payload' });
    }

    let email = '';
    try {
      const gResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.data.idToken)}`);
      if (!gResp.ok) throw new Error('Invalid Google token');
      const gData = (await gResp.json()) as { email?: string; email_verified?: string; aud?: string };
      if (!gData.email || gData.email_verified !== 'true' || gData.aud !== clientId) {
        throw new Error('Google token verification failed');
      }
      email = gData.email.trim().toLowerCase();
    } catch {
      return reply.status(401).send({ error: 'Google authentication failed. Please try again.' });
    }

    const scopes = [`ip:${rawIp}`, `email:${email}`];
    if (await lockout.isLocked(scopes)) {
      return reply.status(429).send({ error: 'Too many failed login attempts. Try again later.' });
    }

    const admin = await deps.store.findAdminByEmail(email);
    if (!admin || admin.status === 'suspended' || !admin.adminRole) {
      await deps.store.recordAuditLog({
        adminEmail: email,
        adminRole: 'analyst',
        action: 'admin.auth.login_failed',
        ipAddress: truncIp,
        metadata: { reason: 'not_an_admin', method: 'google' },
      });
      return reply.status(403).send({ error: 'This Google account does not have admin access.' });
    }

    const adminRole: AdminRole = admin.adminRole;
    let usedBackupCode = false;

    if (admin.totpEnabled) {
      const providedBackup = (body.data.backupCode ?? '').trim();
      const providedCode = (body.data.totpCode ?? '').trim();

      if (providedBackup) {
        let consumed = false;
        if (deps.store.consumeAdminBackupCode) {
          try {
            consumed = await deps.store.consumeAdminBackupCode(admin.id, hashBackupCode(providedBackup));
          } catch {
            consumed = false;
          }
        }
        if (!consumed) {
          await lockout.recordFailure(scopes);
          return reply.status(401).send({ error: 'Invalid or already used backup code', code: 'invalid_backup_code' });
        }
        usedBackupCode = true;
      } else {
        let totpValid = false;
        let rotatedCiphertext: string | null = null;
        if (providedCode && admin.totpSecretEncrypted && totpKeyRing) {
          try {
            const rot = rotateTotpSecretEncryption(admin.totpSecretEncrypted, totpKeyRing);
            totpValid = verifyTotpCode(rot.secret, providedCode, { timestampMs: nowFn() });
            if (totpValid && rot.rotated) rotatedCiphertext = rot.encryptedSecret;
          } catch {
            totpValid = false;
          }
        }
        if (!totpValid) {
          if (providedCode) await lockout.recordFailure(scopes);
          const failureCode = providedCode ? 'invalid_totp' : 'totp_required';
          return reply.status(401).send({
            error: failureCode === 'totp_required' ? 'Enter your 6-digit authenticator OTP' : 'Invalid OTP code',
            code: failureCode,
          });
        }
        if (rotatedCiphertext && deps.store.savePendingTotpSecret) {
          await deps.store.savePendingTotpSecret(admin.id, rotatedCiphertext);
        }
      }
    }

    await lockout.clear(scopes);

    const totpRequired = adminRole === 'super_admin' || Boolean(deps.require2fa) || Boolean(deps.isProduction);
    const requires2faSetup = totpRequired && !admin.totpEnabled;
    const totpVerified = !requires2faSetup;

    const sid = crypto.randomUUID();
    await createSession({
      id: sid,
      userId: admin.id,
      adminEmail: admin.email,
      adminRole,
      ipTruncated: truncIp,
      totpVerified,
    });

    const maxSeconds = Math.floor(sessionMaxMs / 1000);
    const sessionJwt = await signAccessToken(
      { sub: admin.id, sid, email: admin.email, role: 'admin' },
      deps.sessionSecret,
      maxSeconds,
    );

    const cookieParts = [
      `${ADMIN_COOKIE_NAME}=${encodeURIComponent(sessionJwt)}`,
      'HttpOnly',
      'Path=/admin',
      'SameSite=Strict',
      `Max-Age=${maxSeconds}`,
    ];
    if (deps.isProduction) cookieParts.push('Secure');

    await deps.store.recordAuditLog({
      adminEmail: admin.email,
      adminRole,
      action: 'admin.auth.login',
      ipAddress: truncIp,
      metadata: { method: 'google', totpVerified, requires2faSetup, usedBackupCode },
    });

    reply.header('Set-Cookie', cookieParts.join('; '));
    return reply.send({
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        adminRole,
        totpEnabled: Boolean(admin.totpEnabled),
      },
      requires2faSetup,
    });
  });

  app.post('/admin/auth/logout', async (req, reply) => {
    if (deps.sessionSecret) {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[ADMIN_COOKIE_NAME];
      if (token) {
        const claims = await verifyAccessToken(token, deps.sessionSecret);
        if (claims?.sid) {
          await revokeSessionRecord(claims.sid);
          await deps.store.recordAuditLog({
            adminEmail: claims.email || 'admin@internal',
            adminRole: 'super_admin',
            action: 'admin.auth.logout',
            ipAddress: truncateIp(req.ip),
            metadata: { sessionId: claims.sid },
          });
        }
      }
    }
    reply.header(
      'Set-Cookie',
      `${ADMIN_COOKIE_NAME}=; HttpOnly; Path=/admin; SameSite=Strict; Max-Age=0`,
    );
    return reply.send({ ok: true });
  });

  app.get('/admin/auth/me', async (req, reply) => {
    const ctx = getAdminCtx(req);
    let remainingBackupCodes: number | undefined;
    if (ctx.adminId && ctx.totpEnabled && deps.store.countRemainingBackupCodes) {
      remainingBackupCodes = await deps.store.countRemainingBackupCodes(ctx.adminId);
    }
    return reply.send({
      email: ctx.adminEmail,
      role: 'admin',
      adminRole: ctx.adminRole,
      totpEnabled: ctx.totpEnabled,
      totpVerified: ctx.totpVerified,
      requires2faSetup: ctx.requires2faSetup,
      ...(remainingBackupCodes !== undefined ? { remainingBackupCodes } : {}),
    });
  });

  app.post('/admin/auth/2fa/setup', async (req, reply) => {
    if (!totpKeyRing || !deps.store.findAdminByEmail || !deps.store.savePendingTotpSecret) {
      return reply.status(501).send({ error: '2FA enrollment not supported by store' });
    }
    const ctx = getAdminCtx(req);
    const admin = await deps.store.findAdminByEmail(ctx.adminEmail);
    if (!admin) {
      return reply.status(401).send({ error: 'Admin user not found' });
    }
    if (admin.totpEnabled) {
      return reply.status(409).send({ error: 'TOTP 2FA is already enabled for this account' });
    }

    const secret = generateTotpSecret(20);
    const encrypted = encryptTotpSecret(secret, totpKeyRing);
    await deps.store.savePendingTotpSecret(admin.id, encrypted);
    const otpauthUri = buildOtpAuthUri({
      issuer: 'CactusClaw Ops',
      accountName: admin.email,
      secret,
    });

    await audit(req, 'admin.auth.2fa.setup');
    return reply.send({ secret, otpauthUri });
  });

  app.post('/admin/auth/2fa/enable', async (req, reply) => {
    if (
      !totpKeyRing ||
      !deps.store.findAdminByEmail ||
      !deps.store.enableTotp
    ) {
      return reply.status(501).send({ error: '2FA enrollment not supported by store' });
    }
    const body = enableTotpBodySchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid TOTP verification payload' });
    }

    const ctx = getAdminCtx(req);
    const admin = await deps.store.findAdminByEmail(ctx.adminEmail);
    if (!admin || !admin.totpSecretEncrypted) {
      return reply.status(400).send({ error: 'Run 2FA setup before enabling' });
    }

    let valid = false;
    try {
      const rot = rotateTotpSecretEncryption(admin.totpSecretEncrypted, totpKeyRing);
      valid = verifyTotpCode(rot.secret, body.data.totpCode, { timestampMs: nowFn() });
    } catch {
      valid = false;
    }

    if (!valid) {
      await audit(req, 'admin.auth.2fa.enable_failed');
      return reply.status(401).send({ error: 'Invalid TOTP verification code', code: 'invalid_totp' });
    }

    await deps.store.enableTotp(admin.id);
    if (ctx.adminSessionId) {
      await promoteSessionTotp(ctx.adminSessionId);
    }

    let backupCodes: string[] = [];
    if (deps.store.replaceAdminBackupCodes) {
      backupCodes = generateBackupCodes(8);
      await deps.store.replaceAdminBackupCodes(admin.id, backupCodes.map(hashBackupCode));
    }

    await audit(req, 'admin.auth.2fa.enabled', {
      metadata: { backupCodesIssued: backupCodes.length },
    });

    return reply.send({
      ok: true,
      totpEnabled: true,
      totpVerified: true,
      requires2faSetup: false,
      backupCodes,
    });
  });

  app.post('/admin/auth/2fa/backup-codes/regenerate', async (req, reply) => {
    if (!deps.store.findAdminByEmail || !deps.store.replaceAdminBackupCodes) {
      return reply.status(501).send({ error: 'Backup codes not supported by store' });
    }
    const ctx = getAdminCtx(req);
    const admin = await deps.store.findAdminByEmail(ctx.adminEmail);
    if (!admin || !admin.totpEnabled) {
      return reply.status(400).send({ error: 'TOTP 2FA must be enabled before regenerating backup codes' });
    }

    const backupCodes = generateBackupCodes(8);
    await deps.store.replaceAdminBackupCodes(admin.id, backupCodes.map(hashBackupCode));
    await audit(req, 'admin.auth.backup_codes.regenerated', {
      metadata: { count: backupCodes.length },
    });
    return reply.send({ backupCodes });
  });

  app.get('/admin/users/2fa/recovery-requests', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.list2faRecoveryRequests) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid request' });
    }
    const requests = await deps.store.list2faRecoveryRequests(query.data.limit ?? 50);
    await audit(req, 'admin.auth.break_glass.list', { metadata: { count: requests.length } });
    return reply.send({ requests });
  });

  app.post('/admin/users/:id/2fa/recovery/request', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = recoveryRequestBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.create2faRecoveryRequest) {
      return reply.status(400).send({ error: 'Invalid 2FA recovery request payload' });
    }
    const ctx = getAdminCtx(req);
    const request = await deps.store.create2faRecoveryRequest({
      targetUserId: params.data.id,
      requestedById: ctx.adminId,
      requestedByEmail: ctx.adminEmail,
      reason: body.data.reason,
      expiresAt: new Date(nowFn() + 60 * 60 * 1000),
    });
    if (!request) {
      return reply.status(404).send({ error: 'Target admin user not found' });
    }
    await audit(req, 'admin.auth.break_glass_requested', {
      targetUserId: params.data.id,
      metadata: { requestId: request.id, reason: body.data.reason },
    });
    return reply.status(201).send({ request });
  });

  app.post('/admin/users/:id/2fa/recovery/:requestId/approve', async (req, reply) => {
    const params = recoveryApproveParamsSchema.safeParse(req.params);
    if (!params.success || !deps.store.approve2faRecoveryRequest) {
      return reply.status(400).send({ error: 'Invalid 2FA recovery approval parameters' });
    }
    const ctx = getAdminCtx(req);
    const result = await deps.store.approve2faRecoveryRequest({
      targetUserId: params.data.id,
      requestId: params.data.requestId,
      approverId: ctx.adminId,
      approverEmail: ctx.adminEmail,
      now: new Date(nowFn()),
    });
    if (!result.ok) {
      if (result.code === 'dual_control_violation') {
        await audit(req, 'admin.rbac.denied', {
          targetUserId: params.data.id,
          metadata: { reason: 'break_glass_dual_control_violation', requestId: params.data.requestId },
        });
        return reply.status(403).send({
          error: 'Break-glass approval requires a second distinct super_admin',
          code: 'dual_control_violation',
        });
      }
      if (result.code === 'not_found') {
        return reply.status(404).send({ error: '2FA recovery request not found' });
      }
      return reply.status(409).send({
        error: result.code === 'expired' ? '2FA recovery request expired' : '2FA recovery request is no longer pending',
        code: result.code,
      });
    }

    await audit(req, 'admin.auth.break_glass_approved', {
      targetUserId: params.data.id,
      metadata: {
        requestId: result.request.id,
        requestedByEmail: result.request.requestedByEmail,
        approvedByEmail: ctx.adminEmail,
      },
    });
    return reply.send({ ok: true, request: result.request });
  });

  app.get('/admin/settings/starter-credits', async (req, reply) => {
    const stored = deps.store.getStarterCreditsPolicy
      ? await deps.store.getStarterCreditsPolicy()
      : fallbackStarterPolicy;
    const policy: StarterCreditsPolicy = stored ?? {
      ...starterDefaults,
      updatedBy: 'env-default',
      updatedAt: null,
    };
    await audit(req, 'admin.settings.starter_credits.view');
    return reply.send({ policy });
  });

  app.post('/admin/settings/starter-credits', async (req, reply) => {
    const body = starterCreditsBodySchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid starter credits policy payload' });
    }
    const { adminEmail } = getAdminCtx(req);
    let policy: StarterCreditsPolicy;
    if (deps.store.updateStarterCreditsPolicy) {
      policy = await deps.store.updateStarterCreditsPolicy(body.data, adminEmail);
    } else {
      fallbackStarterPolicy = {
        ...body.data,
        updatedBy: adminEmail,
        updatedAt: new Date(nowFn()).toISOString(),
      };
      policy = fallbackStarterPolicy;
    }
    await audit(req, 'admin.settings.starter_credits.update', {
      metadata: body.data,
    });
    return reply.send({ policy });
  });

  app.get('/admin/settings/invites', async (req, reply) => {
    const stored = deps.store.getInviteOnlyPolicy
      ? await deps.store.getInviteOnlyPolicy()
      : fallbackInvitePolicy;
    const policy: InviteOnlyPolicy = stored ?? {
      ...inviteDefaults,
      updatedBy: 'env-default',
      updatedAt: null,
    };
    await audit(req, 'admin.settings.invites.view');
    return reply.send({ policy });
  });

  app.post('/admin/settings/invites', async (req, reply) => {
    const body = invitePolicyBodySchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid invite policy payload' });
    }
    const { adminEmail } = getAdminCtx(req);
    let policy: InviteOnlyPolicy;
    if (deps.store.updateInviteOnlyPolicy) {
      policy = await deps.store.updateInviteOnlyPolicy(body.data, adminEmail);
    } else {
      fallbackInvitePolicy = {
        ...body.data,
        updatedBy: adminEmail,
        updatedAt: new Date(nowFn()).toISOString(),
      };
      policy = fallbackInvitePolicy;
    }
    await audit(req, 'admin.settings.invites.update', { metadata: body.data });
    return reply.send({ policy });
  });

  app.get('/admin/invites', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listInviteCodes) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid request' });
    }
    const invites = await deps.store.listInviteCodes(query.data.limit ?? 100);
    await audit(req, 'admin.invites.list', { metadata: { count: invites.length } });
    return reply.send({ invites });
  });

  app.post('/admin/invites', async (req, reply) => {
    const body = createInviteBodySchema.safeParse(req.body ?? {});
    if (!body.success || !deps.store.createInviteCode) {
      return reply.status(400).send({ error: 'Invalid invite code payload' });
    }

    let expiresAt: Date | null = null;
    if (body.data.expiresAt) {
      const parsed = Date.parse(body.data.expiresAt);
      if (Number.isNaN(parsed)) {
        return reply.status(400).send({ error: 'Invalid expiresAt timestamp' });
      }
      expiresAt = new Date(parsed);
    }

    const plaintext = body.data.code ?? generateReadableInviteCode();
    const { codeHash, codePrefix } = hashInviteCode(plaintext);
    const { adminEmail } = getAdminCtx(req);

    const invite = await deps.store.createInviteCode({
      codeHash,
      codePrefix,
      note: body.data.note,
      maxUses: body.data.maxUses ?? null,
      starterCreditsMicros: body.data.starterCreditsMicros ?? null,
      expiresAt,
      createdBy: adminEmail,
    });

    await audit(req, 'admin.invites.create', {
      metadata: {
        inviteId: invite.id,
        codePrefix: invite.codePrefix,
        maxUses: invite.maxUses,
        starterCreditsMicros: invite.starterCreditsMicros,
      },
    });
    return reply.status(201).send({ invite, code: plaintext });
  });

  app.post('/admin/invites/:id/revoke', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success || !deps.store.revokeInviteCode) {
      return reply.status(400).send({ error: 'Invalid invite ID' });
    }
    const invite = await deps.store.revokeInviteCode(params.data.id);
    if (!invite) {
      return reply.status(404).send({ error: 'Invite code not found' });
    }
    await audit(req, 'admin.invites.revoke', {
      metadata: { inviteId: invite.id, codePrefix: invite.codePrefix },
    });
    return reply.send({ invite });
  });

  app.get('/admin/overview', async (req, reply) => {
    if (!deps.store.getOverview) {
      return reply.status(501).send({ error: 'Overview not supported by store' });
    }
    const overview = await deps.store.getOverview();
    await audit(req, 'admin.overview.view');
    return reply.send({ overview });
  });

  app.get('/admin/metrics/daily', async (req, reply) => {
    const query = dailyMetricsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    if (!deps.store.getDailyMetrics) {
      return reply.status(501).send({ error: 'Daily metrics not supported by store' });
    }
    const metrics = await deps.store.getDailyMetrics(query.data.days);
    await audit(req, 'admin.metrics.daily.view', { metadata: { days: query.data.days, rows: metrics.length } });
    return reply.send({ metrics, days: query.data.days });
  });

  app.get('/admin/pilot/reports', async (req, reply) => {
    if (!deps.pilotReports) return { enabled: false };
    const data = await deps.pilotReports.adminView();
    await audit(req, 'admin.pilot_reports.view');
    return reply.header('Cache-Control', 'no-store').send({ enabled: true, ...data });
  });

  app.post('/admin/pilot/reports/:id/retry', async (req, reply) => {
    if (!deps.pilotReports) return reply.code(404).send({ error: 'pilot_disabled' });
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_report_id' });
    const { adminEmail } = getAdminCtx(req);
    if (!await deps.pilotReports.retry(params.data.id, adminEmail, truncateIp(req.ip))) {
      return reply.code(409).send({ error: 'report_cannot_be_retried' });
    }
    return { queued: true };
  });

  app.get('/admin/users', async (req, reply) => {
    const query = usersQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const bounds = parseDateBounds(query.data.from, query.data.to);
    if (!bounds.valid) {
      return reply.status(400).send({ error: 'Invalid date range parameters' });
    }

    const limit = query.data.limit ?? 50;
    const hasExtraFilters = Boolean(query.data.plan || query.data.status || query.data.from || query.data.to);
    const users = hasExtraFilters
      ? await deps.store.listUsers(limit, { ...query.data, limit })
      : await deps.store.listUsers(limit, query.data.q ?? '');

    await audit(req, 'admin.users.list', {
      metadata: {
        count: users.length,
        search: query.data.q ?? '',
        plan: query.data.plan,
        status: query.data.status,
        from: query.data.from,
        to: query.data.to,
      },
    });

    return reply.send({ users });
  });

  app.get('/admin/orgs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listOrganizations) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid request' });
    }
    const organizations = await deps.store.listOrganizations(query.data.limit ?? 50);
    await audit(req, 'admin.orgs.list', { metadata: { count: organizations.length } });
    return reply.send({ organizations });
  });

  app.post('/admin/users/:id/plan', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updatePlanBodySchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return reply.status(400).send({ error: 'Invalid user ID or plan' });
    }

    const updated = await deps.store.updateUserPlan(params.data.id, body.data.plan);
    if (!updated) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await audit(req, 'admin.user.plan.update', {
      targetUserId: params.data.id,
      metadata: { plan: body.data.plan },
    });

    return reply.send({ user: updated });
  });

  app.post('/admin/users/:id/admin-role', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateAdminRoleBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.updateUserAdminRole) {
      return reply.status(400).send({ error: 'Invalid admin role payload' });
    }

    const updated = await deps.store.updateUserAdminRole(params.data.id, body.data.adminRole);
    if (!updated) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await audit(req, 'admin.user.admin_role.update', {
      targetUserId: params.data.id,
      metadata: { newAdminRole: body.data.adminRole },
    });

    return reply.send({ user: updated });
  });

  app.post('/admin/users/:id/suspend', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = suspendBodySchema.safeParse(req.body ?? {});
    if (!params.success || !body.success || !deps.store.suspendUser) {
      return reply.status(400).send({ error: 'Invalid suspend payload' });
    }

    const result = await deps.store.suspendUser(params.data.id, body.data.reason);
    if (!result) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await audit(req, 'admin.user.suspend', {
      targetUserId: params.data.id,
      metadata: { reason: body.data.reason, revokedSessionsCount: result.revokedSessionsCount },
    });

    return reply.send(result);
  });

  app.post('/admin/users/:id/reactivate', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success || !deps.store.reactivateUser) {
      return reply.status(400).send({ error: 'Invalid user ID' });
    }

    const user = await deps.store.reactivateUser(params.data.id);
    if (!user) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await audit(req, 'admin.user.reactivate', {
      targetUserId: params.data.id,
    });

    return reply.send({ user });
  });

  app.post('/admin/users/:id/credits', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = adjustCreditsBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.adjustUserCredits) {
      return reply.status(400).send({ error: 'Invalid credit adjustment payload' });
    }

    const result = await deps.store.adjustUserCredits(
      params.data.id,
      body.data.amountCents,
      body.data.reason,
    );
    if (!result) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await audit(req, 'admin.user.credits.adjust', {
      targetUserId: params.data.id,
      metadata: { amountCents: body.data.amountCents, reason: body.data.reason },
    });

    return reply.send(result);
  });

  app.post('/admin/users/:id/limits', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateLimitsBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.updateUserLimits) {
      return reply.status(400).send({ error: 'Invalid user limits payload' });
    }

    const updated = await deps.store.updateUserLimits(params.data.id, body.data);
    if (!updated) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await audit(req, 'admin.user.limits.update', {
      targetUserId: params.data.id,
      metadata: body.data,
    });

    return reply.send({ user: updated });
  });

  app.get('/admin/sessions', async (req, reply) => {
    const query = sessionsQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listSessions) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const sessions = await deps.store.listSessions({
      userId: query.data.userId,
      activeOnly: query.data.activeOnly,
      limit: query.data.limit ?? 50,
    });
    await audit(req, 'admin.sessions.list', {
      targetUserId: query.data.userId ?? '',
      metadata: { count: sessions.length, activeOnly: query.data.activeOnly },
    });
    return reply.send({ sessions });
  });

  app.delete('/admin/sessions/:id', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    if (!params.success || !deps.store.revokeSession) {
      return reply.status(400).send({ error: 'Invalid session ID' });
    }
    const revoked = await deps.store.revokeSession(params.data.id);
    if (!revoked) {
      return reply.status(404).send({ error: 'Session not found' });
    }
    await audit(req, 'admin.session.revoke', {
      targetUserId: revoked.userId,
      metadata: { sessionId: revoked.id },
    });
    return reply.send({ ok: true, session: revoked });
  });

  app.get('/admin/sign-ins', async (req, reply) => {
    const query = signInsQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listSignIns) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const bounds = parseDateBounds(query.data.from, query.data.to);
    if (!bounds.valid) {
      return reply.status(400).send({ error: 'Invalid date range parameters' });
    }
    const q = query.data.q ?? query.data.email;
    const signIns = await deps.store.listSignIns({
      q,
      success: query.data.success,
      method: query.data.method,
      from: query.data.from,
      to: query.data.to,
      limit: query.data.limit ?? 50,
    });
    await audit(req, 'admin.sign_ins.list', {
      metadata: { count: signIns.length, q, success: query.data.success, method: query.data.method },
    });
    return reply.send({ signIns });
  });

  app.get('/admin/devices', async (req, reply) => {
    const query = devicesQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listDevices) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const devices = await deps.store.listDevices({
      os: query.data.os,
      appVersion: query.data.appVersion,
      userId: query.data.userId,
      q: query.data.q,
      limit: query.data.limit ?? 50,
    });
    await audit(req, 'admin.devices.list', {
      targetUserId: query.data.userId ?? '',
      metadata: { count: devices.length, os: query.data.os, appVersion: query.data.appVersion, q: query.data.q },
    });
    return reply.send({ devices });
  });

  app.get('/admin/downloads', async (req, reply) => {
    const query = downloadsQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listDownloads) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const bounds = parseDateBounds(query.data.from, query.data.to);
    if (!bounds.valid) {
      return reply.status(400).send({ error: 'Invalid date range parameters' });
    }
    const downloads = await deps.store.listDownloads({
      platform: query.data.platform,
      version: query.data.version,
      campaign: query.data.campaign,
      from: query.data.from,
      to: query.data.to,
      limit: query.data.limit ?? 50,
    });
    await audit(req, 'admin.downloads.list', {
      metadata: {
        count: downloads.length,
        platform: query.data.platform,
        version: query.data.version,
        campaign: query.data.campaign,
      },
    });
    return reply.send({ downloads });
  });

  app.get('/admin/installs', async (req, reply) => {
    const query = installsQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listInstalls) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const bounds = parseDateBounds(query.data.from, query.data.to);
    if (!bounds.valid) {
      return reply.status(400).send({ error: 'Invalid date range parameters' });
    }
    const installs = await deps.store.listInstalls({
      os: query.data.os,
      appVersion: query.data.appVersion,
      linkedOnly: query.data.linkedOnly,
      from: query.data.from,
      to: query.data.to,
      limit: query.data.limit ?? 50,
    });
    await audit(req, 'admin.installs.list', {
      metadata: {
        count: installs.length,
        os: query.data.os,
        appVersion: query.data.appVersion,
        linkedOnly: query.data.linkedOnly,
      },
    });
    return reply.send({ installs });
  });

  app.get('/admin/usage', async (req, reply) => {
    const query = usageQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listUsage) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const bounds = parseDateBounds(query.data.from, query.data.to);
    if (!bounds.valid) {
      return reply.status(400).send({ error: 'Invalid date range parameters' });
    }
    const usage = await deps.store.listUsage({
      userId: query.data.userId,
      model: query.data.model,
      provider: query.data.provider,
      from: query.data.from,
      to: query.data.to,
      limit: query.data.limit ?? 50,
    });
    await audit(req, 'admin.usage.list', {
      targetUserId: query.data.userId ?? '',
      metadata: { count: usage.length, model: query.data.model, provider: query.data.provider },
    });
    return reply.send({ usage });
  });

  app.get('/admin/audit-logs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const logs = await deps.store.listAuditLogs(query.data.limit ?? 50);
    await audit(req, 'admin.audit_logs.list', { metadata: { count: logs.length } });
    return reply.send({ logs });
  });

  app.get('/admin/error-reports', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listErrorReports) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const reports = await deps.store.listErrorReports(query.data.limit ?? 50);
    await audit(req, 'admin.error_reports.list', { metadata: { count: reports.length } });
    return reply.send({ reports });
  });

  app.get('/admin/releases', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listReleases) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const releases = await deps.store.listReleases(query.data.limit ?? 50);
    await audit(req, 'admin.releases.list', { metadata: { count: releases.length } });
    return reply.send({ releases });
  });

  app.post('/admin/releases', async (req, reply) => {
    const body = publishReleaseBodySchema.safeParse(req.body);
    if (!body.success || !deps.store.publishRelease) {
      return reply.status(400).send({ error: 'Invalid release manifest payload' });
    }
    const release = await deps.store.publishRelease(body.data);
    await audit(req, 'admin.release.publish', {
      metadata: { version: release.version, platform: release.platform, status: release.status },
    });

    return reply.status(201).send({ release });
  });

  app.patch('/admin/releases/:id/status', async (req, reply) => {
    const params = uuidParamSchema.safeParse(req.params);
    const body = updateReleaseStatusBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.updateReleaseStatus) {
      return reply.status(400).send({ error: 'Invalid release status payload' });
    }
    const release = await deps.store.updateReleaseStatus(params.data.id, body.data.status);
    if (!release) {
      return reply.status(404).send({ error: 'Release not found' });
    }
    await audit(req, 'admin.release.status', {
      targetUserId: params.data.id,
      metadata: { status: body.data.status },
    });
    return reply.send({ release });
  });

  app.get('/admin/tamper-logs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listTamperLogs) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query parameters' });
    }
    const logs = await deps.store.listTamperLogs(query.data.limit ?? 50);
    await audit(req, 'admin.tamper_logs.list', { metadata: { count: logs.length } });
    return reply.send({ logs });
  });

  app.get('/admin/export/:file', async (req, reply) => {
    const { file } = req.params as { file: string };
    if (!file.endsWith('.csv')) {
      return reply.status(404).send({ error: 'Unsupported export format' });
    }
    const resource = file.slice(0, -4);
    const exportLimit = 5000;
    let csv = '';
    let rowCount = 0;

    if (resource === 'users') {
      const q = usersQuerySchema.safeParse(req.query);
      if (!q.success || !parseDateBounds(q.data.from, q.data.to).valid) {
        return reply.status(400).send({ error: 'Invalid query parameters' });
      }
      const rows = await deps.store.listUsers(exportLimit, { ...q.data, limit: exportLimit });
      rowCount = rows.length;
      csv = serializeCsv(
        ['id', 'email', 'name', 'role', 'admin_role', 'status', 'plan', 'credit_balance_cents', 'created_at'],
        rows.map((u) => [
          u.id,
          u.email,
          u.name,
          u.role,
          u.adminRole ?? '',
          u.status ?? 'active',
          u.plan,
          u.creditBalanceCents ?? 0,
          u.createdAt,
        ]),
      );
    } else if (resource === 'sign-ins') {
      const q = signInsQuerySchema.safeParse(req.query);
      if (!q.success || !deps.store.listSignIns || !parseDateBounds(q.data.from, q.data.to).valid) {
        return reply.status(400).send({ error: 'Invalid query parameters' });
      }
      const rows = await deps.store.listSignIns({
        q: q.data.q ?? q.data.email,
        success: q.data.success,
        method: q.data.method,
        from: q.data.from,
        to: q.data.to,
        limit: exportLimit,
      });
      rowCount = rows.length;
      csv = serializeCsv(
        ['id', 'user_id', 'email_attempted', 'method', 'success', 'failure_reason', 'device_id', 'ip_truncated', 'user_agent_coarse', 'created_at'],
        rows.map((r) => [
          r.id,
          r.userId ?? '',
          r.emailAttempted,
          r.method,
          r.success,
          r.failureReason ?? '',
          r.deviceId,
          r.ipTruncated,
          r.userAgentCoarse,
          r.createdAt,
        ]),
      );
    } else if (resource === 'downloads') {
      const q = downloadsQuerySchema.safeParse(req.query);
      if (!q.success || !deps.store.listDownloads || !parseDateBounds(q.data.from, q.data.to).valid) {
        return reply.status(400).send({ error: 'Invalid query parameters' });
      }
      const rows = await deps.store.listDownloads({
        platform: q.data.platform,
        version: q.data.version,
        campaign: q.data.campaign,
        from: q.data.from,
        to: q.data.to,
        limit: exportLimit,
      });
      rowCount = rows.length;
      csv = serializeCsv(
        ['id', 'release_id', 'version', 'platform', 'campaign', 'referrer', 'linked_user_id', 'ip_truncated', 'user_agent_coarse', 'created_at'],
        rows.map((r) => [
          r.id,
          r.releaseId ?? '',
          r.version,
          r.platform,
          r.campaign,
          r.referrer,
          r.linkedUserId ?? '',
          r.ipTruncated,
          r.userAgentCoarse,
          r.createdAt,
        ]),
      );
    } else if (resource === 'installs') {
      const q = installsQuerySchema.safeParse(req.query);
      if (!q.success || !deps.store.listInstalls || !parseDateBounds(q.data.from, q.data.to).valid) {
        return reply.status(400).send({ error: 'Invalid query parameters' });
      }
      const rows = await deps.store.listInstalls({
        os: q.data.os,
        appVersion: q.data.appVersion,
        linkedOnly: q.data.linkedOnly,
        from: q.data.from,
        to: q.data.to,
        limit: exportLimit,
      });
      rowCount = rows.length;
      csv = serializeCsv(
        ['id', 'device_id', 'user_id', 'download_event_id', 'os', 'app_version', 'campaign', 'ip_truncated', 'created_at'],
        rows.map((r) => [
          r.id,
          r.deviceId,
          r.userId ?? '',
          r.downloadEventId ?? '',
          r.os,
          r.appVersion,
          r.campaign,
          r.ipTruncated,
          r.createdAt,
        ]),
      );
    } else if (resource === 'devices') {
      const q = devicesQuerySchema.safeParse(req.query);
      if (!q.success || !deps.store.listDevices) {
        return reply.status(400).send({ error: 'Invalid query parameters' });
      }
      const rows = await deps.store.listDevices({
        os: q.data.os,
        appVersion: q.data.appVersion,
        userId: q.data.userId,
        q: q.data.q,
        limit: exportLimit,
      });
      rowCount = rows.length;
      csv = serializeCsv(
        ['id', 'device_id', 'user_id', 'user_email', 'os', 'os_version', 'arch', 'app_version', 'build_hash', 'asar_hash', 'first_seen_at', 'last_seen_at'],
        rows.map((r) => [
          r.id,
          r.deviceId,
          r.userId ?? '',
          r.userEmail ?? '',
          r.os,
          r.osVersion,
          r.arch,
          r.appVersion,
          r.buildHash,
          r.asarHash,
          r.firstSeenAt,
          r.lastSeenAt,
        ]),
      );
    } else if (resource === 'usage') {
      const q = usageQuerySchema.safeParse(req.query);
      if (!q.success || !deps.store.listUsage || !parseDateBounds(q.data.from, q.data.to).valid) {
        return reply.status(400).send({ error: 'Invalid query parameters' });
      }
      const rows = await deps.store.listUsage({
        userId: q.data.userId,
        model: q.data.model,
        provider: q.data.provider,
        from: q.data.from,
        to: q.data.to,
        limit: exportLimit,
      });
      rowCount = rows.length;
      csv = serializeCsv(
        ['id', 'user_id', 'user_email', 'plan_id', 'provider', 'model', 'input_tokens', 'output_tokens', 'cost_micros', 'estimated', 'aborted', 'created_at'],
        rows.map((r) => [
          r.id,
          r.userId,
          r.userEmail,
          r.planId,
          r.provider,
          r.model,
          r.inputTokens,
          r.outputTokens,
          r.costMicros,
          r.estimated,
          r.aborted,
          r.createdAt,
        ]),
      );
    } else {
      return reply.status(404).send({ error: `Unknown export resource: ${resource}` });
    }

    await audit(req, 'admin.export.csv', { metadata: { resource, rowCount } });

    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${resource}-export.csv"`)
      .header('Cache-Control', 'no-store')
      .send(csv);
  });

  app.get('/admin/leads', async (req, reply) => {
    const query = z
      .object({
        status: z.enum(['new', 'contacted', 'invited', 'archived']).optional(),
        limit: z.coerce.number().int().min(1).max(500).optional(),
      })
      .safeParse(req.query ?? {});
    if (!query.success || !deps.leadStore) {
      return reply.status(query.success ? 501 : 400).send({ error: 'Invalid query' });
    }
    const leads = await deps.leadStore.listLeads({ status: query.data.status, limit: query.data.limit ?? 100 });
    await audit(req, 'admin.leads.list', { metadata: { count: leads.length } });
    return reply.send({ leads });
  });

  app.patch('/admin/leads/:id', async (req, reply) => {
    const params = z.object({ id: z.string().min(1) }).safeParse(req.params);
    const body = z
      .object({
        status: z.enum(['new', 'contacted', 'invited', 'archived']).optional(),
        notes: z.string().max(4000).optional(),
      })
      .safeParse(req.body ?? {});
    if (!params.success || !body.success || !deps.leadStore) {
      return reply.status(!deps.leadStore ? 501 : 400).send({ error: 'Invalid lead update payload' });
    }
    const lead = await deps.leadStore.updateLead(params.data.id, body.data);
    if (!lead) return reply.status(404).send({ error: 'Lead not found' });
    await audit(req, 'admin.leads.update', { targetUserId: lead.id, metadata: body.data });
    return reply.send({ lead });
  });

  app.get('/admin/billing', async (req, reply) => {
    const overview = deps.store.getBillingOverview
      ? await deps.store.getBillingOverview()
      : { totalRevenueCents: 0, activeSubscriptions: 0, paidOrdersCount: 0, subscriptions: [], invoices: [], orders: [] };
    const razorpay = {
      keyConfigured: Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()),
      webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET?.trim()),
      plansConfigured: {
        proMonthly: Boolean(process.env.RAZORPAY_PLAN_PRO_MONTHLY?.trim()),
        proAnnual: Boolean(process.env.RAZORPAY_PLAN_PRO_ANNUAL?.trim()),
        teamMonthly: Boolean(process.env.RAZORPAY_PLAN_TEAM_MONTHLY?.trim()),
        teamAnnual: Boolean(process.env.RAZORPAY_PLAN_TEAM_ANNUAL?.trim()),
      },
    };
    await audit(req, 'admin.billing.view', {});
    return reply.send({ razorpay, ...overview });
  });

  if (deps.serveStaticAdminUi !== false) {
    registerSpaFallback(app, {
      distDir: deps.adminUiDistDir ?? path.resolve(process.cwd(), '..', 'admin-web', 'dist'),
      urlPrefix: '/admin',
      skipPrefixes: [
        '/admin/auth',
        '/admin/billing',
        '/admin/settings',
        '/admin/invites',
        '/admin/leads',
        '/admin/overview',
        '/admin/metrics',
        '/admin/users',
        '/admin/orgs',
        '/admin/sessions',
        '/admin/sign-ins',
        '/admin/devices',
        '/admin/downloads',
        '/admin/installs',
        '/admin/usage',
        '/admin/audit-logs',
        '/admin/error-reports',
        '/admin/releases',
        '/admin/tamper-logs',
        '/admin/export',
        '/admin/pilot',
      ],
    });
  }
}
