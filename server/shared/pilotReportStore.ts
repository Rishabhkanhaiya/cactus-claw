import { randomUUID } from 'node:crypto';

import type pg from 'pg';

import { generatePilotReport, PILOT_REPORT_ESTIMATE_MICROS, verifyPilotReport } from './pilotReport.js';

const JOB_FIELDS = `id, status, attempts, estimate_micros AS "estimateMicros", failure_code AS "failureCode",
  report_hash AS "reportHash", created_at AS "createdAt", updated_at AS "updatedAt"`;
const QUEUE_TIMEOUT_SQL = `updated_at <= clock_timestamp() - INTERVAL '5 minutes'`;
const QUEUE_TIMEOUT_CODE = 'queue_timeout';

interface PilotReportJob {
  id: string;
  status: 'queued' | 'completed' | 'failed';
  attempts: number;
  estimateMicros: string;
  failureCode: string | null;
  reportHash: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface Wallet {
  paid: boolean;
  balanceMicros: number;
  reservedMicros: number;
  chargedMicros: number;
  estimateMicros: number;
}

export class PilotReportStore {
  constructor(private readonly pool: pg.Pool) {}

  private async transaction<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const result = await fn(db);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }

  private async wallet(userId: string, db: pg.Pool | pg.PoolClient): Promise<Wallet> {
    const result = await db.query(
      `SELECT EXISTS(SELECT 1 FROM user_plans p JOIN subscriptions s ON s.user_id = p.user_id
        WHERE p.user_id = $1 AND p.plan_id IN ('pro', 'team') AND s.status = 'active') AS paid,
        (SELECT COALESCE(SUM(delta_micros), 0) FROM credit_ledger
         WHERE user_id = $1 AND reason IN ('pilot_subscription_grant', 'pilot_usage', 'pilot_refund')) AS balance,
        (SELECT COALESCE(SUM(estimate_micros), 0) FROM pilot_report_jobs WHERE user_id = $1 AND status = 'queued') AS reserved,
        (SELECT COALESCE(-SUM(delta_micros), 0) FROM credit_ledger WHERE user_id = $1 AND reason = 'pilot_usage') AS charged`,
      [userId],
    );
    const { paid, balance, reserved, charged } = result.rows[0];
    return { paid, balanceMicros: Number(balance) - Number(reserved), reservedMicros: Number(reserved), chargedMicros: Number(charged), estimateMicros: PILOT_REPORT_ESTIMATE_MICROS };
  }

  private async expireQueued(db: pg.Pool | pg.PoolClient, userId: string | null = null): Promise<number> {
    // Skip a job already claimed by a worker. Its hold still counts until its transaction settles.
    const result = await db.query(
      `WITH stale AS (
         SELECT id FROM pilot_report_jobs WHERE status = 'queued' AND ${QUEUE_TIMEOUT_SQL}
           AND ($1::uuid IS NULL OR user_id = $1)
         ORDER BY updated_at, id LIMIT 50 FOR UPDATE SKIP LOCKED
       ), expired AS (
         UPDATE pilot_report_jobs j SET status = 'failed', failure_code = $2,
           attempts = attempts + 1, updated_at = NOW()
         FROM stale WHERE j.id = stale.id RETURNING j.id, j.attempts
       )
       INSERT INTO pilot_report_attempts (job_id, attempt, failure_code)
       SELECT id, attempts, $2 FROM expired`,
      [userId, QUEUE_TIMEOUT_CODE],
    );
    return result.rowCount ?? 0;
  }

