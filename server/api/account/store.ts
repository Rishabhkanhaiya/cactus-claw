import crypto from 'node:crypto';

import type pg from 'pg';

export interface AccountExportData {
  exportedAt: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    plan: string;
    createdAt: string;
  };
  sessions: Array<{
    id: string;
    userAgent: string;
    createdAt: string;
    expiresAt: string;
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

export interface AccountStore {
  exportUserData(userId: string): Promise<AccountExportData | null>;
  deleteUserAccount(userId: string): Promise<boolean>;
  recordErrorReport(input: ErrorReportInput): Promise<{ id: string }>;
  checkDatabase(): Promise<boolean>;
  listPublicReleases?(): Promise<PublicReleaseInfo[]>;
}

export class PgAccountStore implements AccountStore {
  constructor(private readonly pool: pg.Pool) {}

  async exportUserData(userId: string): Promise<AccountExportData | null> {
    const userRes = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      plan: string;
      created_at: Date;
    }>(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role, COALESCE(p.plan_id, 'free') AS plan, u.created_at
       FROM users u LEFT JOIN user_plans p ON p.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );

    const userRow = userRes.rows[0];
    if (!userRow) return null;

    const sessionsRes = await this.pool.query<{
      id: string;
      user_agent: string;
      created_at: Date;
      expires_at: Date;
    }>(
      `SELECT id, COALESCE(user_agent, '') AS user_agent, created_at, expires_at
       FROM sessions
       WHERE user_id = $1 AND revoked_at IS NULL
       ORDER BY created_at DESC`,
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
        createdAt: new Date(userRow.created_at).toISOString(),
      },
      sessions: sessionsRes.rows.map((s) => ({
        id: s.id,
        userAgent: s.user_agent,
        createdAt: new Date(s.created_at).toISOString(),
        expiresAt: new Date(s.expires_at).toISOString(),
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
      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM usage_events WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM credit_ledger WHERE user_id = $1', [userId]);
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
}
