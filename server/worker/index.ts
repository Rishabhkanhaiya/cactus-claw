import { Redis } from 'ioredis';

import {
  assertDedicatedDatabase,
  createDedicatedPool,
  type RetentionPolicy,
  runRetentionCleanup,
} from '../shared/db.js';
import { loadEnv } from '../shared/env.js';
import { logJson } from '../shared/logger.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';

const RETENTION_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function main(): Promise<void> {
  const env = loadEnv();
  const pool = createDedicatedPool(env.DATABASE_URL, { max: 5 });
  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });

  await pool.query('SELECT 1');
  await assertDedicatedDatabase(pool);
  await redis.connect();
  await redis.ping();

  const retentionPolicy: RetentionPolicy = {
    signInDays: env.RETENTION_DAYS_SIGN_IN,
    downloadDays: env.RETENTION_DAYS_DOWNLOADS,
    installDays: env.RETENTION_DAYS_INSTALLS,
    tamperDays: env.RETENTION_DAYS_TAMPER,
    errorDays: env.RETENTION_DAYS_ERRORS,
    sessionDays: env.RETENTION_DAYS_SESSIONS,
  };

  logJson('info', 'worker started and connected to dedicated postgres and redis', {
    service: 'worker',
    env: env.NODE_ENV,
    retentionPolicy,
  });

  let activeRetention: Promise<void> | undefined;
  const triggerRetentionCleanup = () => {
    if (activeRetention) return;
    activeRetention = runRetentionCleanup(pool, retentionPolicy)
      .then((counts) => {
        logJson('info', 'retention cleanup sweep completed', { service: 'worker', counts });
      })
      .catch((err) => {
        logJson('warn', 'retention cleanup sweep failed', {
          service: 'worker',
          error: err instanceof Error ? err.message : String(err),
        });
      })
      .finally(() => {
        activeRetention = undefined;
      });
  };

  triggerRetentionCleanup();
  const retentionTimer = setInterval(triggerRetentionCleanup, RETENTION_INTERVAL_MS);

  const heartbeat = setInterval(() => {
    logJson('debug', 'worker heartbeat', { service: 'worker' });
  }, 60_000);

  const reports = env.PILOT_REPORTS_ENABLED === 'true' ? new PilotReportStore(pool) : null;
  let activeReport: Promise<unknown> | undefined;
  let nextHeartbeatAt = 0;
  const queuePoll = reports ? setInterval(() => {
    if (activeReport) return;
    activeReport = reports.runNext().then(async () => {
      if (Date.now() < nextHeartbeatAt) return;
      await reports.heartbeat();
      nextHeartbeatAt = Date.now() + 15_000;
    }).catch(() => {
      logJson('warn', 'pilot report worker could not process the queue', { service: 'worker' });
    }).finally(() => { activeReport = undefined; });
  }, 1000) : undefined;

  const shutdown = async () => {
    clearInterval(heartbeat);
    clearInterval(retentionTimer);
    clearInterval(queuePoll);
    await activeRetention;
    await activeReport;
    await redis.quit();
    await pool.end();
    logJson('info', 'worker shut down cleanly', { service: 'worker' });
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logJson('error', 'worker startup failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
