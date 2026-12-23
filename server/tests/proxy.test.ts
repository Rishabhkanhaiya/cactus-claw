import { describe, expect, test } from 'vitest';

import { signAccessToken } from '../api/auth/crypto.js';
import {
  loadModelCatalogFromEnv,
  type ModelCatalogEntry,
  resolvePlanPolicy,
  validateModelCatalogAgainstProviders,
} from '../api/proxy/plans.js';
import {
  computeJitteredBackoffMs,
  InMemoryRateLimiter,
  registerProxyRoutes,
  resolveTimeoutBudget,
  type RetryProgressEvent,
} from '../api/proxy/routes.js';
import type { ProxyStore, QuotaSnapshot, UsageEventInput, UserPlanInfo } from '../api/proxy/store.js';
import { createServiceApp } from '../shared/health.js';

const TEST_CATALOG: ModelCatalogEntry[] = [
  {
    id: 'test-openai-mini',
    provider: 'openai',
    displayName: 'Test OpenAI Mini',
    inputMicrosPer1M: 150_000,
    outputMicrosPer1M: 600_000,
    plans: ['free', 'pro', 'team'],
  },
  {
    id: 'test-openai-pro',
    provider: 'openai',
    displayName: 'Test OpenAI Pro',
    inputMicrosPer1M: 2_500_000,
    outputMicrosPer1M: 10_000_000,
    plans: ['pro', 'team'],
  },
  {
    id: 'test-anthropic-sonnet',
    provider: 'anthropic',
    displayName: 'Test Anthropic Sonnet',
    inputMicrosPer1M: 3_000_000,
    outputMicrosPer1M: 15_000_000,
    plans: ['free', 'pro', 'team'],
  },
  {
    id: 'test-gemini-flash',
    provider: 'gemini',
    displayName: 'Test Gemini Flash',
    inputMicrosPer1M: 100_000,
    outputMicrosPer1M: 400_000,
    plans: ['free', 'pro', 'team'],
  },
];

class InMemoryProxyStore implements ProxyStore {
  plan: UserPlanInfo = {
    planId: 'free',
    emailVerified: true,
    customCapMicros: null,
    maxRequestCostMicros: null,
    creditBalanceMicros: 500_000,
    paidCreditBalanceMicros: 0,
  };
  starterPolicy = { enabled: true, starterCreditsMicros: 500_000, dailyGlobalCapMicros: 25_000_000 };
  dailyFreeSpend = 0;
  spend = 0;
  events: UsageEventInput[] = [];
  reserved = new Map<string, number>();

  async getStarterCreditsPolicy() {
    return this.starterPolicy;
  }
  async getDailyFreeUsageTotal() {
    const activeReserved = [...this.reserved.values()].reduce((total, amount) => total + amount, 0);
    return this.dailyFreeSpend + activeReserved;
  }
  async getUserPlan(): Promise<UserPlanInfo> {
    return this.plan;
  }
  async getQuotaSnapshot(): Promise<QuotaSnapshot> {
    const activeReserved = [...this.reserved.values()].reduce((total, amount) => total + amount, 0);
    return {
      planId: this.plan.planId,
      customCapMicros: this.plan.customCapMicros,
      maxRequestCostMicros: this.plan.maxRequestCostMicros ?? null,
      monthlyUsageMicros: this.spend,
      activeReservedMicros: activeReserved,
      creditBalanceMicros: this.plan.creditBalanceMicros ?? 0,
    };
  }
  async reserveUsage(_userId: string, estimate: number, cap: number): Promise<string | null> {
    const pending = [...this.reserved.values()].reduce((total, amount) => total + amount, 0);
    if (this.spend + pending + estimate > cap) return null;
    const id = crypto.randomUUID();
    this.reserved.set(id, estimate);
    return id;
  }
  async reserveBudget(_userId: string, estimate: number, baseCap: number): Promise<string | null> {
    const monthlyCap = this.plan.customCapMicros ?? baseCap;
    const effectiveCap = Math.max(0, monthlyCap + (this.plan.creditBalanceMicros ?? 0));
    return this.reserveUsage(_userId, estimate, effectiveCap);
  }
  async releaseUsage(id: string): Promise<void> {
    this.reserved.delete(id);
  }
  async recordUsage(input: UsageEventInput, reservationId?: string): Promise<void> {
    this.events.push(input);
    this.spend += input.costMicros;
    if (reservationId) await this.releaseUsage(reservationId);
  }
}

