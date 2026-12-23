import crypto from 'node:crypto';
import { describe, expect, test } from 'vitest';

import { registerPublicLeadRoutes } from '../api/public/leadRoutes.js';
import { createServiceApp } from '../shared/health.js';
import type { CreateLeadInput, LeadRecord, LeadStatus, LeadStore } from '../shared/leadStore.js';

class InMemoryLeadStore implements LeadStore {
  rows: LeadRecord[] = [];

  async createLead(input: CreateLeadInput): Promise<LeadRecord> {
    const now = new Date().toISOString();
    const rec: LeadRecord = {
      id: crypto.randomUUID(),
      topic: input.topic,
      name: input.name,
      workEmail: input.workEmail,
      company: input.company,
      useCase: input.useCase,
      status: 'new',
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
    this.rows.unshift(rec);
    return rec;
  }

  async listLeads(options: { status?: LeadStatus; limit?: number } = {}): Promise<LeadRecord[]> {
    const filtered = options.status ? this.rows.filter((r) => r.status === options.status) : this.rows;
    return filtered.slice(0, options.limit ?? 100);
  }

  async updateLead(id: string, patch: { status?: LeadStatus; notes?: string }): Promise<LeadRecord | null> {
    const hit = this.rows.find((r) => r.id === id);
    if (!hit) return null;
    if (patch.status) hit.status = patch.status;
    if (patch.notes !== undefined) hit.notes = patch.notes;
    hit.updatedAt = new Date().toISOString();
    return hit;
  }
}

describe('Public lead capture routes', () => {
  test('validates, persists lead, triggers notification, ignores honeypot bots, and enforces rate limit', async () => {
    const store = new InMemoryLeadStore();
    const notified: string[] = [];
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerPublicLeadRoutes(app, {
      store,
      notifyLead: async (lead) => {
        notified.push(lead.workEmail);
      },
    });

    const bad = await app.inject({
      method: 'POST',
      url: '/v1/public/leads',
      payload: { name: 'A', workEmail: 'not-an-email', useCase: 'short' },
    });
    expect(bad.statusCode).toBe(400);

    const bot = await app.inject({
      method: 'POST',
      url: '/v1/public/leads',
      payload: {
        topic: 'early-access',
        name: 'Bot User',
        workEmail: 'bot@example.com',
        company: 'Spam Corp',
        useCase: 'Automated spam message test here',
        website: 'https://spam.example',
      },
    });
    expect(bot.statusCode).toBe(202);
    expect(store.rows.length).toBe(0);

    for (let i = 0; i < 5; i += 1) {
      const ok = await app.inject({
        method: 'POST',
        url: '/v1/public/leads',
        payload: {
          topic: 'early-access',
          name: `Jane Doe ${i}`,
          workEmail: `jane${i}@acme.example`,
          company: 'Acme Corp',
          useCase: 'Clean monthly sales spreadsheets and build KPI slide decks.',
        },
      });
      expect(ok.statusCode).toBe(201);
    }
    expect(store.rows.length).toBe(5);
    expect(notified.length).toBe(5);

    const limited = await app.inject({
      method: 'POST',
      url: '/v1/public/leads',
      payload: {
        topic: 'early-access',
        name: 'Jane Doe 6',
        workEmail: 'jane6@acme.example',
        company: 'Acme Corp',
        useCase: 'Clean monthly sales spreadsheets and build KPI slide decks.',
      },
    });
    expect(limited.statusCode).toBe(429);

    const updated = await store.updateLead(store.rows[0].id, { status: 'invited', notes: 'Sent invite code' });
    expect(updated?.status).toBe('invited');
    expect(updated?.notes).toBe('Sent invite code');

    await app.close();
  });
});
