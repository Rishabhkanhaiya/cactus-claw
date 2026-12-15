import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { authenticateRequest } from '../auth/routes.js';
import { type AiProvider, estimateCostMicros, resolvePlanPolicy } from './plans.js';
import type { ProxyStore } from './store.js';

export interface ProviderKeys {
  anthropic?: string;
  openai?: string;
  gemini?: string;
}

export interface RateLimiter {
  consume(userId: string, limitPerMinute: number): Promise<boolean>;
}

export class InMemoryRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  async consume(userId: string, limitPerMinute: number): Promise<boolean> {
    const now = Date.now();
    const cur = this.windows.get(userId);
    if (!cur || cur.resetAt <= now) {
      this.windows.set(userId, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (cur.count >= limitPerMinute) return false;
    cur.count += 1;
    return true;
  }
}

export type TaskKind = 'quick' | 'standard' | 'research' | 'multi_step';
export type ProxyErrorCategory = 'provider_unavailable' | 'agent_failed';

export interface TimeoutBudget {
  perStepMs: number;
  totalMs: number;
}

export interface RetryProgressEvent {
  stage: 'attempt' | 'retrying' | 'exhausted';
  taskKind: TaskKind;
  attempt: number;
  maxAttempts: number;
  delayMs?: number;
  status?: number;
  reason?: string;
}

export function resolveTimeoutBudget(taskKind: TaskKind): TimeoutBudget {
  switch (taskKind) {
    case 'quick':
      return { perStepMs: 15_000, totalMs: 30_000 };
    case 'research':
      return { perStepMs: 45_000, totalMs: 180_000 };
    case 'multi_step':
      return { perStepMs: 60_000, totalMs: 240_000 };
    case 'standard':
    default:
      return { perStepMs: 30_000, totalMs: 90_000 };
  }
}

export interface ProxyRoutesOptions {
  store: ProxyStore;
  sessionSecret: string;
  providerKeys: ProviderKeys;
  tavilyApiKey?: string;
  rateLimiter?: RateLimiter;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  randomImpl?: () => number;
  nowImpl?: () => number;
  onProgress?: (event: RetryProgressEvent) => void;
}

export function computeJitteredBackoffMs(
  attempt: number,
  retryAfterHeader: string | null,
  randomFn: () => number = Math.random,
): number {
  const retryAfterSec = Number(retryAfterHeader);
  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return Math.min(Math.round(retryAfterSec * 1000), 10_000);
  }
  const baseMs = 500 * 2 ** attempt;
  const jitterFactor = 0.5 + randomFn() * 0.5;
  return Math.min(Math.floor(baseMs * jitterFactor), 10_000);
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function formatProviderExhaustedMessage(status: number, attempts: number, isTimeout: boolean): string {
  if (isTimeout || status === 504) {
    return `The AI provider timed out after ${attempts} attempt(s). Please try again or split the task into smaller steps.`;
  }
  if (status === 429) {
    return `The AI provider rate-limited or ran out of quota (HTTP 429) after ${attempts} attempt(s). Please wait a moment or check your plan/billing.`;
  }
  return `The AI provider is temporarily unavailable (HTTP ${status}) after ${attempts} attempt(s). Please try again shortly.`;
}

interface RetryResult {
  resp?: Response;
  attempts: number;
  timedOut: boolean;
  networkError?: string;
}

async function fetchWithRetry(opts: {
  fetchFn: typeof fetch;
  sleepFn: (ms: number) => Promise<void>;
  randomFn: () => number;
  nowFn: () => number;
  url: string;
  init: RequestInit;
  taskKind: TaskKind;
  budget: TimeoutBudget;
  maxRetries?: number;
  onProgress?: (event: RetryProgressEvent) => void;
}): Promise<RetryResult> {
  const maxRetries = opts.maxRetries ?? 2;
  const maxAttempts = maxRetries + 1;
  const startedAt = opts.nowFn();
  let lastResp: Response | undefined;
  let lastErrorMsg: string | undefined;
  let timedOut = false;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const elapsedMs = opts.nowFn() - startedAt;
    const remainingMs = opts.budget.totalMs - elapsedMs;
    if (remainingMs <= 0) {
      timedOut = true;
      return { attempts: attempt, timedOut: true, networkError: 'total_timeout_budget_exceeded' };
    }

    const stepTimeoutMs = Math.min(opts.budget.perStepMs, remainingMs);
    opts.onProgress?.({ stage: 'attempt', taskKind: opts.taskKind, attempt: attempt + 1, maxAttempts });

    try {
      const resp = await opts.fetchFn(opts.url, {
        ...opts.init,
        signal: AbortSignal.timeout(stepTimeoutMs),
      });
      lastResp = resp;
      if (isRetryableStatus(resp.status) && attempt < maxRetries) {
        const delayMs = computeJitteredBackoffMs(attempt, resp.headers.get('retry-after'), opts.randomFn);
        if (opts.nowFn() - startedAt + delayMs >= opts.budget.totalMs) {
          return { resp, attempts: attempt + 1, timedOut: true };
        }
        opts.onProgress?.({
          stage: 'retrying',
          taskKind: opts.taskKind,
          attempt: attempt + 1,
          maxAttempts,
          delayMs,
          status: resp.status,
          reason: `http_${resp.status}`,
        });
        await opts.sleepFn(delayMs);
        continue;
      }
      return { resp, attempts: attempt + 1, timedOut: false };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeoutErr =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout|aborted/i.test(msg));
      lastErrorMsg = msg;
      timedOut = isTimeoutErr;
      if (attempt < maxRetries) {
        const delayMs = computeJitteredBackoffMs(attempt, null, opts.randomFn);
        if (opts.nowFn() - startedAt + delayMs >= opts.budget.totalMs) {
          return { attempts: attempt + 1, timedOut: true, networkError: msg };
        }
        opts.onProgress?.({
          stage: 'retrying',
          taskKind: opts.taskKind,
          attempt: attempt + 1,
          maxAttempts,
          delayMs,
          reason: isTimeoutErr ? 'step_timeout' : 'network_error',
        });
        await opts.sleepFn(delayMs);
        continue;
      }
      return { attempts: attempt + 1, timedOut: isTimeoutErr, networkError: msg };
    }
  }

  return { resp: lastResp, attempts: maxAttempts, timedOut, networkError: lastErrorMsg };
}

