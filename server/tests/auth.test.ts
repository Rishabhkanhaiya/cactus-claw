import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, test } from 'vitest';

import { registerAuthRoutes } from '../api/auth/routes.js';
import {
  type AuthStore,
  InviteCodeError,
  type PkceCodeRecord,
  type SessionRecord,
  type SignInEventInput,
  type UserRecord,
} from '../api/auth/store.js';
import { createServiceApp } from '../shared/health.js';

class InMemoryAuthStore implements AuthStore {
  users = new Map<string, UserRecord>();
  sessions = new Map<string, SessionRecord>();
  tokens: Array<{ userId: string; purpose: string; tokenHash: string; expiresAt: Date; usedAt: Date | null }> = [];
  pkceCodes = new Map<string, PkceCodeRecord>();
  signInEvents: SignInEventInput[] = [];

  async findUserByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase()) ?? null;
  }
  async findUserById(id: string) {
    return this.users.get(id) ?? null;
  }
  async createUser(input: { email: string; passwordHash: string | null; name?: string; role?: string }) {
    const user: UserRecord = {
      id: randomUUID(),
      email: input.email.toLowerCase(),
      name: input.name ?? '',
      passwordHash: input.passwordHash,
      emailVerifiedAt: null,
      role: input.role ?? 'user',
      status: 'active',
    };
    this.users.set(user.id, user);
    return user;
  }
  async markEmailVerified(userId: string) {
    const u = this.users.get(userId);
    if (u) u.emailVerifiedAt = new Date();
  }
  async updatePasswordHash(userId: string, passwordHash: string) {
    const u = this.users.get(userId);
    if (u) u.passwordHash = passwordHash;
  }
  async upsertOAuthUser(input: { provider: string; providerUserId: string; email: string; name?: string }) {
    return (await this.findUserByEmail(input.email)) ?? this.createUser({ email: input.email, passwordHash: null, name: input.name });
  }
  async createVerificationToken(input: { userId: string; purpose: 'email_verify' | 'password_reset'; tokenHash: string; expiresAt: Date }) {
    this.tokens.push({ ...input, usedAt: null });
  }
  async consumeVerificationToken(input: { purpose: 'email_verify' | 'password_reset'; tokenHash: string }) {
    const row = this.tokens.find((t) => t.purpose === input.purpose && t.tokenHash === input.tokenHash && !t.usedAt && t.expiresAt > new Date());
    if (!row) return null;
    row.usedAt = new Date();
    return row.userId;
  }
  async createSession(input: { userId: string; refreshTokenHash: string; deviceName: string; deviceId?: string; userAgent: string; ipAddress: string; expiresAt: Date }) {
    const s: SessionRecord = { id: randomUUID(), ...input, lastSeenAt: new Date(), revokedAt: null, createdAt: new Date() };
    this.sessions.set(s.id, s);
    return s;
  }
  async findSessionByRefreshHash(refreshTokenHash: string) {
    return [...this.sessions.values()].find((s) => s.refreshTokenHash === refreshTokenHash) ?? null;
  }
  async rotateSessionRefreshHash(sessionId: string, newHash: string, newExpiresAt: Date, deviceId?: string) {
    const s = this.sessions.get(sessionId);
    if (s) {
      s.refreshTokenHash = newHash;
      s.expiresAt = newExpiresAt;
      if (deviceId) s.deviceId = deviceId;
    }
  }
  async revokeSession(sessionId: string, userId: string) {
    const s = this.sessions.get(sessionId);
    if (!s || s.userId !== userId || s.revokedAt) return false;
    s.revokedAt = new Date();
    return true;
  }
  async revokeAllUserSessions(userId: string) {
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt) s.revokedAt = new Date();
    }
  }
  async listUserSessions(userId: string) {
    return [...this.sessions.values()].filter((s) => s.userId === userId && !s.revokedAt && s.expiresAt > new Date());
  }
  async createPkceCode(input: PkceCodeRecord) {
    this.pkceCodes.set(input.codeHash, input);
  }
  async consumePkceCode(codeHash: string) {
    const c = this.pkceCodes.get(codeHash);
    if (!c || c.usedAt || c.expiresAt <= new Date()) return null;
    c.usedAt = new Date();
    return c;
  }
  async recordSignInEvent(input: SignInEventInput) {
    this.signInEvents.push(input);
  }
}

