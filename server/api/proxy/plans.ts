import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type PlanId = 'free' | 'pro' | 'team';
export type AiProvider = 'anthropic' | 'openai' | 'gemini' | 'bharatrouter';

export interface ModelCatalogEntry {
  id: string;
  provider: AiProvider;
  displayName?: string;
  apiFormat?: 'openai' | 'anthropic';
  contextWindow?: number;
  maxTokens?: number;
  inputMicrosPer1M: number;
  outputMicrosPer1M: number;
  plans: readonly PlanId[];
  enabled?: boolean;
}

export interface PlanPolicy {
  id: PlanId;
  rpmLimit: number;
  fiveHourCapMicros: number;
  weeklyCapMicros: number;
  monthlySpendCapMicros: number;
  maxRequestCostMicros: number;
  allowedModels: ReadonlySet<string>;
}

interface SharedPlanEntry {
  id: string;
  rpmLimit: number | null;
  fiveHourCapMicros?: number | null;
  weeklyCapMicros?: number | null;
  monthlySpendCapMicros: number | null;
  maxRequestCostMicros: number | null;
}

function loadSharedPlanPolicies(): Record<PlanId, PlanPolicy> {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../../../shared/plans.json'),
    path.resolve(__dirname, '../../../../shared/plans.json'),
    path.resolve(process.cwd(), '../shared/plans.json'),
    path.resolve(process.cwd(), 'shared/plans.json'),
  ];
  const fallback: Record<PlanId, PlanPolicy> = {
    free: { id: 'free', rpmLimit: 10, fiveHourCapMicros: 100_000, weeklyCapMicros: 250_000, monthlySpendCapMicros: 0, maxRequestCostMicros: 250_000, allowedModels: new Set() },
    pro: { id: 'pro', rpmLimit: 60, fiveHourCapMicros: 3_000_000, weeklyCapMicros: 12_000_000, monthlySpendCapMicros: 25_000_000, maxRequestCostMicros: 2_000_000, allowedModels: new Set() },
    team: { id: 'team', rpmLimit: 180, fiveHourCapMicros: 10_000_000, weeklyCapMicros: 40_000_000, monthlySpendCapMicros: 100_000_000, maxRequestCostMicros: 5_000_000, allowedModels: new Set() },
  };
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as { plans?: SharedPlanEntry[] };
      if (!Array.isArray(parsed.plans)) continue;
      const out = { ...fallback };
      for (const item of parsed.plans) {
        if (item.id === 'free' || item.id === 'pro' || item.id === 'team') {
          out[item.id] = {
            id: item.id,
            rpmLimit: typeof item.rpmLimit === 'number' ? item.rpmLimit : fallback[item.id].rpmLimit,
            fiveHourCapMicros:
              typeof item.fiveHourCapMicros === 'number'
                ? item.fiveHourCapMicros
                : fallback[item.id].fiveHourCapMicros,
            weeklyCapMicros:
              typeof item.weeklyCapMicros === 'number'
                ? item.weeklyCapMicros
                : fallback[item.id].weeklyCapMicros,
            monthlySpendCapMicros:
              typeof item.monthlySpendCapMicros === 'number'
                ? item.monthlySpendCapMicros
                : fallback[item.id].monthlySpendCapMicros,
            maxRequestCostMicros:
              typeof item.maxRequestCostMicros === 'number'
                ? item.maxRequestCostMicros
                : fallback[item.id].maxRequestCostMicros,
            allowedModels: new Set(),
          };
        }
      }
      return out;
    } catch {
      // fall through to next candidate
    }
  }
  return fallback;
}

// 1 USD = 1,000,000 micros. Default model lists remain EMPTY until configured
// via CACTUS_MODEL_CATALOG_JSON (or runtime catalog config) and verified.
export const PLAN_POLICIES: Record<PlanId, PlanPolicy> = loadSharedPlanPolicies();

