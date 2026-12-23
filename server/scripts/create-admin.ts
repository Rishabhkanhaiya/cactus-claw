import crypto from 'node:crypto';

import { hashPassword } from '../api/auth/crypto.js';
import { assertDedicatedDatabase, CACTUSCLAW_SCHEMA, createDedicatedPool } from '../shared/db.js';
import { loadEnv } from '../shared/env.js';

type AdminRole = 'super_admin' | 'support' | 'analyst';
const VALID_ADMIN_ROLES = new Set<AdminRole>(['super_admin', 'support', 'analyst']);

function parseArgs(argv: string[]): {
  email: string;
  password: string;
  name: string;
  adminRole: AdminRole;
} {
  let adminRole: AdminRole = 'super_admin';
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--role') {
      const next = (argv[i + 1] ?? '').trim() as AdminRole;
      if (!VALID_ADMIN_ROLES.has(next)) {
        throw new Error(`Invalid --role "${next}". Expected super_admin, support, or analyst.`);
      }
      adminRole = next;
      i += 1;
    } else if (arg.startsWith('--role=')) {
      const next = arg.slice('--role='.length).trim() as AdminRole;
      if (!VALID_ADMIN_ROLES.has(next)) {
        throw new Error(`Invalid --role "${next}". Expected super_admin, support, or analyst.`);
      }
      adminRole = next;
    } else {
      positional.push(arg);
    }
  }

  const email = (positional[0] ?? '').trim().toLowerCase();
  const password = positional[1] ?? '';
  const name = (positional[2] ?? 'Admin').trim();

  if (!email || !email.includes('@') || password.length < 10) {
    throw new Error(
      'Usage: node dist/scripts/create-admin.js <email> <password(min 10 chars)> [name] [--role super_admin|support|analyst]',
    );
  }

  return { email, password, name, adminRole };
}

async function main(): Promise<void> {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const { email, password, name, adminRole } = parsed;
  const env = loadEnv();
  const pool = createDedicatedPool(env.DATABASE_URL, { max: 2 });
  try {
    await assertDedicatedDatabase(pool);
    const passwordHash = await hashPassword(password);
    const existing = await pool.query<{ id: string }>(
      `SELECT id FROM ${CACTUSCLAW_SCHEMA}.users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email],
    );

    if (existing.rows[0]) {
      await pool.query(
        `UPDATE ${CACTUSCLAW_SCHEMA}.users
         SET password_hash = $2,
             role = 'admin',
             admin_role = $3,
             name = COALESCE(NULLIF(name, ''), $4),
             email_verified_at = COALESCE(email_verified_at, NOW()),
             status = 'active',
             suspended_at = NULL,
             suspended_reason = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [existing.rows[0].id, passwordHash, adminRole, name],
      );
      console.log(`Promoted existing user ${email} to admin (${adminRole}, ${existing.rows[0].id}).`);
    } else {
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO ${CACTUSCLAW_SCHEMA}.users
           (id, email, password_hash, email_verified_at, role, admin_role, name, plan, status)
         VALUES ($1, $2, $3, NOW(), 'admin', $4, $5, 'team', 'active')`,
        [id, email, passwordHash, adminRole, name],
      );
      console.log(`Created admin user ${email} (${adminRole}, ${id}).`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
