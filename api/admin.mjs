import { getSharedAdminApp } from '../server/dist/admin/app.js';

export const config = {
  maxDuration: 60,
};

export default async function handler(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const forwardedPath = url.searchParams.get('__vercel_path');
    if (forwardedPath) {
      url.searchParams.delete('__vercel_path');
      const qs = url.searchParams.toString();
      req.url = `${forwardedPath}${qs ? `?${qs}` : ''}`;
    }

    const { app } = await getSharedAdminApp();
    await new Promise((resolve) => {
      const done = () => {
        res.off('finish', done);
        res.off('close', done);
        resolve();
      };
      res.once('finish', done);
      res.once('close', done);
      app.server.emit('request', req, res);
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: 'error',
        msg: 'Vercel Admin handler failed',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Internal server error' }));
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
