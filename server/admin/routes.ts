import crypto from 'node:crypto';
import path from 'node:path';

import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';

import { signAccessToken, verifyAccessToken, verifyPassword } from '../api/auth/crypto.js';
import type { PilotReportStore } from '../shared/pilotReportStore.js';
import { applySecurityHeaders, registerSpaFallback } from '../shared/staticServe.js';

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  plan: string;
  creditBalanceCents?: number;
  createdAt: string;
}

export interface AdminAuditLogRow {
  id: string;
  adminEmail: string;
  action: string;
  targetUserId: string;
  ipAddress: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ClientReleaseRow {
  id: string;
  version: string;
  platform: string;
  buildHash: string;
  asarHash: string;
  downloadUrl?: string;
  sha256?: string;
  releaseNotes?: string;
  status: 'active' | 'deprecated' | 'revoked';
  createdAt: string;
}

export interface TamperLogRow {
  id: string;
  userId: string;
  ipAddress: string;
  deviceId: string;
  clientVersion: string;
  buildHash: string;
  asarHash: string;
  reason: string;
  path: string;
  createdAt: string;
}

export interface ErrorReportRow {
  id: string;
  userId: string | null;
  appVersion: string;
  platform: string;
  errorName: string;
  errorMessage: string;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  planBreakdown: Record<string, number>;
  totalRequests: number;
  totalTokens: number;
  totalCostCents: number;
  totalCreditsIssuedCents: number;
  errorReportsCount: number;
  tamperBlocksCount: number;
  activeReleasesCount: number;
}

export interface AdminAuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  passwordHash: string;
}

export interface AdminStore {
  listUsers(limit?: number, search?: string): Promise<AdminUserRow[]>;
  updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null>;
  recordAuditLog(entry: {
    adminEmail: string;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
  listAuditLogs(limit?: number): Promise<AdminAuditLogRow[]>;
  findAdminByEmail?(email: string): Promise<AdminAuthUser | null>;
  getOverview?(): Promise<AdminOverviewStats>;
  adjustUserCredits?(
    userId: string,
    amountCents: number,
    reason: string,
  ): Promise<{ creditBalanceCents: number } | null>;
  listErrorReports?(limit?: number): Promise<ErrorReportRow[]>;
  listReleases?(limit?: number): Promise<ClientReleaseRow[]>;
  publishRelease?(input: {
    version: string;
    platform: string;
    buildHash: string;
    asarHash: string;
    downloadUrl?: string;
    sha256?: string;
    releaseNotes?: string;
    status: 'active' | 'deprecated' | 'revoked';
  }): Promise<ClientReleaseRow>;
  updateReleaseStatus?(
    releaseId: string,
    status: 'active' | 'deprecated' | 'revoked',
  ): Promise<ClientReleaseRow | null>;
  listTamperLogs?(limit?: number): Promise<TamperLogRow[]>;
}

export class PgAdminStore implements AdminStore {
  constructor(private readonly pool: pg.Pool) {}

  async findAdminByEmail(email: string): Promise<AdminAuthUser | null> {
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      password_hash: string | null;
    }>(
      `SELECT id, email, COALESCE(name, '') AS name, role, password_hash
       FROM users
       WHERE LOWER(email) = LOWER($1) AND role = 'admin'
       LIMIT 1`,
      [email],
    );
    const row = res.rows[0];
    if (!row || !row.password_hash) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      passwordHash: row.password_hash,
    };
  }

