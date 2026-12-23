import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';

import { FASTIFY_REDACT_PATHS } from './logger.js';

export interface ReadinessChecks {
  checkDb: () => Promise<void>;
  checkRedis: () => Promise<void>;
  trustProxy?: boolean;
}

/**
 * Create a Fastify server with request ID propagation, secret-redacted
 * structured JSON logging, and /healthz + /readyz endpoints.
 */
export function createServiceApp(
  serviceName: string,
  logLevel: string,
  checks: ReadinessChecks,
): FastifyInstance {
  const app = Fastify({
    trustProxy: Boolean(checks.trustProxy),
    logger: {
      level: logLevel,
      redact: { paths: FASTIFY_REDACT_PATHS, censor: '[REDACTED]' },
    },
    genReqId: (req) => {
      const incoming = req.headers['x-request-id'];
      return typeof incoming === 'string' && incoming.trim() ? incoming.trim() : randomUUID();
    },
  });

  app.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id);
  });

  app.get('/healthz', async () => ({
    status: 'ok',
    service: serviceName,
  }));

  app.get('/readyz', async (req, reply) => {
    const results: Record<string, 'ok' | 'error'> = { db: 'error', redis: 'error' };
    try {
      await checks.checkDb();
      results.db = 'ok';
    } catch (err) {
      req.log.error({ err }, 'readiness check failed for postgres');
    }

    try {
      await checks.checkRedis();
      results.redis = 'ok';
    } catch (err) {
      req.log.error({ err }, 'readiness check failed for redis');
    }

    const ready = results.db === 'ok' && results.redis === 'ok';
    return reply.code(ready ? 200 : 503).send({
      status: ready ? 'ready' : 'not_ready',
      service: serviceName,
      checks: results,
    });
  });

  return app;
}
