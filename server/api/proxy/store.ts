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
  getMonthlySpendMicros(userId: string, now?: Date): Promise<number>;
  recordUsage(input: UsageEventInput): Promise<void>;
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

  async getMonthlySpendMicros(userId: string, now = new Date()): Promise<number> {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const res = await this.pool.query(
      'SELECT COALESCE(SUM(cost_micros), 0) AS total FROM usage_events WHERE user_id = $1 AND created_at >= $2',
      [userId, monthStart],
    );
    return Number(res.rows[0]?.total ?? 0);
  }

  async recordUsage(input: UsageEventInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO usage_events (id, user_id, plan_id, provider, model, input_tokens, output_tokens, cost_micros)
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
      ],
    );
  }
}
