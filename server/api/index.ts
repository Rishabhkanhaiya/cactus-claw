import path from 'node:path';

import { Redis } from 'ioredis';
import pg from 'pg';

import { loadEnv } from '../shared/env.js';
import { createServiceApp } from '../shared/health.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';
import { applySecurityHeaders, registerSpaFallback } from '../shared/staticServe.js';
import { registerAccountRoutes } from './account/routes.js';
import { PgAccountStore } from './account/store.js';
import { registerAuthRoutes } from './auth/routes.js';
import { PgAuthStore } from './auth/store.js';
import { registerBillingRoutes } from './billing/routes.js';
import { PgBillingStore } from './billing/store.js';
import { PgClientIntegrityStore, registerClientIntegrityHook } from './integrity/middleware.js';
import { registerPilotReportRoutes } from './pilotReportRoutes.js';
import { registerProxyRoutes } from './proxy/routes.js';
import { PgProxyStore } from './proxy/store.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });
  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });

  await redis.connect();

  const app = createServiceApp('api', env.LOG_LEVEL, {
    checkDb: async () => {
      await pool.query('SELECT 1');
    },
    checkRedis: async () => {
      const pong = await redis.ping();
      if (pong !== 'PONG') throw new Error(`Unexpected Redis PING response: ${pong}`);
    },
  });

  registerClientIntegrityHook(app, {
    store: new PgClientIntegrityStore(pool),
    enforce: env.CLIENT_INTEGRITY_ENFORCE === 'true',
    minVersion: env.MIN_CLIENT_VERSION,
    sessionSecret: env.SESSION_SECRET,
  });

  await registerAuthRoutes(app, {
    store: new PgAuthStore(pool),
    sessionSecret: env.SESSION_SECRET,
  });

  await registerProxyRoutes(app, {
    store: new PgProxyStore(pool),
    sessionSecret: env.SESSION_SECRET,
    providerKeys: {
      anthropic: env.ANTHROPIC_API_KEY,
      openai: env.OPENAI_API_KEY,
      gemini: env.GEMINI_API_KEY,
    },
    tavilyApiKey: env.TAVILY_API_KEY,
  });

  await registerBillingRoutes(app, {
    store: new PgBillingStore(pool),
    sessionSecret: env.SESSION_SECRET,
    stripeSecretKey: env.STRIPE_SECRET_KEY,
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET,
    publicWebOrigin: env.PUBLIC_WEB_ORIGIN,
    pilotTestBilling: env.PILOT_REPORTS_ENABLED === 'true',
    stripePrices: {
      pro: env.STRIPE_PRICE_PRO,
      team: env.STRIPE_PRICE_TEAM,
    },
  });

  if (env.PILOT_REPORTS_ENABLED === 'true') registerPilotReportRoutes(app, new PilotReportStore(pool), env.SESSION_SECRET);

  await registerAccountRoutes(app, {
    store: new PgAccountStore(pool),
    sessionSecret: env.SESSION_SECRET,
    checkRedis: async () => {
      const pong = await redis.ping();
      if (pong !== 'PONG') throw new Error(`Unexpected Redis PING response: ${pong}`);
    },
  });

  app.addHook('onRequest', async (_req, reply) => {
    applySecurityHeaders(reply);
  });

  registerSpaFallback(app, {
    distDir: path.resolve(process.cwd(), '..', 'web', 'dist'),
    skipPrefixes: ['/v1/', '/api/', '/healthz', '/readyz', '/status'],
  });

  const shutdown = async () => {
    await app.close();
    await redis.quit();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: env.PORT, host: env.HOST });
}

main().catch((err) => {
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'fatal', msg: String(err) }));
  process.exit(1);
});
