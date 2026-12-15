import { randomUUID } from 'node:crypto';

import type pg from 'pg';

import type { AiProvider, PlanId } from './plans.js';

export interface UserPlanInfo {
  planId: PlanId;
  customCapMicros: number | null;
}

export interface UsageEventInput {
  userId: string;
  planId: string;
  provider: AiProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}

export interface ProxyStore {
  getUserPlan(userId: string): Promise<UserPlanInfo>;
  reserveUsage(userId: string, estimateMicros: number, capMicros: number): Promise<string | null>;
  releaseUsage(reservationId: string): Promise<void>;
  recordUsage(input: UsageEventInput, reservationId?: string): Promise<void>;
}

export class PgProxyStore implements ProxyStore {
  constructor(private readonly pool: pg.Pool) {}

  async getUserPlan(userId: string): Promise<UserPlanInfo> {
    const res = await this.pool.query(
      'SELECT plan_id, monthly_spend_cap_micros FROM user_plans WHERE user_id = $1',
      [userId],
    );
    const row = res.rows[0];
    if (!row) return { planId: 'free', customCapMicros: null };
    const planId = row.plan_id === 'pro' || row.plan_id === 'team' ? row.plan_id : 'free';
    return {
      planId,
      customCapMicros: row.monthly_spend_cap_micros != null ? Number(row.monthly_spend_cap_micros) : null,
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

  async releaseUsage(reservationId: string): Promise<void> {
    await this.pool.query('DELETE FROM usage_reservations WHERE id = $1', [reservationId]);
  }

  async recordUsage(input: UsageEventInput, reservationId?: string): Promise<void> {
    await this.pool.query(
      `WITH finalize_reservation AS (DELETE FROM usage_reservations WHERE id = $9 AND user_id = $2)
       INSERT INTO usage_events (id, user_id, plan_id, provider, model, input_tokens, output_tokens, cost_micros)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        randomUUID(),
        input.userId,
        input.planId,
        input.provider,
        input.model,
        input.inputTokens,
        input.outputTokens,
        input.costMicros,
        reservationId ?? null,
      ],
    );
  }
}
