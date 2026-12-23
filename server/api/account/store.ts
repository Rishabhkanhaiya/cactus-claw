import crypto from 'node:crypto';

import type pg from 'pg';

import { coarsenUserAgent, sanitizeErrorMessage, truncateIp } from '../../shared/privacy.js';

export interface AccountExportData {
  exportedAt: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    plan: string;
    status?: string;
    createdAt: string;
  };
  organizations?: Array<{
    id: string;
    name: string;
    slug: string;
    planId: string;
    seatLimit: number;
    seatRole: string;
    createdAt: string;
  }>;
  sessions: Array<{
    id: string;
    deviceName?: string;
    deviceId?: string;
    userAgent: string;
    ipTruncated?: string;
    lastSeenAt?: string;
    createdAt: string;
    expiresAt: string;
  }>;
  devices?: Array<{
    deviceId: string;
    os: string;
    osVersion: string;
    arch: string;
    appVersion: string;
    firstSeenAt: string;
    lastSeenAt: string;
  }>;
  signInEvents?: Array<{
    id: string;
    method: string;
    success: boolean;
    failureReason: string | null;
    deviceId: string;
    ipTruncated: string;
    userAgentCoarse: string;
    createdAt: string;
  }>;
  creditBalanceCents: number;
  usageSummary: {
    totalRequests: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCostCents: number;
  };
}

export interface ErrorReportInput {
  userId: string | null;
  appVersion: string;
  platform: string;
  errorName: string;
  errorMessage: string;
}

export interface PublicReleaseInfo {
  version: string;
  platform: string;
  downloadUrl: string;
  sha256: string;
  releaseNotes: string;
  createdAt: string;
}

export interface UserProfileRecord {
  id: string;
  email: string;
  nickname: string;
  name: string;
  role: string;
  status?: string;
  plan: string;
  monthlySpendCapMicros: number | null;
  maxRequestCostMicros: number | null;
  creditBalanceMicros: number;
}

export interface AccountStore {
  exportUserData(userId: string): Promise<AccountExportData | null>;
  deleteUserAccount(userId: string): Promise<boolean>;
  recordErrorReport(input: ErrorReportInput): Promise<{ id: string }>;
  checkDatabase(): Promise<boolean>;
  listPublicReleases?(): Promise<PublicReleaseInfo[]>;
  getUserProfile?(userId: string): Promise<UserProfileRecord | null>;
}

const PII_KEY_PATTERN = /^(?:email|user_?email|target_?email|name|user_?name|ip|ip_?address)$/i;

