import { createApiApp } from './app.js';

async function main(): Promise<void> {
  const { app, pool, redis, env } = await createApiApp({ serveStaticPortal: true });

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
