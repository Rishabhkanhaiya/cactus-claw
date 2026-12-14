import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

import { loadEnv } from '../shared/env.js';
import { logJson } from '../shared/logger.js';

async function runMigrations(): Promise<void> {
  const env = loadEnv();
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  const migrationsDir = path.resolve(import.meta.dirname, 'migrations');

  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(94827163)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedRes = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename',
    );
    const applied = new Set(appliedRes.rows.map((r) => r.filename));

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        logJson('info', 'applied migration', { filename: file });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(94827163)').catch(() => {});
    client.release();
    await pool.end();
  }
}

runMigrations().catch((err) => {
  logJson('error', 'migration failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
