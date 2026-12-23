import fs from 'node:fs';
import pg from 'pg';

export const CACTUSCLAW_SCHEMA = 'cactusclaw';

/**
 * Explicit allowlist of every PostgreSQL table owned by CactusClaw inside the
 * dedicated `cactusclaw` schema. Any table found in `public` or any unowned
 * table found in `cactusclaw` causes `assertDedicatedDatabase` to fail loudly.
 */
export const CACTUSCLAW_OWNED_TABLES: ReadonlySet<string> = new Set([
  'schema_migrations',
  'users',
  'oauth_accounts',
  'sessions',
  'verification_tokens',
  'pkce_codes',
  'user_plans',
  'usage_events',
  'billing_customers',
  'subscriptions',
  'credit_ledger',
  'billing_invoices',
  'stripe_webhook_events',
  'admin_audit_logs',
  'error_reports',
  'client_releases',
  'tamper_audit_logs',
  'usage_reservations',
  'pilot_report_jobs',
  'pilot_report_attempts',
  'pilot_report_worker_health',
  'organizations',
  'organization_members',
  'devices',
  'sign_in_events',
  'download_events',
  'install_events',
  'system_settings',
  'admin_sessions',
  'invite_codes',
  'invite_redemptions',
  'admin_backup_codes',
  'admin_2fa_recovery_requests',
  'early_access_leads',
]);

export interface DedicatedPoolOptions {
  max?: number;
  schema?: string;
  sslRootCertPath?: string;
}

const VALID_SCHEMA_RE = /^[a-z_][a-z0-9_]*$/i;

export function assertValidSchemaName(schema: string): string {
  if (!VALID_SCHEMA_RE.test(schema)) {
    throw new Error(`[DedicatedDB] Invalid schema name: ${schema}`);
  }
  return schema;
}

export function resolvePostgresSslConfig(
  connectionString: string,
  sslRootCertPath?: string,
): pg.PoolConfig['ssl'] | undefined {
  const inlinePem = process.env.DATABASE_SSL_ROOT_CERT_PEM?.trim();
  if (inlinePem) {
    const normalizedPem = inlinePem.startsWith('base64:')
      ? Buffer.from(inlinePem.slice('base64:'.length).trim(), 'base64').toString('utf8')
      : inlinePem.replace(/\\n/g, '\n');
    return {
      ca: normalizedPem,
      rejectUnauthorized: true,
    };
  }

  let certPath = sslRootCertPath?.trim() || process.env.DATABASE_SSL_ROOT_CERT?.trim() || '';
  try {
    const url = new URL(connectionString);
    const paramCert = url.searchParams.get('sslrootcert')?.trim();
    if (!certPath && paramCert) {
      certPath = paramCert;
    }
  } catch {
    // Let pg validate invalid connection strings directly.
  }
  if (!certPath) return undefined;
  if (certPath.includes('-----BEGIN CERTIFICATE-----')) {
    return {
      ca: certPath.replace(/\\n/g, '\n'),
      rejectUnauthorized: true,
    };
  }
  if (certPath.startsWith('base64:')) {
    return {
      ca: Buffer.from(certPath.slice('base64:'.length).trim(), 'base64').toString('utf8'),
      rejectUnauthorized: true,
    };
  }
  if (!fs.existsSync(certPath)) {
    throw new Error(`[DedicatedDB] PostgreSQL root CA certificate file not found: ${certPath}`);
  }
  return {
    ca: fs.readFileSync(certPath, 'utf8'),
    rejectUnauthorized: true,
  };
}

/**
 * Create a PostgreSQL pool pinned to the dedicated `cactusclaw` schema via
 * `-c search_path=cactusclaw` so no query can accidentally read or write `public`.
 */
export function createDedicatedPool(
  connectionString: string,
  options: DedicatedPoolOptions = {},
): pg.Pool {
  const schema = assertValidSchemaName(options.schema ?? CACTUSCLAW_SCHEMA);
  const ssl = resolvePostgresSslConfig(connectionString, options.sslRootCertPath);
  let effectiveConnectionString = connectionString;
  if (ssl) {
    try {
      const parsed = new URL(connectionString);
      // pg-connection-string overrides explicit `ssl` options when sslmode/sslrootcert
      // remain in the URL, dropping our in-memory `ca` PEM on serverless hosts.
      parsed.searchParams.delete('sslmode');
      parsed.searchParams.delete('sslrootcert');
      effectiveConnectionString = parsed.toString();
    } catch {
      effectiveConnectionString = connectionString;
    }
  }
  return new pg.Pool({
    connectionString: effectiveConnectionString,
    max: options.max ?? 10,
    options: `-c search_path=${schema}`,
    ...(ssl ? { ssl } : {}),
  });
}

