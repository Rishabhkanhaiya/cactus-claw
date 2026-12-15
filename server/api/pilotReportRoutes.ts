import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { PilotReportStore } from '../shared/pilotReportStore.js';
import { authenticateRequest } from './auth/routes.js';

const JobParams = z.object({ id: z.string().uuid() });
const EnqueueBody = z.object({ requestKey: z.string().uuid(), maxMicros: z.number().int().positive().safe() });

export function registerPilotReportRoutes(app: FastifyInstance, store: PilotReportStore, sessionSecret: string): void {
  app.get('/v1/pilot/reports', async (req, reply) => {
    const user = await authenticateRequest(req, reply, sessionSecret);
    if (user) return reply.header('Cache-Control', 'no-store').send(await store.view(user.sub));
  });

  app.post('/v1/pilot/reports', async (req, reply) => {
    const user = await authenticateRequest(req, reply, sessionSecret);
    if (!user) return;
    const body = EnqueueBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const result = await store.enqueue(user.sub, body.data.requestKey, body.data.maxMicros);
    return reply.code(result.error ? 402 : 202).send(result);
  });

  app.get('/v1/pilot/reports/:id/file', async (req, reply) => {
    const user = await authenticateRequest(req, reply, sessionSecret);
    if (!user) return;
    const params = JobParams.safeParse(req.params);
    const csv = params.success ? await store.artifact(user.sub, params.data.id) : undefined;
    if (csv === undefined) return reply.code(404).send({ error: 'report_not_found' });
    return reply.header('Cache-Control', 'no-store').header('Content-Disposition', 'attachment; filename="verified-sample-report.csv"')
      .type('text/csv; charset=utf-8').send(csv);
  });

  app.post('/v1/pilot/reports/:id/cancel', async (req, reply) => {
    const user = await authenticateRequest(req, reply, sessionSecret);
    if (!user) return;
    const params = JobParams.safeParse(req.params);
    if (!params.success || !await store.cancel(user.sub, params.data.id)) return reply.code(404).send({ error: 'queued_report_not_found' });
    return { canceled: true };
  });
}
