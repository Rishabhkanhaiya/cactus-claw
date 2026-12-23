import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import { validateProductionEnvSecurity } from '../scripts/preflight-prod.js';
import { resolvePostgresSslConfig } from '../shared/db.js';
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
    expect(env.RETENTION_DAYS_SIGN_IN).toBe(90);
    expect(env.RETENTION_DAYS_DOWNLOADS).toBe(90);
    expect(env.RETENTION_DAYS_INSTALLS).toBe(90);
    expect(env.RETENTION_DAYS_TAMPER).toBe(90);
    expect(env.RETENTION_DAYS_ERRORS).toBe(90);
    expect(env.RETENTION_DAYS_SESSIONS).toBe(30);
    expect(env.ADMIN_HOST).toBe('127.0.0.1');
    expect(env.STARTER_CREDITS_ENABLED).toBe('true');
    expect(env.STARTER_CREDITS_MICROS).toBe(500000);
    expect(env.STARTER_DAILY_GLOBAL_CAP_MICROS).toBe(25000000);
    expect(env.SIGNUP_LIMIT_PER_IP_PER_DAY).toBe(3);
    expect(env.SIGNUP_LIMIT_PER_DEVICE_PER_DAY).toBe(2);
    expect(env.ADMIN_IDLE_TIMEOUT_MINUTES).toBe(30);
    expect(env.ADMIN_SESSION_MAX_HOURS).toBe(8);
    expect(env.ADMIN_TOTP_REQUIRED).toBe('false');
    expect(env.ADMIN_LOCKOUT_MAX_ATTEMPTS).toBe(5);
    expect(env.ADMIN_LOCKOUT_MINUTES).toBe(15);
    expect(env.REQUIRE_INVITE_CODE).toBe('false');
    expect(env.EMAIL_SANDBOX_MODE).toBe('true');
    expect(env.EMAIL_DOMAIN_VERIFIED).toBe('false');
    expect(env.EMAIL_PROVIDER).toBe('disabled');

    const withResend = loadEnv({
      ...validEnv,
      EMAIL_API_KEY: 're_test_placeholder',
      EMAIL_FROM: 'noreply@example.test',
    });
    expect(withResend.EMAIL_PROVIDER).toBe('resend');
    expect(withResend.EMAIL_SANDBOX_MODE).toBe('true');
  });

  test('enforces admin hardening defaults and restrictions in production and staging', () => {
    const prodValid = {
      ...validEnv,
      ADMIN_TOTP_ENCRYPTION_KEY: 'c'.repeat(32),
    };
    const prod = loadEnv({ ...prodValid, NODE_ENV: 'production' });
    expect(prod.ADMIN_TOTP_REQUIRED).toBe('true');
    expect(prod.ADMIN_HOST).toBe('127.0.0.1');

    expect(() => loadEnv({ ...validEnv, NODE_ENV: 'production' })).toThrow(/ADMIN_TOTP_ENCRYPTION_KEY/);
    expect(() => loadEnv({ ...validEnv, NODE_ENV: 'staging' })).toThrow(/ADMIN_TOTP_ENCRYPTION_KEY/);
    expect(() => loadEnv({ ...validEnv, NODE_ENV: 'production', ADMIN_TOTP_ENCRYPTION_KEY: '   ' })).toThrow(/ADMIN_TOTP_ENCRYPTION_KEY/);

    expect(() => loadEnv({ ...prodValid, NODE_ENV: 'production', ADMIN_HOST: '0.0.0.0' })).toThrow(/ADMIN_HOST/);
    expect(() => loadEnv({ ...prodValid, NODE_ENV: 'staging', ADMIN_ALLOWED_IPS: '' })).toThrow(/ADMIN_ALLOWED_IPS/);
    expect(() => loadEnv({ ...prodValid, NODE_ENV: 'production', ADMIN_ALLOWED_IPS: '*' })).toThrow(/ADMIN_ALLOWED_IPS/);
    expect(() => loadEnv({ ...prodValid, NODE_ENV: 'production', ADMIN_ALLOWED_IPS: '0.0.0.0/0' })).toThrow(/ADMIN_ALLOWED_IPS/);
    expect(() => loadEnv({ ...prodValid, NODE_ENV: 'staging', ADMIN_TOTP_REQUIRED: 'false' })).toThrow(/ADMIN_TOTP_REQUIRED/);

    // vercel_sso access mode requires VERCEL=1 + explicit .vercel.app host list
    expect(() => loadEnv({ ...prodValid, NODE_ENV: 'production', ADMIN_ACCESS_MODE: 'vercel_sso' })).toThrow(/VERCEL=1/);
    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    try {
      expect(() =>
        loadEnv({ ...prodValid, NODE_ENV: 'production', ADMIN_ACCESS_MODE: 'vercel_sso' }),
      ).toThrow(/ADMIN_SSO_ALLOWED_HOSTS/);
      const ssoEnv = loadEnv({
        ...prodValid,
        NODE_ENV: 'production',
        ADMIN_ACCESS_MODE: 'vercel_sso',
        ADMIN_SSO_ALLOWED_HOSTS: 'cactus-claw-admin.vercel.app',
      });
      expect(ssoEnv.ADMIN_ACCESS_MODE).toBe('vercel_sso');
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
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

  test('resolves PostgreSQL root CA certificates and validates production preflight rules', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-ca-test-'));
    const certPath = path.join(tmpDir, 'ca.crt');
    fs.writeFileSync(certPath, '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----\n');
    try {
      const sslFromParam = resolvePostgresSslConfig(
        `postgresql://u:p@db.example.com:5432/postgres?sslmode=verify-full&sslrootcert=${encodeURIComponent(certPath)}`,
      );
      expect(sslFromParam).toEqual({
        ca: expect.stringContaining('BEGIN CERTIFICATE'),
        rejectUnauthorized: true,
      });

      expect(() =>
        resolvePostgresSslConfig('postgresql://u:p@db.example.com:5432/postgres', path.join(tmpDir, 'missing.crt')),
      ).toThrow(/not found/);

      const pemValue = '-----BEGIN CERTIFICATE-----\nFAKECERT\n-----END CERTIFICATE-----';
      const sslInline = resolvePostgresSslConfig('postgresql://u:p@db.example.com:5432/postgres', pemValue);
      expect(sslInline).toEqual({
        ca: pemValue,
        rejectUnauthorized: true,
      });

      const sslBase64 = resolvePostgresSslConfig(
        'postgresql://u:p@db.example.com:5432/postgres',
        `base64:${Buffer.from(pemValue, 'utf8').toString('base64')}`,
      );
      expect(sslBase64).toEqual({
        ca: pemValue,
        rejectUnauthorized: true,
      });

      const badPreflight = validateProductionEnvSecurity(
        loadEnv({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://u:p@db.example.com:5432/postgres?sslmode=require',
          REDIS_URL: 'redis://redis.example.com:6379',
          SESSION_SECRET: 's'.repeat(32),
          INTERNAL_API_SECRET: 'i'.repeat(32),
          ADMIN_TOTP_ENCRYPTION_KEY: 's'.repeat(32),
          ADMIN_ALLOWED_IPS: '10.8.0.0/24',
        }),
      );
      expect(badPreflight.failures.some((f) => /sslmode=verify-full/i.test(f))).toBe(true);
      expect(badPreflight.failures.some((f) => /rediss:\/\//i.test(f))).toBe(true);
      expect(badPreflight.failures.some((f) => /distinct from SESSION_SECRET/i.test(f))).toBe(true);

      const goodPreflight = validateProductionEnvSecurity(
        loadEnv({
          NODE_ENV: 'production',
          DATABASE_URL: `postgresql://u:p@db.example.com:5432/postgres?sslmode=verify-full&sslrootcert=${encodeURIComponent(certPath)}`,
          REDIS_URL: 'rediss://default:tok@redis.example.com:6379',
          SESSION_SECRET: 's'.repeat(32),
          INTERNAL_API_SECRET: 'i'.repeat(32),
          ADMIN_TOTP_ENCRYPTION_KEY: 'k'.repeat(32),
          ADMIN_ALLOWED_IPS: '10.8.0.0/24',
        }),
      );
      expect(goodPreflight.failures).toEqual([]);
      expect(goodPreflight.sslMode).toBe('verify-full');
      expect(goodPreflight.sslRootCertConfigured).toBe(true);
      expect(goodPreflight.redisTls).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