describe('AI proxy routes', () => {
  const secret = 's'.repeat(32);

  test('defaults allowed model list to empty until configured, free monthlySpendCapMicros is 0, and validates catalog IDs against providers at startup', async () => {
    expect(resolvePlanPolicy('free').monthlySpendCapMicros).toBe(0);
    expect(resolvePlanPolicy('free').allowedModels.size).toBe(0);
    expect(resolvePlanPolicy('pro').allowedModels.size).toBe(0);
    expect(resolvePlanPolicy('team').allowedModels.size).toBe(0);
    expect(loadModelCatalogFromEnv(undefined)).toEqual([]);

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store: new InMemoryProxyStore(),
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server-only' },
    });
    const token = await signAccessToken({ sub: 'u0', sid: 's0', email: 'u0@cactusclaw.ai', role: 'user' }, secret);
    const rejected = await app.inject({
      method: 'POST',
      url: '/v1/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'unconfigured-model', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(rejected.statusCode).toBe(403);
    expect(rejected.json().error).toBe('model_not_allowed_for_plan');
    await app.close();

    const parsedCatalog = loadModelCatalogFromEnv(JSON.stringify([
      { id: 'live-openai-model', provider: 'openai', inputMicrosPer1M: 100_000, outputMicrosPer1M: 400_000, plans: ['pro'] },
      { id: 'stale-openai-model', provider: 'openai', inputMicrosPer1M: 100_000, outputMicrosPer1M: 400_000, plans: ['pro'] },
      { id: 'live-gemini-model', provider: 'gemini', inputMicrosPer1M: 50_000, outputMicrosPer1M: 200_000, plans: ['free', 'pro'] },
    ]));
    const validation = await validateModelCatalogAgainstProviders(
      parsedCatalog,
      { openai: 'sk-server', gemini: 'gm-server' },
      async (url) => {
        if (String(url).includes('api.openai.com')) {
          return new Response(JSON.stringify({ data: [{ id: 'live-openai-model' }] }), { status: 200 });
        }
        return new Response(JSON.stringify({ models: [{ name: 'models/live-gemini-model' }] }), { status: 200 });
      },
    );
    expect(validation.validModels.map((m) => m.id)).toEqual(['live-openai-model', 'live-gemini-model']);
    expect(validation.invalidModels).toEqual([
      { id: 'stale-openai-model', provider: 'openai', reason: 'model_not_found_at_provider' },
    ]);
  });

  test('enforces model allow-list per plan and hard monthly spend cap', async () => {
    const store = new InMemoryProxyStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server-only' },
      modelCatalog: TEST_CATALOG,
      fetchImpl: async () => new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 100, completion_tokens: 50 } }), { status: 200 }),
    });

    const token = await signAccessToken({ sub: 'u1', sid: 's1', email: 'u@cactusclaw.ai', role: 'user' }, secret);

    const disallowed = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'test-openai-pro', messages: [{ role: 'user', content: 'SECRET_PROMPT_DO_NOT_STORE' }] },
    });
    expect(disallowed.statusCode).toBe(403);

    store.spend = 2_000_000;
    const capped = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'test-openai-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(capped.statusCode).toBe(402);

    store.spend = 0;
    const ok = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'test-openai-mini', messages: [{ role: 'user', content: 'SECRET_PROMPT_DO_NOT_STORE' }] },
    });
    expect(ok.statusCode).toBe(200);
    expect(store.events).toHaveLength(1);
    expect(store.events[0]).toMatchObject({ userId: 'u1', provider: 'openai', model: 'test-openai-mini', inputTokens: 100, outputTokens: 50, estimated: false, aborted: false });
    expect(JSON.stringify(store.events)).not.toContain('SECRET_PROMPT_DO_NOT_STORE');

    await app.close();
  });

  test('streams SSE chunks and meters final usage without storing prompt', async () => {
    const store = new InMemoryProxyStore();
    const ssePayload = [
      'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":10}}\n\n',
      'data: [DONE]\n\n',
    ].join('');

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server-only' },
      modelCatalog: TEST_CATALOG,
      rateLimiter: new InMemoryRateLimiter(),
      fetchImpl: async () => new Response(ssePayload, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    });

    const token = await signAccessToken({ sub: 'u2', sid: 's2', email: 'u2@cactusclaw.ai', role: 'user' }, secret);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'test-openai-mini', stream: true, messages: [{ role: 'user', content: 'hi' }] },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Hello');
    expect(store.events[0]).toMatchObject({ inputTokens: 20, outputTokens: 10, estimated: false, aborted: false });
    await app.close();
  });

  test('supports /v1/chat/completions & /v1/messages with tool calling, missing-usage estimation, aborted streams, request caps, and concurrent reservations', async () => {
    const store = new InMemoryProxyStore();
    const capturedBodies: Array<{ url: string; body: Record<string, unknown> }> = [];
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server', anthropic: 'sk-ant-server' },
      modelCatalog: TEST_CATALOG,
      fetchImpl: async (url, init) => {
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        capturedBodies.push({ url: String(url), body: parsedBody });
        if (parsedBody.stream === true) {
          let step = 0;
          const stream = new ReadableStream<Uint8Array>({
            pull(controller) {
              const enc = new TextEncoder();
              if (step === 0) {
                step += 1;
                controller.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"Partial output token stream"}}]}\n\n'));
                return;
              }
              controller.error(new Error('upstream aborted mid-stream'));
            },
          });
          return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }
        // Delay slightly when testing concurrency so multiple reservations stay active simultaneously
        await new Promise((r) => setTimeout(r, 15));
        if (String(url).includes('api.anthropic.com')) {
          return new Response(JSON.stringify({
            id: 'msg_1',
            type: 'message',
            role: 'assistant',
            model: 'test-anthropic-sonnet',
            content: [{ type: 'tool_use', id: 'toolu_1', name: 'lookup_weather', input: { city: 'Pune' } }],
            stop_reason: 'tool_use',
            usage: { input_tokens: 45, output_tokens: 22 },
          }), { status: 200 });
        }
        // Intentionally omit `usage` when tool_calls are present to exercise estimated metering
        if (Array.isArray(parsedBody.tools)) {
          return new Response(JSON.stringify({
            id: 'chatcmpl_1',
            choices: [{
              index: 0,
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'lookup_weather', arguments: '{"city":"Pune"}' } }],
              },
              finish_reason: 'tool_calls',
            }],
          }), { status: 200 });
        }
        return new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 10, completion_tokens: 10 } }), { status: 200 });
      },
    });

    const token = await signAccessToken({ sub: 'u-ops', sid: 's-ops', email: 'ops@cactusclaw.ai', role: 'user' }, secret);

    // 1. OpenAI-compatible /v1/chat/completions without explicit provider + tool calling + missing usage estimation
    const openaiToolRes = await app.inject({
      method: 'POST',
      url: '/v1/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        model: 'test-openai-mini',
        tools: [{ type: 'function', function: { name: 'lookup_weather', parameters: { type: 'object' } } }],
        tool_choice: 'auto',
        messages: [
          { role: 'user', content: 'Weather in Pune?' },
          { role: 'tool', tool_call_id: 'prev_1', content: 'ok' },
        ],
      },
    });
    expect(openaiToolRes.statusCode).toBe(200);
    expect(store.events.at(-1)).toMatchObject({ provider: 'openai', estimated: true, aborted: false });
    expect((store.events.at(-1)?.costMicros ?? 0)).toBeGreaterThan(0);

    // 2. Anthropic-compatible /v1/messages routed to OpenAI model translates tools + response back to Anthropic format
    const anthropicTranslated = await app.inject({
      method: 'POST',
      url: '/v1/messages',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        model: 'test-openai-mini',
        max_tokens: 512,
        system: 'Be concise.',
        tools: [{ name: 'lookup_weather', input_schema: { type: 'object', properties: { city: { type: 'string' } } } }],
        messages: [{ role: 'user', content: 'Weather?' }],
      },
    });
    expect(anthropicTranslated.statusCode).toBe(200);
    expect(anthropicTranslated.json()).toMatchObject({
      type: 'message',
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', name: 'lookup_weather', input: { city: 'Pune' } }],
    });

    // 3. Anthropic-compatible /v1/messages native Anthropic pass-through
    const anthropicNative = await app.inject({
      method: 'POST',
      url: '/v1/ai/messages',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        model: 'test-anthropic-sonnet',
        max_tokens: 512,
        messages: [{ role: 'user', content: 'Weather?' }],
      },
    });
    expect(anthropicNative.statusCode).toBe(200);
    expect(store.events.at(-1)).toMatchObject({ provider: 'anthropic', inputTokens: 45, outputTokens: 22, estimated: false });

    // 4. Aborted stream charges partial consumption and releases reservation
    const abortedStreamRes = await app.inject({
      method: 'POST',
      url: '/v1/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        model: 'test-openai-mini',
        stream: true,
        messages: [{ role: 'user', content: 'Stream something long' }],
      },
    });
    expect(abortedStreamRes.statusCode).toBe(200);
    expect(store.events.at(-1)?.aborted).toBe(true);
    expect(store.events.at(-1)?.estimated).toBe(true);
    expect((store.events.at(-1)?.outputTokens ?? 0)).toBeGreaterThan(0);
    expect(store.reserved.size).toBe(0);

    // 5. Per-request max cost cap rejects oversized max_tokens before upstream call
    const beforeCapCalls = capturedBodies.length;
    const tooExpensive = await app.inject({
      method: 'POST',
      url: '/v1/messages',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        model: 'test-anthropic-sonnet',
        max_tokens: 20_000,
        messages: [{ role: 'user', content: 'Expensive' }],
      },
    });
    expect(tooExpensive.statusCode).toBe(403);
    expect(tooExpensive.json().error).toBe('request_cost_cap_exceeded');
    expect(capturedBodies.length).toBe(beforeCapCalls);

    // 6. Concurrent reservation race with remaining balance for only 1 request -> [200, 402]
    store.plan = { planId: 'free', customCapMicros: 2000, maxRequestCostMicros: 250_000, creditBalanceMicros: 0 };
    store.spend = 0;
    const makeConcurrentReq = () => app.inject({
      method: 'POST',
      url: '/v1/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        model: 'test-openai-mini',
        max_tokens: 2500,
        messages: [{ role: 'user', content: 'Race check' }],
      },
    });
    const race = await Promise.all([makeConcurrentReq(), makeConcurrentReq()]);
    expect(race.map((r) => r.statusCode).sort()).toEqual([200, 402]);

    await app.close();
  });

  test('retries transient upstream 503/429 responses with backoff before failing', async () => {
    const store = new InMemoryProxyStore();
    const sleeps: number[] = [];
    let attempts = 0;
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { gemini: 'gm-server-only' },
      modelCatalog: TEST_CATALOG,
      randomImpl: () => 1,
      sleepImpl: async (ms) => {
        sleeps.push(ms);
      },
      fetchImpl: async () => {
        attempts += 1;
        if (attempts === 1) return new Response(JSON.stringify({ error: 'busy' }), { status: 503 });
        return new Response(
          JSON.stringify({ ok: true, usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 8 } }),
          { status: 200 },
        );
      },
    });

    const token = await signAccessToken({ sub: 'u3', sid: 's3', email: 'u3@cactusclaw.ai', role: 'user' }, secret);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'gemini',
        model: 'test-gemini-flash',
        messages: [{ role: 'user', content: 'Summarize quarterly widget inventory variance.' }],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(attempts).toBe(2);
    expect(sleeps).toEqual([500]);
    await app.close();
  });

  test('uses task-kind timeout budgets, handles simulated timeouts, and separates provider_unavailable vs agent_failed', async () => {
    expect(resolveTimeoutBudget('quick')).toEqual({ perStepMs: 15_000, totalMs: 30_000 });
    expect(resolveTimeoutBudget('research')).toEqual({ perStepMs: 45_000, totalMs: 180_000 });
    expect(resolveTimeoutBudget('multi_step')).toEqual({ perStepMs: 60_000, totalMs: 240_000 });

    expect(computeJitteredBackoffMs(0, null, () => 0)).toBe(250);
    expect(computeJitteredBackoffMs(1, null, () => 1)).toBe(1000);
    expect(computeJitteredBackoffMs(0, '2', () => 0.5)).toBe(2000);

    const store = new InMemoryProxyStore();
    const progress: RetryProgressEvent[] = [];
    const sleeps: number[] = [];
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { gemini: 'gm-server-only' },
      modelCatalog: TEST_CATALOG,
      randomImpl: () => 0.5,
      sleepImpl: async (ms) => {
        sleeps.push(ms);
      },
      onProgress: (ev) => progress.push(ev),
      fetchImpl: async () => {
        const err = new Error('upstream step timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    });

    const token = await signAccessToken({ sub: 'u5', sid: 's5', email: 'u5@cactusclaw.ai', role: 'user' }, secret);
    const timedOut = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'gemini',
        model: 'test-gemini-flash',
        taskKind: 'research',
        messages: [{ role: 'user', content: 'Compare 2026 solar battery standards.' }],
      },
    });

    expect(timedOut.statusCode).toBe(504);
    expect(timedOut.json()).toMatchObject({
      error: 'provider_unavailable',
      errorCategory: 'provider_unavailable',
      retryable: true,
      attempts: 3,
    });
    expect(timedOut.json().message).toContain('timed out');
    expect(sleeps).toEqual([375, 750]);
    expect(progress.some((p) => p.stage === 'retrying' && p.taskKind === 'research')).toBe(true);
    expect(progress.some((p) => p.stage === 'exhausted')).toBe(true);
    expect(store.reserved.size).toBe(0);

    const streamTimeout = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'gemini', model: 'test-gemini-flash', stream: true,
        messages: [{ role: 'user', content: 'Check streaming timeout.' }],
      },
    });
    expect(streamTimeout.statusCode).toBe(504);
    expect(streamTimeout.json()).toMatchObject({ errorCategory: 'provider_unavailable', attempts: 1 });
    expect(store.reserved.size).toBe(0);
    await app.close();

    // 429 exhaustion -> provider_unavailable; 400 -> agent_failed
    const app429 = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    let mode: '429' | '400' = '429';
    await registerProxyRoutes(app429, {
      store,
      sessionSecret: secret,
      providerKeys: { gemini: 'gm-server-only' },
      modelCatalog: TEST_CATALOG,
      sleepImpl: async () => {},
      randomImpl: () => 0,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'quota' }), { status: mode === '429' ? 429 : 400 }),
    });

    const res429 = await app429.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'gemini', model: 'test-gemini-flash', messages: [{ role: 'user', content: 'Check quota.' }] },
    });
    expect(res429.statusCode).toBe(429);
    expect(res429.json()).toMatchObject({ errorCategory: 'provider_unavailable', retryable: true, attempts: 3 });
    expect(res429.json().message).toContain('rate-limited');

    mode = '400';
    const res400 = await app429.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'gemini', model: 'test-gemini-flash', messages: [{ role: 'user', content: 'Bad payload.' }] },
    });
    expect(res400.statusCode).toBe(400);
    expect(res400.json()).toMatchObject({ errorCategory: 'agent_failed', retryable: false, attempts: 1 });
    await app429.close();
  });

  test('proxies /v1/ai/search via Tavily, enforces 503 when unconfigured, and reports honestly on failing tool', async () => {
    const store = new InMemoryProxyStore();
    const appUnconfigured = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(appUnconfigured, {
      store,
      sessionSecret: secret,
      providerKeys: {},
    });

    const token = await signAccessToken({ sub: 'u4', sid: 's4', email: 'u4@cactusclaw.ai', role: 'user' }, secret);
    const unconfigured = await appUnconfigured.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${token}` },
      payload: { query: 'solar inverter efficiency standards 2026' },
    });
    expect(unconfigured.statusCode).toBe(503);
    await appUnconfigured.close();

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: {},
      tavilyApiKey: 'tvly-test-only',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            results: [
              { title: 'IEC Solar Standard', url: 'https://example.org/iec-solar', content: 'Updated inverter curve.' },
            ],
          }),
          { status: 200 },
        ),
    });

    const ok = await app.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${token}` },
      payload: { query: 'solar inverter efficiency standards 2026', maxResults: 3 },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({
      query: 'solar inverter efficiency standards 2026',
      results: [{ title: 'IEC Solar Standard', url: 'https://example.org/iec-solar', snippet: 'Updated inverter curve.' }],
    });
    await app.close();

    const appFail = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(appFail, {
      store,
      sessionSecret: secret,
      providerKeys: {},
      tavilyApiKey: 'tvly-test-only',
      sleepImpl: async () => {},
      fetchImpl: async () => new Response('down', { status: 503 }),
    });
    const failedSearch = await appFail.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${token}` },
      payload: { query: 'solar inverter efficiency standards 2026' },
    });
    expect(failedSearch.statusCode).toBe(503);
    expect(failedSearch.json()).toMatchObject({
      error: 'provider_unavailable',
      errorCategory: 'provider_unavailable',
      retryable: true,
      results: [],
    });
    expect(failedSearch.json().message).toContain('do not invent results');
    await appFail.close();
  });

  test('blocks suspended users with 403 account_suspended and exercises RedisRateLimiter atomic eval', async () => {
    const store = new InMemoryProxyStore();
    store.plan = { planId: 'pro', status: 'suspended', customCapMicros: null, maxRequestCostMicros: null, creditBalanceMicros: 0 };

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server', tavilyApiKey: 'tvly-test' } as unknown as { openai: string },
      tavilyApiKey: 'tvly-test',
      modelCatalog: TEST_CATALOG,
    });

    const token = await signAccessToken({ sub: 'u-susp', sid: 's-susp', email: 'susp@cactusclaw.ai', role: 'user' }, secret);
    const chatRes = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'test-openai-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(chatRes.statusCode).toBe(403);
    expect(chatRes.json().error).toBe('account_suspended');

    const searchRes = await app.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${token}` },
      payload: { query: 'hello' },
    });
    expect(searchRes.statusCode).toBe(403);
    expect(searchRes.json().error).toBe('account_suspended');
    await app.close();

    // Unit test RedisRateLimiter with simulated atomic Redis eval counter
    const { RedisRateLimiter } = await import('../api/proxy/rateLimiter.js');
    const counters = new Map<string, number>();
    const fakeRedis = {
      eval: async (_lua: string, _numKeys: number, key: string, _windowMs: string, limitStr: string) => {
        const next = (counters.get(key) ?? 0) + 1;
        counters.set(key, next);
        return next <= Number(limitStr) ? 1 : 0;
      },
    } as unknown as import('ioredis').Redis;
    const rl = new RedisRateLimiter(fakeRedis);
    expect(await rl.consume('u1', 2)).toBe(true);
    expect(await rl.consume('u1', 2)).toBe(true);
    expect(await rl.consume('u1', 2)).toBe(false);
  });

  test('enforces email verification (403), starter_credits_disabled (402), and free-tier daily global cap (429)', async () => {
    const store = new InMemoryProxyStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server' },
      tavilyApiKey: 'tvly-test',
      modelCatalog: TEST_CATALOG,
      fetchImpl: async () => new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 }),
    });

    const token = await signAccessToken({ sub: 'u-free', sid: 's-free', email: 'free@cactusclaw.ai', role: 'user' }, secret);

    // 1. Unverified email -> 403 email_verification_required on chat & search before reservation
    store.plan.emailVerified = false;
    const unverifiedChat = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'test-openai-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(unverifiedChat.statusCode).toBe(403);
    expect(unverifiedChat.json().error).toBe('email_verification_required');

    const unverifiedSearch = await app.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${token}` },
      payload: { query: 'test' },
    });
    expect(unverifiedSearch.statusCode).toBe(403);
    expect(unverifiedSearch.json().error).toBe('email_verification_required');

    // 2. Verified email + starter credits disabled + 0 paid balance -> 402
    store.plan.emailVerified = true;
    store.starterPolicy.enabled = false;
    store.plan.paidCreditBalanceMicros = 0;
    const disabledRes = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'test-openai-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(disabledRes.statusCode).toBe(402);
    expect(disabledRes.json().error).toBe('starter_credits_disabled');

    // Paid top-up on free plan is still allowed when starter credits disabled
    store.plan.paidCreditBalanceMicros = 100_000;
    const paidTopupRes = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(paidTopupRes.statusCode).toBe(200);

    // 3. Global free-tier daily cap reached -> 429 starter_daily_cap_reached
    store.starterPolicy.enabled = true;
    store.dailyFreeSpend = 25_000_000;
    const dailyCappedChat = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(dailyCappedChat.statusCode).toBe(429);
    expect(dailyCappedChat.json().error).toBe('starter_daily_cap_reached');

    const dailyCappedSearch = await app.inject({
      method: 'POST',
      url: '/v1/ai/search',
      headers: { authorization: `Bearer ${token}` },
      payload: { query: 'test' },
    });
    expect(dailyCappedSearch.statusCode).toBe(429);
    expect(dailyCappedSearch.json().error).toBe('starter_daily_cap_reached');

    // Pro plan bypasses free-tier daily cap
    store.plan.planId = 'pro';
    const proRes = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(proRes.statusCode).toBe(200);

    await app.close();
  });

  test('supports /api/proxy/v1/* desktop routes, passthrough params, Anthropic cache/tool_use sizing, Gemini tool serialization + SSE translation, 40202 payload, and /api/proxy/v1 integrity', async () => {
    const { registerClientIntegrityHook } = await import('../api/integrity/middleware.js');
    const store = new InMemoryProxyStore();
    store.plan = {
      planId: 'pro',
      emailVerified: true,
      customCapMicros: null,
      maxRequestCostMicros: 2_000_000,
      creditBalanceMicros: 0,
    };

    const captured: Array<{ url: string; body: Record<string, unknown> }> = [];
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });

    registerClientIntegrityHook(app, {
      store: {
        findRelease: async (ver, bHash, aHash) =>
          ver === '2026.12.16' && bHash === 'b'.repeat(64) && aHash === 'a'.repeat(64)
            ? { status: 'active' }
            : null,
        recordTamperAttempt: async () => {},
      },
      enforce: true,
      minVersion: '2026.12.10',
      sessionSecret: secret,
    });

    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-oai', anthropic: 'sk-ant', gemini: 'gm-key' },
      modelCatalog: TEST_CATALOG,
      fetchImpl: async (url, init) => {
        const u = String(url);
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        captured.push({ url: u, body });

        if (u.includes('generativelanguage.googleapis.com') && u.includes('streamGenerateContent')) {
          const sse = [
            'data: {"candidates":[{"content":{"parts":[{"text":"Checking "},{"functionCall":{"name":"get_temp","args":{"city":"Pune"}}}]}}]}\n\n',
            'data: {"candidates":[{"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":14,"candidatesTokenCount":9}}\n\n',
          ].join('');
          return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }

        if (u.includes('generativelanguage.googleapis.com')) {
          return new Response(JSON.stringify({
            candidates: [{
              content: { parts: [{ functionCall: { name: 'get_temp', args: { city: 'Pune' } } }] },
              finishReason: 'STOP',
            }],
            usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 8 },
          }), { status: 200 });
        }

        if (u.includes('api.anthropic.com') && body.stream === true) {
          if (body.metadata && (body.metadata as Record<string, unknown>).abortMidStream === true) {
            let step = 0;
            const stream = new ReadableStream<Uint8Array>({
              pull(ctrl) {
                const enc = new TextEncoder();
                if (step === 0) {
                  step += 1;
                  ctrl.enqueue(enc.encode('event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":50,"cache_read_input_tokens":200,"cache_creation_input_tokens":30,"output_tokens":0}}}\n\n'));
                  ctrl.enqueue(enc.encode('event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_1","name":"search","input":{"q":"solar"}}}\n\n'));
                  return;
                }
                ctrl.error(new Error('aborted'));
              },
            });
            return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
          }

          const sse = [
            'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":25,"cache_read_input_tokens":100,"cache_creation_input_tokens":10,"output_tokens":0}}}\n\n',
            'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_ant_1","name":"lookup","input":{}}}\n\n',
            'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"k\\":1}"}}\n\n',
            'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{"output_tokens":18}}\n\n',
            'event: message_stop\ndata: {"type":"message_stop"}\n\n',
          ].join('');
          return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }

        if (u.includes('api.openai.com') && body.stream === true) {
          const sse = [
            'data: {"id":"chatcmpl_s1","choices":[{"delta":{"content":"Hi "}}]}\n\n',
            'data: {"id":"chatcmpl_s1","choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"fn","arguments":"{\\"a\\":1}"}}]}}]}\n\n',
            'data: {"id":"chatcmpl_s1","choices":[{"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":12,"completion_tokens":7}}\n\n',
            'data: [DONE]\n\n',
          ].join('');
          return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
        }

        return new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 });
      },
    });

    const token = await signAccessToken({ sub: 'u-desk', sid: 's-desk', email: 'desk@cactusclaw.ai', role: 'user' }, secret);
    const validHeaders = {
      authorization: `Bearer ${token}`,
      'x-cactus-version': '2026.12.16',
      'x-cactus-build-hash': 'b'.repeat(64),
      'x-cactus-asar-hash': 'a'.repeat(64),
      'x-cactus-device-id': 'dev-desk-1',
    };

    // 1. Integrity middleware enforces headers on /api/proxy/v1/* (missing headers -> 403 CLIENT_TAMPER_DETECTED)
    const tampered = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/chat/completions',
      headers: { authorization: `Bearer ${token}`, 'x-cactus-version': '2026.12.16' },
      payload: { model: 'test-openai-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(tampered.statusCode).toBe(403);
    expect(tampered.json().code).toBe('CLIENT_TAMPER_DETECTED');

    // Health check still exempt from client integrity headers
    expect((await app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);

    // 2. /api/proxy/v1/chat/completions OpenAI stream auto-injects stream_options.include_usage & forwards passthrough fields + >200 msgs
    const manyMessages = Array.from({ length: 205 }, (_, idx) => ({ role: 'user' as const, content: `m${idx}` }));
    const oaiStreamRes = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/chat/completions',
      headers: validHeaders,
      payload: {
        model: 'test-openai-mini',
        stream: true,
        reasoning_effort: 'medium',
        top_p: 0.9,
        seed: 42,
        user: 'u-desk',
        messages: manyMessages,
      },
    });
    expect(oaiStreamRes.statusCode).toBe(200);
    expect(captured.at(-1)?.body.stream_options).toEqual({ include_usage: true });
    expect(captured.at(-1)?.body.reasoning_effort).toBe('medium');
    expect(captured.at(-1)?.body.seed).toBe(42);

    // 3. /api/proxy/v1/messages Anthropic stream with cache tokens & message_delta usage
    const antStreamRes = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/messages',
      headers: validHeaders,
      payload: {
        model: 'test-anthropic-sonnet',
        stream: true,
        max_tokens: 256,
        thinking: { type: 'enabled', budget_tokens: 1024 },
        top_k: 40,
        stop_sequences: ['STOP'],
        messages: [{ role: 'user', content: 'Use tool' }],
      },
    });
    expect(antStreamRes.statusCode).toBe(200);
    expect(store.events.at(-1)).toMatchObject({
      provider: 'anthropic',
      inputTokens: 135, // 25 + 100 cache_read + 10 cache_creation
      outputTokens: 18,
      estimated: false,
      aborted: false,
    });
    expect(captured.at(-1)?.body.thinking).toEqual({ type: 'enabled', budget_tokens: 1024 });

    // 4. Aborted Anthropic stream with content_block_start tool_use estimates output tokens from tool_use block
    const antAbortRes = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/messages',
      headers: validHeaders,
      payload: {
        model: 'test-anthropic-sonnet',
        stream: true,
        max_tokens: 256,
        metadata: { abortMidStream: true },
        messages: [{ role: 'user', content: 'Abort mid tool_use' }],
      },
    });
    expect(antAbortRes.statusCode).toBe(200);
    expect(store.events.at(-1)).toMatchObject({
      provider: 'anthropic',
      inputTokens: 280, // 50 + 200 + 30
      estimated: true,
      aborted: true,
    });
    expect(store.events.at(-1)!.outputTokens).toBeGreaterThan(0);

    // 5. Gemini tool serialization (tool_calls + tool functionResponse) + OpenAI non-stream & SSE translation
    const gemNonStream = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/chat/completions',
      headers: validHeaders,
      payload: {
        model: 'test-gemini-flash',
        tools: [{ type: 'function', function: { name: 'get_temp', parameters: { type: 'object' } } }],
        tool_choice: 'auto',
        messages: [
          { role: 'user', content: 'Weather in Pune?' },
          { role: 'assistant', content: null, tool_calls: [{ id: 'tc1', type: 'function', function: { name: 'get_temp', arguments: '{"city":"Pune"}' } }] },
          { role: 'tool', tool_call_id: 'tc1', content: '{"tempC":28}' },
        ],
      },
    });
    expect(gemNonStream.statusCode).toBe(200);
    expect(gemNonStream.json().choices[0].message.tool_calls[0].function.name).toBe('get_temp');
    const gemSent = captured.at(-1)!.body;
    expect((gemSent.contents as Array<Record<string, unknown>>)[1]).toMatchObject({
      role: 'model',
      parts: [{ functionCall: { name: 'get_temp', args: { city: 'Pune' } } }],
    });
    expect((gemSent.contents as Array<Record<string, unknown>>)[2]).toMatchObject({
      role: 'user',
      parts: [{ functionResponse: { name: 'get_temp', response: { tempC: 28 } } }],
    });

    // Cross-dialect SSE: Anthropic client -> OpenAI model translates to Anthropic SSE events
    const antToOaiSse = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/ai/messages',
      headers: validHeaders,
      payload: {
        model: 'test-openai-mini',
        stream: true,
        max_tokens: 128,
        messages: [{ role: 'user', content: 'Say hi and call tool' }],
      },
    });
    expect(antToOaiSse.statusCode).toBe(200);
    expect(antToOaiSse.body).toContain('event: message_start');
    expect(antToOaiSse.body).toContain('event: content_block_delta');
    expect(antToOaiSse.body).toContain('"stop_reason":"tool_use"');

    // Cross-dialect SSE: OpenAI client -> Gemini model translates to OpenAI SSE chunks
    const oaiToGemSse = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/ai/chat/completions',
      headers: validHeaders,
      payload: {
        model: 'test-gemini-flash',
        stream: true,
        messages: [{ role: 'user', content: 'Stream Gemini' }],
      },
    });
    expect(oaiToGemSse.statusCode).toBe(200);
    expect(oaiToGemSse.body).toContain('"object":"chat.completion.chunk"');
    expect(oaiToGemSse.body).toContain('"name":"get_temp"');
    expect(oaiToGemSse.body).toContain('data: [DONE]');

    // 6. Per-request cost cap + 40202 monthly_spend_cap_reached format
    store.plan.maxRequestCostMicros = 250_000;
    const capExceeded = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/messages',
      headers: validHeaders,
      payload: { model: 'test-anthropic-sonnet', max_tokens: 65_000, messages: [{ role: 'user', content: 'Too big' }] },
    });
    expect(capExceeded.statusCode).toBe(403);
    expect(capExceeded.json().error).toBe('request_cost_cap_exceeded');

    store.spend = 25_000_000;
    const limit402 = await app.inject({
      method: 'POST',
      url: '/api/proxy/v1/chat/completions',
      headers: validHeaders,
      payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'Over cap' }] },
    });
    expect(limit402.statusCode).toBe(402);
    expect(limit402.json()).toEqual({
      code: 40202,
      error: 'monthly_spend_cap_reached',
      message: 'Monthly credits limit reached.',
    });

    await app.close();
  });
});

const pgTestUrl = process.env.CACTUS_TEST_DATABASE_URL;

describe.skipIf(!pgTestUrl)('PostgreSQL starter credits policy & verification gate', () => {
  test('grants starter credits only on verify-email and enforces system_settings caps in proxy', async () => {
    const { randomUUID } = await import('node:crypto');
    const { readdirSync, readFileSync } = await import('node:fs');
    const pgMod = (await import('pg')).default;
    const { PgAuthStore } = await import('../api/auth/store.js');
    const { registerAuthRoutes } = await import('../api/auth/routes.js');
    const { PgProxyStore } = await import('../api/proxy/store.js');

    const schema = `test_px_${randomUUID().replaceAll('-', '')}`;
    const control = new pgMod.Pool({ connectionString: pgTestUrl });
    await control.query(`CREATE SCHEMA ${schema}`);
    const pool = new pgMod.Pool({ connectionString: pgTestUrl, options: `-c search_path=${schema}` });

    try {
      const dir = new URL('../db/migrations/', import.meta.url);
      const files = readdirSync(dir)
        .filter((name) => name.endsWith('.sql') && !name.endsWith('.down.sql'))
        .sort();
      for (const file of files) {
        let sql = readFileSync(new URL(file, dir), 'utf8');
        sql = sql.replaceAll('cactusclaw.', `${schema}.`);
        await pool.query(sql);
      }

      const authStore = new PgAuthStore(pool);
      const proxyStore = new PgProxyStore(pool);
      let verifyTok = '';
      const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
      const secret = 'p'.repeat(32);
      await registerAuthRoutes(app, {
        store: authStore,
        sessionSecret: secret,
        mailer: {
          sendVerificationEmail: async (_email, token) => { verifyTok = token; },
          sendPasswordResetEmail: async () => {},
        },
      });
      await registerProxyRoutes(app, {
        store: proxyStore,
        sessionSecret: secret,
        providerKeys: { openai: 'sk-test' },
        modelCatalog: TEST_CATALOG,
        fetchImpl: async () => new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 10, completion_tokens: 5 } }), { status: 200 }),
      });

      const email = `pgfree-${randomUUID().slice(0, 8)}@cactusclaw.test`;
      await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { email, password: 'correct-horse-battery' } });
      const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email, password: 'correct-horse-battery' } });
      const token = login.json().accessToken as string;

      // Unverified -> 403
      const blocked = await app.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${token}` },
        payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(blocked.statusCode).toBe(403);
      expect(blocked.json().error).toBe('email_verification_required');

      // Verify -> grants 500_000 starter credits -> AI call succeeds
      expect((await app.inject({ method: 'POST', url: '/v1/auth/verify-email', payload: { token: verifyTok } })).statusCode).toBe(200);
      const allowed = await app.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${token}` },
        payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(allowed.statusCode).toBe(200);

      // Lower dailyGlobalCapMicros below 1 -> 429 starter_daily_cap_reached
      await pool.query(
        `INSERT INTO system_settings (key, value_json, updated_by)
         VALUES ('starter_credits_policy', '{"enabled":true,"starterCreditsMicros":500000,"dailyGlobalCapMicros":1}'::jsonb, 'test')
         ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json`,
      );
      const capped = await app.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${token}` },
        payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(capped.statusCode).toBe(429);
      expect(capped.json().error).toBe('starter_daily_cap_reached');

      // Disable starter credits -> 402 starter_credits_disabled
      await pool.query(
        `UPDATE system_settings SET value_json = '{"enabled":false,"starterCreditsMicros":500000,"dailyGlobalCapMicros":25000000}'::jsonb
         WHERE key = 'starter_credits_policy'`,
      );
      const disabled = await app.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${token}` },
        payload: { model: 'test-openai-mini', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(disabled.statusCode).toBe(402);
      expect(disabled.json().error).toBe('starter_credits_disabled');

      // Exhaustion + concurrent final-credit race + double-verify idempotency + suspended + disabled signup
      let upstreamCalls = 0;
      const appRace = createServiceApp('api-race', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
      const verifyMap = new Map<string, string>();
      await registerAuthRoutes(appRace, {
        store: authStore,
        sessionSecret: secret,
        signupLimitPerIpPerDay: 50,
        mailer: {
          sendVerificationEmail: async (em, tok) => { verifyMap.set(em, tok); },
          sendPasswordResetEmail: async () => {},
        },
      });
      await registerProxyRoutes(appRace, {
        store: proxyStore,
        sessionSecret: secret,
        providerKeys: { openai: 'sk-test' },
        modelCatalog: [
          { id: 'exact-micros-model', provider: 'openai', inputMicrosPer1M: 1_000_000, outputMicrosPer1M: 1_000_000, plans: ['free'] },
        ],
        fetchImpl: async () => {
          upstreamCalls += 1;
          await new Promise((r) => setTimeout(r, 15));
          return new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 5, completion_tokens: 10 } }), { status: 200 });
        },
      });

      // Set starter grant to 30 micros (payload ~40 bytes => est 10 input + 10 max_tokens = 20 micros; only enough for 1 call!)
      await pool.query(
        `UPDATE system_settings SET value_json = '{"enabled":true,"starterCreditsMicros":30,"dailyGlobalCapMicros":25000000}'::jsonb
         WHERE key = 'starter_credits_policy'`,
      );

      const raceEmail = `race-credit-${randomUUID().slice(0, 8)}@cactusclaw.test`;
      const raceReg = await appRace.inject({ method: 'POST', url: '/v1/auth/register', payload: { email: raceEmail, password: 'correct-horse-battery' } });
      const raceUserId = raceReg.json().id as string;
      const raceLogin = await appRace.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: raceEmail, password: 'correct-horse-battery' } });
      const raceToken = raceLogin.json().accessToken as string;

      // (b) Unverified blocked before AI call (upstreamCalls stays 0)
      const unv = await appRace.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${raceToken}` },
        payload: { model: 'exact-micros-model', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(unv.statusCode).toBe(403);
      expect(upstreamCalls).toBe(0);

      // (d) Verify twice -> starter credit granted ONLY once (30 micros)
      const vTok = verifyMap.get(raceEmail)!;
      expect((await appRace.inject({ method: 'POST', url: '/v1/auth/verify-email', payload: { token: vTok } })).statusCode).toBe(200);
      await authStore.markEmailVerified(raceUserId);
      const ledgerSum = await pool.query('SELECT COALESCE(SUM(delta_micros), 0)::int AS total, COUNT(*)::int AS cnt FROM credit_ledger WHERE user_id = $1', [raceUserId]);
      expect(ledgerSum.rows[0]).toEqual({ total: 30, cnt: 1 });

      // (g) Two concurrent calls on 30 micros (each costs ~20-25 micros) -> strictly 1 succeeds (200), 1 rejected (402), balance >= 0
      const makeCall = () => appRace.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${raceToken}` },
        payload: { model: 'exact-micros-model', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      const concurrent = await Promise.all([makeCall(), makeCall()]);
      expect(concurrent.map((r) => r.statusCode).sort()).toEqual([200, 402]);

      const snap = await proxyStore.getQuotaSnapshot(raceUserId);
      expect(snap.creditBalanceMicros - snap.monthlyUsageMicros).toBeGreaterThanOrEqual(0);

      // (a) Subsequent call when remaining < estimate -> 402 monthly_spend_cap_reached
      const exhausted = await makeCall();
      expect(exhausted.statusCode).toBe(402);
      expect(exhausted.json().error).toBe('monthly_spend_cap_reached');

      // (c) Suspended user -> 403 account_suspended
      await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [raceUserId]);
      const susp = await makeCall();
      expect(susp.statusCode).toBe(403);
      expect(susp.json().error).toBe('account_suspended');

      // (f) With starter credits OFF, new verified user gets 0 credits and is blocked 402
      await pool.query(
        `UPDATE system_settings SET value_json = '{"enabled":false,"starterCreditsMicros":500000,"dailyGlobalCapMicros":25000000}'::jsonb
         WHERE key = 'starter_credits_policy'`,
      );
      const offEmail = `off-${randomUUID().slice(0, 8)}@cactusclaw.test`;
      const offReg = await appRace.inject({ method: 'POST', url: '/v1/auth/register', payload: { email: offEmail, password: 'correct-horse-battery' } });
      await appRace.inject({ method: 'POST', url: '/v1/auth/verify-email', payload: { token: verifyMap.get(offEmail) } });
      const offLogin = await appRace.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: offEmail, password: 'correct-horse-battery' } });
      const offLedger = await pool.query('SELECT COUNT(*)::int AS cnt FROM credit_ledger WHERE user_id = $1', [offReg.json().id]);
      expect(offLedger.rows[0].cnt).toBe(0);
      const offCall = await appRace.inject({
        method: 'POST',
        url: '/v1/ai/chat/completions',
        headers: { authorization: `Bearer ${offLogin.json().accessToken}` },
        payload: { model: 'exact-micros-model', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] },
      });
      expect(offCall.statusCode).toBe(402);

      await appRace.close();
      await app.close();
    } finally {
      await pool.end();
      await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await control.end();
    }
  });
});

describe('BharatRouter default isolation', () => {
  test('BharatRouter models are excluded from catalog and unreachable in default configuration', async () => {
    const raw = JSON.stringify([
      {
        id: 'bharat-default-disabled',
        provider: 'bharatrouter',
        inputMicrosPer1M: 100_000,
        outputMicrosPer1M: 400_000,
        plans: ['free', 'pro', 'team'],
      },
      {
        id: 'openai-enabled',
        provider: 'openai',
        inputMicrosPer1M: 150_000,
        outputMicrosPer1M: 600_000,
        plans: ['free', 'pro', 'team'],
      },
    ]);
    const catalog = loadModelCatalogFromEnv(raw);
    expect(catalog.map((m) => m.id)).toEqual(['openai-enabled']);

    const store = new InMemoryProxyStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      rateLimiter: new InMemoryRateLimiter(),
      sessionSecret: 'test-session-secret-0123456789abcdef',
      providerKeys: { openai: 'sk-test' },
      modelCatalog: catalog,
    });
    const token = await signAccessToken(
      { sub: 'u-bharat', sid: 's-bharat', email: 'u@cactusclaw.example', role: 'user' },
      'test-session-secret-0123456789abcdef',
    );
    const res = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider: 'bharatrouter',
        model: 'bharat-default-disabled',
        max_tokens: 16,
        messages: [{ role: 'user', content: 'hello' }],
      },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});
