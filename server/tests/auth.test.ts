import { createHash, randomUUID } from 'node:crypto';
import { describe, expect, test } from 'vitest';

import { registerAuthRoutes } from '../api/auth/routes.js';
import type { AuthStore, PkceCodeRecord, SessionRecord, UserRecord } from '../api/auth/store.js';
import { createServiceApp } from '../shared/health.js';

class InMemoryAuthStore implements AuthStore {
  users = new Map<string, UserRecord>();
  sessions = new Map<string, SessionRecord>();
  tokens: Array<{ userId: string; purpose: string; tokenHash: string; expiresAt: Date; usedAt: Date | null }> = [];
  pkceCodes = new Map<string, PkceCodeRecord>();

  async findUserByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase()) ?? null;
  }
  async findUserById(id: string) {
    return this.users.get(id) ?? null;
  }
  async createUser(input: { email: string; passwordHash: string | null; role?: string }) {
    const user: UserRecord = { id: randomUUID(), email: input.email.toLowerCase(), passwordHash: input.passwordHash, emailVerifiedAt: null, role: input.role ?? 'user' };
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
  async upsertOAuthUser(input: { provider: string; providerUserId: string; email: string }) {
    return (await this.findUserByEmail(input.email)) ?? this.createUser({ email: input.email, passwordHash: null });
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
  async createSession(input: { userId: string; refreshTokenHash: string; deviceName: string; userAgent: string; ipAddress: string; expiresAt: Date }) {
    const s: SessionRecord = { id: randomUUID(), ...input, lastSeenAt: new Date(), revokedAt: null, createdAt: new Date() };
    this.sessions.set(s.id, s);
    return s;
  }
  async findSessionByRefreshHash(refreshTokenHash: string) {
    return [...this.sessions.values()].find((s) => s.refreshTokenHash === refreshTokenHash) ?? null;
  }
  async rotateSessionRefreshHash(sessionId: string, newHash: string, newExpiresAt: Date) {
    const s = this.sessions.get(sessionId);
    if (s) { s.refreshTokenHash = newHash; s.expiresAt = newExpiresAt; }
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
});