  async getOverview(): Promise<AdminOverviewStats> {
    const [usersRes, planRes, usageRes, ledgerRes, errRes, tamperRes, relRes] = await Promise.all([
      this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users'),
      this.pool.query<{ plan: string; count: string }>(
        `SELECT COALESCE(p.plan_id, 'free') AS plan, COUNT(*)::text AS count
         FROM users u LEFT JOIN user_plans p ON p.user_id = u.id GROUP BY 1`,
      ),
      this.pool.query<{ reqs: string; tokens: string; cost: string }>(
        `SELECT COUNT(*)::text AS reqs,
                COALESCE(SUM(input_tokens + output_tokens), 0)::text AS tokens,
                (COALESCE(SUM(cost_micros), 0) / 10000.0)::text AS cost
         FROM usage_events`,
      ),
      this.pool.query<{ total: string }>(
        `SELECT (COALESCE(SUM(delta_micros) FILTER (WHERE delta_micros > 0), 0) / 10000.0)::text AS total
         FROM credit_ledger`,
      ),
      this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM error_reports'),
      this.pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM tamper_audit_logs'),
      this.pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM client_releases WHERE status = 'active'`,
      ),
    ]);

    const planBreakdown: Record<string, number> = {};
    for (const r of planRes.rows) {
      planBreakdown[r.plan] = Number(r.count);
    }

    return {
      totalUsers: Number(usersRes.rows[0]?.count ?? 0),
      planBreakdown,
      totalRequests: Number(usageRes.rows[0]?.reqs ?? 0),
      totalTokens: Number(usageRes.rows[0]?.tokens ?? 0),
      totalCostCents: Number(usageRes.rows[0]?.cost ?? 0),
      totalCreditsIssuedCents: Number(ledgerRes.rows[0]?.total ?? 0),
      errorReportsCount: Number(errRes.rows[0]?.count ?? 0),
      tamperBlocksCount: Number(tamperRes.rows[0]?.count ?? 0),
      activeReleasesCount: Number(relRes.rows[0]?.count ?? 0),
    };
  }

  async listUsers(limit = 50, search = ''): Promise<AdminUserRow[]> {
    const trimmed = search.trim();
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      plan: string;
      credit_balance_cents: string;
      created_at: Date;
    }>(
      `SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role, COALESCE(p.plan_id, 'free') AS plan,
              (COALESCE((SELECT SUM(cl.delta_micros) FROM credit_ledger cl WHERE cl.user_id = u.id), 0) / 10000.0)::text AS credit_balance_cents,
              u.created_at
       FROM users u
       LEFT JOIN user_plans p ON p.user_id = u.id
       WHERE ($2 = '' OR u.email ILIKE '%' || $2 || '%' OR COALESCE(u.name, '') ILIKE '%' || $2 || '%')
       ORDER BY u.created_at DESC
       LIMIT $1`,
      [limit, trimmed],
    );
    return res.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      plan: r.plan,
      creditBalanceCents: Number(r.credit_balance_cents ?? 0),
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null> {
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      plan: string;
      created_at: Date;
    }>(
      `WITH updated_plan AS (
         INSERT INTO user_plans (user_id, plan_id)
         SELECT id, $2 FROM users WHERE id = $1
         ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, updated_at = NOW()
         RETURNING user_id, plan_id
       )
       SELECT u.id, u.email, COALESCE(u.name, '') AS name, u.role, p.plan_id AS plan, u.created_at
       FROM updated_plan p JOIN users u ON u.id = p.user_id`,
      [userId, plan],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      plan: row.plan,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async adjustUserCredits(
    userId: string,
    amountCents: number,
    reason: string,
  ): Promise<{ creditBalanceCents: number } | null> {
    const exists = await this.pool.query<{ id: string }>('SELECT id FROM users WHERE id = $1', [userId]);
    if (!exists.rows[0]) return null;

    const id = crypto.randomUUID();
    const idempotencyKey = `admin_adjust:${id}`;
    await this.pool.query(
      `INSERT INTO credit_ledger (id, user_id, delta_micros, reason, idempotency_key, reference_id)
       VALUES ($1, $2, $3, 'adjustment', $4, $5)`,
      [id, userId, amountCents * 10_000, idempotencyKey, reason],
    );
    const bal = await this.pool.query<{ balance: string }>(
      `SELECT (COALESCE(SUM(delta_micros), 0) / 10000.0)::text AS balance FROM credit_ledger WHERE user_id = $1`,
      [userId],
    );
    return { creditBalanceCents: Number(bal.rows[0]?.balance ?? 0) };
  }

  async recordAuditLog(entry: {
    adminEmail: string;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO admin_audit_logs (id, admin_email, action, target_user_id, ip_address, metadata_json)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        crypto.randomUUID(),
        entry.adminEmail,
        entry.action,
        entry.targetUserId ?? '',
        entry.ipAddress,
        JSON.stringify(entry.metadata ?? {}),
      ],
    );
  }

  async listAuditLogs(limit = 50): Promise<AdminAuditLogRow[]> {
    const res = await this.pool.query<{
      id: string;
      admin_email: string;
      action: string;
      target_user_id: string;
      ip_address: string;
      metadata_json: Record<string, unknown>;
      created_at: Date;
    }>(
      `SELECT id, admin_email, action, target_user_id, ip_address, metadata_json, created_at
       FROM admin_audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      adminEmail: r.admin_email,
      action: r.action,
      targetUserId: r.target_user_id,
      ipAddress: r.ip_address,
      metadata: r.metadata_json ?? {},
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listErrorReports(limit = 50): Promise<ErrorReportRow[]> {
    const res = await this.pool.query<{
      id: string;
      user_id: string | null;
      app_version: string;
      platform: string;
      error_name: string;
      error_message: string;
      created_at: Date;
    }>(
      `SELECT id, user_id, app_version, platform, error_name, error_message, created_at
       FROM error_reports
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      appVersion: r.app_version,
      platform: r.platform,
      errorName: r.error_name,
      errorMessage: r.error_message,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async listReleases(limit = 50): Promise<ClientReleaseRow[]> {
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `SELECT id, version, platform, build_hash, asar_hash,
              COALESCE(download_url, '') AS download_url,
              COALESCE(sha256, '') AS sha256,
              COALESCE(release_notes, '') AS release_notes,
              status, created_at
       FROM client_releases
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      version: r.version,
      platform: r.platform,
      buildHash: r.build_hash,
      asarHash: r.asar_hash,
      downloadUrl: r.download_url,
      sha256: r.sha256,
      releaseNotes: r.release_notes,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async publishRelease(input: {
    version: string;
    platform: string;
    buildHash: string;
    asarHash: string;
    downloadUrl?: string;
    sha256?: string;
    releaseNotes?: string;
    status: 'active' | 'deprecated' | 'revoked';
  }): Promise<ClientReleaseRow> {
    const id = crypto.randomUUID();
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `INSERT INTO client_releases (id, version, platform, build_hash, asar_hash, download_url, sha256, release_notes, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (version, platform, build_hash, asar_hash)
       DO UPDATE SET status = EXCLUDED.status,
                     download_url = COALESCE(NULLIF(EXCLUDED.download_url, ''), client_releases.download_url),
                     sha256 = COALESCE(NULLIF(EXCLUDED.sha256, ''), client_releases.sha256),
                     release_notes = COALESCE(NULLIF(EXCLUDED.release_notes, ''), client_releases.release_notes)
       RETURNING id, version, platform, build_hash, asar_hash, download_url, sha256, release_notes, status, created_at`,
      [
        id,
        input.version,
        input.platform,
        input.buildHash,
        input.asarHash,
        input.downloadUrl ?? '',
        input.sha256 ?? '',
        input.releaseNotes ?? '',
        input.status,
      ],
    );
    const row = res.rows[0];
    return {
      id: row.id,
      version: row.version,
      platform: row.platform,
      buildHash: row.build_hash,
      asarHash: row.asar_hash,
      downloadUrl: row.download_url,
      sha256: row.sha256,
      releaseNotes: row.release_notes,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async updateReleaseStatus(
    releaseId: string,
    status: 'active' | 'deprecated' | 'revoked',
  ): Promise<ClientReleaseRow | null> {
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      download_url: string;
      sha256: string;
      release_notes: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `UPDATE client_releases SET status = $2 WHERE id = $1
       RETURNING id, version, platform, build_hash, asar_hash, download_url, sha256, release_notes, status, created_at`,
      [releaseId, status],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      version: row.version,
      platform: row.platform,
      buildHash: row.build_hash,
      asarHash: row.asar_hash,
      downloadUrl: row.download_url,
      sha256: row.sha256,
      releaseNotes: row.release_notes,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  async listTamperLogs(limit = 50): Promise<TamperLogRow[]> {
    const res = await this.pool.query<{
      id: string;
      user_id: string;
      ip_address: string;
      device_id: string;
      client_version: string;
      build_hash: string;
      asar_hash: string;
      reason: string;
      path: string;
      created_at: Date;
    }>(
      `SELECT id, user_id, ip_address, device_id, client_version, build_hash, asar_hash, reason, path, created_at
       FROM tamper_audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      ipAddress: r.ip_address,
      deviceId: r.device_id,
      clientVersion: r.client_version,
      buildHash: r.build_hash,
      asarHash: r.asar_hash,
      reason: r.reason,
      path: r.path,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

function parseAllowedIps(raw: string): Set<string> {
  const set = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    set.add(trimmed);
    set.add(normalizeIp(trimmed));
  }
  return set;
}

function timingSafeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

const ADMIN_COOKIE_NAME = 'cactus_admin_session';

const usersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  q: z.string().max(120).optional(),
});

const limitQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const updatePlanParamsSchema = z.object({
  id: z.string().uuid(),
});

const updatePlanBodySchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
});

const adjustCreditsBodySchema = z.object({
  amountCents: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0),
  reason: z.string().trim().min(3).max(200),
});

const adminLoginBodySchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});

const publishReleaseBodySchema = z.object({
  version: z.string().trim().min(1).max(64),
  platform: z.enum(['win32', 'darwin', 'linux', 'all']).default('all'),
  buildHash: z.string().trim().regex(/^[a-f0-9]{64}$/),
  asarHash: z.string().trim().regex(/^[a-f0-9]{64}$/),
  downloadUrl: z.string().trim().url().or(z.literal('')).optional(),
  sha256: z.string().trim().regex(/^[a-f0-9]{64}$/).or(z.literal('')).optional(),
  releaseNotes: z.string().trim().max(2000).optional(),
  status: z.enum(['active', 'deprecated', 'revoked']).default('active'),
});

const updateReleaseStatusBodySchema = z.object({
  status: z.enum(['active', 'deprecated', 'revoked']),
});

export interface AdminRouteDeps {
  store: AdminStore;
  adminApiSecret: string | undefined;
  sessionSecret?: string;
  allowedIps: string;
  isProduction?: boolean;
  adminUiDistDir?: string;
  pilotReports?: PilotReportStore;
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps,
): Promise<void> {
  const allowedIpSet = parseAllowedIps(deps.allowedIps);
  const loginFailures = new Map<string, { count: number; resetAt: number }>();

  app.addHook('onRequest', async (req, reply) => {
    applySecurityHeaders(reply);
    if (!req.url.startsWith('/admin')) return;

    const clientIp = req.ip;
    if (!allowedIpSet.has(clientIp) && !allowedIpSet.has(normalizeIp(clientIp))) {
      return reply.status(403).send({ error: 'Forbidden: IP address not allow-listed' });
    }

    // Public-within-IP-allowlist static admin UI & login/logout endpoints
    if (
      req.method === 'GET' &&
      (req.url === '/admin' ||
        req.url === '/admin/' ||
        req.url.startsWith('/admin/assets/') ||
        req.url === '/admin/favicon.ico')
    ) {
      return;
    }
    if (
      req.method === 'POST' &&
      (req.url === '/admin/auth/login' || req.url === '/admin/auth/logout')
    ) {
      return;
    }

    // 1. Machine/CI auth via x-admin-secret
    const secretHeader = req.headers['x-admin-secret'];
    const providedSecret = typeof secretHeader === 'string' ? secretHeader : '';
    if (
      deps.adminApiSecret &&
      providedSecret &&
      timingSafeSecretEqual(providedSecret, deps.adminApiSecret)
    ) {
      (req as unknown as { adminEmail?: string }).adminEmail =
        typeof req.headers['x-admin-email'] === 'string' && req.headers['x-admin-email'].trim()
          ? req.headers['x-admin-email'].trim()
          : 'admin@internal';
      return;
    }

    // 2. Browser UI auth via HttpOnly signed session cookie + CSRF header on mutations
    if (deps.sessionSecret) {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[ADMIN_COOKIE_NAME];
      if (token) {
        const claims = await verifyAccessToken(token, deps.sessionSecret);
        if (claims && claims.role === 'admin') {
          const current = await deps.store.findAdminByEmail?.(claims.email);
          if (current?.id !== claims.sub || current.role !== 'admin') {
            return reply.status(401).send({ error: 'Unauthorized: admin authentication required' });
          }
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            if (req.headers['x-cactus-csrf'] !== '1') {
              return reply.status(403).send({ error: 'CSRF check failed' });
            }
          }
          (req as unknown as { adminEmail?: string }).adminEmail = claims.email;
          return;
        }
      }
    }

    return reply.status(401).send({ error: 'Unauthorized: admin authentication required' });
  });

  app.post('/admin/auth/login', async (req, reply) => {
    const ip = normalizeIp(req.ip);
    const now = Date.now();
    const rate = loginFailures.get(ip);
    if (rate && rate.resetAt > now && rate.count >= 5) {
      return reply.status(429).send({ error: 'Too many failed login attempts. Try again later.' });
    }

    const body = adminLoginBodySchema.safeParse(req.body);
    if (!body.success || !deps.store.findAdminByEmail || !deps.sessionSecret) {
      return reply.status(400).send({ error: 'Invalid credentials payload' });
    }

    const admin = await deps.store.findAdminByEmail(body.data.email);
    const valid = admin ? await verifyPassword(admin.passwordHash, body.data.password) : false;

    if (!admin || !valid) {
      const nextCount = rate && rate.resetAt > now ? rate.count + 1 : 1;
      loginFailures.set(ip, { count: nextCount, resetAt: now + 15 * 60 * 1000 });
      await deps.store.recordAuditLog({
        adminEmail: body.data.email,
        action: 'admin.auth.login_failed',
        ipAddress: ip,
      });
      return reply.status(401).send({ error: 'Invalid email or password' });
    }

    loginFailures.delete(ip);
    const sessionJwt = await signAccessToken(
      { sub: admin.id, sid: crypto.randomUUID(), email: admin.email, role: 'admin' },
      deps.sessionSecret,
      8 * 60 * 60,
    );

    const cookieParts = [
      `${ADMIN_COOKIE_NAME}=${encodeURIComponent(sessionJwt)}`,
      'HttpOnly',
      'Path=/admin',
      'SameSite=Strict',
      `Max-Age=${8 * 60 * 60}`,
    ];
    if (deps.isProduction) cookieParts.push('Secure');

    await deps.store.recordAuditLog({
      adminEmail: admin.email,
      action: 'admin.auth.login',
      ipAddress: ip,
    });

    reply.header('Set-Cookie', cookieParts.join('; '));
    return reply.send({ admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role } });
  });

  app.post('/admin/auth/logout', async (_req, reply) => {
    reply.header(
      'Set-Cookie',
      `${ADMIN_COOKIE_NAME}=; HttpOnly; Path=/admin; SameSite=Strict; Max-Age=0`,
    );
    return reply.send({ ok: true });
  });

  app.get('/admin/auth/me', async (req, reply) => {
    const adminEmail = (req as unknown as { adminEmail?: string }).adminEmail ?? 'admin@internal';
    return reply.send({ email: adminEmail, role: 'admin' });
  });

  app.get('/admin/overview', async (_req, reply) => {
    if (!deps.store.getOverview) {
      return reply.status(501).send({ error: 'Overview not supported by store' });
    }
    const overview = await deps.store.getOverview();
    return reply.send({ overview });
  });

  app.get('/admin/pilot/reports', async (_req, reply) => {
    if (!deps.pilotReports) return { enabled: false };
    return reply.header('Cache-Control', 'no-store').send({ enabled: true, ...await deps.pilotReports.adminView() });
  });

  app.post('/admin/pilot/reports/:id/retry', async (req, reply) => {
    if (!deps.pilotReports) return reply.code(404).send({ error: 'pilot_disabled' });
    const params = updatePlanParamsSchema.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_report_id' });
    const email = (req as unknown as { adminEmail?: string }).adminEmail ?? 'admin@internal';
    if (!await deps.pilotReports.retry(params.data.id, email, normalizeIp(req.ip))) {
      return reply.code(409).send({ error: 'report_cannot_be_retried' });
    }
    return { queued: true };
  });

  app.get('/admin/users', async (req, reply) => {
    const query = usersQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const adminEmail = (req as unknown as { adminEmail?: string }).adminEmail ?? 'admin@internal';
    const users = await deps.store.listUsers(query.data.limit ?? 50, query.data.q ?? '');
    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.users.list',
      ipAddress: normalizeIp(req.ip),
      metadata: { count: users.length, search: query.data.q ?? '' },
    });

    return reply.send({ users });
  });

  app.post('/admin/users/:id/plan', async (req, reply) => {
    const params = updatePlanParamsSchema.safeParse(req.params);
    const body = updatePlanBodySchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return reply.status(400).send({ error: 'Invalid user ID or plan' });
    }

    const adminEmail = (req as unknown as { adminEmail?: string }).adminEmail ?? 'admin@internal';
    const updated = await deps.store.updateUserPlan(params.data.id, body.data.plan);
    if (!updated) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.user.plan.update',
      targetUserId: params.data.id,
      ipAddress: normalizeIp(req.ip),
      metadata: { plan: body.data.plan },
    });

    return reply.send({ user: updated });
  });

  app.post('/admin/users/:id/credits', async (req, reply) => {
    const params = updatePlanParamsSchema.safeParse(req.params);
    const body = adjustCreditsBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.adjustUserCredits) {
      return reply.status(400).send({ error: 'Invalid credit adjustment payload' });
    }

    const adminEmail = (req as unknown as { adminEmail?: string }).adminEmail ?? 'admin@internal';
    const result = await deps.store.adjustUserCredits(
      params.data.id,
      body.data.amountCents,
      body.data.reason,
    );
    if (!result) {
      return reply.status(404).send({ error: 'User not found' });
    }

    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.user.credits.adjust',
      targetUserId: params.data.id,
      ipAddress: normalizeIp(req.ip),
      metadata: { amountCents: body.data.amountCents, reason: body.data.reason },
    });

    return reply.send(result);
  });

  app.get('/admin/audit-logs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const logs = await deps.store.listAuditLogs(query.data.limit ?? 50);
    return reply.send({ logs });
  });

  app.get('/admin/error-reports', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listErrorReports) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const reports = await deps.store.listErrorReports(query.data.limit ?? 50);
    return reply.send({ reports });
  });

  app.get('/admin/releases', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listReleases) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const releases = await deps.store.listReleases(query.data.limit ?? 50);
    return reply.send({ releases });
  });

  app.post('/admin/releases', async (req, reply) => {
    const body = publishReleaseBodySchema.safeParse(req.body);
    if (!body.success || !deps.store.publishRelease) {
      return reply.status(400).send({ error: 'Invalid release manifest payload' });
    }
    const adminEmail = (req as unknown as { adminEmail?: string }).adminEmail ?? 'release-ci@internal';
    const release = await deps.store.publishRelease(body.data);
    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.release.publish',
      ipAddress: normalizeIp(req.ip),
      metadata: { version: release.version, platform: release.platform, status: release.status },
    });

    return reply.status(201).send({ release });
  });

  app.patch('/admin/releases/:id/status', async (req, reply) => {
    const params = updatePlanParamsSchema.safeParse(req.params);
    const body = updateReleaseStatusBodySchema.safeParse(req.body);
    if (!params.success || !body.success || !deps.store.updateReleaseStatus) {
      return reply.status(400).send({ error: 'Invalid release status payload' });
    }
    const adminEmail = (req as unknown as { adminEmail?: string }).adminEmail ?? 'admin@internal';
    const release = await deps.store.updateReleaseStatus(params.data.id, body.data.status);
    if (!release) {
      return reply.status(404).send({ error: 'Release not found' });
    }
    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.release.status',
      targetUserId: params.data.id,
      ipAddress: normalizeIp(req.ip),
      metadata: { status: body.data.status },
    });
    return reply.send({ release });
  });

  app.get('/admin/tamper-logs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listTamperLogs) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const logs = await deps.store.listTamperLogs(query.data.limit ?? 50);
    return reply.send({ logs });
  });

  registerSpaFallback(app, {
    distDir: deps.adminUiDistDir ?? path.resolve(process.cwd(), '..', 'admin-web', 'dist'),
    urlPrefix: '/admin',
    skipPrefixes: ['/admin/auth', '/admin/overview', '/admin/users', '/admin/audit-logs', '/admin/error-reports', '/admin/releases', '/admin/tamper-logs', '/admin/pilot'],
  });
}
