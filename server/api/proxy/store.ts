import { randomUUID } from 'node:crypto';

import type pg from 'pg';

import { DEFAULT_STARTER_CREDITS_POLICY, type StarterCreditsPolicy } from '../auth/store.js';
import { type AiProvider, PLAN_POLICIES, type PlanId } from './plans.js';

export interface UserPlanInfo {
  planId: PlanId;
  status?: 'active' | 'suspended';
  emailVerified?: boolean;
  customCapMicros: number | null;
  maxRequestCostMicros?: number | null;
  creditBalanceMicros?: number;
  paidCreditBalanceMicros?: number;
}

export interface QuotaSnapshot {
  planId: PlanId;
  customCapMicros: number | null;
  maxRequestCostMicros: number | null;
  monthlyUsageMicros: number;
  activeReservedMicros: number;
  creditBalanceMicros: number;
  usage5hMicros?: number;
  usage7dMicros?: number;
  reset5hAt?: string | null;
  reset7dAt?: string | null;
}

export interface UsageEventInput {
  userId: string;
  planId: string;
  provider: AiProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  estimated?: boolean;
  aborted?: boolean;
}

export type DetailedReservationResult =
  | { ok: true; reservationId: string }
  | { ok: false; reason: 'monthly_spend_cap_reached' | 'starter_daily_cap_reached' | 'starter_credits_disabled' | 'five_hour_cap_reached' | 'weekly_cap_reached' };

export interface ProxyStore {
  getUserPlan(userId: string): Promise<UserPlanInfo>;
  getQuotaSnapshot?(userId: string): Promise<QuotaSnapshot>;
  getStarterCreditsPolicy?(): Promise<StarterCreditsPolicy>;
  getDailyFreeUsageTotal?(): Promise<number>;
  reserveUsage(userId: string, estimateMicros: number, capMicros: number): Promise<string | null>;
  reserveBudget?(userId: string, estimateMicros: number, baseCapMicros: number): Promise<string | null>;
  reserveBudgetDetailed?(userId: string, estimateMicros: number, baseCapMicros: number, planId: PlanId): Promise<DetailedReservationResult>;
  releaseUsage(reservationId: string): Promise<void>;
  recordUsage(input: UsageEventInput, reservationId?: string): Promise<void>;
}

export class PgProxyStore implements ProxyStore {
  private readonly starterDefaults: StarterCreditsPolicy;

  constructor(
    private readonly pool: pg.Pool,
    starterPolicyDefaults: StarterCreditsPolicy = DEFAULT_STARTER_CREDITS_POLICY,
  ) {
    this.starterDefaults = starterPolicyDefaults;
  }

  private async readStarterPolicy(db: pg.Pool | pg.PoolClient): Promise<StarterCreditsPolicy> {
    const res = await db.query<{ value_json: Partial<StarterCreditsPolicy> }>(
      "SELECT value_json FROM system_settings WHERE key = 'starter_credits_policy'",
    );
    const val = res.rows[0]?.value_json;
    return {
      enabled: typeof val?.enabled === 'boolean' ? val.enabled : this.starterDefaults.enabled,
      starterCreditsMicros:
        typeof val?.starterCreditsMicros === 'number' && Number.isFinite(val.starterCreditsMicros)
          ? Math.max(0, Math.floor(val.starterCreditsMicros))
          : this.starterDefaults.starterCreditsMicros,
      dailyGlobalCapMicros:
        typeof val?.dailyGlobalCapMicros === 'number' && Number.isFinite(val.dailyGlobalCapMicros)
          ? Math.max(0, Math.floor(val.dailyGlobalCapMicros))
          : this.starterDefaults.dailyGlobalCapMicros,
    };
  }

  async getStarterCreditsPolicy(): Promise<StarterCreditsPolicy> {
    return this.readStarterPolicy(this.pool);
  }

  async getDailyFreeUsageTotal(): Promise<number> {
    const res = await this.pool.query<{ total: string }>(
      `SELECT (
         COALESCE((
           SELECT SUM(ue.cost_micros)
           FROM usage_events ue
           WHERE ue.plan_id = 'free'
             AND ue.created_at >= (date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
         ), 0)
         +
         COALESCE((
           SELECT SUM(ur.estimated_micros)
           FROM usage_reservations ur
           LEFT JOIN user_plans up ON up.user_id = ur.user_id
           WHERE COALESCE(up.plan_id, 'free') = 'free'
             AND ur.expires_at > NOW()
         ), 0)
       )::text AS total`,
    );
    return Number(res.rows[0]?.total ?? 0);
  }

