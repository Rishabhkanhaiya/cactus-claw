import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

import { Redis } from 'ioredis';

import {
  assertDedicatedDatabase,
  CACTUSCLAW_OWNED_TABLES,
  CACTUSCLAW_SCHEMA,
  createDedicatedPool,
  resolvePostgresSslConfig,
} from '../shared/db.js';
import { loadEnv, type ServerEnv } from '../shared/env.js';

export interface ProductionPreflightReport {
  ok: boolean;
  failures: string[];
  warnings: string[];
  checks: {
    rlsEnabledCount: number;
    expectedTableCount: number;
    activeSuperAdmins: number;
    totpEnabledSuperAdmins: number;
    sslMode: string | null;
    sslRootCertConfigured: boolean;
    redisTls: boolean;
  };
}

export function validateProductionEnvSecurity(env: ServerEnv): {
  failures: string[];
  warnings: string[];
  sslMode: string | null;
  sslRootCertConfigured: boolean;
  redisTls: boolean;
} {
  const failures: string[] = [];
  const warnings: string[] = [];

  if (env.NODE_ENV !== 'production') {
    failures.push(`NODE_ENV must be "production" (got "${env.NODE_ENV}").`);
  }
  if (!env.ADMIN_TOTP_ENCRYPTION_KEY || env.ADMIN_TOTP_ENCRYPTION_KEY === env.SESSION_SECRET) {
    failures.push('ADMIN_TOTP_ENCRYPTION_KEY must be configured and distinct from SESSION_SECRET.');
  }

  let sslMode: string | null = null;
  let sslRootCertConfigured = false;
  try {
    const dbUrl = new URL(env.DATABASE_URL);
    sslMode = dbUrl.searchParams.get('sslmode');
    const urlCert = dbUrl.searchParams.get('sslrootcert')?.trim() || '';
    const certPath =
      env.DATABASE_SSL_ROOT_CERT?.trim()
      || env.DATABASE_SSL_ROOT_CERT_PEM?.trim()
      || urlCert;
    sslRootCertConfigured = Boolean(certPath);
    if (sslMode !== 'verify-full') {
      failures.push(`DATABASE_URL must specify sslmode=verify-full for production (got "${sslMode ?? 'unset'}").`);
    }
    if (!certPath) {
      failures.push('Production PostgreSQL requires sslrootcert=... or DATABASE_SSL_ROOT_CERT pointing to your CA bundle.');
    } else if (!fs.existsSync(certPath)) {
      failures.push(`PostgreSQL CA certificate file not found: ${certPath}`);
    } else {
      resolvePostgresSslConfig(env.DATABASE_URL, env.DATABASE_SSL_ROOT_CERT);
    }
  } catch (err) {
    failures.push(`Invalid DATABASE_URL TLS configuration: ${err instanceof Error ? err.message : String(err)}`);
  }

  let redisTls = false;
  try {
    const rUrl = new URL(env.REDIS_URL);
    redisTls = rUrl.protocol === 'rediss:';
    if (!redisTls) {
      failures.push(`REDIS_URL must use TLS (rediss://) in production (got "${rUrl.protocol}").`);
    }
  } catch {
    failures.push('Invalid REDIS_URL.');
  }

  if (env.ADMIN_ACCESS_MODE === 'vercel_sso') {
    if (process.env.VERCEL !== '1') {
      failures.push('ADMIN_ACCESS_MODE=vercel_sso is only valid inside Vercel runtime (VERCEL=1).');
    }
    if (!env.ADMIN_SSO_ALLOWED_HOSTS?.trim()) {
      failures.push('ADMIN_SSO_ALLOWED_HOSTS must list the protected .vercel.app host(s).');
    }
  } else {
    const ips = env.ADMIN_ALLOWED_IPS.split(',').map((s) => s.trim()).filter(Boolean);
    if (ips.length === 0) {
      failures.push('ADMIN_ALLOWED_IPS must specify your private VPN/bastion IPs or CIDRs.');
    } else if (ips.every((ip) => ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1')) {
      warnings.push('ADMIN_ALLOWED_IPS allows loopback only; ensure operators connect via SSH tunnel or add your VPN CIDR.');
    }
  }

  if (!env.CACTUS_MODEL_CATALOG_JSON?.trim()) {
    warnings.push('CACTUS_MODEL_CATALOG_JSON is empty; paid proxy model routing has no enabled models yet.');
  }

  return { failures, warnings, sslMode, sslRootCertConfigured, redisTls };
}

export async function runProductionPreflight(
  rawEnv: NodeJS.ProcessEnv = process.env,
): Promise<ProductionPreflightReport> {
  const env = loadEnv(rawEnv);
  const envCheck = validateProductionEnvSecurity(env);
  const failures = [...envCheck.failures];
  const warnings = [...envCheck.warnings];

  let rlsEnabledCount = 0;
  let activeSuperAdmins = 0;
  let totpEnabledSuperAdmins = 0;

  const pool = createDedicatedPool(env.DATABASE_URL, {
    max: 2,
    sslRootCertPath: env.DATABASE_SSL_ROOT_CERT,
  });
  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });

  try {
    await assertDedicatedDatabase(pool);

    const rlsRes = await pool.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = $1 AND c.relkind = 'r'`,
      [CACTUSCLAW_SCHEMA],
    );
    const disabled = rlsRes.rows.filter((r) => !r.relrowsecurity).map((r) => r.relname);
    rlsEnabledCount = rlsRes.rows.length - disabled.length;
    if (disabled.length > 0) {
      failures.push(`Row Level Security is disabled on cactusclaw tables: ${disabled.join(', ')}`);
    }

    const adminRes = await pool.query<{ active_cnt: number; totp_cnt: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE COALESCE(status, 'active') <> 'suspended')::int AS active_cnt,
         COUNT(*) FILTER (WHERE COALESCE(status, 'active') <> 'suspended' AND totp_enabled = TRUE)::int AS totp_cnt
       FROM users
       WHERE role = 'admin' AND COALESCE(admin_role, 'super_admin') = 'super_admin'`,
    );
    activeSuperAdmins = Number(adminRes.rows[0]?.active_cnt ?? 0);
    totpEnabledSuperAdmins = Number(adminRes.rows[0]?.totp_cnt ?? 0);

    if (activeSuperAdmins < 2) {
      failures.push(
        `At least 2 active super_admin accounts are required (found ${activeSuperAdmins}).`,
      );
    }
    if (totpEnabledSuperAdmins < 2) {
      failures.push(
        `At least 2 active super_admin accounts must have TOTP 2FA enabled (found ${totpEnabledSuperAdmins}).`,
      );
    }

    await redis.connect();
    const pong = await redis.ping();
    if (pong !== 'PONG') {
      failures.push(`Unexpected Redis PING response: ${pong}`);
    }
  } catch (err) {
    failures.push(`Connectivity/guard failure: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    await redis.quit().catch(() => {});
    await pool.end().catch(() => {});
  }

  return {
    ok: failures.length === 0,
    failures,
    warnings,
    checks: {
      rlsEnabledCount,
      expectedTableCount: CACTUSCLAW_OWNED_TABLES.size,
      activeSuperAdmins,
      totpEnabledSuperAdmins,
      sslMode: envCheck.sslMode,
      sslRootCertConfigured: envCheck.sslRootCertConfigured,
      redisTls: envCheck.redisTls,
    },
  };
}

const isEntrypoint =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  runProductionPreflight()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      process.exit(report.ok ? 0 : 1);
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}
