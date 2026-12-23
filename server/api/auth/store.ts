import { randomUUID } from 'node:crypto';

import type pg from 'pg';

import { coarsenUserAgent, truncateIp } from '../../shared/privacy.js';
import { hashToken } from './crypto.js';

export interface StarterCreditsPolicy {
  enabled: boolean;
  starterCreditsMicros: number;
  dailyGlobalCapMicros: number;
}

export interface InviteOnlyPolicy {
  requireInviteCode: boolean;
  tieStarterCreditsToInvite: boolean;
}

export const DEFAULT_STARTER_CREDITS_POLICY: StarterCreditsPolicy = {
  enabled: true,
  starterCreditsMicros: 500_000,
  dailyGlobalCapMicros: 25_000_000,
};

export const DEFAULT_INVITE_ONLY_POLICY: InviteOnlyPolicy = {
  requireInviteCode: false,
  tieStarterCreditsToInvite: false,
};

export class InviteCodeError extends Error {
  readonly code: 'invite_code_required' | 'invalid_invite_code';

  constructor(code: 'invite_code_required' | 'invalid_invite_code', message?: string) {
    super(message ?? code);
    this.name = 'InviteCodeError';
    this.code = code;
  }
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export interface UserRecord {
  id: string;
  email: string;
  name?: string;
  passwordHash: string | null;
  emailVerifiedAt: Date | null;
  role: string;
  status?: 'active' | 'suspended';
  plan?: string;
}

export interface SessionRecord {
  id: string;
  userId: string;
  refreshTokenHash: string;
  deviceName: string;
  deviceId?: string;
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

export interface SignInEventInput {
  userId: string | null;
  emailAttempted: string;
  method: string;
  success: boolean;
  failureReason?: string | null;
  deviceId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthStore {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(input: {
    email: string;
    passwordHash: string | null;
    name?: string;
    role?: string;
    inviteCode?: string;
  }): Promise<UserRecord>;
  markEmailVerified(userId: string): Promise<void>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  upsertOAuthUser(input: { provider: string; providerUserId: string; email: string; name?: string }): Promise<UserRecord>;
  createVerificationToken(input: { userId: string; purpose: 'email_verify' | 'password_reset'; tokenHash: string; expiresAt: Date }): Promise<void>;
  consumeVerificationToken(input: { purpose: 'email_verify' | 'password_reset'; tokenHash: string }): Promise<string | null>;
  createSession(input: {
    userId: string;
    refreshTokenHash: string;
    deviceName: string;
    deviceId?: string;
    userAgent: string;
    ipAddress: string;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  findSessionByRefreshHash(refreshTokenHash: string): Promise<SessionRecord | null>;
  rotateSessionRefreshHash(sessionId: string, newHash: string, newExpiresAt: Date, deviceId?: string): Promise<void>;
  revokeSession(sessionId: string, userId: string): Promise<boolean>;
  revokeAllUserSessions(userId: string): Promise<void>;
  listUserSessions(userId: string): Promise<SessionRecord[]>;
  createPkceCode(input: PkceCodeRecord): Promise<void>;
  consumePkceCode(codeHash: string): Promise<PkceCodeRecord | null>;
  recordSignInEvent?(input: SignInEventInput): Promise<void>;
  getInvitePolicy?(): Promise<InviteOnlyPolicy>;
}

function buildPersonalOrgName(name: string | undefined, email: string): string {
  const cleanName = (name ?? '').trim();
  if (cleanName) return `${cleanName}'s Workspace`;
  const localPart = email.split('@')[0]?.trim() || 'Personal';
  return `${localPart}'s Workspace`;
}

async function provisionUserDefaults(
  client: pg.PoolClient,
  userId: string,
  email: string,
  name: string | undefined,
): Promise<void> {
  const orgId = randomUUID();
  const orgName = buildPersonalOrgName(name, email);
  const slug = `personal-${userId}`;

  await client.query(
    `INSERT INTO organizations (id, name, slug, plan_id, seat_limit)
     VALUES ($1, $2, $3, 'free', 1)`,
    [orgId, orgName, slug],
  );
  await client.query(
    `INSERT INTO organization_members (org_id, user_id, seat_role)
     VALUES ($1, $2, 'owner')
     ON CONFLICT (org_id, user_id) DO NOTHING`,
    [orgId, userId],
  );
  await client.query(
    `INSERT INTO user_plans (user_id, plan_id)
     VALUES ($1, 'free')
     ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
}

export class PgAuthStore implements AuthStore {
  private readonly starterDefaults: StarterCreditsPolicy;
  private readonly inviteDefaults: InviteOnlyPolicy;

  constructor(
    private readonly pool: pg.Pool,
    starterPolicyDefaults: StarterCreditsPolicy = DEFAULT_STARTER_CREDITS_POLICY,
    invitePolicyDefaults: InviteOnlyPolicy | boolean = DEFAULT_INVITE_ONLY_POLICY,
  ) {
    this.starterDefaults = starterPolicyDefaults;
    this.inviteDefaults = typeof invitePolicyDefaults === 'boolean'
      ? { requireInviteCode: invitePolicyDefaults, tieStarterCreditsToInvite: false }
      : invitePolicyDefaults;
  }

  private async readInvitePolicy(db: pg.Pool | pg.PoolClient): Promise<InviteOnlyPolicy> {
    const res = await db.query<{ value_json: Partial<InviteOnlyPolicy> }>(
      "SELECT value_json FROM system_settings WHERE key = 'invite_only_policy'",
    );
    const val = res.rows[0]?.value_json;
    return {
      requireInviteCode: typeof val?.requireInviteCode === 'boolean'
        ? val.requireInviteCode
        : this.inviteDefaults.requireInviteCode,
      tieStarterCreditsToInvite: typeof val?.tieStarterCreditsToInvite === 'boolean'
        ? val.tieStarterCreditsToInvite
        : this.inviteDefaults.tieStarterCreditsToInvite,
    };
  }

  async getInvitePolicy(): Promise<InviteOnlyPolicy> {
    return this.readInvitePolicy(this.pool);
  }

  private async grantStarterCreditsTx(client: pg.PoolClient, userId: string): Promise<void> {
    const policyRes = await client.query<{ value_json: Partial<StarterCreditsPolicy> }>(
      "SELECT value_json FROM system_settings WHERE key = 'starter_credits_policy'",
    );
    const rowVal = policyRes.rows[0]?.value_json;
    const enabled = typeof rowVal?.enabled === 'boolean' ? rowVal.enabled : this.starterDefaults.enabled;
    const defaultMicros = typeof rowVal?.starterCreditsMicros === 'number' && Number.isFinite(rowVal.starterCreditsMicros)
      ? Math.max(0, Math.floor(rowVal.starterCreditsMicros))
      : this.starterDefaults.starterCreditsMicros;

    if (!enabled) return;

    const invitePolicy = await this.readInvitePolicy(client);
    const inviteRes = await client.query<{ starter_credits_micros: string | null }>(
      `SELECT ic.starter_credits_micros
       FROM invite_redemptions ir
       JOIN invite_codes ic ON ic.id = ir.invite_code_id
       WHERE ir.user_id = $1
       LIMIT 1`,
      [userId],
    );
    const redeemed = inviteRes.rows[0];
    if (invitePolicy.tieStarterCreditsToInvite && !redeemed) {
      return;
    }

    const micros = redeemed?.starter_credits_micros != null
      ? Math.max(0, Number(redeemed.starter_credits_micros))
      : defaultMicros;

    if (micros <= 0) return;

    await client.query(
      `INSERT INTO credit_ledger (id, user_id, delta_micros, reason, idempotency_key, reference_id)
       VALUES ($1, $2, $3, 'starter_grant', $4, '')
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [randomUUID(), userId, micros, `starter_grant:${userId}`],
    );
  }

  private async redeemInviteCodeTx(
    client: pg.PoolClient,
    userId: string,
    rawInviteCode: string | undefined,
  ): Promise<void> {
    const invitePolicy = await this.readInvitePolicy(client);
    const normalized = normalizeInviteCode(rawInviteCode ?? '');

    if (!normalized) {
      if (invitePolicy.requireInviteCode) {
        throw new InviteCodeError('invite_code_required', 'An invite code is required to register');
      }
      return;
    }

    const codeHash = hashToken(normalized);
    const res = await client.query<{
      id: string;
      max_uses: number | null;
      uses_count: number;
      expires_at: Date | null;
      revoked_at: Date | null;
    }>(
      `SELECT id, max_uses, uses_count, expires_at, revoked_at
       FROM invite_codes
       WHERE code_hash = $1
       FOR UPDATE`,
      [codeHash],
    );

    const invite = res.rows[0];
    if (!invite) {
      throw new InviteCodeError('invalid_invite_code', 'Invite code is invalid');
    }
    if (invite.revoked_at) {
      throw new InviteCodeError('invalid_invite_code', 'Invite code has been revoked');
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now()) {
      throw new InviteCodeError('invalid_invite_code', 'Invite code has expired');
    }
    if (invite.max_uses != null && invite.uses_count >= invite.max_uses) {
      throw new InviteCodeError('invalid_invite_code', 'Invite code has reached its usage limit');
    }

    await client.query('UPDATE invite_codes SET uses_count = uses_count + 1 WHERE id = $1', [invite.id]);
    await client.query(
      `INSERT INTO invite_redemptions (id, invite_code_id, user_id)
       VALUES ($1, $2, $3)`,
      [randomUUID(), invite.id, userId],
    );
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.password_hash, u.email_verified_at, u.role,
              COALESCE(u.status, 'active') AS status, COALESCE(p.plan_id, 'free') AS plan
       FROM users u
       LEFT JOIN user_plans p ON p.user_id = u.id
       WHERE u.email = $1`,
      [email.toLowerCase()],
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      emailVerifiedAt: r.email_verified_at,
      role: r.role,
      status: r.status === 'suspended' ? 'suspended' : 'active',
      plan: r.plan,
    };
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.password_hash, u.email_verified_at, u.role,
              COALESCE(u.status, 'active') AS status, COALESCE(p.plan_id, 'free') AS plan
       FROM users u LEFT JOIN user_plans p ON p.user_id = u.id WHERE u.id = $1`,
      [id],
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      passwordHash: r.password_hash,
      emailVerifiedAt: r.email_verified_at,
      role: r.role,
      status: r.status === 'suspended' ? 'suspended' : 'active',
      plan: r.plan,
    };
  }

  async createUser(input: {
    email: string;
    passwordHash: string | null;
    name?: string;
    role?: string;
    inviteCode?: string;
  }): Promise<UserRecord> {
    const id = randomUUID();
    const email = input.email.toLowerCase();
    const cleanName = (input.name ?? '').trim();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `INSERT INTO users (id, email, password_hash, name, role, plan, status)
         VALUES ($1, $2, $3, $4, $5, 'free', 'active')
         RETURNING id, email, name, password_hash, email_verified_at, role, status`,
        [id, email, input.passwordHash, cleanName, input.role ?? 'user'],
      );
      await provisionUserDefaults(client, id, email, cleanName);
      await this.redeemInviteCodeTx(client, id, input.inviteCode);
      await client.query('COMMIT');
      const r = res.rows[0];
      return {
        id: r.id,
        email: r.email,
        name: r.name,
        passwordHash: r.password_hash,
        emailVerifiedAt: r.email_verified_at,
        role: r.role,
        status: r.status === 'suspended' ? 'suspended' : 'active',
        plan: 'free',
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async markEmailVerified(userId: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW() WHERE id = $1',
        [userId],
      );
      await this.grantStarterCreditsTx(client, userId);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.pool.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [userId, passwordHash]);
  }

