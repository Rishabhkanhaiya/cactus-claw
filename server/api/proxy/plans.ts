export type PlanId = 'free' | 'pro' | 'team';
export type AiProvider = 'anthropic' | 'openai' | 'gemini';

export interface PlanPolicy {
  id: PlanId;
  rpmLimit: number;
  monthlySpendCapMicros: number;
  allowedModels: ReadonlySet<string>;
}

// 1 USD = 1,000,000 micros
export const PLAN_POLICIES: Record<PlanId, PlanPolicy> = {
  free: {
    id: 'free',
    rpmLimit: 10,
    monthlySpendCapMicros: 2_000_000, // $2.00/month
    allowedModels: new Set(['gpt-4o-mini', 'gemini-2.5-flash', 'claude-3-5-haiku-latest']),
  },
  pro: {
    id: 'pro',
    rpmLimit: 60,
    monthlySpendCapMicros: 25_000_000, // $25.00/month
    allowedModels: new Set([
      'gpt-4o-mini',
      'gpt-4o',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'claude-3-5-haiku-latest',
      'claude-sonnet-4-20250514',
    ]),
  },
  team: {
    id: 'team',
    rpmLimit: 180,
    monthlySpendCapMicros: 100_000_000, // $100.00/month
    allowedModels: new Set([
      'gpt-4o-mini',
      'gpt-4o',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'claude-3-5-haiku-latest',
      'claude-sonnet-4-20250514',
    ]),
  },
};

export function resolvePlanPolicy(planId: string): PlanPolicy {
  if (planId === 'pro' || planId === 'team') return PLAN_POLICIES[planId];
  return PLAN_POLICIES.free;
}

// Conservative per-1M-token rates in micros (1 USD = 1,000,000 micros)
const MODEL_RATES_PER_1M: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 150_000, output: 600_000 },
  'gpt-4o': { input: 2_500_000, output: 10_000_000 },
  'gemini-2.5-flash': { input: 150_000, output: 600_000 },
  'gemini-2.5-pro': { input: 1_250_000, output: 10_000_000 },
  'claude-3-5-haiku-latest': { input: 800_000, output: 4_000_000 },
  'claude-sonnet-4-20250514': { input: 3_000_000, output: 15_000_000 },
};

export function estimateCostMicros(model: string, inputTokens: number, outputTokens: number): number {
  const rate = MODEL_RATES_PER_1M[model] ?? { input: 3_000_000, output: 15_000_000 };
  const inCost = Math.ceil((Math.max(0, inputTokens) * rate.input) / 1_000_000);
  const outCost = Math.ceil((Math.max(0, outputTokens) * rate.output) / 1_000_000);
  return inCost + outCost;
}
