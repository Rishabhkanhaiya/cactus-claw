import { describe, expect, test } from 'vitest';

import { createServiceApp } from '../shared/health.js';

describe('health endpoints', () => {
  test('GET /healthz returns 200 and propagates x-request-id', async () => {
    const app = createServiceApp('api', 'silent', {
      checkDb: async () => {},
      checkRedis: async () => {},
    });

    const res = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { 'x-request-id': 'test-req-1' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-request-id']).toBe('test-req-1');
    expect(res.json()).toEqual({ status: 'ok', service: 'api' });
    await app.close();
  });

  test('GET /readyz returns 200 when db and redis succeed', async () => {
    const app = createServiceApp('api', 'silent', {
      checkDb: async () => {},
      checkRedis: async () => {},
    });

    const res = await app.inject({ method: 'GET', url: '/readyz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: 'ready',
      service: 'api',
      checks: { db: 'ok', redis: 'ok' },
    });
    await app.close();
  });

  test('GET /readyz returns 503 when db or redis fails', async () => {
    const app = createServiceApp('api', 'silent', {
      checkDb: async () => {
        throw new Error('pg down');
      },
      checkRedis: async () => {},
    });

    const res = await app.inject({ method: 'GET', url: '/readyz' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      status: 'not_ready',
      service: 'api',
      checks: { db: 'error', redis: 'ok' },
    });
    await app.close();
  });
});
