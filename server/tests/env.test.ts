import { describe, expect, test } from 'vitest';

import { loadEnv } from '../shared/env.js';

describe('loadEnv', () => {
  const validEnv = {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://cactus:pass@localhost:5432/cactus_test',
    REDIS_URL: 'redis://localhost:6379',
    SESSION_SECRET: 'a'.repeat(32),
    INTERNAL_API_SECRET: 'b'.repeat(32),
  };

  test('parses valid environment configuration', () => {
    const env = loadEnv(validEnv);
    expect(env.PORT).toBe(3000);
    expect(env.ADMIN_PORT).toBe(3001);
    expect(env.NODE_ENV).toBe('test');
  });

  test('refuses to start when SESSION_SECRET is missing', () => {
    const { SESSION_SECRET: _, ...missing } = validEnv;
    expect(() => loadEnv(missing)).toThrow(/SESSION_SECRET/);
  });

  test('refuses to start when INTERNAL_API_SECRET is too short', () => {
    expect(() => loadEnv({ ...validEnv, INTERNAL_API_SECRET: 'short' })).toThrow(/INTERNAL_API_SECRET/);
  });

  test('refuses to start when DATABASE_URL is missing', () => {
    const { DATABASE_URL: _, ...missing } = validEnv;
    expect(() => loadEnv(missing)).toThrow(/DATABASE_URL/);
  });

  test('pilot is off by default and refuses production mode or a live Stripe key', () => {
    expect(loadEnv(validEnv).PILOT_REPORTS_ENABLED).toBe('false');
    const enabled = { ...validEnv, PILOT_REPORTS_ENABLED: 'true' };
    expect(loadEnv({ ...enabled, STRIPE_SECRET_KEY: ['sk', 'test', 'fixture'].join('_') }).PILOT_REPORTS_ENABLED).toBe('true');
    expect(() => loadEnv({ ...enabled, NODE_ENV: 'production' })).toThrow(/PILOT_REPORTS_ENABLED/);
    expect(() => loadEnv({ ...enabled, STRIPE_SECRET_KEY: ['sk', 'live', 'placeholder'].join('_') })).toThrow(/Stripe test key/);
  });
});