  async getUserPlan(userId: string): Promise<UserPlanInfo> {
    const res = await this.pool.query<{
      plan_id: string;
      status: string;
      email_verified: boolean;
      monthly_spend_cap_micros: string | null;
      max_request_cost_micros: string | null;
      credit_balance_micros: string;
      paid_credit_balance_micros: string;
    }>(
      `SELECT COALESCE(p.plan_id, 'free') AS plan_id,
              COALESCE(u.status, 'active') AS status,
              (u.email_verified_at IS NOT NULL) AS email_verified,
              p.monthly_spend_cap_micros,
              p.max_request_cost_micros,
              COALESCE((SELECT SUM(cl.delta_micros) FROM credit_ledger cl WHERE cl.user_id = $1), 0) AS credit_balance_micros,
              COALESCE((SELECT SUM(cl.delta_micros) FROM credit_ledger cl WHERE cl.user_id = $1 AND cl.reason <> 'starter_grant'), 0) AS paid_credit_balance_micros
       FROM (SELECT $1::uuid AS user_id) target
       LEFT JOIN users u ON u.id = target.user_id
       LEFT JOIN user_plans p ON p.user_id = target.user_id`,
      [userId],
    );
    const row = res.rows[0];
    if (!row) {
      return {
        planId: 'free',
        status: 'active',
        emailVerified: false,
        customCapMicros: null,
        maxRequestCostMicros: null,
        creditBalanceMicros: 0,
        paidCreditBalanceMicros: 0,
      };
    }
    const planId = row.plan_id === 'pro' || row.plan_id === 'team' ? row.plan_id : 'free';
    return {
      planId,
      status: row.status === 'suspended' ? 'suspended' : 'active',
      emailVerified: Boolean(row.email_verified),
      customCapMicros: row.monthly_spend_cap_micros != null ? Number(row.monthly_spend_cap_micros) : null,
      maxRequestCostMicros: row.max_request_cost_micros != null ? Number(row.max_request_cost_micros) : null,
      creditBalanceMicros: Number(row.credit_balance_micros ?? 0),
      paidCreditBalanceMicros: Number(row.paid_credit_balance_micros ?? 0),
    };
  }

