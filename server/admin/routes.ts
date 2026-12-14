import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  plan: string;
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

export interface AdminStore {
  listUsers(limit?: number): Promise<AdminUserRow[]>;
  updateUserPlan(userId: string, plan: 'free' | 'pro' | 'team'): Promise<AdminUserRow | null>;
  recordAuditLog(entry: {
    adminEmail: string;
    action: string;
    targetUserId?: string;
    ipAddress: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
  listAuditLogs(limit?: number): Promise<AdminAuditLogRow[]>;
}

export class PgAdminStore implements AdminStore {
  constructor(private readonly pool: pg.Pool) {}

  async listUsers(limit = 50): Promise<AdminUserRow[]> {
    const res = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      plan: string;
      created_at: Date;
    }>(
      `SELECT id, email, COALESCE(name, '') AS name, role, COALESCE(plan, 'free') AS plan, created_at
       FROM users
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      plan: r.plan,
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
      `UPDATE users
       SET plan = $2
       WHERE id = $1
       RETURNING id, email, COALESCE(name, '') AS name, role, COALESCE(plan, 'free') AS plan, created_at`,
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

const limitQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const updatePlanParamsSchema = z.object({
  id: z.string().uuid(),
});

const updatePlanBodySchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
});

export interface AdminRouteDeps {
  store: AdminStore;
  adminApiSecret: string | undefined;
  allowedIps: string;
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  deps: AdminRouteDeps,
): Promise<void> {
  const allowedIpSet = parseAllowedIps(deps.allowedIps);

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/admin')) return;

    const clientIp = req.ip;
    if (!allowedIpSet.has(clientIp) && !allowedIpSet.has(normalizeIp(clientIp))) {
      return reply.status(403).send({ error: 'Forbidden: IP address not allow-listed' });
    }

    const secretHeader = req.headers['x-admin-secret'];
    const providedSecret = typeof secretHeader === 'string' ? secretHeader : '';
    if (
      !deps.adminApiSecret ||
      !providedSecret ||
      !timingSafeSecretEqual(providedSecret, deps.adminApiSecret)
    ) {
      return reply.status(401).send({ error: 'Unauthorized: invalid admin secret' });
    }
  });

  app.get('/admin/users', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const adminEmail =
      typeof req.headers['x-admin-email'] === 'string' && req.headers['x-admin-email'].trim()
        ? req.headers['x-admin-email'].trim()
        : 'admin@internal';

    const users = await deps.store.listUsers(query.data.limit ?? 50);
    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.users.list',
      ipAddress: normalizeIp(req.ip),
      metadata: { count: users.length },
    });

    return reply.send({ users });
  });

  app.post('/admin/users/:id/plan', async (req, reply) => {
    const params = updatePlanParamsSchema.safeParse(req.params);
    const body = updatePlanBodySchema.safeParse(req.body);
    if (!params.success || !body.success) {
      return reply.status(400).send({ error: 'Invalid user ID or plan' });
    }

    const adminEmail =
      typeof req.headers['x-admin-email'] === 'string' && req.headers['x-admin-email'].trim()
        ? req.headers['x-admin-email'].trim()
        : 'admin@internal';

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

  app.get('/admin/audit-logs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }

    const logs = await deps.store.listAuditLogs(query.data.limit ?? 50);
    return reply.send({ logs });
  });
}
