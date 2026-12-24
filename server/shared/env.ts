import { z } from 'zod';

const RawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  ADMIN_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('0.0.0.0'),
  ADMIN_HOST: z.string().min(1).default('127.0.0.1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection URL'),
  DATABASE_SSL_ROOT_CERT: z.string().min(1).optional(),
  DATABASE_SSL_ROOT_CERT_PEM: z.string().min(1).optional(),
  TRUST_PROXY: z.enum(['true', 'false']).optional(),
  REDIS_URL: z.string().url('REDIS_URL must be a valid Redis connection URL'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  INTERNAL_API_SECRET: z.string().min(32, 'INTERNAL_API_SECRET must be at least 32 characters'),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  ENABLE_BHARATROUTER: z.enum(['true', 'false']).default('false'),
  BHARATROUTER_API_KEY: z.string().optional(),
  TAVILY_API_KEY: z.string().optional(),
  COMPOSIO_API_KEY: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_PRO: z.string().optional(),
  STRIPE_PRICE_TEAM: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_PLAN_PRO_MONTHLY: z.string().optional(),
  RAZORPAY_PLAN_PRO_ANNUAL: z.string().optional(),
  RAZORPAY_PLAN_TEAM_MONTHLY: z.string().optional(),
  RAZORPAY_PLAN_TEAM_ANNUAL: z.string().optional(),
  PUBLIC_WEB_ORIGIN: z.string().url().optional(),
  PILOT_REPORTS_ENABLED: z.enum(['true', 'false']).default('false'),
  ADMIN_API_SECRET: z.string().min(32).optional(),
  ADMIN_ACCESS_MODE: z.enum(['ip_allowlist', 'vercel_sso']).default('ip_allowlist'),
  ADMIN_SSO_ALLOWED_HOSTS: z.string().optional(),
  ADMIN_ALLOWED_IPS: z.string().default('127.0.0.1,::1,::ffff:127.0.0.1'),
  CLIENT_INTEGRITY_ENFORCE: z.enum(['true', 'false']).default('false'),
  MIN_CLIENT_VERSION: z.string().default('0.0.0'),
  CACTUS_MODEL_CATALOG_JSON: z.string().optional(),
  CACTUS_VALIDATE_MODELS_ON_STARTUP: z.enum(['true', 'false']).default('false'),
  RETENTION_DAYS_SIGN_IN: z.coerce.number().int().min(1).max(3650).default(90),
  RETENTION_DAYS_DOWNLOADS: z.coerce.number().int().min(1).max(3650).default(90),
  RETENTION_DAYS_INSTALLS: z.coerce.number().int().min(1).max(3650).default(90),
  RETENTION_DAYS_TAMPER: z.coerce.number().int().min(1).max(3650).default(90),
  RETENTION_DAYS_ERRORS: z.coerce.number().int().min(1).max(3650).default(90),
  RETENTION_DAYS_SESSIONS: z.coerce.number().int().min(1).max(3650).default(30),
  STARTER_CREDITS_ENABLED: z.enum(['true', 'false']).default('true'),
  STARTER_CREDITS_MICROS: z.coerce.number().int().min(0).default(500000),
  STARTER_DAILY_GLOBAL_CAP_MICROS: z.coerce.number().int().min(0).default(25000000),
  SIGNUP_LIMIT_PER_IP_PER_DAY: z.coerce.number().int().min(1).default(3),
  SIGNUP_LIMIT_PER_DEVICE_PER_DAY: z.coerce.number().int().min(1).default(2),
  ADMIN_IDLE_TIMEOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
  ADMIN_SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(168).default(8),
  ADMIN_TOTP_REQUIRED: z.enum(['true', 'false']).optional(),
  ADMIN_LOCKOUT_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(50).default(5),
  ADMIN_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  ADMIN_TOTP_ENCRYPTION_KEY: z.string().min(32, 'ADMIN_TOTP_ENCRYPTION_KEY must be at least 32 characters').optional(),
  ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS: z.string().min(32, 'ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS must be at least 32 characters').optional(),
  REQUIRE_INVITE_CODE: z.enum(['true', 'false']).default('false'),
  EMAIL_PROVIDER: z.enum(['disabled', 'resend', 'postmark', 'ses', 'smtp']).optional(),
  EMAIL_FROM: z.string().min(1).optional(),
  EMAIL_API_KEY: z.string().min(1).optional(),
  EMAIL_SANDBOX_MODE: z.enum(['true', 'false']).default('true'),
  EMAIL_DOMAIN_VERIFIED: z.enum(['true', 'false']).default('false'),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' || env.NODE_ENV === 'staging') {
    if (env.ADMIN_ACCESS_MODE === 'vercel_sso') {
      if (process.env.VERCEL !== '1') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_ACCESS_MODE'],
          message: 'vercel_sso is only permitted inside Vercel runtime (VERCEL=1)',
        });
      }
      if (!env.ADMIN_SSO_ALLOWED_HOSTS || !env.ADMIN_SSO_ALLOWED_HOSTS.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_SSO_ALLOWED_HOSTS'],
          message: 'must specify exact protected .vercel.app host(s) when ADMIN_ACCESS_MODE=vercel_sso',
        });
      }
    } else {
      const allowedEntries = env.ADMIN_ALLOWED_IPS.split(',').map((ip) => ip.trim()).filter(Boolean);
      if (
        allowedEntries.length === 0
        || allowedEntries.some((entry) => entry === '*' || entry === '0.0.0.0/0' || entry === '::/0')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_ALLOWED_IPS'],
          message: 'must specify explicit allowlisted IPs or CIDRs (not empty, *, or 0.0.0.0/0) in production or staging',
        });
      }
    }
    const adminHost = env.ADMIN_HOST.trim();
    if (adminHost === '0.0.0.0' || adminHost === '::') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ADMIN_HOST'],
        message: 'cannot bind admin server to 0.0.0.0 or :: in production or staging',
      });
    }
    if (env.ADMIN_TOTP_REQUIRED === 'false') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ADMIN_TOTP_REQUIRED'],
        message: 'must be true in production and staging',
      });
    }
    if (!env.ADMIN_TOTP_ENCRYPTION_KEY || !env.ADMIN_TOTP_ENCRYPTION_KEY.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ADMIN_TOTP_ENCRYPTION_KEY'],
        message: 'is required in production and staging (cannot fall back to SESSION_SECRET)',
      });
    }
  }

  if (env.PILOT_REPORTS_ENABLED !== 'true') return;
  if (env.NODE_ENV !== 'test' && env.NODE_ENV !== 'staging') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['PILOT_REPORTS_ENABLED'], message: 'requires test or staging mode' });
  }
  if (env.STRIPE_SECRET_KEY && !/^(?:sk|rk)_test_/.test(env.STRIPE_SECRET_KEY)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['STRIPE_SECRET_KEY'], message: 'pilot requires a Stripe test key' });
  }
});

const EnvSchema = RawEnvSchema.transform((env) => ({
  ...env,
  ADMIN_TOTP_REQUIRED: (
    env.ADMIN_TOTP_REQUIRED
    ?? (env.NODE_ENV === 'production' || env.NODE_ENV === 'staging' ? 'true' : 'false')
  ) as 'true' | 'false',
  EMAIL_PROVIDER: (
    env.EMAIL_PROVIDER
    ?? (env.EMAIL_API_KEY && env.EMAIL_FROM ? 'resend' : 'disabled')
  ) as 'disabled' | 'resend' | 'postmark' | 'ses' | 'smtp',
}));

export type ServerEnv = z.infer<typeof EnvSchema>;

/**
 * Parse and validate environment variables, throwing immediately if any
 * required setting or secret is missing or malformed.
 */
export function loadEnv(raw: NodeJS.ProcessEnv = process.env): ServerEnv {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`[ServerEnv] Invalid configuration: ${issues}`);
  }
  return parsed.data;
}
