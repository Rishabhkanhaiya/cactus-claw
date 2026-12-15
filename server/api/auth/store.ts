import { randomUUID } from 'node:crypto';

import type pg from 'pg';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string | null;
  emailVerifiedAt: Date | null;
  role: string;
  plan?: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  deviceName: string;
  userAgent: string;
  ipAddress: string;
  lastSeenAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface PkceCodeRecord {
  codeHash: string;
  userId: string;
  codeChallenge: string;
  redirectUri: string;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(input: { email: string; passwordHash: string | null; role?: string }): Promise<UserRecord>;
  markEmailVerified(userId: string): Promise<void>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  upsertOAuthUser(input: { provider: string; providerUserId: string; email: string }): Promise<UserRecord>;
  createVerificationToken(input: { userId: string; purpose: 'email_verify' | 'password_reset'; tokenHash: string; expiresAt: Date }): Promise<void>;
  consumeVerificationToken(input: { purpose: 'email_verify' | 'password_reset'; tokenHash: string }): Promise<string | null>;
  createSession(input: { userId: string; refreshTokenHash: string; deviceName: string; userAgent: string; ipAddress: string; expiresAt: Date }): Promise<SessionRecord>;
  findSessionByRefreshHash(refreshTokenHash: string): Promise<SessionRecord | null>;
  rotateSessionRefreshHash(sessionId: string, newHash: string, newExpiresAt: Date): Promise<void>;
  revokeSession(sessionId: string, userId: string): Promise<boolean>;
  revokeAllUserSessions(userId: string): Promise<void>;
  listUserSessions(userId: string): Promise<SessionRecord[]>;
  createPkceCode(input: PkceCodeRecord): Promise<void>;
  consumePkceCode(codeHash: string): Promise<PkceCodeRecord | null>;
}

export class PgAuthStore implements AuthStore {
  constructor(private readonly pool: pg.Pool) {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      'SELECT id, email, password_hash, email_verified_at, role FROM users WHERE email = $1',
      [email.toLowerCase()],
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return { id: r.id, email: r.email, passwordHash: r.password_hash, emailVerifiedAt: r.email_verified_at, role: r.role };
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `SELECT u.id, u.email, u.password_hash, u.email_verified_at, u.role, COALESCE(p.plan_id, 'free') AS plan
       FROM users u LEFT JOIN user_plans p ON p.user_id = u.id WHERE u.id = $1`,
      [id],
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return { id: r.id, email: r.email, passwordHash: r.password_hash, emailVerifiedAt: r.email_verified_at, role: r.role, plan: r.plan };
  }

  async createUser(input: { email: string; passwordHash: string | null; role?: string }): Promise<UserRecord> {
    const id = randomUUID();
    const res = await this.pool.query(
      'INSERT INTO users (id, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, email, password_hash, email_verified_at, role',
      [id, input.email.toLowerCase(), input.passwordHash, input.role ?? 'user'],
    );
    const r = res.rows[0];
    return { id: r.id, email: r.email, passwordHash: r.password_hash, emailVerifiedAt: r.email_verified_at, role: r.role };
  }

