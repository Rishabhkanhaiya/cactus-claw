import { Redis } from 'ioredis';
import pg from 'pg';

import { loadEnv } from '../shared/env.js';
import { createServiceApp } from '../shared/health.js';
import { registerAuthRoutes } from './auth/routes.js';
import { PgAuthStore } from './auth/store.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 });
  const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });

  await redis.connect();

  const app = createServiceApp('api', env.LOG_LEVEL, {
    checkDb: async () => {
      await pool.query('SELECT 1');
    },
    checkRedis: async () => {
      const pong = await redis.ping();
      if (pong !== 'PONG') throw new Error(`Unexpected Redis PING response: ${pong}`);
    },
  });

  await registerAuthRoutes(app, {
    store: new PgAuthStore(pool),
    sessionSecret: env.SESSION_SECRET,
  });

  const shutdown = async () => {
    await app.close();
    await redis.quit();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: env.PORT, host: env.HOST });
}

main().catch((err) => {
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'fatal', msg: String(err) }));
  process.exit(1);
});