  async view(userId: string) {
    await this.expireQueued(this.pool, userId);
    const [wallet, jobs] = await Promise.all([
      this.wallet(userId, this.pool),
      this.pool.query<PilotReportJob>(`SELECT ${JOB_FIELDS} FROM pilot_report_jobs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId]),
    ]);
    return { wallet, jobs: jobs.rows };
  }

  async enqueue(userId: string, requestKey: string, maxMicros: number) {
    return this.transaction(async (db) => {
      await db.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
      await this.expireQueued(db, userId);
      const existing = await db.query<PilotReportJob>(`SELECT ${JOB_FIELDS} FROM pilot_report_jobs WHERE user_id = $1 AND request_key = $2`, [userId, requestKey]);
      if (existing.rows[0]) return { job: existing.rows[0] };
      const wallet = await this.wallet(userId, db);
      if (!wallet.paid) return { error: 'paid_test_subscription_required' };
      if (maxMicros < PILOT_REPORT_ESTIMATE_MICROS) return { error: 'estimate_exceeds_approved_maximum' };
      if (wallet.balanceMicros < PILOT_REPORT_ESTIMATE_MICROS) return { error: 'insufficient_test_credits' };
      const result = await db.query<PilotReportJob>(
        `INSERT INTO pilot_report_jobs (id, user_id, request_key, estimate_micros) VALUES ($1, $2, $3, $4) RETURNING ${JOB_FIELDS}`,
        [randomUUID(), userId, requestKey, PILOT_REPORT_ESTIMATE_MICROS],
      );
      return { job: result.rows[0] };
    });
  }

  async artifact(userId: string, id: string): Promise<string | undefined> {
    const result = await this.pool.query<{ report_csv: string }>(
      "SELECT report_csv FROM pilot_report_jobs WHERE id = $1 AND user_id = $2 AND status = 'completed'", [id, userId],
    );
    return result.rows[0]?.report_csv;
  }

  async cancel(userId: string, id: string): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE pilot_report_jobs SET status = 'failed', failure_code = 'canceled', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status = 'queued'`, [id, userId],
    );
    return result.rowCount === 1;
  }

  async runNext(generate: () => string = generatePilotReport): Promise<boolean> {
    const expired = await this.expireQueued(this.pool);
    return this.transaction(async (db) => {
      const result = await db.query<{ id: string; user_id: string; attempts: number; estimate_micros: string }>(
        `SELECT id, user_id, attempts, estimate_micros FROM pilot_report_jobs WHERE status = 'queued'
         ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
      );
      const job = result.rows[0];
      if (!job) return expired > 0;
      await db.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [job.user_id]);
      const deadline = await db.query<{ expired: boolean }>(
        `SELECT ${QUEUE_TIMEOUT_SQL} AS expired FROM pilot_report_jobs WHERE id = $1`, [job.id],
      );
      const attempt = job.attempts + 1;
      let artifact: { csv: string; hash: string } | undefined;
      let failure: string | null = null;
      const wallet = await this.wallet(job.user_id, db);
      if (deadline.rows[0].expired) {
        failure = QUEUE_TIMEOUT_CODE;
      } else if (!wallet.paid) {
        failure = 'paid_test_subscription_required';
      } else if (wallet.balanceMicros < 0) {
        failure = 'insufficient_test_credits';
      } else {
        try {
          const csv = generate();
          artifact = { csv, hash: verifyPilotReport(csv) };
        } catch {
          failure = 'report_verification_failed';
        }
      }
      if (artifact) {
        await db.query(
          `INSERT INTO credit_ledger (id, user_id, delta_micros, reason, idempotency_key, reference_id)
           VALUES ($1, $2, -$3::bigint, 'pilot_usage', $4, $5)`,
          [randomUUID(), job.user_id, job.estimate_micros, `pilot:report:${job.id}`, job.id],
        );
      }
      await db.query('INSERT INTO pilot_report_attempts (job_id, attempt, failure_code) VALUES ($1, $2, $3)', [job.id, attempt, failure]);
      await db.query(
        `UPDATE pilot_report_jobs SET status = $2, attempts = $3, report_csv = $4, report_hash = $5, failure_code = $6, updated_at = NOW() WHERE id = $1`,
        [job.id, artifact ? 'completed' : 'failed', attempt, artifact?.csv ?? null, artifact?.hash ?? null, failure],
      );
      return true;
    });
  }

  async adminView() {
    await this.expireQueued(this.pool);
    const [jobs, counts, ledger, heartbeat] = await Promise.all([
      this.pool.query(`SELECT ${JOB_FIELDS}, user_id AS "userId",
        (SELECT json_agg(a ORDER BY a.attempt) FROM pilot_report_attempts a WHERE a.job_id = j.id) AS history
        FROM pilot_report_jobs j ORDER BY updated_at DESC LIMIT 50`),
      this.pool.query('SELECT status, COUNT(*)::int AS count FROM pilot_report_jobs GROUP BY status'),
      this.pool.query(`SELECT user_id AS "userId", reason, delta_micros::text AS "deltaMicros", reference_id AS "referenceId", created_at AS "createdAt"
        FROM credit_ledger WHERE reason IN ('pilot_subscription_grant', 'pilot_usage', 'pilot_refund') ORDER BY created_at DESC LIMIT 50`),
      this.pool.query<{ heartbeat: Date; healthy: boolean }>(`SELECT heartbeat_at AS heartbeat,
        heartbeat_at > NOW() - INTERVAL '35 seconds' AS healthy FROM pilot_report_worker_health WHERE service = 'pilot-reports'`),
    ]);
    return { jobs: jobs.rows, counts: counts.rows, ledger: ledger.rows, worker: heartbeat.rows[0] ?? { heartbeat: null, healthy: false } };
  }

  async heartbeat(): Promise<void> {
    await this.pool.query(`INSERT INTO pilot_report_worker_health (service, heartbeat_at) VALUES ('pilot-reports', NOW())
      ON CONFLICT (service) DO UPDATE SET heartbeat_at = EXCLUDED.heartbeat_at`);
  }

  async retry(id: string, adminEmail: string, ip: string): Promise<boolean> {
    return this.transaction(async (db) => {
      const query = await db.query<{ user_id: string; estimate_micros: string }>('SELECT user_id, estimate_micros FROM pilot_report_jobs WHERE id = $1', [id]);
      const job = query.rows[0];
      if (!job) return false;
      await db.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [job.user_id]);
      await this.expireQueued(db, job.user_id);
      const wallet = await this.wallet(job.user_id, db);
      if (!wallet.paid || wallet.balanceMicros < Number(job.estimate_micros)) return false;
      const updated = await db.query(
        `UPDATE pilot_report_jobs SET status = 'queued', failure_code = NULL, updated_at = NOW()
         WHERE id = $1 AND status = 'failed' AND failure_code <> 'canceled' AND attempts < 3`, [id],
      );
      if (updated.rowCount !== 1) return false;
      await db.query(
        `INSERT INTO admin_audit_logs (id, admin_email, action, target_user_id, ip_address, metadata_json)
         VALUES ($1, $2, 'admin.pilot.report.retry', $3, $4, $5::jsonb)`,
        [randomUUID(), adminEmail, job.user_id, ip, JSON.stringify({ jobId: id })],
      );
      return true;
    });
  }
}
