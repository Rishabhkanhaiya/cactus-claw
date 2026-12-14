import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export function applySecurityHeaders(reply: FastifyReply): void {
  reply.header('X-Frame-Options', 'DENY');
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
}

export function serveStaticAsset(
  distDir: string,
  reqPath: string,
  reply: FastifyReply,
): boolean {
  const resolvedRoot = path.resolve(distDir);
  if (!fs.existsSync(resolvedRoot)) return false;

  const cleanRel = reqPath.split('?')[0].replace(/^\/+/, '');
  const candidate = path.resolve(resolvedRoot, cleanRel || 'index.html');

  // Strict path traversal guard
  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    return false;
  }

  let targetFile = candidate;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    // Only fall back to index.html for SPA routes (not missing .js/.css assets)
    if (path.extname(cleanRel)) return false;
    targetFile = path.join(resolvedRoot, 'index.html');
  }

  if (!fs.existsSync(targetFile)) return false;
  const ext = path.extname(targetFile).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  applySecurityHeaders(reply);
  reply.type(mime).send(fs.readFileSync(targetFile));
  return true;
}

export function registerSpaFallback(
  app: FastifyInstance,
  opts: { distDir: string; urlPrefix?: string; skipPrefixes?: string[] },
): void {
  const prefix = opts.urlPrefix ?? '';
  const skip = opts.skipPrefixes ?? ['/v1/', '/healthz', '/readyz', '/status', '/admin/'];

  app.get(`${prefix || ''}/*`, async (req, reply) => {
    if (skip.some((s) => req.url.startsWith(s))) {
      return reply.status(404).send({ error: 'Not found' });
    }
    const rel = prefix && req.url.startsWith(prefix) ? req.url.slice(prefix.length) : req.url;
    if (serveStaticAsset(opts.distDir, rel, reply)) {
      return reply;
    }
    return reply.status(404).send({ error: 'Not found' });
  });

  if (prefix) {
    app.get(prefix, async (_req, reply) => {
      if (serveStaticAsset(opts.distDir, 'index.html', reply)) {
        return reply;
      }
      return reply.status(404).send({ error: 'Admin UI not built' });
    });
  } else {
    app.get('/', async (_req, reply) => {
      if (serveStaticAsset(opts.distDir, 'index.html', reply)) {
        return reply;
      }
      return reply.status(404).send({ error: 'Website UI not built' });
    });
  }
}
