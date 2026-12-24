import path from 'node:path';

import type { FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';
import type pg from 'pg';

import { assertDedicatedDatabase, createDedicatedPool } from '../shared/db.js';
import { loadEnv, type ServerEnv } from '../shared/env.js';
import { createServiceApp } from '../shared/health.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';
import { applySecurityHeaders, registerSpaFallback } from '../shared/staticServe.js';
import { registerAccountRoutes } from './account/routes.js';
import { PgAccountStore } from './account/store.js';
import { PgLeadStore } from '../shared/leadStore.js';
import { registerPublicLeadRoutes } from './public/leadRoutes.js';
import { createAuthMailer } from './auth/mailer.js';
import { registerAuthRoutes } from './auth/routes.js';
import { PgAuthStore } from './auth/store.js';
import { registerBillingRoutes } from './billing/routes.js';
import { registerRazorpayRoutes } from './billing/razorpayRoutes.js';
import { PgBillingStore } from './billing/store.js';
import { registerStoreRoutes } from './store/routes.js';
import { registerComposioConnectorRoutes } from './connectors/composioRoutes.js';
import { registerDesktopToolsRoutes } from './desktopTools/routes.js';
import { PgClientIntegrityStore, registerClientIntegrityHook } from './integrity/middleware.js';
import { registerPilotReportRoutes } from './pilotReportRoutes.js';
import {
  loadModelCatalogFromEnv,
  validateModelCatalogAgainstProviders,
} from './proxy/plans.js';
import { RedisRateLimiter } from './proxy/rateLimiter.js';
import { registerProxyRoutes } from './proxy/routes.js';
import { PgProxyStore } from './proxy/store.js';
import { registerTrackingRoutes } from './tracking/routes.js';
import { PgTrackingStore } from './tracking/store.js';

export interface ApiAppRuntime {
  app: FastifyInstance;
  pool: pg.Pool;
  redis: Redis;
  env: ServerEnv;
}

/**
 * Construct and wire the CactusClaw public Fastify API app without binding a port.
 * Used both by the standalone Node entrypoint (`api/index.ts`) and Vercel Functions.
 */
export async function createApiApp(options: { serveStaticPortal?: boolean } = {}): Promise<ApiAppRuntime> {
  const env = loadEnv();
  const isVercel = process.env.VERCEL === '1';
  const pool = createDedicatedPool(env.DATABASE_URL, { max: isVercel ? 2 : 10 });
  await assertDedicatedDatabase(pool);

  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });
  await redis.connect();

  const providerKeys = {
    anthropic: env.ANTHROPIC_API_KEY,
    openai: env.OPENAI_API_KEY,
    gemini: env.GEMINI_API_KEY,
    bharatrouter: env.ENABLE_BHARATROUTER === 'true' ? env.BHARATROUTER_API_KEY : undefined,
  };
  let modelCatalog = loadModelCatalogFromEnv(env.CACTUS_MODEL_CATALOG_JSON, {
    enableBharatRouter: env.ENABLE_BHARATROUTER === 'true',
  });
  if (modelCatalog.length > 0 && env.CACTUS_VALIDATE_MODELS_ON_STARTUP === 'true') {
    const validation = await validateModelCatalogAgainstProviders(modelCatalog, providerKeys);
    if (validation.invalidModels.length > 0) {
      console.warn(
        JSON.stringify({
          ts: new Date().toISOString(),
          level: 'warn',
          msg: 'Some configured models failed provider validation at startup and were disabled',
          invalidModels: validation.invalidModels,
        }),
      );
    }
    modelCatalog = validation.validModels;
  }

  const starterPolicyDefaults = {
    enabled: env.STARTER_CREDITS_ENABLED === 'true',
    starterCreditsMicros: env.STARTER_CREDITS_MICROS,
    dailyGlobalCapMicros: env.STARTER_DAILY_GLOBAL_CAP_MICROS,
  };

  const mailer = createAuthMailer({
    provider: env.EMAIL_PROVIDER,
    from: env.EMAIL_FROM,
    apiKey: env.EMAIL_API_KEY,
    publicWebOrigin: env.PUBLIC_WEB_ORIGIN,
    sandboxMode: env.EMAIL_SANDBOX_MODE !== 'false',
    domainVerified: env.EMAIL_DOMAIN_VERIFIED === 'true',
  });

  const proxyStore = new PgProxyStore(pool, starterPolicyDefaults);
  const trackingStore = new PgTrackingStore(pool);
  const proxyRateLimiter = new RedisRateLimiter(redis);

  const app = createServiceApp('api', env.LOG_LEVEL, {
    trustProxy: env.TRUST_PROXY === 'true' || isVercel,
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

  await registerTrackingRoutes(app, {
    store: trackingStore,
    sessionSecret: env.SESSION_SECRET,
  });

  const googleClientId = (process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();

  await registerAuthRoutes(app, {
    store: new PgAuthStore(pool, starterPolicyDefaults, env.REQUIRE_INVITE_CODE === 'true'),
    sessionSecret: env.SESSION_SECRET,
    mailer,
    redis,
    trackingStore,
    signupLimitPerIpPerDay: env.SIGNUP_LIMIT_PER_IP_PER_DAY,
    signupLimitPerDevicePerDay: env.SIGNUP_LIMIT_PER_DEVICE_PER_DAY,
    oauthVerifier: googleClientId
      ? {
          async verifyProviderToken(provider, token) {
            if (provider !== 'google') throw new Error('Unsupported provider');
            const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`);
            if (!res.ok) throw new Error('Invalid Google token');
            const data = (await res.json()) as {
              sub?: string;
              email?: string;
              email_verified?: string;
              name?: string;
              aud?: string;
            };
            if (!data.sub || !data.email || data.email_verified !== 'true' || data.aud !== googleClientId) {
              throw new Error('Google token verification failed');
            }
            return { providerUserId: data.sub, email: data.email, name: data.name };
          },
        }
      : undefined,
  });

  await registerProxyRoutes(app, {
    store: proxyStore,
    sessionSecret: env.SESSION_SECRET,
    providerKeys,
    modelCatalog,
    tavilyApiKey: env.TAVILY_API_KEY,
    rateLimiter: proxyRateLimiter,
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

  await registerStoreRoutes(app, {
    publicWebOrigin: env.PUBLIC_WEB_ORIGIN,
  });

  await registerDesktopToolsRoutes(app, {
    sessionSecret: env.SESSION_SECRET,
    proxyStore,
    geminiApiKey: env.GEMINI_API_KEY,
    bharatRouterApiKey: env.BHARATROUTER_API_KEY,
  });

  await registerComposioConnectorRoutes(app, {
    sessionSecret: env.SESSION_SECRET,
    composioApiKey: env.COMPOSIO_API_KEY,
  });

  await registerRazorpayRoutes(app, {
    store: new PgBillingStore(pool),
    sessionSecret: env.SESSION_SECRET,
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    currency: 'USD',
    planIds: {
      pro_monthly: env.RAZORPAY_PLAN_PRO_MONTHLY,
      pro_annual: env.RAZORPAY_PLAN_PRO_ANNUAL,
      team_monthly: env.RAZORPAY_PLAN_TEAM_MONTHLY,
      team_annual: env.RAZORPAY_PLAN_TEAM_ANNUAL,
    },
  });

  if (env.PILOT_REPORTS_ENABLED === 'true') {
    registerPilotReportRoutes(app, new PilotReportStore(pool), env.SESSION_SECRET);
  }

  await registerAccountRoutes(app, {
    store: new PgAccountStore(pool),
    sessionSecret: env.SESSION_SECRET,
    proxyStore,
    modelCatalog,
    trackingStore,
    checkRedis: async () => {
      const pong = await redis.ping();
      if (pong !== 'PONG') throw new Error(`Unexpected Redis PING response: ${pong}`);
    },
  });

  await registerPublicLeadRoutes(app, {
    store: new PgLeadStore(pool),
    checkRateLimit: async (ip) => {
      const key = `lead_rl:${ip}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, 3600);
      return count <= 5;
    },
    notifyLead: async (lead) => {
      const apiKey = env.EMAIL_API_KEY?.trim();
      const from = env.EMAIL_FROM?.trim();
      const to = (process.env.LEAD_NOTIFY_EMAIL || from || '').trim();
      if (!apiKey || !from || !to || env.EMAIL_SANDBOX_MODE !== 'false') return;
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: `[CactusClaw ${lead.topic}] ${lead.name} (${lead.company || 'No company'})`,
          text: `Topic: ${lead.topic}\nName: ${lead.name}\nWork email: ${lead.workEmail}\nCompany: ${lead.company}\n\nUse case:\n${lead.useCase}`,
        }),
      });
    },
  });

  app.addHook('onRequest', async (_req, reply) => {
    applySecurityHeaders(reply);
  });

  if (options.serveStaticPortal !== false && !isVercel) {
    registerSpaFallback(app, {
      distDir: path.resolve(process.cwd(), '..', 'web', 'dist'),
      skipPrefixes: ['/v1/', '/api/', '/healthz', '/readyz', '/status'],
    });
  }

  await app.ready();
  return { app, pool, redis, env };
}

const globalForApi = globalThis as typeof globalThis & {
  __cactusVercelApiPromise?: Promise<ApiAppRuntime>;
};

/**
 * Reuse one initialized Fastify + pg.Pool + Redis runtime per warm serverless instance.
 */
export async function getSharedApiApp(): Promise<ApiAppRuntime> {
  if (!globalForApi.__cactusVercelApiPromise) {
    globalForApi.__cactusVercelApiPromise = createApiApp({ serveStaticPortal: false }).catch((err) => {
      globalForApi.__cactusVercelApiPromise = undefined;
      throw err;
    });
  }
  return globalForApi.__cactusVercelApiPromise;
}