const SearchBody = z.object({
  query: z.string().min(1).max(500),
  maxResults: z.number().int().min(1).max(10).default(5),
});

const ChatMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().min(1).max(200_000),
});

const ChatCompletionBody = z.object({
  provider: z.enum(['openai', 'anthropic', 'gemini']),
  model: z.string().min(1).max(120),
  stream: z.boolean().default(false),
  taskKind: z.enum(['quick', 'standard', 'research', 'multi_step']).default('standard'),
  maxTokens: z.number().int().min(1).max(65_536).optional(),
  messages: z.array(ChatMessageSchema).min(1).max(200),
});

function buildUpstreamRequest(
  provider: AiProvider,
  apiKey: string,
  body: z.infer<typeof ChatCompletionBody>,
): { url: string; init: RequestInit } {
  if (provider === 'openai') {
    return {
      url: 'https://api.openai.com/v1/chat/completions',
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: body.model,
          stream: body.stream,
          max_tokens: body.maxTokens,
          messages: body.messages,
          ...(body.stream ? { stream_options: { include_usage: true } } : {}),
        }),
      },
    };
  }

  if (provider === 'anthropic') {
    const system = body.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const messages = body.messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
    return {
      url: 'https://api.anthropic.com/v1/messages',
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: body.model,
          stream: body.stream,
          max_tokens: body.maxTokens ?? 4096,
          ...(system ? { system } : {}),
          messages,
        }),
      },
    };
  }

  const endpoint = body.stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(body.model)}:${endpoint}`,
    init: {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: body.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
      }),
    },
  };
}

function extractUsageTokens(provider: AiProvider, json: Record<string, unknown>): { inputTokens: number; outputTokens: number } {
  if (provider === 'openai') {
    const u = json.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
    return { inputTokens: Number(u?.prompt_tokens ?? 0), outputTokens: Number(u?.completion_tokens ?? 0) };
  }
  if (provider === 'anthropic') {
    const u = json.usage as { input_tokens?: number; output_tokens?: number } | undefined;
    return { inputTokens: Number(u?.input_tokens ?? 0), outputTokens: Number(u?.output_tokens ?? 0) };
  }
  const u = json.usageMetadata as { promptTokenCount?: number; candidatesTokenCount?: number } | undefined;
  return { inputTokens: Number(u?.promptTokenCount ?? 0), outputTokens: Number(u?.candidatesTokenCount ?? 0) };
}

export async function registerProxyRoutes(app: FastifyInstance, opts: ProxyRoutesOptions): Promise<void> {
  const limiter = opts.rateLimiter ?? new InMemoryRateLimiter();
  const fetchFn = opts.fetchImpl ?? fetch;
  const sleepFn = opts.sleepImpl ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const randomFn = opts.randomImpl ?? Math.random;
  const nowFn = opts.nowImpl ?? Date.now;

  app.post('/v1/ai/chat/completions', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;

    const parsed = ChatCompletionBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });

    const { provider, model, stream } = parsed.data;
    const planInfo = await opts.store.getUserPlan(claims.sub);
    const policy = resolvePlanPolicy(planInfo.planId);

    if (!policy.allowedModels.has(model)) {
      return reply.code(403).send({ error: 'model_not_allowed_for_plan', plan: policy.id, model });
    }

    const withinRateLimit = await limiter.consume(claims.sub, policy.rpmLimit);
    if (!withinRateLimit) {
      return reply.code(429).send({ error: 'rate_limit_exceeded' });
    }

    const cap = planInfo.customCapMicros ?? policy.monthlySpendCapMicros;
    const currentSpend = await opts.store.getMonthlySpendMicros(claims.sub);
    if (currentSpend >= cap) {
      return reply.code(402).send({ error: 'monthly_spend_cap_reached' });
    }

    const apiKey = opts.providerKeys[provider];
    if (!apiKey) {
      return reply.code(503).send({ error: 'provider_not_configured', provider });
    }

    const upstream = buildUpstreamRequest(provider, apiKey, parsed.data);
    const budget = resolveTimeoutBudget(parsed.data.taskKind);
    const emitProgress = (ev: RetryProgressEvent) => {
      req.log.info(ev, 'ai proxy progress');
      opts.onProgress?.(ev);
    };

    if (stream) {
      const upstreamResp = await fetchFn(upstream.url, {
        ...upstream.init,
        signal: AbortSignal.timeout(budget.totalMs),
      });
      if (!upstreamResp.ok) {
        const errorCategory: ProxyErrorCategory = isRetryableStatus(upstreamResp.status)
          ? 'provider_unavailable'
          : 'agent_failed';
        req.log.warn({ userId: claims.sub, provider, model, status: upstreamResp.status, errorCategory }, 'ai proxy stream error');
        return reply.code(upstreamResp.status).send({
          error: errorCategory,
          errorCategory,
          retryable: isRetryableStatus(upstreamResp.status),
          status: upstreamResp.status,
          message: formatProviderExhaustedMessage(upstreamResp.status, 1, false),
        });
      }
      // Continue below with streaming response
      var finalUpstreamResp = upstreamResp;
    } else {
      const result = await fetchWithRetry({
        fetchFn,
        sleepFn,
        randomFn,
        nowFn,
        url: upstream.url,
        init: upstream.init,
        taskKind: parsed.data.taskKind,
        budget,
        onProgress: emitProgress,
      });

      if (!result.resp) {
        emitProgress({ stage: 'exhausted', taskKind: parsed.data.taskKind, attempt: result.attempts, maxAttempts: 3, status: 504, reason: result.networkError });
        req.log.warn({ userId: claims.sub, provider, model, attempts: result.attempts, timedOut: result.timedOut, errorCategory: 'provider_unavailable' }, 'ai proxy provider unavailable');
        return reply.code(504).send({
          error: 'provider_unavailable',
          errorCategory: 'provider_unavailable',
          retryable: true,
          attempts: result.attempts,
          message: formatProviderExhaustedMessage(504, result.attempts, result.timedOut),
        });
      }

      if (!result.resp.ok) {
        const isProvUnavailable = isRetryableStatus(result.resp.status);
        const errorCategory: ProxyErrorCategory = isProvUnavailable ? 'provider_unavailable' : 'agent_failed';
        if (isProvUnavailable) {
          emitProgress({ stage: 'exhausted', taskKind: parsed.data.taskKind, attempt: result.attempts, maxAttempts: 3, status: result.resp.status });
        }
        req.log.warn({ userId: claims.sub, provider, model, status: result.resp.status, attempts: result.attempts, errorCategory }, 'ai proxy upstream error');
        return reply.code(result.resp.status).send({
          error: isProvUnavailable ? 'provider_unavailable' : 'upstream_provider_error',
          errorCategory,
          retryable: isProvUnavailable,
          status: result.resp.status,
          attempts: result.attempts,
          message: isProvUnavailable
            ? formatProviderExhaustedMessage(result.resp.status, result.attempts, false)
            : `Upstream request rejected (HTTP ${result.resp.status}).`,
        });
      }
      var finalUpstreamResp = result.resp;
    }

    const upstreamResp = finalUpstreamResp;

    if (!stream) {
      const data = (await upstreamResp.json()) as Record<string, unknown>;
      const usage = extractUsageTokens(provider, data);
      const costMicros = estimateCostMicros(model, usage.inputTokens, usage.outputTokens);
      await opts.store.recordUsage({
        userId: claims.sub,
        planId: policy.id,
        provider,
        model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        costMicros,
      });
      req.log.info({ userId: claims.sub, provider, model, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costMicros }, 'ai proxy completed');
      return reply.code(200).send(data);
    }

    reply.raw.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });

    let inputTokens = 0;
    let outputTokens = 0;
    let sseBuffer = '';

    if (upstreamResp.body) {
      const decoder = new TextDecoder();
      for await (const chunk of upstreamResp.body as AsyncIterable<Uint8Array>) {
        reply.raw.write(chunk);
        sseBuffer += decoder.decode(chunk, { stream: true });
        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const payload = line.slice(6).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const ev = JSON.parse(payload) as Record<string, unknown>;
            const u = extractUsageTokens(provider, ev);
            if (u.inputTokens > 0) inputTokens = u.inputTokens;
            if (u.outputTokens > 0) outputTokens = u.outputTokens;
          } catch {
            // Ignore partial or non-JSON SSE lines
          }
        }
      }
    }

    const costMicros = estimateCostMicros(model, inputTokens, outputTokens);
    await opts.store.recordUsage({
      userId: claims.sub,
      planId: policy.id,
      provider,
      model,
      inputTokens,
      outputTokens,
      costMicros,
    });
    req.log.info({ userId: claims.sub, provider, model, inputTokens, outputTokens, costMicros }, 'ai proxy stream completed');
    reply.raw.end();
    return reply;
  });

  app.post('/v1/ai/search', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;

    const parsed = SearchBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });

    if (!opts.tavilyApiKey) {
      return reply.code(503).send({ error: 'search_not_configured' });
    }

    const planInfo = await opts.store.getUserPlan(claims.sub);
    const policy = resolvePlanPolicy(planInfo.planId);
    const withinRateLimit = await limiter.consume(claims.sub, policy.rpmLimit);
    if (!withinRateLimit) {
      return reply.code(429).send({ error: 'rate_limit_exceeded' });
    }

    const searchResult = await fetchWithRetry({
      fetchFn,
      sleepFn,
      randomFn,
      nowFn,
      url: 'https://api.tavily.com/search',
      init: {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          api_key: opts.tavilyApiKey,
          query: parsed.data.query,
          search_depth: 'basic',
          max_results: parsed.data.maxResults,
        }),
      },
      taskKind: 'research',
      budget: resolveTimeoutBudget('research'),
      onProgress: (ev) => {
        req.log.info(ev, 'search proxy progress');
        opts.onProgress?.(ev);
      },
    });

    if (!searchResult.resp || !searchResult.resp.ok) {
      const status = searchResult.resp?.status ?? 504;
      const isProvUnavailable = !searchResult.resp || isRetryableStatus(status);
      const errorCategory: ProxyErrorCategory = isProvUnavailable ? 'provider_unavailable' : 'agent_failed';
      req.log.warn({ userId: claims.sub, status, attempts: searchResult.attempts, errorCategory }, 'search proxy failed');
      return reply.code(status).send({
        error: isProvUnavailable ? 'provider_unavailable' : 'search_upstream_error',
        errorCategory,
        retryable: isProvUnavailable,
        status,
        attempts: searchResult.attempts,
        message: 'Web search is temporarily unavailable; do not invent results.',
        results: [],
      });
    }

    const data = (await searchResult.resp.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    const results = (data.results ?? []).map((r) => ({
      title: r.title ?? '',
      url: r.url ?? '',
      snippet: (r.content ?? '').slice(0, 800),
    }));
    return reply.code(200).send({ query: parsed.data.query, results });
  });
}
