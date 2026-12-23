import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import { z } from 'zod';

import { coarsenUserAgent, truncateIp } from '../../shared/privacy.js';
import { type RateLimiter, RedisRateLimiter } from '../proxy/rateLimiter.js';
import { extractClientDeviceHeaders, trackClientPresenceFromRequest } from '../tracking/routes.js';
import type { TrackingStore } from '../tracking/store.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
  verifyPkceS256,
} from './crypto.js';
import { type TransactionalMailer, UnconfiguredMailer } from './mailer.js';
import { type AuthStore, InviteCodeError, type UserRecord } from './store.js';

export interface AuthMailer {
  sendVerificationEmail(email: string, token: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string): Promise<void>;
}

export interface OAuthVerifier {
  verifyProviderToken(
    provider: 'google' | 'github',
    token: string,
  ): Promise<{ providerUserId: string; email: string; name?: string }>;
}

export interface AuthRoutesOptions {
  store: AuthStore;
  sessionSecret: string;
  mailer?: AuthMailer | TransactionalMailer;
  oauthVerifier?: OAuthVerifier;
  rateLimitMax?: number;
  redis?: Redis;
  rateLimitNamespace?: string;
  trackingStore?: TrackingStore;
  signupLimitPerIpPerDay?: number;
  signupLimitPerDevicePerDay?: number;
  verifyResendLimitPer15m?: number;
  passwordResetLimitPer15m?: number;
}

class InMemoryWindowRateLimiter implements RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly windowMs: number) {}

  async consume(key: string, limit: number): Promise<boolean> {
    if (limit <= 0) return false;
    const now = Date.now();
    const cur = this.windows.get(key);
    if (!cur || cur.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    if (cur.count >= limit) return false;
    cur.count += 1;
    return true;
  }
}

function createWindowLimiter(
  redis: Redis | undefined,
  keyPrefix: string,
  windowMs: number,
): RateLimiter {
  return redis
    ? new RedisRateLimiter(redis, { keyPrefix, windowMs })
    : new InMemoryWindowRateLimiter(windowMs);
}

const EmailSchema = z.string().email().max(255).transform((s) => s.trim().toLowerCase());
const PasswordSchema = z.string().min(10).max(128);

const RegisterBody = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  name: z.string().trim().max(120).optional(),
  inviteCode: z.string().trim().max(64).optional(),
});

const LoginBody = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(128),
  deviceName: z.string().min(1).max(100).default('Desktop'),
});

const VerifyEmailBody = z.object({ token: z.string().min(16).max(256) });
const VerifyResendBody = z.object({ email: EmailSchema });
const RefreshBody = z.object({ refreshToken: z.string().min(16).max(256) });
const ResetRequestBody = z.object({ email: EmailSchema });
const ResetConfirmBody = z.object({
  token: z.string().min(16).max(256),
  newPassword: PasswordSchema,
});
const OAuthBody = z.object({
  token: z.string().min(8).max(4096),
  deviceName: z.string().min(1).max(100).default('Desktop'),
});
const PkceAuthorizeBody = z.object({
  codeChallenge: z.string().min(43).max(128),
  redirectUri: z.string().min(1).max(512),
});
const PkceTokenBody = z.object({
  code: z.string().min(16).max(256),
  codeVerifier: z.string().min(43).max(128),
  redirectUri: z.string().min(1).max(512),
  deviceName: z.string().min(1).max(100).default('Desktop'),
});

async function logSignInEvent(
  store: AuthStore,
  req: FastifyRequest,
  input: {
    userId: string | null;
    emailAttempted: string;
    method: string;
    success: boolean;
    failureReason?: string | null;
  },
): Promise<void> {
  if (!store.recordSignInEvent) return;
  const headers = extractClientDeviceHeaders(req);
  await store.recordSignInEvent({
    userId: input.userId,
    emailAttempted: input.emailAttempted,
    method: input.method,
    success: input.success,
    failureReason: input.failureReason ?? null,
    deviceId: headers.deviceId,
    ipAddress: req.ip,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '',
  });
}