describe('auth routes', () => {
  const secret = 's'.repeat(32);

  test('register, verify email, login, refresh rotation, session list & revoke', async () => {
    const store = new InMemoryAuthStore();
    let verifyToken = '';
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerAuthRoutes(app, {
      store,
      sessionSecret: secret,
      mailer: {
        sendVerificationEmail: async (_email, token) => { verifyToken = token; },
        sendPasswordResetEmail: async () => {},
      },
    });

    const reg = await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { email: 'alice@cactusclaw.ai', password: 'correct-horse-battery' } });
    expect(reg.statusCode).toBe(201);
    expect(verifyToken).toBeTruthy();

    const ver = await app.inject({ method: 'POST', url: '/v1/auth/verify-email', payload: { token: verifyToken } });
    expect(ver.statusCode).toBe(200);

    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'alice@cactusclaw.ai', password: 'correct-horse-battery', deviceName: 'MacBook' } });
    expect(login.statusCode).toBe(200);
    const { accessToken, refreshToken, sessionId } = login.json();

    const sessions = await app.inject({ method: 'GET', url: '/v1/auth/sessions', headers: { authorization: `Bearer ${accessToken}` } });
    expect(sessions.statusCode).toBe(200);
    expect(sessions.json().sessions).toHaveLength(1);

    const refreshed = await app.inject({ method: 'POST', url: '/v1/auth/refresh', payload: { refreshToken } });
    expect(refreshed.statusCode).toBe(200);
    expect(refreshed.json().refreshToken).not.toBe(refreshToken);

    const revoked = await app.inject({ method: 'DELETE', url: `/v1/auth/sessions/${sessionId}`, headers: { authorization: `Bearer ${accessToken}` } });
    expect(revoked.statusCode).toBe(200);

    const login2 = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'alice@cactusclaw.ai', password: 'correct-horse-battery', deviceName: 'WinLaptop' } });
    expect(login2.statusCode).toBe(200);

    const apiRefreshed = await app.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      payload: { refreshToken: login2.json().refreshToken },
    });
    expect(apiRefreshed.statusCode).toBe(200);
    expect(apiRefreshed.json().code).toBe(0);
    expect(apiRefreshed.json().data.accessToken).toBeTruthy();
    expect(apiRefreshed.json().data.refreshToken).not.toBe(login2.json().refreshToken);

    const apiLogout = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { authorization: `Bearer ${apiRefreshed.json().data.accessToken}` },
      payload: {},
    });
    expect(apiLogout.statusCode).toBe(200);
    expect(apiLogout.json()).toMatchObject({ code: 0, data: { ok: true, revoked: true } });

    const revokedRefresh = await app.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      payload: { refreshToken: apiRefreshed.json().data.refreshToken },
    });
    expect(revokedRefresh.statusCode).toBe(401);
    await app.close();
  });

  test('PKCE S256 authorization code exchange succeeds and rejects wrong verifier', async () => {
    const store = new InMemoryAuthStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerAuthRoutes(app, { store, sessionSecret: secret });

    await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { email: 'bob@cactusclaw.ai', password: 'correct-horse-battery' } });
    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'bob@cactusclaw.ai', password: 'correct-horse-battery' } });
    const { accessToken } = login.json();

    const verifier = 'v'.repeat(64);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const authRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/pkce/authorize',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { codeChallenge: challenge, redirectUri: 'cactusclaw://auth/callback' },
    });
    expect(authRes.statusCode).toBe(200);
    const { code } = authRes.json();

    const tokenRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/pkce/token',
      payload: { code, codeVerifier: verifier, redirectUri: 'cactusclaw://auth/callback' },
    });
    expect(tokenRes.statusCode).toBe(200);
    expect(tokenRes.json().accessToken).toBeTruthy();
    await app.close();
  });

  test('stores name on register, records sign-in events for success/failure across flows, and blocks suspended users', async () => {
    const store = new InMemoryAuthStore();
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerAuthRoutes(app, {
      store,
      sessionSecret: secret,
      oauthVerifier: {
        verifyProviderToken: async (_provider, token) => {
          if (token === 'bad-oauth') throw new Error('bad');
          return { providerUserId: 'gh-1', email: 'oauth@cactusclaw.ai', name: 'OAuth User' };
        },
      },
    });

    const reg = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { email: 'carol@cactusclaw.ai', password: 'correct-horse-battery', name: 'Carol Danvers' },
    });
    expect(reg.statusCode).toBe(201);
    expect(reg.json().name).toBe('Carol Danvers');
    expect((await store.findUserByEmail('carol@cactusclaw.ai'))?.name).toBe('Carol Danvers');

    const badPass = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: '198.51.100.77',
      headers: { 'x-cactus-device-id': 'dev-1', 'user-agent': 'CactusClaw/2026.12.16 Electron/34.0.0 Windows NT 10.0' },
      payload: { email: 'carol@cactusclaw.ai', password: 'wrong' },
    });
    expect(badPass.statusCode).toBe(401);

    const okLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: '198.51.100.77',
      headers: { 'x-cactus-device-id': 'dev-1', 'user-agent': 'CactusClaw/2026.12.16 Electron/34.0.0 Windows NT 10.0' },
      payload: { email: 'carol@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(okLogin.statusCode).toBe(200);

    const badOauth = await app.inject({ method: 'POST', url: '/v1/auth/oauth/github', payload: { token: 'bad-oauth' } });
    expect(badOauth.statusCode).toBe(401);
    const okOauth = await app.inject({ method: 'POST', url: '/v1/auth/oauth/github', payload: { token: 'good-oauth' } });
    expect(okOauth.statusCode).toBe(200);

    // Desktop exchange flow
    const codeResp = await app.inject({
      method: 'POST',
      url: '/v1/auth/desktop-code',
      headers: { authorization: `Bearer ${okLogin.json().accessToken}` },
    });
    const exchRes = await app.inject({
      method: 'POST',
      url: '/api/auth/exchange',
      headers: { 'x-cactus-device-id': 'dev-1' },
      payload: { authCode: codeResp.json().code },
    });
    expect(exchRes.statusCode).toBe(200);
    expect(exchRes.json().data.user.nickname).toBe('Carol Danvers');

    // Suspend Carol -> blocked on login, refresh, exchange
    const carol = (await store.findUserByEmail('carol@cactusclaw.ai'))!;
    carol.status = 'suspended';

    expect((await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: 'carol@cactusclaw.ai', password: 'correct-horse-battery' },
    })).statusCode).toBe(403);
    expect((await app.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      payload: { refreshToken: okLogin.json().refreshToken },
    })).statusCode).toBe(403);

    expect(store.signInEvents.some((e) => e.method === 'password' && !e.success && e.failureReason === 'invalid_credentials')).toBe(true);
    expect(store.signInEvents.some((e) => e.method === 'password' && !e.success && e.failureReason === 'account_suspended')).toBe(true);
    expect(store.signInEvents.some((e) => e.method === 'oauth_github' && !e.success)).toBe(true);
    expect(store.signInEvents.some((e) => e.method === 'oauth_github' && e.success)).toBe(true);
    expect(store.signInEvents.some((e) => e.method === 'desktop_exchange' && e.success)).toBe(true);
    expect(store.signInEvents.some((e) => e.method === 'refresh' && !e.success && e.failureReason === 'account_suspended')).toBe(true);

    await app.close();
  });

  test('enforces signup IP/device limits, verify-email resend (3/15m), password reset (5/15m) + session revocation + audit, and UnconfiguredMailer', async () => {
    const { createAuthMailer, UnconfiguredMailer, buildEmailVerificationLink, buildPasswordResetLink } = await import('../api/auth/mailer.js');
    const warnings: string[] = [];
    const unconf = new UnconfiguredMailer({
      publicWebOrigin: 'https://cactusclaw.dev',
      logger: { warn: (m) => warnings.push(m), error: (m) => warnings.push(m) },
    });
    expect(unconf.configured).toBe(false);
    await unconf.sendVerificationEmail('x@y.com', 'tok-123');
    expect(warnings.length).toBe(1);
    expect(buildEmailVerificationLink('https://cactusclaw.dev/', 'a+b')).toBe('https://cactusclaw.dev/portal?verify_token=a%2Bb');
    expect(buildPasswordResetLink('https://cactusclaw.dev/', 'a+b')).toBe('https://cactusclaw.dev/portal?reset_token=a%2Bb');

    const incomplete = createAuthMailer({
      provider: 'resend',
      logger: { warn: (m) => warnings.push(m), error: (m) => warnings.push(m) },
    });
    expect(incomplete.configured).toBe(false);

    const store = new InMemoryAuthStore();
    const sentVerify: string[] = [];
    const sentReset: string[] = [];
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerAuthRoutes(app, {
      store,
      sessionSecret: secret,
      signupLimitPerIpPerDay: 2,
      signupLimitPerDevicePerDay: 1,
      verifyResendLimitPer15m: 3,
      passwordResetLimitPer15m: 5,
      mailer: {
        sendVerificationEmail: async (_email, token) => { sentVerify.push(token); },
        sendPasswordResetEmail: async (_email, token) => { sentReset.push(token); },
      },
    });

    // Device limit = 1/day
    const r1 = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      remoteAddress: '198.51.100.1',
      headers: { 'x-cactus-device-id': 'dev-limit-1' },
      payload: { email: 'u1@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(r1.statusCode).toBe(201);

    const rDevBlocked = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      remoteAddress: '198.51.100.2',
      headers: { 'x-cactus-device-id': 'dev-limit-1' },
      payload: { email: 'u2@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(rDevBlocked.statusCode).toBe(429);
    expect(rDevBlocked.json().error).toBe('signup_rate_limited');

    // IP limit = 2/day
    const r2 = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      remoteAddress: '198.51.100.1',
      headers: { 'x-cactus-device-id': 'dev-limit-2' },
      payload: { email: 'u2@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(r2.statusCode).toBe(201);

    const rIpBlocked = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      remoteAddress: '198.51.100.1',
      headers: { 'x-cactus-device-id': 'dev-limit-3' },
      payload: { email: 'u3@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(rIpBlocked.statusCode).toBe(429);
    expect(rIpBlocked.json().error).toBe('signup_rate_limited');

    // Verify-email resend 3/15m
    for (let i = 0; i < 3; i++) {
      const resend = await app.inject({
        method: 'POST',
        url: '/v1/auth/verify-email/resend',
        remoteAddress: '198.51.100.50',
        payload: { email: 'u1@cactusclaw.ai' },
      });
      expect(resend.statusCode).toBe(200);
    }
    expect(sentVerify.length).toBe(5); // 2 initial + 3 resends
    const resendLimited = await app.inject({
      method: 'POST',
      url: '/v1/auth/verify-email/resend',
      remoteAddress: '198.51.100.50',
      payload: { email: 'u1@cactusclaw.ai' },
    });
    expect(resendLimited.statusCode).toBe(429);

    // Login -> create session, then request & confirm password reset -> revokes sessions + logs password_reset
    const login = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: '198.51.100.51',
      payload: { email: 'u1@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(login.statusCode).toBe(200);
    const oldRefresh = login.json().refreshToken as string;

    const resetReq = await app.inject({
      method: 'POST',
      url: '/v1/auth/password-reset/request',
      remoteAddress: '198.51.100.51',
      payload: { email: 'u1@cactusclaw.ai' },
    });
    expect(resetReq.statusCode).toBe(200);
    expect(sentReset).toHaveLength(1);

    const confirmRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/password-reset/confirm',
      remoteAddress: '198.51.100.51',
      payload: { token: sentReset[0], newPassword: 'brand-new-strong-password' },
    });
    expect(confirmRes.statusCode).toBe(200);

    // Old token reuse rejected
    const reuseRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/password-reset/confirm',
      remoteAddress: '198.51.100.51',
      payload: { token: sentReset[0], newPassword: 'another-password-123' },
    });
    expect(reuseRes.statusCode).toBe(400);

    // Old session revoked
    const oldRefreshRes = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      payload: { refreshToken: oldRefresh },
    });
    expect(oldRefreshRes.statusCode).toBe(401);

    expect(store.signInEvents.some((e) => e.method === 'password_reset' && e.success)).toBe(true);
    expect(store.signInEvents.some((e) => e.method === 'password_reset' && !e.success)).toBe(true);

    // Reset request 5/15m limit
    for (let i = 0; i < 4; i++) {
      expect((await app.inject({
        method: 'POST',
        url: '/v1/auth/password-reset/request',
        remoteAddress: '198.51.100.51',
        payload: { email: 'u1@cactusclaw.ai' },
      })).statusCode).toBe(200);
    }
    expect((await app.inject({
      method: 'POST',
      url: '/v1/auth/password-reset/request',
      remoteAddress: '198.51.100.51',
      payload: { email: 'u1@cactusclaw.ai' },
    })).statusCode).toBe(429);

    await app.close();
  });

  test('ResendMailer enforces sandbox mode, retries transient 429/503, and logs 422 bounces', async () => {
    const { createAuthMailer, ResendDeliveryError, ResendMailer } = await import('../api/auth/mailer.js');
    const logs: Array<{ level: string; msg: string; meta?: Record<string, unknown> }> = [];
    const logger = {
      info: (msg: string, meta?: Record<string, unknown>) => logs.push({ level: 'info', msg, meta }),
      warn: (msg: string, meta?: Record<string, unknown>) => logs.push({ level: 'warn', msg, meta }),
      error: (msg: string, meta?: Record<string, unknown>) => logs.push({ level: 'error', msg, meta }),
    };

    let fetchCalls = 0;
    const sandboxSuppressed: string[] = [];
    const sandboxMailer = createAuthMailer({
      provider: 'resend',
      from: 'noreply@cactusclaw.dev',
      apiKey: 're_test_key',
      publicWebOrigin: 'https://cactusclaw.dev',
      sandboxMode: true,
      domainVerified: false,
      logger,
      onSandboxMessage: (m) => sandboxSuppressed.push(m.subject),
      fetchImpl: async () => {
        fetchCalls += 1;
        return new Response('{}', { status: 200 });
      },
    });
    await sandboxMailer.sendVerificationEmail('alice@example.com', 'tok-1');
    expect(fetchCalls).toBe(0);
    expect(sandboxSuppressed).toHaveLength(1);
    expect(logs.some((l) => l.meta?.event === 'email_sandbox_suppressed')).toBe(true);

    // Unverified domain even with sandboxMode=false must still suppress network call
    const unverifiedDomainMailer = new ResendMailer({
      apiKey: 're_test_key',
      from: 'noreply@cactusclaw.dev',
      sandboxMode: false,
      domainVerified: false,
      logger,
      fetchImpl: async () => {
        fetchCalls += 1;
        return new Response('{}', { status: 200 });
      },
    });
    await unverifiedDomainMailer.sendPasswordResetEmail('alice@example.com', 'tok-2');
    expect(fetchCalls).toBe(0);

    // Live mode retries transient 503/429 and succeeds
    let attempts = 0;
    const sleeps: number[] = [];
    const liveMailer = new ResendMailer({
      apiKey: 're_test_key',
      from: 'noreply@cactusclaw.dev',
      sandboxMode: false,
      domainVerified: true,
      sleepImpl: async (ms) => { sleeps.push(ms); },
      logger,
      fetchImpl: async () => {
        attempts += 1;
        if (attempts === 1) return new Response('busy', { status: 503 });
        if (attempts === 2) return new Response('rate limited', { status: 429, headers: { 'retry-after': '1' } });
        return new Response(JSON.stringify({ id: 'em_123' }), { status: 200 });
      },
    });
    await liveMailer.sendVerificationEmail('alice@example.com', 'tok-3');
    expect(attempts).toBe(3);
    expect(sleeps).toEqual([250, 1000]);

    // 422 bounce -> non-retryable, logged cleanly
    const bounceMailer = new ResendMailer({
      apiKey: 're_test_key',
      from: 'noreply@cactusclaw.dev',
      sandboxMode: false,
      domainVerified: true,
      logger,
      fetchImpl: async () => new Response(JSON.stringify({ message: 'Invalid recipient' }), { status: 422 }),
    });
    await expect(bounceMailer.sendVerificationEmail('bounce@example.com', 'tok-4')).rejects.toThrow(ResendDeliveryError);
    expect(logs.some((l) => l.meta?.event === 'email_bounce_or_rejected' && l.meta?.status === 422)).toBe(true);
  });

  test('invite-code errors return 403 invite_code_required / invalid_invite_code on registration', async () => {
    const store = new InMemoryAuthStore();
    store.createUser = async (input) => {
      if (!input.inviteCode) throw new InviteCodeError('invite_code_required');
      if (input.inviteCode !== 'VALID-CODE') throw new InviteCodeError('invalid_invite_code');
      return {
        id: randomUUID(),
        email: input.email.toLowerCase(),
        name: input.name ?? '',
        passwordHash: input.passwordHash,
        emailVerifiedAt: null,
        role: 'user',
        status: 'active',
      };
    };

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerAuthRoutes(app, { store, sessionSecret: secret });

    const missing = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { email: 'm@cactusclaw.ai', password: 'correct-horse-battery' },
    });
    expect(missing.statusCode).toBe(403);
    expect(missing.json().error).toBe('invite_code_required');

    const bad = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { email: 'm@cactusclaw.ai', password: 'correct-horse-battery', inviteCode: 'NOPE' },
    });
    expect(bad.statusCode).toBe(403);
    expect(bad.json().error).toBe('invalid_invite_code');

    const ok = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: { email: 'm@cactusclaw.ai', password: 'correct-horse-battery', inviteCode: 'VALID-CODE' },
    });
    expect(ok.statusCode).toBe(201);
    await app.close();
  });
});