  async getQuotaSnapshot(userId: string): Promise<QuotaSnapshot> {
    const res = await this.pool.query<{
      plan_id: string;
      monthly_spend_cap_micros: string | null;
      max_request_cost_micros: string | null;
      monthly_usage_micros: string;
      active_reserved_micros: string;
      credit_balance_micros: string;
      usage_5h_micros: string;
      usage_7d_micros: string;
      oldest_5h_at: Date | null;
      oldest_7d_at: Date | null;
    }>(
      `SELECT COALESCE(p.plan_id, 'free') AS plan_id,
              p.monthly_spend_cap_micros,
              p.max_request_cost_micros,
              COALESCE((
                SELECT SUM(cost_micros) FROM usage_events
                WHERE user_id = $1
                  AND created_at >= (date_trunc('month', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
              ), 0) AS monthly_usage_micros,
              COALESCE((
                SELECT SUM(estimated_micros) FROM usage_reservations
                WHERE user_id = $1 AND expires_at > NOW()
              ), 0) AS active_reserved_micros,
              COALESCE((SELECT SUM(delta_micros) FROM credit_ledger WHERE user_id = $1), 0) AS credit_balance_micros,
              COALESCE((
                SELECT SUM(cost_micros) FROM usage_events
                WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '5 hours'
              ), 0) AS usage_5h_micros,
              COALESCE((
                SELECT SUM(cost_micros) FROM usage_events
                WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '7 days'
              ), 0) AS usage_7d_micros,
              (
                SELECT MIN(created_at) FROM usage_events
                WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '5 hours'
              ) AS oldest_5h_at,
              (
                SELECT MIN(created_at) FROM usage_events
                WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '7 days'
              ) AS oldest_7d_at
       FROM (SELECT $1::uuid AS user_id) target
       LEFT JOIN user_plans p ON p.user_id = target.user_id`,
      [userId],
    );
    const row = res.rows[0];
    const planId = row?.plan_id === 'pro' || row?.plan_id === 'team' ? row.plan_id : 'free';
    const reset5hAt = row?.oldest_5h_at
      ? new Date(new Date(row.oldest_5h_at).getTime() + 5 * 60 * 60 * 1000).toISOString()
      : null;
    const reset7dAt = row?.oldest_7d_at
      ? new Date(new Date(row.oldest_7d_at).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
      : null;
    return {
      planId,
      customCapMicros: row?.monthly_spend_cap_micros != null ? Number(row.monthly_spend_cap_micros) : null,
      maxRequestCostMicros: row?.max_request_cost_micros != null ? Number(row.max_request_cost_micros) : null,
      monthlyUsageMicros: Number(row?.monthly_usage_micros ?? 0),
      activeReservedMicros: Number(row?.active_reserved_micros ?? 0),
      creditBalanceMicros: Number(row?.credit_balance_micros ?? 0),
      usage5hMicros: Number(row?.usage_5h_micros ?? 0),
      usage7dMicros: Number(row?.usage_7d_micros ?? 0),
      reset5hAt,
      reset7dAt,
    };
  }

  async reserveUsage(userId: string, estimateMicros: number, capMicros: number): Promise<string | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
      await client.query('DELETE FROM usage_reservations WHERE user_id = $1 AND expires_at <= NOW()', [userId]);
      const res = await client.query(
        `SELECT (
           SELECT COALESCE(SUM(cost_micros), 0) FROM usage_events WHERE user_id = $1
           AND created_at >= (date_trunc('month', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
         ) + (
           SELECT COALESCE(SUM(estimated_micros), 0) FROM usage_reservations WHERE user_id = $1
         ) AS total`,
        [userId],
      );
      let id: string | null = null;
      if (Number(res.rows[0].total) + estimateMicros <= capMicros) {
        id = randomUUID();
        await client.query('INSERT INTO usage_reservations (id, user_id, estimated_micros) VALUES ($1, $2, $3)', [id, userId, estimateMicros]);
      }
      await client.query('COMMIT');
      return id;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async reserveBudgetDetailed(
    userId: string,
    estimateMicros: number,
    baseCapMicros: number,
    planId: PlanId,
  ): Promise<DetailedReservationResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
      await client.query('DELETE FROM usage_reservations WHERE user_id = $1 AND expires_at <= NOW()', [userId]);

      const res = await client.query<{
        used_and_reserved: string;
        usage_5h_micros: string;
        usage_7d_micros: string;
        active_reserved_micros: string;
        custom_cap_micros: string | null;
        credit_balance_micros: string;
        paid_credit_balance_micros: string;
      }>(
        `SELECT (
           COALESCE((
             SELECT SUM(cost_micros) FROM usage_events WHERE user_id = $1
             AND created_at >= (date_trunc('month', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
           ), 0) + COALESCE((
             SELECT SUM(estimated_micros) FROM usage_reservations WHERE user_id = $1
           ), 0)
         ) AS used_and_reserved,
         COALESCE((
           SELECT SUM(cost_micros) FROM usage_events
           WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '5 hours'
         ), 0) AS usage_5h_micros,
         COALESCE((
           SELECT SUM(cost_micros) FROM usage_events
           WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '7 days'
         ), 0) AS usage_7d_micros,
         COALESCE((
           SELECT SUM(estimated_micros) FROM usage_reservations WHERE user_id = $1
         ), 0) AS active_reserved_micros,
         (SELECT monthly_spend_cap_micros FROM user_plans WHERE user_id = $1) AS custom_cap_micros,
         COALESCE((SELECT SUM(delta_micros) FROM credit_ledger WHERE user_id = $1 AND reason <> 'subscription_grant'), 0) AS credit_balance_micros,
         COALESCE((SELECT SUM(delta_micros) FROM credit_ledger WHERE user_id = $1 AND reason NOT IN ('starter_grant', 'subscription_grant')), 0) AS paid_credit_balance_micros`,
        [userId],
      );
      const row = res.rows[0];
      const customCap = row?.custom_cap_micros != null ? Number(row.custom_cap_micros) : null;
      const monthlyCap = customCap ?? baseCapMicros;
      const credits = Number(row?.credit_balance_micros ?? 0);
      const paidCredits = Number(row?.paid_credit_balance_micros ?? 0);

      if (planId === 'free') {
        const starterPolicy = await this.readStarterPolicy(client);
        if (!starterPolicy.enabled && paidCredits <= 0 && (customCap ?? 0) <= 0) {
          await client.query('ROLLBACK');
          return { ok: false, reason: 'starter_credits_disabled' };
        }
        await client.query("SELECT pg_advisory_xact_lock(hashtext('cactusclaw:free_daily_cap'))");
        const dailyRes = await client.query<{ daily_total: string }>(
          `SELECT (
             COALESCE((
               SELECT SUM(ue.cost_micros)
               FROM usage_events ue
               WHERE ue.plan_id = 'free'
                 AND ue.created_at >= (date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
             ), 0)
             +
             COALESCE((
               SELECT SUM(ur.estimated_micros)
               FROM usage_reservations ur
               LEFT JOIN user_plans up ON up.user_id = ur.user_id
               WHERE COALESCE(up.plan_id, 'free') = 'free'
                 AND ur.expires_at > NOW()
             ), 0)
           )::text AS daily_total`,
        );
        const dailyTotal = Number(dailyRes.rows[0]?.daily_total ?? 0);
        if (dailyTotal + estimateMicros > starterPolicy.dailyGlobalCapMicros) {
          await client.query('ROLLBACK');
          return { ok: false, reason: 'starter_daily_cap_reached' };
        }
      }

      const effectiveCap = Math.max(0, monthlyCap + credits);
      const usedAndReserved = Number(row?.used_and_reserved ?? 0);
      const activeReserved = Number(row?.active_reserved_micros ?? 0);
      const usage5h = Number(row?.usage_5h_micros ?? 0) + activeReserved;
      const usage7d = Number(row?.usage_7d_micros ?? 0) + activeReserved;
      const planPolicy = PLAN_POLICIES[planId];
      const fiveHourCap = Math.max(0, planPolicy.fiveHourCapMicros + Math.max(0, paidCredits));
      const weeklyCap = Math.max(0, planPolicy.weeklyCapMicros + Math.max(0, paidCredits));

      if (usage5h + estimateMicros > fiveHourCap) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'five_hour_cap_reached' };
      }
      if (usage7d + estimateMicros > weeklyCap) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'weekly_cap_reached' };
      }
      if ((planId === 'free' && effectiveCap <= 0) || usedAndReserved + estimateMicros > effectiveCap) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'monthly_spend_cap_reached' };
      }

      const reservationId = randomUUID();
      await client.query('INSERT INTO usage_reservations (id, user_id, estimated_micros) VALUES ($1, $2, $3)', [
        reservationId,
        userId,
        estimateMicros,
      ]);
      await client.query('COMMIT');
      return { ok: true, reservationId };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async reserveBudget(userId: string, estimateMicros: number, baseCapMicros: number): Promise<string | null> {
    const planInfo = await this.getUserPlan(userId);
    const result = await this.reserveBudgetDetailed(userId, estimateMicros, baseCapMicros, planInfo.planId);
    return result.ok ? result.reservationId : null;
  }

  async releaseUsage(reservationId: string): Promise<void> {
    await this.pool.query('DELETE FROM usage_reservations WHERE id = $1', [reservationId]);
  }

  async recordUsage(input: UsageEventInput, reservationId?: string): Promise<void> {
    await this.pool.query(
      `WITH finalize_reservation AS (DELETE FROM usage_reservations WHERE id = $11 AND user_id = $2)
       INSERT INTO usage_events (id, user_id, plan_id, provider, model, input_tokens, output_tokens, cost_micros, estimated, aborted)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        randomUUID(),
        input.userId,
        input.planId,
        input.provider,
        input.model,
        input.inputTokens,
        input.outputTokens,
        input.costMicros,
        Boolean(input.estimated),
        Boolean(input.aborted),
        reservationId ?? null,
      ],
    );
  }
}