/**
 * Startup guard: inspects `information_schema.tables` across `public` and
 * `cactusclaw` and fails loudly with exact foreign table names if any table
 * exists in `public` or any unowned table exists in `cactusclaw`.
 */
export async function assertDedicatedDatabase(
  db: pg.Pool | pg.PoolClient,
  options: { schema?: string } = {},
): Promise<void> {
  const schema = assertValidSchemaName(options.schema ?? CACTUSCLAW_SCHEMA);
  const res = await db.query<{ table_schema: string; table_name: string }>(
    `SELECT table_schema, table_name
     FROM information_schema.tables
     WHERE table_type IN ('BASE TABLE', 'VIEW')
       AND table_schema IN ('public', $1)
     ORDER BY table_schema, table_name`,
    [schema],
  );

  const foreignTables: string[] = [];
  for (const row of res.rows) {
    if (row.table_schema === 'public') {
      foreignTables.push(`public.${row.table_name}`);
    } else if (row.table_schema === schema && !CACTUSCLAW_OWNED_TABLES.has(row.table_name)) {
      foreignTables.push(`${row.table_schema}.${row.table_name}`);
    }
  }

  if (foreignTables.length > 0) {
    throw new Error(
      `[DedicatedDB] Refusing to start: unowned/foreign tables detected (${foreignTables.join(', ')}). `
      + `CactusClaw requires a dedicated PostgreSQL database with an empty "public" schema and only CactusClaw-owned tables in "${schema}".`,
    );
  }
}

export interface RetentionPolicy {
  signInDays: number;
  downloadDays: number;
  installDays: number;
  tamperDays: number;
  errorDays: number;
  sessionDays: number;
}

export interface RetentionCleanupResult {
  signInEvents: number;
  installEvents: number;
  downloadEvents: number;
  tamperAuditLogs: number;
  errorReports: number;
  sessions: number;
  adminSessions: number;
  adminRecoveryRequests: number;
  verificationTokens: number;
  pkceCodes: number;
  usageReservations: number;
}

async function deleteOlderThanDays(
  pool: pg.Pool,
  table: string,
  column: string,
  days: number,
  extraWhere = '',
): Promise<number> {
  const whereSuffix = extraWhere ? ` AND (${extraWhere})` : '';
  const res = await pool.query(
    `DELETE FROM ${CACTUSCLAW_SCHEMA}.${table}
     WHERE ${column} < NOW() - ($1::int * INTERVAL '1 day')${whereSuffix}`,
    [days],
  );
  return res.rowCount ?? 0;
}

/**
 * Purge expired telemetry, security logs, and stale auth artifacts according
 * to the configured retention schedule.
 */
export async function runRetentionCleanup(
  pool: pg.Pool,
  policy: RetentionPolicy,
): Promise<RetentionCleanupResult> {
  const signInEvents = await deleteOlderThanDays(pool, 'sign_in_events', 'created_at', policy.signInDays);
  const installEvents = await deleteOlderThanDays(pool, 'install_events', 'created_at', policy.installDays);
  const downloadEvents = await deleteOlderThanDays(pool, 'download_events', 'created_at', policy.downloadDays);
  const tamperAuditLogs = await deleteOlderThanDays(pool, 'tamper_audit_logs', 'created_at', policy.tamperDays);
  const errorReports = await deleteOlderThanDays(pool, 'error_reports', 'created_at', policy.errorDays);
  const sessions = await deleteOlderThanDays(
    pool,
    'sessions',
    'created_at',
    policy.sessionDays,
    'revoked_at IS NOT NULL OR expires_at < NOW()',
  );
  const adminSessions = await deleteOlderThanDays(
    pool,
    'admin_sessions',
    'created_at',
    policy.sessionDays,
    'revoked_at IS NOT NULL OR absolute_expires_at < NOW() OR idle_expires_at < NOW()',
  );
  const adminRecoveryRes = await pool.query(
    `DELETE FROM ${CACTUSCLAW_SCHEMA}.admin_2fa_recovery_requests
     WHERE (status = 'pending' AND expires_at < NOW() - INTERVAL '1 day')
        OR (status <> 'pending' AND created_at < NOW() - ($1::int * INTERVAL '1 day'))`,
    [policy.sessionDays],
  );
  const adminRecoveryRequests = adminRecoveryRes.rowCount ?? 0;
  const verificationTokens = await deleteOlderThanDays(pool, 'verification_tokens', 'expires_at', 7);
  const pkceCodes = await deleteOlderThanDays(pool, 'pkce_codes', 'expires_at', 1);
  const usageReservations = await deleteOlderThanDays(pool, 'usage_reservations', 'expires_at', 1);

  return {
    signInEvents,
    installEvents,
    downloadEvents,
    tamperAuditLogs,
    errorReports,
    sessions,
    adminSessions,
    adminRecoveryRequests,
    verificationTokens,
    pkceCodes,
    usageReservations,
  };
}
