import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { LeadStore } from '../../shared/leadStore.js';
import { truncateIp } from '../../shared/privacy.js';

const LeadBodySchema = z
  .object({
    topic: z.enum(['early-access', 'pro', 'team', 'custom', 'dpa', 'support']).default('early-access'),
    name: z.string().trim().min(2, 'Please enter your name').max(120),
    workEmail: z.string().trim().email('Please enter a valid work email').max(200),
    company: z.string().trim().max(160).default(''),
    useCase: z.string().trim().min(10, 'Please share a short note about what you need').max(2000),
    website: z.string().max(200).optional(), // honeypot spam field
  })
  .strict();

export interface PublicLeadRouteDeps {
  store: LeadStore;
  checkRateLimit?: (ip: string) => Promise<boolean>;
  notifyLead?: (lead: {
    id: string;
    topic: string;
    name: string;
    workEmail: string;
    company: string;
    useCase: string;
  }) => Promise<void>;
}

export async function registerPublicLeadRoutes(
  app: FastifyInstance,
  deps: PublicLeadRouteDeps,
): Promise<void> {
  const memoryLimits = new Map<string, { count: number; resetAt: number }>();

  const allowIp = async (ip: string): Promise<boolean> => {
    if (deps.checkRateLimit) {
      return deps.checkRateLimit(ip);
    }
    const now = Date.now();
    const existing = memoryLimits.get(ip);
    if (!existing || existing.resetAt <= now) {
      memoryLimits.set(ip, { count: 1, resetAt: now + 3600_000 });
      return true;
    }
    if (existing.count >= 5) return false;
    existing.count += 1;
    return true;
  };

  app.post('/v1/public/leads', async (req, reply) => {
    const parsed = LeadBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'invalid_lead_request',
        message: parsed.error.issues[0]?.message ?? 'Please check all required fields.',
      });
    }

    // Honeypot check: silently accept or reject bots without persisting
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      return reply.status(202).send({ ok: true });
    }

    const clientIp = truncateIp(req.ip || '127.0.0.1');
    const allowed = await allowIp(clientIp);
    if (!allowed) {
      return reply.status(429).send({
        error: 'rate_limit_exceeded',
        message: 'Too many requests from this address. Please try again later.',
      });
    }

    const lead = await deps.store.createLead({
      topic: parsed.data.topic,
      name: parsed.data.name,
      workEmail: parsed.data.workEmail.toLowerCase(),
      company: parsed.data.company,
      useCase: parsed.data.useCase,
      ipAddress: clientIp,
    });

    if (deps.notifyLead) {
      await deps.notifyLead({
        id: lead.id,
        topic: lead.topic,
        name: lead.name,
        workEmail: lead.workEmail,
        company: lead.company,
        useCase: lead.useCase,
      }).catch(() => {
        // Lead is already saved in Postgres; email notification failure must not fail submission
      });
    }

    return reply.status(201).send({
      ok: true,
      id: lead.id,
      status: lead.status,
    });
  });
}