function scrubAuditMetadata(value: unknown, userEmail: string): unknown {
  if (typeof value === 'string') {
    let out = value;
    if (userEmail) {
      out = out.replaceAll(userEmail, '[deleted]');
    }
    return sanitizeErrorMessage(out, 500);
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubAuditMetadata(item, userEmail));
  }
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (PII_KEY_PATTERN.test(key)) {
        result[key] = '[deleted]';
      } else {
        result[key] = scrubAuditMetadata(val, userEmail);
      }
    }
    return result;
  }
  return value;
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export class PgAccountStore implements AccountStore {
  constructor(private readonly pool: pg.Pool) {}

  async exportUserData(userId: string): Promise<AccountExportData | null> {
    const userRes = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      status: string;
      plan: string;
      created_at: Date;
    }>(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role,
              COALESCE(u.status, 'active') AS status,
              COALESCE(p.plan_id, 'free') AS plan, u.created_at
       FROM users u LEFT JOIN user_plans p ON p.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );

    const userRow = userRes.rows[0];
    if (!userRow) return null;

    const orgsRes = await this.pool.query<{
      id: string;
      name: string;
      slug: string;
      plan_id: string;
      seat_limit: number;
      seat_role: string;
      created_at: Date;
    }>(
      `SELECT o.id, o.name, o.slug, o.plan_id, o.seat_limit, om.seat_role, o.created_at
       FROM organization_members om
       JOIN organizations o ON o.id = om.org_id
       WHERE om.user_id = $1
       ORDER BY o.created_at ASC`,
      [userId],
    );

    const sessionsRes = await this.pool.query<{
      id: string;
      device_name: string;
      device_id: string;
      user_agent: string;
      ip_address: string;
      last_seen_at: Date;
      created_at: Date;
      expires_at: Date;
    }>(
      `SELECT id, COALESCE(device_name, '') AS device_name, COALESCE(device_id, '') AS device_id,
              COALESCE(user_agent, '') AS user_agent, COALESCE(ip_address, '') AS ip_address,
              last_seen_at, created_at, expires_at
       FROM sessions
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [userId],
    );

    const devicesRes = await this.pool.query<{
      device_id: string;
      os: string;
      os_version: string;
      arch: string;
      app_version: string;
      first_seen_at: Date;
      last_seen_at: Date;
    }>(
      `SELECT device_id, os, os_version, arch, app_version, first_seen_at, last_seen_at
       FROM devices
       WHERE user_id = $1
       ORDER BY last_seen_at DESC`,
      [userId],
    );

    const signInRes = await this.pool.query<{
      id: string;
      method: string;
      success: boolean;
      failure_reason: string | null;
      device_id: string;
      ip_truncated: string;
      user_agent_coarse: string;
      created_at: Date;
    }>(
      `SELECT id, method, success, failure_reason, device_id, ip_truncated, user_agent_coarse, created_at
       FROM sign_in_events
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 200`,
      [userId],
    );

    const ledgerRes = await this.pool.query<{ balance_cents: string | null }>(
      `SELECT (COALESCE(SUM(delta_micros), 0) / 10000.0)::text AS balance_cents
       FROM credit_ledger
       WHERE user_id = $1`,
      [userId],
    );

    const usageRes = await this.pool.query<{
      total_requests: string;
      total_input_tokens: string;
      total_output_tokens: string;
      total_cost_cents: string;
    }>(
      `SELECT
         COUNT(*)::text AS total_requests,
         COALESCE(SUM(input_tokens), 0)::text AS total_input_tokens,
         COALESCE(SUM(output_tokens), 0)::text AS total_output_tokens,
         (COALESCE(SUM(cost_micros), 0) / 10000.0)::text AS total_cost_cents
       FROM usage_events
       WHERE user_id = $1`,
      [userId],
    );

    const usageRow = usageRes.rows[0];

    return {
      exportedAt: new Date().toISOString(),
      user: {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role,
        plan: userRow.plan,
        status: userRow.status,
        createdAt: new Date(userRow.created_at).toISOString(),
      },
      organizations: orgsRes.rows.map((o) => ({
        id: o.id,
        name: o.name,
        slug: o.slug,
        planId: o.plan_id,
        seatLimit: Number(o.seat_limit),
        seatRole: o.seat_role,
        createdAt: new Date(o.created_at).toISOString(),
      })),
      sessions: sessionsRes.rows.map((s) => ({
        id: s.id,
        deviceName: s.device_name,
        deviceId: s.device_id,
        userAgent: coarsenUserAgent(s.user_agent) || s.user_agent,
        ipTruncated: truncateIp(s.ip_address),
        lastSeenAt: new Date(s.last_seen_at).toISOString(),
        createdAt: new Date(s.created_at).toISOString(),
        expiresAt: new Date(s.expires_at).toISOString(),
      })),
      devices: devicesRes.rows.map((d) => ({
        deviceId: d.device_id,
        os: d.os,
        osVersion: d.os_version,
        arch: d.arch,
        appVersion: d.app_version,
        firstSeenAt: new Date(d.first_seen_at).toISOString(),
        lastSeenAt: new Date(d.last_seen_at).toISOString(),
      })),
      signInEvents: signInRes.rows.map((ev) => ({
        id: ev.id,
        method: ev.method,
        success: ev.success,
        failureReason: ev.failure_reason,
        deviceId: ev.device_id,
        ipTruncated: ev.ip_truncated,
        userAgentCoarse: ev.user_agent_coarse,
        createdAt: new Date(ev.created_at).toISOString(),
      })),
      creditBalanceCents: Number(ledgerRes.rows[0]?.balance_cents ?? 0),
      usageSummary: {
        totalRequests: Number(usageRow?.total_requests ?? 0),
        totalInputTokens: Number(usageRow?.total_input_tokens ?? 0),
        totalOutputTokens: Number(usageRow?.total_output_tokens ?? 0),
        totalCostCents: Number(usageRow?.total_cost_cents ?? 0),
      },
    };
  }

  async deleteUserAccount(userId: string): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const userLookup = await client.query<{ id: string; email: string }>(
        'SELECT id, email FROM users WHERE id = $1 FOR UPDATE',
        [userId],
      );
      const userRow = userLookup.rows[0];
      if (!userRow) {
        await client.query('ROLLBACK');
        return false;
      }

      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM invite_redemptions WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM verification_tokens WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM pkce_codes WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM oauth_accounts WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM usage_reservations WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM usage_events WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM credit_ledger WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM sign_in_events WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM user_plans WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM billing_customers WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM subscriptions WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM billing_invoices WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM error_reports WHERE user_id = $1', [userId]);

      await client.query('DELETE FROM organization_members WHERE user_id = $1', [userId]);
      await client.query(
        `DELETE FROM organizations o
         WHERE NOT EXISTS (
           SELECT 1 FROM organization_members om WHERE om.org_id = o.id
         )`,
      );

      await client.query('UPDATE devices SET user_id = NULL WHERE user_id = $1', [userId]);
      await client.query('UPDATE install_events SET user_id = NULL WHERE user_id = $1', [userId]);
      await client.query('UPDATE download_events SET linked_user_id = NULL WHERE linked_user_id = $1', [userId]);

      await client.query(
        `UPDATE tamper_audit_logs
         SET user_id = '[deleted]', ip_address = '', device_id = ''
         WHERE user_id = $1`,
        [userId],
      );

      const emailLike = userRow.email ? `%${escapeLikePattern(userRow.email)}%` : null;
      const auditRes = await client.query<{
        id: string;
        target_user_id: string;
        metadata_json: unknown;
      }>(
        emailLike
          ? `SELECT id, target_user_id, metadata_json
             FROM admin_audit_logs
             WHERE target_user_id = $1 OR metadata_json::text ILIKE $2 ESCAPE '\\'`
          : `SELECT id, target_user_id, metadata_json
             FROM admin_audit_logs
             WHERE target_user_id = $1`,
        emailLike ? [userId, emailLike] : [userId],
      );

      for (const auditRow of auditRes.rows) {
        const scrubbedMeta = scrubAuditMetadata(auditRow.metadata_json, userRow.email);
        await client.query(
          `UPDATE admin_audit_logs
           SET target_user_id = CASE WHEN target_user_id = $1 THEN '[deleted]' ELSE target_user_id END,
               metadata_json = $2::jsonb
           WHERE id = $3`,
          [userId, JSON.stringify(scrubbedMeta ?? {}), auditRow.id],
        );
      }

      const delRes = await client.query<{ id: string }>(
        'DELETE FROM users WHERE id = $1 RETURNING id',
        [userId],
      );
      await client.query('COMMIT');
      return (delRes.rowCount ?? 0) > 0;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async recordErrorReport(input: ErrorReportInput): Promise<{ id: string }> {
    const id = crypto.randomUUID();
    await this.pool.query(
      `INSERT INTO error_reports (id, user_id, app_version, platform, error_name, error_message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, input.userId, input.appVersion, input.platform, input.errorName, input.errorMessage],
    );
    return { id };
  }

  async checkDatabase(): Promise<boolean> {
    await this.pool.query('SELECT 1');
    return true;
  }

  async listPublicReleases(): Promise<PublicReleaseInfo[]> {
    const res = await this.pool.query<{
      version: string;
      platform: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      created_at: Date;
    }>(
      `SELECT version, platform, COALESCE(download_url, '') AS download_url,
              COALESCE(sha256, '') AS sha256, COALESCE(release_notes, '') AS release_notes, created_at
       FROM client_releases
       WHERE status = 'active'
       ORDER BY created_at DESC
       LIMIT 20`,
    );
    return res.rows.map((r) => ({
      version: r.version,
      platform: r.platform,
      downloadUrl: r.download_url,
      sha256: r.sha256,
      releaseNotes: r.release_notes,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async getUserProfile(userId: string): Promise<UserProfileRecord | null> {
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      status: string;
      plan: string;
      monthly_spend_cap_micros: string | null;
      max_request_cost_micros: string | null;
      credit_balance_micros: string;
    }>(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role,
              COALESCE(u.status, 'active') AS status,
              COALESCE(p.plan_id, 'free') AS plan,
              p.monthly_spend_cap_micros,
              p.max_request_cost_micros,
              COALESCE((SELECT SUM(cl.delta_micros) FROM credit_ledger cl WHERE cl.user_id = u.id), 0) AS credit_balance_micros
       FROM users u
       LEFT JOIN user_plans p ON p.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );
    const r = res.rows[0];
    if (!r) return null;
    const nickname = r.name.trim() || r.email.split('@')[0] || r.email;
    return {
      id: r.id,
      email: r.email,
      nickname,
      name: r.name,
      role: r.role,
      status: r.status,
      plan: r.plan,
      monthlySpendCapMicros: r.monthly_spend_cap_micros != null ? Number(r.monthly_spend_cap_micros) : null,
      maxRequestCostMicros: r.max_request_cost_micros != null ? Number(r.max_request_cost_micros) : null,
      creditBalanceMicros: Number(r.credit_balance_micros ?? 0),
    };
  }
}
