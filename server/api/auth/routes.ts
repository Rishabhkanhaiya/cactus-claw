import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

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
import type { AuthStore, UserRecord } from './store.js';

export interface AuthMailer {
  sendVerificationEmail(email: string, token: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string): Promise<void>;
}

export interface OAuthVerifier {
  verifyProviderToken(provider: 'google' | 'github', token: string): Promise<{ providerUserId: string; email: string }>;
}

export interface AuthRoutesOptions {
  store: AuthStore;
  sessionSecret: string;
  mailer?: AuthMailer;
  oauthVerifier?: OAuthVerifier;
  rateLimitMax?: number;
}

const EmailSchema = z.string().email().max(255).transform((s) => s.trim().toLowerCase());
const PasswordSchema = z.string().min(10).max(128);

const RegisterBody = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});

const LoginBody = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(128),
  deviceName: z.string().min(1).max(100).default('Desktop'),
});

const VerifyEmailBody = z.object({ token: z.string().min(16).max(256) });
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

async function issueSessionTokens(
  store: AuthStore,
  user: UserRecord,
  sessionSecret: string,
  req: FastifyRequest,
  deviceName: string,
) {
  const refreshToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
  const session = await store.createSession({
    userId: user.id,
    refreshTokenHash: hashToken(refreshToken),
    deviceName,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 255),
    ipAddress: req.ip || '',
    expiresAt,
  });
  const accessToken = await signAccessToken(
    { sub: user.id, sid: session.id, email: user.email, role: user.role },
    sessionSecret,
  );
  return {
    accessToken,
    refreshToken,
    sessionId: session.id,
    user: { id: user.id, email: user.email, role: user.role, emailVerified: Boolean(user.emailVerifiedAt) },
  };
}

