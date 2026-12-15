import { Redis } from 'ioredis';
import pg from 'pg';

import { loadEnv } from '../shared/env.js';
import { logJson } from '../shared/logger.js';
import { PilotReportStore } from '../shared/pilotReportStore.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 5 });
  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });

  await pool.query('SELECT 1');
  await redis.connect();
  await redis.ping();

  logJson('info', 'worker started and connected to postgres and redis', {
    service: 'worker',
    env: env.NODE_ENV,
  });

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
    clearInterval(queuePoll);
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
