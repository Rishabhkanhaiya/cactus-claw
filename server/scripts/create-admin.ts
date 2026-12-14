import crypto from 'node:crypto';
import pg from 'pg';

import { hashPassword } from '../api/auth/crypto.js';
import { loadEnv } from '../shared/env.js';

async function main(): Promise<void> {
  const email = (process.argv[2] ?? '').trim().toLowerCase();
  const password = process.argv[3] ?? '';
  const name = (process.argv[4] ?? 'Admin').trim();

  if (!email || !email.includes('@') || password.length < 10) {
    console.error('Usage: node dist/scripts/create-admin.js <email> <password(min 10 chars)> [name]');
    process.exit(1);
  }

  const env = loadEnv();
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 });
  try {
    const passwordHash = await hashPassword(password);
    const existing = await pool.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1 LIMIT 1',
      [email],
    );

    if (existing.rows[0]) {
      await pool.query(
        `UPDATE users
         SET password_hash = $2, role = 'admin', name = COALESCE(NULLIF(name, ''), $3), email_verified_at = COALESCE(email_verified_at, NOW())
         WHERE id = $1`,
        [existing.rows[0].id, passwordHash, name],
      );
      console.log(`Promoted existing user ${email} to admin (${existing.rows[0].id}).`);
    } else {
      const id = crypto.randomUUID();
      await pool.query(
        `INSERT INTO users (id, email, password_hash, email_verified_at, role, name, plan)
         VALUES ($1, $2, $3, NOW(), 'admin', $4, 'team')`,
        [id, email, passwordHash, name],
      );
      console.log(`Created admin user ${email} (${id}).`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
