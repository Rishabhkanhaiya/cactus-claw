import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';
import type pg from 'pg';

import { assertDedicatedDatabase, createDedicatedPool } from '../shared/db.js';
import { loadEnv, type ServerEnv } from '../shared/env.js';
import { createServiceApp } from '../shared/health.js';
import { PgLeadStore } from '../shared/leadStore.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';
import { assertProductionSuperAdminQuorum, PgAdminStore, registerAdminRoutes } from './routes.js';

export interface AdminAppRuntime {
  app: FastifyInstance;
  pool: pg.Pool;
  redis: Redis;
  env: ServerEnv;
}

/**
 * Construct and wire the CactusClaw admin Fastify app without binding a port.
 * Used both by the standalone Node entrypoint (`admin/index.ts`) and Vercel Functions.
 */
export async function createAdminApp(
  options: { serveStaticAdminUi?: boolean } = {},
): Promise<AdminAppRuntime> {
  const env = loadEnv();
  const isVercel = process.env.VERCEL === '1';
  const isProduction = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';

  const pool = createDedicatedPool(env.DATABASE_URL, { max: isVercel ? 2 : 5 });
  await assertDedicatedDatabase(pool);

  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });
  await redis.connect();

  const app = createServiceApp('admin', env.LOG_LEVEL, {
    trustProxy: env.TRUST_PROXY === 'true' || isVercel,
    checkDb: async () => {
      await pool.query('SELECT 1');
    },
    checkRedis: async () => {
      const pong = await redis.ping();
      if (pong !== 'PONG') throw new Error(`Unexpected Redis PING response: ${pong}`);
    },
  });

  const store = new PgAdminStore(pool);
  await assertProductionSuperAdminQuorum(store, env.NODE_ENV);

  await registerAdminRoutes(app, {
    store,
    redis,
    adminApiSecret: env.ADMIN_API_SECRET,
    sessionSecret: env.SESSION_SECRET,
    totpEncryptionKey: env.ADMIN_TOTP_ENCRYPTION_KEY,
    totpEncryptionKeyPrevious: env.ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS,
    allowedIps: env.ADMIN_ALLOWED_IPS,
    accessMode: env.ADMIN_ACCESS_MODE,
    ssoAllowedHosts: env.ADMIN_SSO_ALLOWED_HOSTS,
    isVercelRuntime: isVercel,
    serveStaticAdminUi: options.serveStaticAdminUi ?? !isVercel,
    isProduction,
    require2fa: env.ADMIN_TOTP_REQUIRED === 'true',
    idleTimeoutMinutes: env.ADMIN_IDLE_TIMEOUT_MINUTES,
    sessionMaxHours: env.ADMIN_SESSION_MAX_HOURS,
    lockoutMaxAttempts: env.ADMIN_LOCKOUT_MAX_ATTEMPTS,
    lockoutMinutes: env.ADMIN_LOCKOUT_MINUTES,
    starterCreditsDefaults: {
      enabled: env.STARTER_CREDITS_ENABLED === 'true',
      starterCreditsMicros: env.STARTER_CREDITS_MICROS,
      dailyGlobalCapMicros: env.STARTER_DAILY_GLOBAL_CAP_MICROS,
    },
    inviteDefaults: {
      requireInviteCode: env.REQUIRE_INVITE_CODE === 'true',
      tieStarterCreditsToInvite: false,
    },
    pilotReports: env.PILOT_REPORTS_ENABLED === 'true' ? new PilotReportStore(pool) : undefined,
    leadStore: new PgLeadStore(pool),
  });

  await app.ready();
  return { app, pool, redis, env };
}

const globalForAdmin = globalThis as typeof globalThis & {
  __cactusVercelAdminPromise?: Promise<AdminAppRuntime>;
};

/**
 * Reuse one initialized admin Fastify + pg.Pool + Redis runtime per warm serverless instance.
 */
export async function getSharedAdminApp(): Promise<AdminAppRuntime> {
  if (!globalForAdmin.__cactusVercelAdminPromise) {
    globalForAdmin.__cactusVercelAdminPromise = createAdminApp({ serveStaticAdminUi: false }).catch((err) => {
      globalForAdmin.__cactusVercelAdminPromise = undefined;
      throw err;
    });
  }
  return globalForAdmin.__cactusVercelAdminPromise;
}
