import { describe, expect, test } from 'vitest';

import { signAccessToken } from '../api/auth/crypto.js';
import {
  computeJitteredBackoffMs,
  InMemoryRateLimiter,
  registerProxyRoutes,
  resolveTimeoutBudget,
  type RetryProgressEvent,
} from '../api/proxy/routes.js';
import type { ProxyStore, UsageEventInput, UserPlanInfo } from '../api/proxy/store.js';
import { createServiceApp } from '../shared/health.js';

class InMemoryProxyStore implements ProxyStore {
  plan: UserPlanInfo = { planId: 'free', customCapMicros: null };
  spend = 0;
  events: UsageEventInput[] = [];
  reserved = new Map<string, number>();

  async getUserPlan(): Promise<UserPlanInfo> {
    return this.plan;
  }
  async reserveUsage(_userId: string, estimate: number, cap: number): Promise<string | null> {
    const pending = [...this.reserved.values()].reduce((total, amount) => total + amount, 0);
    if (this.spend + pending + estimate > cap) return null;
    const id = crypto.randomUUID();
    this.reserved.set(id, estimate);
    return id;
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

  test('enforces model allow-list per plan and hard monthly spend cap', async () => {
    const store = new InMemoryProxyStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerProxyRoutes(app, {
      store,
      sessionSecret: secret,
      providerKeys: { openai: 'sk-server-only' },
      fetchImpl: async () => new Response(JSON.stringify({ id: 'ok', usage: { prompt_tokens: 100, completion_tokens: 50 } }), { status: 200 }),
    });

    const token = await signAccessToken({ sub: 'u1', sid: 's1', email: 'u@cactusclaw.ai', role: 'user' }, secret);

    const disallowed = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'gpt-4o', messages: [{ role: 'user', content: 'SECRET_PROMPT_DO_NOT_STORE' }] },
    });
    expect(disallowed.statusCode).toBe(403);

    store.spend = 2_000_000;
    const capped = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] },
    });
    expect(capped.statusCode).toBe(402);

    store.spend = 0;
    const ok = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'SECRET_PROMPT_DO_NOT_STORE' }] },
    });
    expect(ok.statusCode).toBe(200);
    expect(store.events).toHaveLength(1);
    expect(store.events[0]).toMatchObject({ userId: 'u1', provider: 'openai', model: 'gpt-4o-mini', inputTokens: 100, outputTokens: 50 });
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
      rateLimiter: new InMemoryRateLimiter(),
      fetchImpl: async () => new Response(ssePayload, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    });

    const token = await signAccessToken({ sub: 'u2', sid: 's2', email: 'u2@cactusclaw.ai', role: 'user' }, secret);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'openai', model: 'gpt-4o-mini', stream: true, messages: [{ role: 'user', content: 'hi' }] },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Hello');
    expect(store.events[0]).toMatchObject({ inputTokens: 20, outputTokens: 10 });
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
        model: 'gemini-2.5-flash',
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
        model: 'gemini-2.5-flash',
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
        provider: 'gemini', model: 'gemini-2.5-flash', stream: true,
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
      sleepImpl: async () => {},
      randomImpl: () => 0,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'quota' }), { status: mode === '429' ? 429 : 400 }),
    });

    const res429 = await app429.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'gemini', model: 'gemini-2.5-flash', messages: [{ role: 'user', content: 'Check quota.' }] },
    });
    expect(res429.statusCode).toBe(429);
    expect(res429.json()).toMatchObject({ errorCategory: 'provider_unavailable', retryable: true, attempts: 3 });
    expect(res429.json().message).toContain('rate-limited');

    mode = '400';
    const res400 = await app429.inject({
      method: 'POST',
      url: '/v1/ai/chat/completions',
      headers: { authorization: `Bearer ${token}` },
      payload: { provider: 'gemini', model: 'gemini-2.5-flash', messages: [{ role: 'user', content: 'Bad payload.' }] },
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
});