export const DEFAULT_BHARATROUTER_MODELS: ModelCatalogEntry[] = [
  {
    id: 'moonshotai/kimi-k2-instruct',
    provider: 'bharatrouter',
    displayName: 'Kimi K2',
    apiFormat: 'openai',
    contextWindow: 131072,
    maxTokens: 16384,
    inputMicrosPer1M: 600_000,
    outputMicrosPer1M: 2_500_000,
    plans: ['pro', 'team'],
    enabled: true,
  },
  {
    id: 'deepseek/deepseek-chat-v3-0324',
    provider: 'bharatrouter',
    displayName: 'DeepSeek V3',
    apiFormat: 'openai',
    contextWindow: 131072,
    maxTokens: 16384,
    inputMicrosPer1M: 300_000,
    outputMicrosPer1M: 1_200_000,
    plans: ['free', 'pro', 'team'],
    enabled: true,
  },
  {
    id: 'qwen/qwen3-235b-a22b',
    provider: 'bharatrouter',
    displayName: 'Qwen3 235B',
    apiFormat: 'openai',
    contextWindow: 131072,
    maxTokens: 16384,
    inputMicrosPer1M: 400_000,
    outputMicrosPer1M: 1_600_000,
    plans: ['pro', 'team'],
    enabled: true,
  },
];

