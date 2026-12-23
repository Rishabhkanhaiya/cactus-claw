import fs from 'node:fs';
import path from 'node:path';

import type pg from 'pg';

import {
  assertDedicatedDatabase,
  CACTUSCLAW_SCHEMA,
  createDedicatedPool,
} from '../shared/db.js';
import { loadEnv } from '../shared/env.js';
import { logJson } from '../shared/logger.js';

const MIGRATION_LOCK_ID = 94827163;

export interface MigrateOptions {
  migrationsDir?: string;
}

function resolveMigrationsDir(options?: MigrateOptions): string {
  return options?.migrationsDir ?? path.resolve(import.meta.dirname, 'migrations');
}

function listUpMigrations(migrationsDir: string): string[] {
  return fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql') && !f.endsWith('.down.sql'))
    .sort();
}

async function withAdvisoryLock<T>(
  pool: pg.Pool,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${CACTUSCLAW_SCHEMA}`);
    await client.query(`SET search_path TO ${CACTUSCLAW_SCHEMA}`);
    await assertDedicatedDatabase(client);
    return await fn(client);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => {});
    client.release();
  }
}

export async function migrateUp(
  pool: pg.Pool,
  options: MigrateOptions = {},
): Promise<string[]> {
  const migrationsDir = resolveMigrationsDir(options);
  return withAdvisoryLock(pool, async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${CACTUSCLAW_SCHEMA}.schema_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedRes = await client.query<{ filename: string }>(
      `SELECT filename FROM ${CACTUSCLAW_SCHEMA}.schema_migrations ORDER BY filename`,
    );
    const applied = new Set(appliedRes.rows.map((r) => r.filename));
    const files = listUpMigrations(migrationsDir);
    const newlyApplied: string[] = [];

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(`SET LOCAL search_path TO ${CACTUSCLAW_SCHEMA}`);
        await client.query(sql);
        await client.query(
          `INSERT INTO ${CACTUSCLAW_SCHEMA}.schema_migrations (filename) VALUES ($1)`,
          [file],
        );
        await client.query('COMMIT');
        newlyApplied.push(file);
        logJson('info', 'applied migration', { filename: file, schema: CACTUSCLAW_SCHEMA });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    return newlyApplied;
  });
}

export async function migrateDown(
  pool: pg.Pool,
  steps = 1,
  options: MigrateOptions = {},
): Promise<string[]> {
  if (steps !== Infinity && (!Number.isInteger(steps) || steps < 1)) {
    throw new Error(`[migrateDown] Invalid steps count: ${steps}`);
  }
  const migrationsDir = resolveMigrationsDir(options);

  return withAdvisoryLock(pool, async (client) => {
    const regRes = await client.query<{ reg: string | null }>(
      `SELECT to_regclass('${CACTUSCLAW_SCHEMA}.schema_migrations') AS reg`,
    );
    if (!regRes.rows[0]?.reg) {
      return [];
    }

    const limit = steps === Infinity ? null : steps;
    const appliedRes = await client.query<{ filename: string }>(
      limit === null
        ? `SELECT filename FROM ${CACTUSCLAW_SCHEMA}.schema_migrations ORDER BY filename DESC`
        : `SELECT filename FROM ${CACTUSCLAW_SCHEMA}.schema_migrations ORDER BY filename DESC LIMIT $1`,
      limit === null ? [] : [limit],
    );

    const rolledBack: string[] = [];
    for (const { filename } of appliedRes.rows) {
      const downFile = filename.replace(/\.sql$/, '.down.sql');
      const downPath = path.join(migrationsDir, downFile);
      if (!fs.existsSync(downPath)) {
        throw new Error(`[migrateDown] Missing down migration file: ${downFile}`);
      }
      const downSql = fs.readFileSync(downPath, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(`SET LOCAL search_path TO ${CACTUSCLAW_SCHEMA}`);
        await client.query(
          `DELETE FROM ${CACTUSCLAW_SCHEMA}.schema_migrations WHERE filename = $1`,
          [filename],
        );
        await client.query(downSql);
        await client.query('COMMIT');
        rolledBack.push(filename);
        logJson('info', 'rolled back migration', { filename, downFile, schema: CACTUSCLAW_SCHEMA });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    return rolledBack;
  });
}

function parseCliCommand(argv: string[]): { direction: 'up' | 'down'; steps: number } {
  const args = argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--down' || arg === 'down') {
      const next = args[i + 1];
      if (!next || next.startsWith('-')) {
        return { direction: 'down', steps: 1 };
      }
      if (next === 'all') {
        return { direction: 'down', steps: Infinity };
      }
      const parsed = Number.parseInt(next, 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error(`Invalid --down steps argument: ${next}`);
      }
      return { direction: 'down', steps: parsed };
    }
    if (arg.startsWith('--down=')) {
      const val = arg.slice('--down='.length);
      if (val === 'all') {
        return { direction: 'down', steps: Infinity };
      }
      const parsed = Number.parseInt(val, 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        throw new Error(`Invalid --down steps argument: ${val}`);
      }
      return { direction: 'down', steps: parsed };
    }
  }
  return { direction: 'up', steps: 0 };
}

async function runCli(): Promise<void> {
  const env = loadEnv();
  const cmd = parseCliCommand(process.argv);
  const pool = createDedicatedPool(env.DATABASE_URL, { max: 2 });
  try {
    if (cmd.direction === 'down') {
      await migrateDown(pool, cmd.steps);
    } else {
      await migrateUp(pool);
    }
  } finally {
    await pool.end();
  }
}

const isMain = process.argv[1]
  && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMain) {
  runCli().catch((err) => {
    logJson('error', 'migration failed', { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
  });
}