export async function authenticateRequest(
  req: FastifyRequest,
  reply: FastifyReply,
  sessionSecret: string,
) {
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

export async function registerAuthRoutes(app: FastifyInstance, opts: AuthRoutesOptions): Promise<void> {
  await app.register(rateLimit, {
    max: opts.rateLimitMax ?? 30,
    timeWindow: '1 minute',
  });

  app.post('/v1/auth/register', async (req, reply) => {
    const parsed = RegisterBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input', issues: parsed.error.issues });

    const existing = await opts.store.findUserByEmail(parsed.data.email);
    if (existing) return reply.code(409).send({ error: 'email_already_registered' });

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await opts.store.createUser({ email: parsed.data.email, passwordHash });

    const verifyToken = generateOpaqueToken(24);
    await opts.store.createVerificationToken({
      userId: user.id,
      purpose: 'email_verify',
      tokenHash: hashToken(verifyToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    if (opts.mailer) {
      await opts.mailer.sendVerificationEmail(user.email, verifyToken);
    }
    return reply.code(201).send({ id: user.id, email: user.email, emailVerified: false });
  });

  app.post('/v1/auth/verify-email', async (req, reply) => {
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

  app.post('/v1/auth/login', async (req, reply) => {
    const parsed = LoginBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const user = await opts.store.findUserByEmail(parsed.data.email);
    if (!user || !user.passwordHash) return reply.code(401).send({ error: 'invalid_credentials' });

    const ok = await verifyPassword(user.passwordHash, parsed.data.password);
    if (!ok) return reply.code(401).send({ error: 'invalid_credentials' });

    return issueSessionTokens(opts.store, user, opts.sessionSecret, req, parsed.data.deviceName);
  });

  app.post('/v1/auth/oauth/:provider', async (req, reply) => {
    const provider = (req.params as { provider?: string }).provider;
    if (provider !== 'google' && provider !== 'github') {
      return reply.code(400).send({ error: 'unsupported_provider' });
    }
    if (!opts.oauthVerifier) {
      return reply.code(501).send({ error: 'oauth_not_configured' });
    }
    const parsed = OAuthBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const profile = await opts.oauthVerifier.verifyProviderToken(provider, parsed.data.token);
    const user = await opts.store.upsertOAuthUser({
      provider,
      providerUserId: profile.providerUserId,
      email: profile.email,
    });
    return issueSessionTokens(opts.store, user, opts.sessionSecret, req, parsed.data.deviceName);
  });

  app.post('/v1/auth/pkce/authorize', async (req, reply) => {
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

  app.post('/v1/auth/pkce/token', async (req, reply) => {
    const parsed = PkceTokenBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const record = await opts.store.consumePkceCode(hashToken(parsed.data.code));
    if (!record || record.redirectUri !== parsed.data.redirectUri) {
      return reply.code(400).send({ error: 'invalid_or_expired_code' });
    }
    if (!verifyPkceS256(parsed.data.codeVerifier, record.codeChallenge)) {
      return reply.code(401).send({ error: 'invalid_pkce_verifier' });
    }
    const user = await opts.store.findUserById(record.userId);
    if (!user) return reply.code(401).send({ error: 'user_not_found' });

    return issueSessionTokens(opts.store, user, opts.sessionSecret, req, parsed.data.deviceName);
  });

  app.post('/v1/auth/refresh', async (req, reply) => {
    const parsed = RefreshBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const session = await opts.store.findSessionByRefreshHash(hashToken(parsed.data.refreshToken));
    if (!session) return reply.code(401).send({ error: 'invalid_refresh_token' });

    if (session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      await opts.store.revokeAllUserSessions(session.userId);
      return reply.code(401).send({ error: 'refresh_token_reused_or_expired' });
    }

    const user = await opts.store.findUserById(session.userId);
    if (!user) return reply.code(401).send({ error: 'user_not_found' });

    const nextRefresh = generateOpaqueToken(32);
    const nextExpires = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
    await opts.store.rotateSessionRefreshHash(session.id, hashToken(nextRefresh), nextExpires);

    const accessToken = await signAccessToken(
      { sub: user.id, sid: session.id, email: user.email, role: user.role },
      opts.sessionSecret,
    );
    return { accessToken, refreshToken: nextRefresh, sessionId: session.id };
  });

  app.post('/v1/auth/logout', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    await opts.store.revokeSession(claims.sid, claims.sub);
    return { ok: true };
  });

  app.post('/v1/auth/password-reset/request', async (req, reply) => {
    const parsed = ResetRequestBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const user = await opts.store.findUserByEmail(parsed.data.email);
    if (user) {
      const resetToken = generateOpaqueToken(24);
      await opts.store.createVerificationToken({
        userId: user.id,
        purpose: 'password_reset',
        tokenHash: hashToken(resetToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      if (opts.mailer) {
        await opts.mailer.sendPasswordResetEmail(user.email, resetToken);
      }
    }
    return { ok: true };
  });

  app.post('/v1/auth/password-reset/confirm', async (req, reply) => {
    const parsed = ResetConfirmBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const userId = await opts.store.consumeVerificationToken({
      purpose: 'password_reset',
      tokenHash: hashToken(parsed.data.token),
    });
    if (!userId) return reply.code(400).send({ error: 'invalid_or_expired_token' });

    await opts.store.updatePasswordHash(userId, await hashPassword(parsed.data.newPassword));
    await opts.store.revokeAllUserSessions(userId);
    return { ok: true };
  });

  app.get('/v1/auth/sessions', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    const sessions = await opts.store.listUserSessions(claims.sub);
    return {
      sessions: sessions.map((s) => ({
        id: s.id,
        deviceName: s.deviceName,
        ipAddress: s.ipAddress,
        lastSeenAt: s.lastSeenAt,
        createdAt: s.createdAt,
        current: s.id === claims.sid,
      })),
    };
  });

  app.delete('/v1/auth/sessions/:id', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    const id = (req.params as { id?: string }).id || '';
    const revoked = await opts.store.revokeSession(id, claims.sub);
    if (!revoked) return reply.code(404).send({ error: 'session_not_found' });
    return { revoked: true };
  });

  app.post('/v1/auth/desktop-code', async (req, reply) => {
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

  app.post('/api/auth/exchange', async (req, reply) => {
    const body = (req.body ?? {}) as { authCode?: string };
    const authCode = typeof body.authCode === 'string' ? body.authCode.trim() : '';
    if (!authCode) {
      return reply.code(400).send({ code: 400, message: 'Missing authCode' });
    }
    const record = await opts.store.consumePkceCode(hashToken(authCode));
    if (!record || record.codeChallenge !== 'desktop-loopback') {
      return reply.code(400).send({ code: 400, message: 'Invalid or expired authCode' });
    }
    const user = await opts.store.findUserById(record.userId);
    if (!user) {
      return reply.code(401).send({ code: 401, message: 'User not found' });
    }
    const tokens = await issueSessionTokens(opts.store, user, opts.sessionSecret, req, 'Desktop');
    const plan = (user as { plan?: string }).plan ?? 'free';
    return {
      code: 0,
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: {
          id: user.id,
          email: user.email,
          nickname: user.email.split('@')[0],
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
}
