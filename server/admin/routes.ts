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

export interface ClientReleaseRow {
  id: string;
  version: string;
  platform: string;
  buildHash: string;
  asarHash: string;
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
  publishRelease?(input: {
    version: string;
    platform: string;
    buildHash: string;
    asarHash: string;
    status: 'active' | 'deprecated' | 'revoked';
  }): Promise<ClientReleaseRow>;
  listTamperLogs?(limit?: number): Promise<TamperLogRow[]>;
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

  async publishRelease(input: {
    version: string;
    platform: string;
    buildHash: string;
    asarHash: string;
    status: 'active' | 'deprecated' | 'revoked';
  }): Promise<ClientReleaseRow> {
    const id = crypto.randomUUID();
    const res = await this.pool.query<{
      id: string;
      version: string;
      platform: string;
      build_hash: string;
      asar_hash: string;
      status: 'active' | 'deprecated' | 'revoked';
      created_at: Date;
    }>(
      `INSERT INTO client_releases (id, version, platform, build_hash, asar_hash, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (version, platform, build_hash, asar_hash)
       DO UPDATE SET status = EXCLUDED.status
       RETURNING id, version, platform, build_hash, asar_hash, status, created_at`,
      [id, input.version, input.platform, input.buildHash, input.asarHash, input.status],
    );
    const row = res.rows[0];
    return {
      id: row.id,
      version: row.version,
      platform: row.platform,
      buildHash: row.build_hash,
      asarHash: row.asar_hash,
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

const limitQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const updatePlanParamsSchema = z.object({
  id: z.string().uuid(),
});

const updatePlanBodySchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
});

const publishReleaseBodySchema = z.object({
  version: z.string().trim().min(1).max(64),
  platform: z.enum(['win32', 'darwin', 'linux', 'all']).default('all'),
  buildHash: z.string().trim().regex(/^[a-f0-9]{64}$/),
  asarHash: z.string().trim().regex(/^[a-f0-9]{64}$/),
  status: z.enum(['active', 'deprecated', 'revoked']).default('active'),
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

    // Allow the static HTML dashboard shell at GET /admin (returns zero data;
    // all /admin/* API routes below strictly require x-admin-secret).
    if (req.method === 'GET' && (req.url === '/admin' || req.url === '/admin/')) {
      return;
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

  app.get('/admin', async (_req, reply) => {
    return reply.type('text/html; charset=utf-8').send(ADMIN_DASHBOARD_HTML);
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

  app.post('/admin/releases', async (req, reply) => {
    const body = publishReleaseBodySchema.safeParse(req.body);
    if (!body.success || !deps.store.publishRelease) {
      return reply.status(400).send({ error: 'Invalid release manifest payload' });
    }
    const adminEmail =
      typeof req.headers['x-admin-email'] === 'string' && req.headers['x-admin-email'].trim()
        ? req.headers['x-admin-email'].trim()
        : 'release-ci@internal';

    const release = await deps.store.publishRelease(body.data);
    await deps.store.recordAuditLog({
      adminEmail,
      action: 'admin.release.publish',
      ipAddress: normalizeIp(req.ip),
      metadata: { version: release.version, platform: release.platform, status: release.status },
    });

    return reply.status(201).send({ release });
  });

  app.get('/admin/tamper-logs', async (req, reply) => {
    const query = limitQuerySchema.safeParse(req.query);
    if (!query.success || !deps.store.listTamperLogs) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }
    const logs = await deps.store.listTamperLogs(query.data.limit ?? 50);
    return reply.send({ logs });
  });
}

const ADMIN_DASHBOARD_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CactusClaw Admin</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f1117; color: #e5e7eb; margin: 0; padding: 24px; }
    h1, h2 { margin: 0 0 12px; }
    .card { background: #181c24; border: 1px solid #2a3140; border-radius: 10px; padding: 16px; margin-bottom: 20px; }
    .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    input, button, select { padding: 8px 12px; border-radius: 6px; border: 1px solid #374151; background: #111827; color: #f9fafb; }
    button { background: #16a34a; border-color: #16a34a; cursor: pointer; font-weight: 600; }
    button.sec { background: #2563eb; border-color: #2563eb; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #2a3140; }
    .muted { color: #9ca3af; font-size: 13px; }
    .err { color: #f87171; }
  </style>
</head>
<body>
  <h1>CactusClaw Admin Dashboard</h1>
  <div class="card">
    <div class="row">
      <input id="secret" type="password" placeholder="Paste ADMIN_API_SECRET" style="min-width: 340px;" />
      <button onclick="connectAdmin()">Connect &amp; Refresh</button>
      <span id="status" class="muted">Enter ADMIN_API_SECRET from server/.env</span>
    </div>
  </div>
  <div class="card">
    <h2>Users &amp; Plans</h2>
    <table><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Plan</th><th>Created</th><th>Change Plan</th></tr></thead><tbody id="usersBody"></tbody></table>
  </div>
  <div class="card">
    <h2>Tamper &amp; Abuse Logs</h2>
    <table><thead><tr><th>Time</th><th>User</th><th>IP</th><th>Version</th><th>Reason</th><th>Path</th></tr></thead><tbody id="tamperBody"></tbody></table>
  </div>
  <div class="card">
    <h2>Admin Audit Logs</h2>
    <table><thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>IP</th></tr></thead><tbody id="auditBody"></tbody></table>
  </div>
  <script>
    const secretEl = document.getElementById('secret');
    secretEl.value = sessionStorage.getItem('cactus_admin_secret') || '';
    function headers() { return { 'x-admin-secret': secretEl.value.trim(), 'content-type': 'application/json' }; }
    function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
    async function connectAdmin() {
      const s = secretEl.value.trim();
      if (!s) return;
      sessionStorage.setItem('cactus_admin_secret', s);
      const st = document.getElementById('status');
      st.textContent = 'Loading...';
      try {
        const [uRes, tRes, aRes] = await Promise.all([
          fetch('/admin/users', { headers: headers() }),
          fetch('/admin/tamper-logs', { headers: headers() }),
          fetch('/admin/audit-logs', { headers: headers() }),
        ]);
        if (!uRes.ok) { st.innerHTML = '<span class="err">Auth failed (' + uRes.status + ')</span>'; return; }
        const { users } = await uRes.json();
        const { logs: tamperLogs } = await tRes.json();
        const { logs: auditLogs } = await aRes.json();
        st.textContent = 'Connected (' + users.length + ' users)';
        document.getElementById('usersBody').innerHTML = users.map(u =>
          '<tr><td>' + esc(u.email) + '</td><td>' + esc(u.name) + '</td><td>' + esc(u.role) + '</td><td><strong>' + esc(u.plan) + '</strong></td><td>' + esc(u.createdAt) + '</td>' +
          '<td><button class="sec" onclick="setPlan(\\'' + esc(u.id) + '\\',\\'free\\')">Free</button> <button class="sec" onclick="setPlan(\\'' + esc(u.id) + '\\',\\'pro\\')">Pro</button> <button onclick="setPlan(\\'' + esc(u.id) + '\\',\\'team\\')">Team</button></td></tr>'
        ).join('');
        document.getElementById('tamperBody').innerHTML = (tamperLogs || []).map(l =>
          '<tr><td>' + esc(l.createdAt) + '</td><td>' + esc(l.userId) + '</td><td>' + esc(l.ipAddress) + '</td><td>' + esc(l.clientVersion) + '</td><td>' + esc(l.reason) + '</td><td>' + esc(l.path) + '</td></tr>'
        ).join('');
        document.getElementById('auditBody').innerHTML = (auditLogs || []).map(l =>
          '<tr><td>' + esc(l.createdAt) + '</td><td>' + esc(l.adminEmail) + '</td><td>' + esc(l.action) + '</td><td>' + esc(l.targetUserId) + '</td><td>' + esc(l.ipAddress) + '</td></tr>'
        ).join('');
      } catch (e) { st.innerHTML = '<span class="err">' + esc(e) + '</span>'; }
    }
    async function setPlan(id, plan) {
      await fetch('/admin/users/' + encodeURIComponent(id) + '/plan', { method: 'POST', headers: headers(), body: JSON.stringify({ plan }) });
      await connectAdmin();
    }
    if (secretEl.value) connectAdmin();
  </script>
</body>
</html>`;
