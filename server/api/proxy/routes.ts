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

export interface ProxyRoutesOptions {
  store: ProxyStore;
  sessionSecret: string;
  providerKeys: ProviderKeys;
  tavilyApiKey?: string;
  rateLimiter?: RateLimiter;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

const DEFAULT_RETRY_DELAYS_MS = [500, 1500];

async function fetchWithRetry(
  fetchFn: typeof fetch,
  sleepFn: (ms: number) => Promise<void>,
  url: string,
  init: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const resp = await fetchFn(url, init);
    if ((resp.status === 429 || resp.status === 503) && attempt < maxRetries) {
      const retryAfterSec = Number(resp.headers.get('retry-after'));
      const delayMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 5000)
          : DEFAULT_RETRY_DELAYS_MS[attempt] ?? 1500;
      await sleepFn(delayMs);
      continue;
    }
    return resp;
  }
  return fetchFn(url, init);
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
    const upstreamResp = stream
      ? await fetchFn(upstream.url, upstream.init)
      : await fetchWithRetry(fetchFn, sleepFn, upstream.url, upstream.init);

    if (!upstreamResp.ok) {
      return reply.code(upstreamResp.status).send({ error: 'upstream_provider_error', status: upstreamResp.status });
    }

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

    const upstreamResp = await fetchWithRetry(fetchFn, sleepFn, 'https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: opts.tavilyApiKey,
        query: parsed.data.query,
        search_depth: 'basic',
        max_results: parsed.data.maxResults,
      }),
    });

    if (!upstreamResp.ok) {
      return reply.code(upstreamResp.status).send({ error: 'search_upstream_error', status: upstreamResp.status });
    }

    const data = (await upstreamResp.json()) as {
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