const pgAuthTestUrl = process.env.CACTUS_TEST_DATABASE_URL;

describe.skipIf(!pgAuthTestUrl)('PostgreSQL invite codes & tied starter credits', () => {
  test('enforces invite_only_policy, expiration, revocation, concurrent max_uses race, and tied starter credits', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const pgMod = (await import('pg')).default;
    const { hashToken } = await import('../api/auth/crypto.js');
    const { normalizeInviteCode, PgAuthStore } = await import('../api/auth/store.js');
    const { PgAccountStore } = await import('../api/account/store.js');

    const schema = `test_inv_${randomUUID().replaceAll('-', '')}`;
    const control = new pgMod.Pool({ connectionString: pgAuthTestUrl });
    await control.query(`CREATE SCHEMA ${schema}`);
    const pool = new pgMod.Pool({ connectionString: pgAuthTestUrl, options: `-c search_path=${schema}` });

    try {
      const dir = new URL('../db/migrations/', import.meta.url);
      for (const file of readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort()) {
        const sql = readFileSync(new URL(file, dir), 'utf8').replaceAll('cactusclaw.', `${schema}.`);
        await pool.query(sql);
      }

      const store = new PgAuthStore(pool);
      const accountStore = new PgAccountStore(pool);
      const verifyTokens = new Map<string, string>();
      const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
      await registerAuthRoutes(app, {
        store,
        sessionSecret: 'i'.repeat(32),
        signupLimitPerIpPerDay: 50,
        mailer: {
          sendVerificationEmail: async (email, token) => { verifyTokens.set(email, token); },
          sendPasswordResetEmail: async () => {},
        },
      });

      // Enable requireInviteCode + tieStarterCreditsToInvite
      await pool.query(
        `INSERT INTO system_settings (key, value_json, updated_by)
         VALUES ('invite_only_policy', '{"requireInviteCode":true,"tieStarterCreditsToInvite":true}'::jsonb, 'test')`,
      );

      // Missing code -> 403 invite_code_required
      const missingRes = await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: { email: 'noinv@cactusclaw.test', password: 'correct-horse-battery' },
      });
      expect(missingRes.statusCode).toBe(403);
      expect(missingRes.json().error).toBe('invite_code_required');

      // Seed expired, revoked, and max_uses=2 codes
      await pool.query(
        `INSERT INTO invite_codes (id, code_hash, code_prefix, max_uses, expires_at)
         VALUES ($1, $2, 'CACTUS-EXP', 5, NOW() - INTERVAL '1 hour')`,
        [randomUUID(), hashToken(normalizeInviteCode('CACTUS-EXPIRED'))],
      );
      await pool.query(
        `INSERT INTO invite_codes (id, code_hash, code_prefix, max_uses, revoked_at)
         VALUES ($1, $2, 'CACTUS-REV', 5, NOW())`,
        [randomUUID(), hashToken(normalizeInviteCode('CACTUS-REVOKED'))],
      );
      const limitedId = randomUUID();
      await pool.query(
        `INSERT INTO invite_codes (id, code_hash, code_prefix, max_uses, starter_credits_micros)
         VALUES ($1, $2, 'CACTUS-LIM', 2, 750000)`,
        [limitedId, hashToken(normalizeInviteCode('CACTUS-LIMIT-2'))],
      );

      expect((await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: 'exp@cactusclaw.test', password: 'correct-horse-battery', inviteCode: 'CACTUS-EXPIRED' },
      })).statusCode).toBe(403);
      expect((await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: 'rev@cactusclaw.test', password: 'correct-horse-battery', inviteCode: 'CACTUS-REVOKED' },
      })).statusCode).toBe(403);

      // Concurrent race on max_uses = 2 with 4 simultaneous registrations -> strictly 2 succeed (201), 2 fail (403)
      const race = await Promise.all([1, 2, 3, 4].map((n) =>
        app.inject({
          method: 'POST',
          url: '/v1/auth/register',
          payload: {
            email: `race-${n}@cactusclaw.test`,
            password: 'correct-horse-battery',
            inviteCode: 'cactus-limit-2',
          },
        }),
      ));
      expect(race.map((r) => r.statusCode).sort()).toEqual([201, 201, 403, 403]);
      const okReg = race.find((r) => r.statusCode === 201)!;
      const okUserId = okReg.json().id as string;
      const okEmail = okReg.json().email as string;

      // Verify email -> grants invite's custom 750_000 starter credits
      await app.inject({
        method: 'POST',
        url: '/v1/auth/verify-email',
        payload: { token: verifyTokens.get(okEmail) },
      });
      const ledger = await pool.query('SELECT delta_micros FROM credit_ledger WHERE user_id = $1', [okUserId]);
      expect(Number(ledger.rows[0].delta_micros)).toBe(750_000);

      // Disable requireInviteCode but keep tieStarterCreditsToInvite=true -> signup without invite gets 0 credits even after verify
      await pool.query(
        `UPDATE system_settings SET value_json = '{"requireInviteCode":false,"tieStarterCreditsToInvite":true}'::jsonb
         WHERE key = 'invite_only_policy'`,
      );
      const openReg = await app.inject({
        method: 'POST',
        url: '/v1/auth/register',
        payload: { email: 'open-no-inv@cactusclaw.test', password: 'correct-horse-battery' },
      });
      expect(openReg.statusCode).toBe(201);
      await app.inject({
        method: 'POST',
        url: '/v1/auth/verify-email',
        payload: { token: verifyTokens.get('open-no-inv@cactusclaw.test') },
      });
      const noCreditLedger = await pool.query('SELECT delta_micros FROM credit_ledger WHERE user_id = $1', [openReg.json().id]);
      expect(noCreditLedger.rows).toHaveLength(0);

      // Account deletion cleans up invite_redemptions
      expect(await accountStore.deleteUserAccount(okUserId)).toBe(true);
      const redemptions = await pool.query('SELECT 1 FROM invite_redemptions WHERE user_id = $1', [okUserId]);
      expect(redemptions.rows).toHaveLength(0);

      await app.close();
    } finally {
      await pool.end();
      await control.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await control.end();
    }
  });
});