  async upsertOAuthUser(input: { provider: string; providerUserId: string; email: string; name?: string }): Promise<UserRecord> {
    const existingLink = await this.pool.query(
      'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2',
      [input.provider, input.providerUserId],
    );
    if (existingLink.rows[0]) {
      const user = await this.findUserById(existingLink.rows[0].user_id);
      if (user) {
        if (!user.emailVerifiedAt) {
          await this.markEmailVerified(user.id);
          return (await this.findUserById(user.id))!;
        }
        return user;
      }
    }
    let user = await this.findUserByEmail(input.email);
    if (!user) {
      user = await this.createUser({ email: input.email, passwordHash: null, name: input.name });
      await this.markEmailVerified(user.id);
    } else if (!user.emailVerifiedAt) {
      await this.markEmailVerified(user.id);
    }
    await this.pool.query(
      'INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
      [randomUUID(), user.id, input.provider, input.providerUserId],
    );
    return (await this.findUserById(user.id))!;
  }

  async createVerificationToken(input: { userId: string; purpose: 'email_verify' | 'password_reset'; tokenHash: string; expiresAt: Date }): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'UPDATE verification_tokens SET used_at = NOW() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL',
        [input.userId, input.purpose],
      );
      await client.query(
        'INSERT INTO verification_tokens (id, user_id, purpose, token_hash, expires_at) VALUES ($1, $2, $3, $4, $5)',
        [randomUUID(), input.userId, input.purpose, input.tokenHash, input.expiresAt],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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

  async createSession(input: {
    userId: string;
    refreshTokenHash: string;
    deviceName: string;
    deviceId?: string;
    userAgent: string;
    ipAddress: string;
    expiresAt: Date;
  }): Promise<SessionRecord> {
    const id = randomUUID();
    const safeUa = coarsenUserAgent(input.userAgent);
    const safeIp = truncateIp(input.ipAddress);
    const deviceId = (input.deviceId ?? '').trim().slice(0, 128);
    const res = await this.pool.query(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_name, device_id, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, user_id, refresh_token_hash, device_name, device_id, user_agent, ip_address, last_seen_at, expires_at, revoked_at, created_at`,
      [id, input.userId, input.refreshTokenHash, input.deviceName, deviceId, safeUa, safeIp, input.expiresAt],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      userId: r.user_id,
      refreshTokenHash: r.refresh_token_hash,
      deviceName: r.device_name,
      deviceId: r.device_id,
      userAgent: r.user_agent,
      ipAddress: r.ip_address,
      lastSeenAt: r.last_seen_at,
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
    };
  }

  async findSessionByRefreshHash(refreshTokenHash: string): Promise<SessionRecord | null> {
    const res = await this.pool.query(
      'SELECT id, user_id, refresh_token_hash, device_name, device_id, user_agent, ip_address, last_seen_at, expires_at, revoked_at, created_at FROM sessions WHERE refresh_token_hash = $1',
      [refreshTokenHash],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      userId: r.user_id,
      refreshTokenHash: r.refresh_token_hash,
      deviceName: r.device_name,
      deviceId: r.device_id,
      userAgent: r.user_agent,
      ipAddress: r.ip_address,
      lastSeenAt: r.last_seen_at,
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
    };
  }

  async rotateSessionRefreshHash(sessionId: string, newHash: string, newExpiresAt: Date, deviceId?: string): Promise<void> {
    const cleanDeviceId = (deviceId ?? '').trim().slice(0, 128);
    await this.pool.query(
      `UPDATE sessions
       SET refresh_token_hash = $2,
           expires_at = $3,
           last_seen_at = NOW(),
           device_id = CASE WHEN $4 <> '' THEN $4 ELSE device_id END
       WHERE id = $1`,
      [sessionId, newHash, newExpiresAt, cleanDeviceId],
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
      `SELECT id, user_id, refresh_token_hash, device_name, device_id, user_agent, ip_address, last_seen_at, expires_at, revoked_at, created_at
       FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY last_seen_at DESC`,
      [userId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      refreshTokenHash: r.refresh_token_hash,
      deviceName: r.device_name,
      deviceId: r.device_id,
      userAgent: r.user_agent,
      ipAddress: r.ip_address,
      lastSeenAt: r.last_seen_at,
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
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
      codeHash: r.code_hash,
      userId: r.user_id,
      codeChallenge: r.code_challenge,
      redirectUri: r.redirect_uri,
      expiresAt: r.expires_at,
      usedAt: r.used_at,
    };
  }

  async recordSignInEvent(input: SignInEventInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO sign_in_events
         (id, user_id, email_attempted, method, success, failure_reason, device_id, ip_truncated, user_agent_coarse)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        randomUUID(),
        input.userId,
        input.emailAttempted.slice(0, 255),
        input.method.slice(0, 64),
        input.success,
        input.failureReason ?? null,
        (input.deviceId ?? '').trim().slice(0, 128),
        truncateIp(input.ipAddress),
        coarsenUserAgent(input.userAgent),
      ],
    );
  }
}