async function issueSessionTokens(
  store: AuthStore,
  user: UserRecord,
  sessionSecret: string,
  req: FastifyRequest,
  deviceName: string,
  trackingStore?: TrackingStore,
) {
  const refreshToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
  const headers = extractClientDeviceHeaders(req);
  const session = await store.createSession({
    userId: user.id,
    refreshTokenHash: hashToken(refreshToken),
    deviceName,
    deviceId: headers.deviceId,
    userAgent: coarsenUserAgent(typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : ''),
    ipAddress: truncateIp(req.ip),
    expiresAt,
  });
  await trackClientPresenceFromRequest(trackingStore, req, user.id);
  const accessToken = await signAccessToken(
    { sub: user.id, sid: session.id, email: user.email, role: user.role },
    sessionSecret,
  );
  return {
    accessToken,
    refreshToken,
    sessionId: session.id,
    user: {
      id: user.id,
      email: user.email,
      name: user.name ?? '',
      role: user.role,
      emailVerified: Boolean(user.emailVerifiedAt),
    },
  };
}

export async function authenticateRequest(
  req: FastifyRequest,
  reply: FastifyReply,
  sessionSecret: string,
): Promise<{ sub: string; sid: string; email: string; role: string } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await reply.code(401).send({ error: 'unauthorized' });
    return null;
  }
  const claims = await verifyAccessToken(authHeader.slice(7).trim(), sessionSecret);
  if (!claims) {
    await reply.code(401).send({ error: 'invalid_token' });
    return null;
  }
  return claims;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const FIFTEEN_MIN_MS = 15 * 60 * 1000;