  async markEmailVerified(userId: string): Promise<void> {
    await this.pool.query('UPDATE users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1', [userId]);
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.pool.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [userId, passwordHash]);
  }

  async upsertOAuthUser(input: { provider: string; providerUserId: string; email: string }): Promise<UserRecord> {
    const existingLink = await this.pool.query(
      'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2',
      [input.provider, input.providerUserId],
    );
    if (existingLink.rows[0]) {
      const user = await this.findUserById(existingLink.rows[0].user_id);
      if (user) return user;
    }
    let user = await this.findUserByEmail(input.email);
    if (!user) {
      user = await this.createUser({ email: input.email, passwordHash: null });
      await this.markEmailVerified(user.id);
    }
    await this.pool.query(
      'INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [randomUUID(), user.id, input.provider, input.providerUserId],
    );
    return (await this.findUserById(user.id))!;
  }

  async createVerificationToken(input: { userId: string; purpose: 'email_verify' | 'password_reset'; tokenHash: string; expiresAt: Date }): Promise<void> {
    await this.pool.query(
      'INSERT INTO verification_tokens (id, user_id, purpose, token_hash, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [randomUUID(), input.userId, input.purpose, input.tokenHash, input.expiresAt],
    );
  }

  async consumeVerificationToken(input: { purpose: 'email_verify' | 'password_reset'; tokenHash: string }): Promise<string | null> {
    const res = await this.pool.query(
      `UPDATE verification_tokens
       SET used_at = NOW()
       WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id`,
      [input.tokenHash, input.purpose],
    );
    return res.rows[0]?.user_id ?? null;
  }

  async createSession(input: { userId: string; refreshTokenHash: string; deviceName: string; userAgent: string; ipAddress: string; expiresAt: Date }): Promise<SessionRecord> {
    const id = randomUUID();
    const res = await this.pool.query(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_name, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, user_id, refresh_token_hash, device_name, user_agent, ip_address, last_seen_at, expires_at, revoked_at, created_at`,
      [id, input.userId, input.refreshTokenHash, input.deviceName, input.userAgent, input.ipAddress, input.expiresAt],
    );
    const r = res.rows[0];
    return {
      id: r.id, userId: r.user_id, refreshTokenHash: r.refresh_token_hash,
      deviceName: r.device_name, userAgent: r.user_agent, ipAddress: r.ip_address,
      lastSeenAt: r.last_seen_at, expiresAt: r.expires_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    };
  }

  async findSessionByRefreshHash(refreshTokenHash: string): Promise<SessionRecord | null> {
    const res = await this.pool.query(
      'SELECT id, user_id, refresh_token_hash, device_name, user_agent, ip_address, last_seen_at, expires_at, revoked_at, created_at FROM sessions WHERE refresh_token_hash = $1',
      [refreshTokenHash],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id, userId: r.user_id, refreshTokenHash: r.refresh_token_hash,
      deviceName: r.device_name, userAgent: r.user_agent, ipAddress: r.ip_address,
      lastSeenAt: r.last_seen_at, expiresAt: r.expires_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    };
  }

  async rotateSessionRefreshHash(sessionId: string, newHash: string, newExpiresAt: Date): Promise<void> {
    await this.pool.query(
      'UPDATE sessions SET refresh_token_hash = $2, expires_at = $3, last_seen_at = NOW() WHERE id = $1',
      [sessionId, newHash, newExpiresAt],
    );
  }

  async revokeSession(sessionId: string, userId: string): Promise<boolean> {
    const res = await this.pool.query(
      'UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL',
      [sessionId, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.pool.query('UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const res = await this.pool.query(
      `SELECT id, user_id, refresh_token_hash, device_name, user_agent, ip_address, last_seen_at, expires_at, revoked_at, created_at
       FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY last_seen_at DESC`,
      [userId],
    );
    return res.rows.map((r) => ({
      id: r.id, userId: r.user_id, refreshTokenHash: r.refresh_token_hash,
      deviceName: r.device_name, userAgent: r.user_agent, ipAddress: r.ip_address,
      lastSeenAt: r.last_seen_at, expiresAt: r.expires_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    }));
  }

  async createPkceCode(input: PkceCodeRecord): Promise<void> {
    await this.pool.query(
      'INSERT INTO pkce_codes (code_hash, user_id, code_challenge, redirect_uri, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [input.codeHash, input.userId, input.codeChallenge, input.redirectUri, input.expiresAt],
    );
  }

  async consumePkceCode(codeHash: string): Promise<PkceCodeRecord | null> {
    const res = await this.pool.query(
      `UPDATE pkce_codes
       SET used_at = NOW()
       WHERE code_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING code_hash, user_id, code_challenge, redirect_uri, expires_at, used_at`,
      [codeHash],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      codeHash: r.code_hash, userId: r.user_id, codeChallenge: r.code_challenge,
      redirectUri: r.redirect_uri, expiresAt: r.expires_at, usedAt: r.used_at,
    };
  }
}
