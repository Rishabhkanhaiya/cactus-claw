import { describe, expect, test } from 'vitest';

import { signAccessToken } from '../api/auth/crypto.js';
import { InMemoryRateLimiter, registerProxyRoutes } from '../api/proxy/routes.js';
import type { ProxyStore, UsageEventInput, UserPlanInfo } from '../api/proxy/store.js';
import { createServiceApp } from '../shared/health.js';

class InMemoryProxyStore implements ProxyStore {
  plan: UserPlanInfo = { planId: 'free', customCapMicros: null };
  spend = 0;
  events: UsageEventInput[] = [];

  async getUserPlan(): Promise<UserPlanInfo> {
    return this.plan;
  }
  async getMonthlySpendMicros(): Promise<number> {
    return this.spend;
  }
  async recordUsage(input: UsageEventInput): Promise<void> {
    this.events.push(input);
    this.spend += input.costMicros;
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

  test('proxies /v1/ai/search via Tavily when configured and enforces 503 when unconfigured', async () => {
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
  });
});
