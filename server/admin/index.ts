import { createAdminApp } from './app.js';

async function main(): Promise<void> {
  const { app, pool, redis, env } = await createAdminApp({ serveStaticAdminUi: true });
  const isProduction = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
  const adminHost = env.ADMIN_HOST.trim();
  if (isProduction && (adminHost === '0.0.0.0' || adminHost === '::')) {
    throw new Error('Refusing to bind admin server to wildcard host in production or staging');
  }

  const shutdown = async () => {
    await app.close();
    await redis.quit();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: env.ADMIN_PORT, host: adminHost });
}

main().catch((err) => {
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'fatal', msg: String(err) }));
  process.exit(1);
});