export async function registerAuthRoutes(app: FastifyInstance, opts: AuthRoutesOptions): Promise<void> {
  const ns = opts.rateLimitNamespace ?? 'cactusclaw:auth:rl:';
  const mailer: AuthMailer = opts.mailer ?? new UnconfiguredMailer();
  const signupIpLimit = opts.signupLimitPerIpPerDay ?? 3;
  const signupDeviceLimit = opts.signupLimitPerDevicePerDay ?? 2;
  const verifyResendLimit = opts.verifyResendLimitPer15m ?? 3;
  const resetLimit = opts.passwordResetLimitPer15m ?? 5;

  const signupIpLimiter = createWindowLimiter(opts.redis, `${ns}signup:ip:`, DAY_MS);
  const signupDeviceLimiter = createWindowLimiter(opts.redis, `${ns}signup:dev:`, DAY_MS);
  const verifyResendIpLimiter = createWindowLimiter(opts.redis, `${ns}verify-resend:ip:`, FIFTEEN_MIN_MS);
  const verifyResendEmailLimiter = createWindowLimiter(opts.redis, `${ns}verify-resend:email:`, FIFTEEN_MIN_MS);
  const resetReqIpLimiter = createWindowLimiter(opts.redis, `${ns}reset-req:ip:`, FIFTEEN_MIN_MS);
  const resetReqEmailLimiter = createWindowLimiter(opts.redis, `${ns}reset-req:email:`, FIFTEEN_MIN_MS);
  const resetConfirmIpLimiter = createWindowLimiter(opts.redis, `${ns}reset-confirm:ip:`, FIFTEEN_MIN_MS);

  await app.register(async (authApp) => {
    await authApp.register(rateLimit, {
      max: opts.rateLimitMax ?? 30,
      timeWindow: '1 minute',
      ...(opts.redis ? { redis: opts.redis } : {}),
      nameSpace: ns,
    });

    authApp.post('/v1/auth/register', async (req, reply) => {
      const parsed = RegisterBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_input', issues: parsed.error.issues });

      const clientIp = req.ip || 'unknown';
      const ipAllowed = await signupIpLimiter.consume(clientIp, signupIpLimit);
      if (!ipAllowed) {
        return reply.code(429).send({ error: 'signup_rate_limited' });
      }
      const { deviceId } = extractClientDeviceHeaders(req);
      if (deviceId) {
        const deviceAllowed = await signupDeviceLimiter.consume(deviceId, signupDeviceLimit);
        if (!deviceAllowed) {
          return reply.code(429).send({ error: 'signup_rate_limited' });
        }
      }

      const existing = await opts.store.findUserByEmail(parsed.data.email);
      if (existing) return reply.code(409).send({ error: 'email_already_registered' });

      const passwordHash = await hashPassword(parsed.data.password);
      let user: UserRecord;
      try {
        user = await opts.store.createUser({
          email: parsed.data.email,
          passwordHash,
          name: parsed.data.name,
          inviteCode: parsed.data.inviteCode,
        });
      } catch (err) {
        if (err instanceof InviteCodeError) {
          return reply.code(403).send({ error: err.code });
        }
        if ((err as { code?: string }).code === '23505') {
          return reply.code(409).send({ error: 'email_already_registered' });
        }
        throw err;
      }

      await trackClientPresenceFromRequest(opts.trackingStore, req, user.id);

      const verifyToken = generateOpaqueToken(24);
      await opts.store.createVerificationToken({
        userId: user.id,
        purpose: 'email_verify',
        tokenHash: hashToken(verifyToken),
        expiresAt: new Date(Date.now() + DAY_MS),
      });
      await mailer.sendVerificationEmail(user.email, verifyToken);
      return reply.code(201).send({
        id: user.id,
        email: user.email,
        name: user.name ?? '',
        emailVerified: false,
      });
    });

    authApp.post('/v1/auth/verify-email', async (req, reply) => {
      const parsed = VerifyEmailBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

      const userId = await opts.store.consumeVerificationToken({
        purpose: 'email_verify',
        tokenHash: hashToken(parsed.data.token),
      });
      if (!userId) return reply.code(400).send({ error: 'invalid_or_expired_token' });

      await opts.store.markEmailVerified(userId);
      return { verified: true };
    });

    authApp.post('/v1/auth/verify-email/resend', async (req, reply) => {
      const parsed = VerifyResendBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

      const clientIp = req.ip || 'unknown';
      const [ipOk, emailOk] = await Promise.all([
        verifyResendIpLimiter.consume(clientIp, verifyResendLimit),
        verifyResendEmailLimiter.consume(parsed.data.email, verifyResendLimit),
      ]);
      if (!ipOk || !emailOk) {
        return reply.code(429).send({ error: 'rate_limit_exceeded' });
      }

      const user = await opts.store.findUserByEmail(parsed.data.email);
      if (user && !user.emailVerifiedAt) {
        const verifyToken = generateOpaqueToken(24);
        await opts.store.createVerificationToken({
          userId: user.id,
          purpose: 'email_verify',
          tokenHash: hashToken(verifyToken),
          expiresAt: new Date(Date.now() + DAY_MS),
        });
        await mailer.sendVerificationEmail(user.email, verifyToken);
      }
      return { ok: true };
    });

    authApp.post('/v1/auth/login', async (req, reply) => {
      const parsed = LoginBody.safeParse(req.body);
      if (!parsed.success) {
        const rawEmail = typeof (req.body as { email?: unknown } | undefined)?.email === 'string'
          ? String((req.body as { email: string }).email).trim().toLowerCase()
          : '';
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: rawEmail,
          method: 'password',
          success: false,
          failureReason: 'invalid_input',
        });
        return reply.code(400).send({ error: 'invalid_input' });
      }

      const user = await opts.store.findUserByEmail(parsed.data.email);
      if (!user || !user.passwordHash) {
        await logSignInEvent(opts.store, req, {
          userId: user?.id ?? null,
          emailAttempted: parsed.data.email,
          method: 'password',
          success: false,
          failureReason: 'invalid_credentials',
        });
        return reply.code(401).send({ error: 'invalid_credentials' });
      }

      const ok = await verifyPassword(user.passwordHash, parsed.data.password);
      if (!ok) {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: parsed.data.email,
          method: 'password',
          success: false,
          failureReason: 'invalid_credentials',
        });
        return reply.code(401).send({ error: 'invalid_credentials' });
      }

      if (user.status === 'suspended') {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: user.email,
          method: 'password',
          success: false,
          failureReason: 'account_suspended',
        });
        return reply.code(403).send({ error: 'account_suspended' });
      }

      if (!user.emailVerifiedAt) {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: user.email,
          method: 'password',
          success: false,
          failureReason: 'email_not_verified',
        });
        return reply.code(403).send({ error: 'email_not_verified' });
      }

      await logSignInEvent(opts.store, req, {
        userId: user.id,
        emailAttempted: user.email,
        method: 'password',
        success: true,
      });
      return issueSessionTokens(opts.store, user, opts.sessionSecret, req, parsed.data.deviceName, opts.trackingStore);
    });

    authApp.get('/v1/auth/oauth/google/config', async (_req, reply) => {
      const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
      return reply.send({ enabled: Boolean(clientId), clientId: clientId || null });
    });

    authApp.post('/v1/auth/oauth/:provider', async (req, reply) => {
      const provider = (req.params as { provider?: string }).provider;
      if (provider !== 'google' && provider !== 'github') {
        return reply.code(400).send({ error: 'unsupported_provider' });
      }
      if (!opts.oauthVerifier) {
        return reply.code(501).send({ error: 'oauth_not_configured' });
      }
      const parsed = OAuthBody.safeParse(req.body);
      if (!parsed.success) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: `oauth_${provider}`,
          success: false,
          failureReason: 'invalid_input',
        });
        return reply.code(400).send({ error: 'invalid_input' });
      }

      let profile: { providerUserId: string; email: string; name?: string };
      try {
        profile = await opts.oauthVerifier.verifyProviderToken(provider, parsed.data.token);
      } catch {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: `oauth_${provider}`,
          success: false,
          failureReason: 'oauth_verification_failed',
        });
        return reply.code(401).send({ error: 'oauth_verification_failed' });
      }

      const user = await opts.store.upsertOAuthUser({
        provider,
        providerUserId: profile.providerUserId,
        email: profile.email,
        name: profile.name,
      });
      if (user.status === 'suspended') {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: user.email,
          method: `oauth_${provider}`,
          success: false,
          failureReason: 'account_suspended',
        });
        return reply.code(403).send({ error: 'account_suspended' });
      }

      await logSignInEvent(opts.store, req, {
        userId: user.id,
        emailAttempted: user.email,
        method: `oauth_${provider}`,
        success: true,
      });
      return issueSessionTokens(opts.store, user, opts.sessionSecret, req, parsed.data.deviceName, opts.trackingStore);
    });

    authApp.post('/v1/auth/pkce/authorize', async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;
      const parsed = PkceAuthorizeBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

      const code = generateOpaqueToken(24);
      await opts.store.createPkceCode({
        codeHash: hashToken(code),
        userId: claims.sub,
        codeChallenge: parsed.data.codeChallenge,
        redirectUri: parsed.data.redirectUri,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        usedAt: null,
      });
      return { code };
    });

    authApp.post('/v1/auth/pkce/token', async (req, reply) => {
      const parsed = PkceTokenBody.safeParse(req.body);
      if (!parsed.success) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'pkce',
          success: false,
          failureReason: 'invalid_input',
        });
        return reply.code(400).send({ error: 'invalid_input' });
      }

      const record = await opts.store.consumePkceCode(hashToken(parsed.data.code));
      if (!record || record.redirectUri !== parsed.data.redirectUri) {
        await logSignInEvent(opts.store, req, {
          userId: record?.userId ?? null,
          emailAttempted: '',
          method: 'pkce',
          success: false,
          failureReason: 'invalid_or_expired_code',
        });
        return reply.code(400).send({ error: 'invalid_or_expired_code' });
      }
      if (!verifyPkceS256(parsed.data.codeVerifier, record.codeChallenge)) {
        await logSignInEvent(opts.store, req, {
          userId: record.userId,
          emailAttempted: '',
          method: 'pkce',
          success: false,
          failureReason: 'invalid_pkce_verifier',
        });
        return reply.code(401).send({ error: 'invalid_pkce_verifier' });
      }
      const user = await opts.store.findUserById(record.userId);
      if (!user) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'pkce',
          success: false,
          failureReason: 'user_not_found',
        });
        return reply.code(401).send({ error: 'user_not_found' });
      }
      if (user.status === 'suspended') {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: user.email,
          method: 'pkce',
          success: false,
          failureReason: 'account_suspended',
        });
        return reply.code(403).send({ error: 'account_suspended' });
      }

      await logSignInEvent(opts.store, req, {
        userId: user.id,
        emailAttempted: user.email,
        method: 'pkce',
        success: true,
      });
      return issueSessionTokens(opts.store, user, opts.sessionSecret, req, parsed.data.deviceName, opts.trackingStore);
    });

    type RefreshOutcome =
      | { ok: true; accessToken: string; refreshToken: string; sessionId: string }
      | { ok: false; status: 400 | 401 | 403; error: string };

    async function rotateSessionFromRequest(req: FastifyRequest): Promise<RefreshOutcome> {
      const parsed = RefreshBody.safeParse(req.body);
      if (!parsed.success) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'refresh',
          success: false,
          failureReason: 'invalid_input',
        });
        return { ok: false, status: 400, error: 'invalid_input' };
      }

      const session = await opts.store.findSessionByRefreshHash(hashToken(parsed.data.refreshToken));
      if (!session) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'refresh',
          success: false,
          failureReason: 'invalid_refresh_token',
        });
        return { ok: false, status: 401, error: 'invalid_refresh_token' };
      }

      if (session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
        await opts.store.revokeAllUserSessions(session.userId);
        await logSignInEvent(opts.store, req, {
          userId: session.userId,
          emailAttempted: '',
          method: 'refresh',
          success: false,
          failureReason: 'refresh_token_reused_or_expired',
        });
        return { ok: false, status: 401, error: 'refresh_token_reused_or_expired' };
      }

      const user = await opts.store.findUserById(session.userId);
      if (!user) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'refresh',
          success: false,
          failureReason: 'user_not_found',
        });
        return { ok: false, status: 401, error: 'user_not_found' };
      }
      if (user.status === 'suspended') {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: user.email,
          method: 'refresh',
          success: false,
          failureReason: 'account_suspended',
        });
        return { ok: false, status: 403, error: 'account_suspended' };
      }

      const nextRefresh = generateOpaqueToken(32);
      const nextExpires = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
      const headers = extractClientDeviceHeaders(req);
      await opts.store.rotateSessionRefreshHash(session.id, hashToken(nextRefresh), nextExpires, headers.deviceId);
      await trackClientPresenceFromRequest(opts.trackingStore, req, user.id);

      await logSignInEvent(opts.store, req, {
        userId: user.id,
        emailAttempted: user.email,
        method: 'refresh',
        success: true,
      });

      const accessToken = await signAccessToken(
        { sub: user.id, sid: session.id, email: user.email, role: user.role },
        opts.sessionSecret,
      );
      return { ok: true, accessToken, refreshToken: nextRefresh, sessionId: session.id };
    }

    authApp.post('/v1/auth/refresh', async (req, reply) => {
      const result = await rotateSessionFromRequest(req);
      if (!result.ok) return reply.code(result.status).send({ error: result.error });
      return { accessToken: result.accessToken, refreshToken: result.refreshToken, sessionId: result.sessionId };
    });

    authApp.post('/api/auth/refresh', async (req, reply) => {
      const result = await rotateSessionFromRequest(req);
      if (!result.ok) {
        const code = result.status === 400 ? 40001 : result.status === 403 ? 40301 : 40101;
        return reply.code(result.status).send({
          code,
          error: result.error,
          message: result.error,
        });
      }
      return {
        code: 0,
        data: {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          sessionId: result.sessionId,
        },
      };
    });

    authApp.post('/v1/auth/logout', async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;
      await opts.store.revokeSession(claims.sid, claims.sub);
      return { ok: true };
    });

    authApp.post('/api/auth/logout', async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;
      const revoked = await opts.store.revokeSession(claims.sid, claims.sub);
      return { code: 0, data: { ok: true, revoked } };
    });

    authApp.post('/v1/auth/password-reset/request', async (req, reply) => {
      const parsed = ResetRequestBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

      const clientIp = req.ip || 'unknown';
      const [ipOk, emailOk] = await Promise.all([
        resetReqIpLimiter.consume(clientIp, resetLimit),
        resetReqEmailLimiter.consume(parsed.data.email, resetLimit),
      ]);
      if (!ipOk || !emailOk) {
        return reply.code(429).send({ error: 'rate_limit_exceeded' });
      }

      const user = await opts.store.findUserByEmail(parsed.data.email);
      if (user) {
        const resetToken = generateOpaqueToken(24);
        await opts.store.createVerificationToken({
          userId: user.id,
          purpose: 'password_reset',
          tokenHash: hashToken(resetToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        });
        await mailer.sendPasswordResetEmail(user.email, resetToken);
      }
      return { ok: true };
    });

    authApp.post('/v1/auth/password-reset/confirm', async (req, reply) => {
      const clientIp = req.ip || 'unknown';
      const ipOk = await resetConfirmIpLimiter.consume(clientIp, resetLimit);
      if (!ipOk) {
        return reply.code(429).send({ error: 'rate_limit_exceeded' });
      }

      const parsed = ResetConfirmBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

      const userId = await opts.store.consumeVerificationToken({
        purpose: 'password_reset',
        tokenHash: hashToken(parsed.data.token),
      });
      if (!userId) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'password_reset',
          success: false,
          failureReason: 'invalid_or_expired_token',
        });
        return reply.code(400).send({ error: 'invalid_or_expired_token' });
      }

      await opts.store.updatePasswordHash(userId, await hashPassword(parsed.data.newPassword));
      await opts.store.revokeAllUserSessions(userId);
      const user = await opts.store.findUserById(userId);
      await logSignInEvent(opts.store, req, {
        userId,
        emailAttempted: user?.email ?? '',
        method: 'password_reset',
        success: true,
      });
      return { ok: true };
    });

    authApp.get('/v1/auth/sessions', async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;
      const sessions = await opts.store.listUserSessions(claims.sub);
      return {
        sessions: sessions.map((s) => ({
          id: s.id,
          deviceName: s.deviceName,
          deviceId: s.deviceId ?? '',
          userAgent: s.userAgent,
          ipAddress: s.ipAddress,
          lastSeenAt: s.lastSeenAt,
          createdAt: s.createdAt,
          current: s.id === claims.sid,
        })),
      };
    });

    authApp.delete('/v1/auth/sessions/:id', async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;
      const id = (req.params as { id?: string }).id || '';
      const revoked = await opts.store.revokeSession(id, claims.sub);
      if (!revoked) return reply.code(404).send({ error: 'session_not_found' });
      return { revoked: true };
    });

    authApp.post('/v1/auth/desktop-code', async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;
      const code = generateOpaqueToken(24);
      await opts.store.createPkceCode({
        codeHash: hashToken(code),
        userId: claims.sub,
        codeChallenge: 'desktop-loopback',
        redirectUri: 'http://127.0.0.1/auth/callback',
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        usedAt: null,
      });
      return { code };
    });

    authApp.post('/api/auth/exchange', async (req, reply) => {
      const body = (req.body ?? {}) as { authCode?: string };
      const authCode = typeof body.authCode === 'string' ? body.authCode.trim() : '';
      if (!authCode) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'desktop_exchange',
          success: false,
          failureReason: 'missing_auth_code',
        });
        return reply.code(400).send({ code: 400, message: 'Missing authCode' });
      }
      const record = await opts.store.consumePkceCode(hashToken(authCode));
      if (!record || record.codeChallenge !== 'desktop-loopback') {
        await logSignInEvent(opts.store, req, {
          userId: record?.userId ?? null,
          emailAttempted: '',
          method: 'desktop_exchange',
          success: false,
          failureReason: 'invalid_or_expired_code',
        });
        return reply.code(400).send({ code: 400, message: 'Invalid or expired authCode' });
      }
      const user = await opts.store.findUserById(record.userId);
      if (!user) {
        await logSignInEvent(opts.store, req, {
          userId: null,
          emailAttempted: '',
          method: 'desktop_exchange',
          success: false,
          failureReason: 'user_not_found',
        });
        return reply.code(401).send({ code: 401, message: 'User not found' });
      }
      if (user.status === 'suspended') {
        await logSignInEvent(opts.store, req, {
          userId: user.id,
          emailAttempted: user.email,
          method: 'desktop_exchange',
          success: false,
          failureReason: 'account_suspended',
        });
        return reply.code(403).send({
          code: 403,
          error: 'account_suspended',
          message: 'Account suspended',
        });
      }

      await logSignInEvent(opts.store, req, {
        userId: user.id,
        emailAttempted: user.email,
        method: 'desktop_exchange',
        success: true,
      });

      const tokens = await issueSessionTokens(opts.store, user, opts.sessionSecret, req, 'Desktop', opts.trackingStore);
      const plan = user.plan ?? 'free';
      const nickname = user.name?.trim() || user.email.split('@')[0];
      return {
        code: 0,
        data: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: {
            id: user.id,
            email: user.email,
            name: user.name ?? '',
            nickname,
            role: user.role,
            plan,
          },
          quota: {
            plan,
            status: 'active',
          },
        },
      };
    });
  });
}