export function loadModelCatalogFromEnv(
  rawJson?: string,
  options: { enableBharatRouter?: boolean } = {},
): ModelCatalogEntry[] {
  const enableBharatRouter = options.enableBharatRouter ?? process.env.ENABLE_BHARATROUTER === 'true';
  const trimmed = (rawJson ?? '').trim();
  if (!trimmed) {
    return enableBharatRouter ? [...DEFAULT_BHARATROUTER_MODELS] : [];
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (!Array.isArray(parsed)) {
    throw new Error('CACTUS_MODEL_CATALOG_JSON must be a JSON array');
  }
  const catalog: ModelCatalogEntry[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const provider = rec.provider;
    const input = Number(rec.inputMicrosPer1M);
    const output = Number(rec.outputMicrosPer1M);
    if (
      !id
      || (provider !== 'openai' && provider !== 'anthropic' && provider !== 'gemini' && provider !== 'bharatrouter')
    ) {
      throw new Error(`Invalid model catalog entry: ${JSON.stringify(item)}`);
    }
    if (provider === 'bharatrouter' && !enableBharatRouter) {
      continue;
    }
    if (!Number.isFinite(input) || input < 0 || !Number.isFinite(output) || output < 0) {
      throw new Error(`Invalid rates for model "${id}"`);
    }
    const rawPlans = Array.isArray(rec.plans) ? rec.plans : ['free', 'pro', 'team'];
    const plans = rawPlans.filter((p): p is PlanId => p === 'free' || p === 'pro' || p === 'team');
    const apiFormat = rec.apiFormat === 'openai' || rec.apiFormat === 'anthropic' ? rec.apiFormat : undefined;
    const contextWindow = typeof rec.contextWindow === 'number' && Number.isFinite(rec.contextWindow) && rec.contextWindow > 0
      ? Math.floor(rec.contextWindow)
      : undefined;
    const maxTokens = typeof rec.maxTokens === 'number' && Number.isFinite(rec.maxTokens) && rec.maxTokens > 0
      ? Math.floor(rec.maxTokens)
      : undefined;
    catalog.push({
      id,
      provider,
      ...(typeof rec.displayName === 'string' && rec.displayName.trim() ? { displayName: rec.displayName.trim() } : {}),
      ...(apiFormat ? { apiFormat } : {}),
      ...(contextWindow ? { contextWindow } : {}),
      ...(maxTokens ? { maxTokens } : {}),
      inputMicrosPer1M: input,
      outputMicrosPer1M: output,
      plans: plans.length > 0 ? plans : ['pro', 'team'],
      enabled: rec.enabled !== false,
    });
  }
  return catalog;
}

export function resolvePlanPolicy(
  planId: string,
  catalog: readonly ModelCatalogEntry[] = [],
): PlanPolicy {
  const base = planId === 'pro' || planId === 'team' ? PLAN_POLICIES[planId] : PLAN_POLICIES.free;
  const allowedModels = new Set<string>(base.allowedModels);
  for (const entry of catalog) {
    if (entry.enabled === false) continue;
    if (entry.plans.includes(base.id)) {
      allowedModels.add(entry.id);
    }
  }
  return {
    ...base,
    allowedModels,
  };
}

export function findCatalogModel(
  modelId: string,
  catalog: readonly ModelCatalogEntry[] = [],
): ModelCatalogEntry | undefined {
  return catalog.find((entry) => entry.enabled !== false && entry.id === modelId);
}

const CONSERVATIVE_FALLBACK_RATE = { input: 3_000_000, output: 15_000_000 };

export function estimateCostMicros(
  model: string,
  inputTokens: number,
  outputTokens: number,
  catalog: readonly ModelCatalogEntry[] = [],
): number {
  const entry = catalog.find((m) => m.id === model);
  const rate = entry
    ? { input: entry.inputMicrosPer1M, output: entry.outputMicrosPer1M }
    : CONSERVATIVE_FALLBACK_RATE;
  const inCost = Math.ceil((Math.max(0, inputTokens) * rate.input) / 1_000_000);
  const outCost = Math.ceil((Math.max(0, outputTokens) * rate.output) / 1_000_000);
  return inCost + outCost;
}

export interface ProviderModelValidationResult {
  validModels: ModelCatalogEntry[];
  invalidModels: Array<{ id: string; provider: AiProvider; reason: string }>;
  checkedProviders: AiProvider[];
}

export async function validateModelCatalogAgainstProviders(
  catalog: readonly ModelCatalogEntry[],
  providerKeys: Partial<Record<AiProvider, string | undefined>>,
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderModelValidationResult> {
  if (catalog.length === 0) {
    return { validModels: [], invalidModels: [], checkedProviders: [] };
  }

  const providerSets = new Map<AiProvider, Set<string>>();
  const providerErrors = new Map<AiProvider, string>();
  const checkedProviders: AiProvider[] = [];
  const providersNeeded = [...new Set(catalog.filter((m) => m.enabled !== false).map((m) => m.provider))];

  for (const provider of providersNeeded) {
    const key = providerKeys[provider]?.trim();
    if (!key) continue;
    checkedProviders.push(provider);
    try {
      let url = '';
      const headers: Record<string, string> = {};
      if (provider === 'openai') {
        url = 'https://api.openai.com/v1/models';
        headers.authorization = `Bearer ${key}`;
      } else if (provider === 'bharatrouter') {
        url = 'https://api.bharatrouter.com/v1/models';
        headers.authorization = `Bearer ${key}`;
      } else if (provider === 'anthropic') {
        url = 'https://api.anthropic.com/v1/models';
        headers['x-api-key'] = key;
        headers['anthropic-version'] = '2023-06-01';
      } else {
        url = 'https://generativelanguage.googleapis.com/v1beta/models';
        headers['x-goog-api-key'] = key;
      }

      const resp = await fetchImpl(url, { headers, signal: AbortSignal.timeout(15_000) });
      if (!resp.ok) {
        providerErrors.set(provider, `HTTP ${resp.status} listing ${provider} models`);
        continue;
      }
      const data = (await resp.json()) as { data?: Array<{ id?: string }>; models?: Array<{ name?: string }> };
      const ids = new Set<string>();
      if (provider === 'gemini') {
        for (const m of data.models ?? []) {
          if (typeof m.name === 'string' && m.name.trim()) {
            ids.add(m.name.replace(/^models\//, '').trim());
          }
        }
      } else {
        for (const m of data.data ?? []) {
          if (typeof m.id === 'string' && m.id.trim()) {
            ids.add(m.id.trim());
          }
        }
      }
      providerSets.set(provider, ids);
    } catch (err) {
      providerErrors.set(provider, err instanceof Error ? err.message : String(err));
    }
  }

  const validModels: ModelCatalogEntry[] = [];
  const invalidModels: Array<{ id: string; provider: AiProvider; reason: string }> = [];

  for (const entry of catalog) {
    if (entry.enabled === false) continue;
    const err = providerErrors.get(entry.provider);
    if (err) {
      invalidModels.push({ id: entry.id, provider: entry.provider, reason: err });
      continue;
    }
    const availableIds = providerSets.get(entry.provider);
    if (!availableIds) {
      // Provider API key not configured at this boot; keep unverified entry disabled if key missing? No, caller decides.
      validModels.push(entry);
      continue;
    }
    if (!availableIds.has(entry.id)) {
      invalidModels.push({ id: entry.id, provider: entry.provider, reason: 'model_not_found_at_provider' });
      continue;
    }
    validModels.push(entry);
  }

  return { validModels, invalidModels, checkedProviders };
}
