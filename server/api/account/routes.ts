import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { authenticateRequest } from '../auth/routes.js';
import type { AccountStore } from './store.js';

const errorTelemetrySchema = z
  .object({
    optIn: z.literal(true),
    appVersion: z.string().trim().min(1).max(64),
    platform: z.string().trim().min(1).max(64),
    errorName: z.string().trim().min(1).max(128),
    errorMessage: z.string().trim().min(1).max(1000),
  })
  .strict();

function sanitizeErrorMessage(message: string): string {
  return message
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,}|whsec_[A-Za-z0-9_-]{12,})\b/g, '[REDACTED_KEY]')
    .slice(0, 1000);
}

export interface AccountRouteDeps {
  store: AccountStore;
  sessionSecret: string;
  checkRedis: () => Promise<void>;
}

export async function registerAccountRoutes(
  app: FastifyInstance,
  deps: AccountRouteDeps,
): Promise<void> {
  app.get('/status', async (_req, reply) => {
    let dbOk = false;
    let redisOk = false;

    try {
      dbOk = await deps.store.checkDatabase();
    } catch {
      dbOk = false;
    }

    try {
      await deps.checkRedis();
      redisOk = true;
    } catch {
      redisOk = false;
    }

    const healthy = dbOk && redisOk;
    return reply.status(healthy ? 200 : 503).send({
      status: healthy ? 'operational' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: dbOk ? 'ok' : 'down',
        redis: redisOk ? 'ok' : 'down',
      },
    });
  });

  app.get('/v1/public/releases', async (_req, reply) => {
    const releases = deps.store.listPublicReleases ? await deps.store.listPublicReleases() : [];
    return reply.send({ releases });
  });

  app.get('/v1/account/export', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;

    const exported = await deps.store.exportUserData(auth.sub);
    if (!exported) {
      return reply.status(404).send({ error: 'Account not found' });
    }

    return reply.send(exported);
  });

  app.delete('/v1/account', async (req, reply) => {
    const auth = await authenticateRequest(req, reply, deps.sessionSecret);
    if (!auth) return;

    const deleted = await deps.store.deleteUserAccount(auth.sub);
    if (!deleted) {
      return reply.status(404).send({ error: 'Account not found' });
    }

    return reply.send({ deleted: true });
  });

  app.post('/v1/telemetry/error', async (req, reply) => {
    const parsed = errorTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Invalid telemetry payload',
        details: parsed.error.flatten(),
      });
    }

    let userId: string | null = null;
    if (req.headers.authorization) {
      const auth = await authenticateRequest(req, reply, deps.sessionSecret);
      if (!auth) return;
      userId = auth.sub;
    }

    const sanitizedMessage = sanitizeErrorMessage(parsed.data.errorMessage);
    const result = await deps.store.recordErrorReport({
      userId,
      appVersion: parsed.data.appVersion,
      platform: parsed.data.platform,
      errorName: parsed.data.errorName,
      errorMessage: sanitizedMessage,
    });

    return reply.status(201).send({ recorded: true, id: result.id });
  });
}
