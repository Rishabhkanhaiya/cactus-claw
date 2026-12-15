import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  ADMIN_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection URL'),
  REDIS_URL: z.string().url('REDIS_URL must be a valid Redis connection URL'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  INTERNAL_API_SECRET: z.string().min(32, 'INTERNAL_API_SECRET must be at least 32 characters'),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  TAVILY_API_KEY: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_PRO: z.string().optional(),
  STRIPE_PRICE_TEAM: z.string().optional(),
  PUBLIC_WEB_ORIGIN: z.string().url().optional(),
  PILOT_REPORTS_ENABLED: z.enum(['true', 'false']).default('false'),
  ADMIN_API_SECRET: z.string().min(32).optional(),
  ADMIN_ALLOWED_IPS: z.string().default('127.0.0.1,::1,::ffff:127.0.0.1'),
  CLIENT_INTEGRITY_ENFORCE: z.enum(['true', 'false']).default('false'),
  MIN_CLIENT_VERSION: z.string().default('0.0.0'),
}).superRefine((env, ctx) => {
  if (env.PILOT_REPORTS_ENABLED !== 'true') return;
  if (env.NODE_ENV !== 'test' && env.NODE_ENV !== 'staging') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['PILOT_REPORTS_ENABLED'], message: 'requires test or staging mode' });
  }
  if (env.STRIPE_SECRET_KEY && !/^(?:sk|rk)_test_/.test(env.STRIPE_SECRET_KEY)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['STRIPE_SECRET_KEY'], message: 'pilot requires a Stripe test key' });
  }
});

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
