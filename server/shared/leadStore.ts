import crypto from 'node:crypto';
import type pg from 'pg';

export type LeadTopic = 'early-access' | 'pro' | 'team' | 'custom' | 'dpa' | 'support';
export type LeadStatus = 'new' | 'contacted' | 'invited' | 'archived';

export interface LeadRecord {
  id: string;
  topic: LeadTopic;
  name: string;
  workEmail: string;
  company: string;
  useCase: string;
  status: LeadStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLeadInput {
  topic: LeadTopic;
  name: string;
  workEmail: string;
  company: string;
  useCase: string;
  ipAddress: string;
}

export interface LeadStore {
  createLead(input: CreateLeadInput): Promise<LeadRecord>;
  listLeads(options?: { status?: LeadStatus; limit?: number }): Promise<LeadRecord[]>;
  updateLead(id: string, patch: { status?: LeadStatus; notes?: string }): Promise<LeadRecord | null>;
}

export class PgLeadStore implements LeadStore {
  constructor(private readonly pool: pg.Pool) {}

  async createLead(input: CreateLeadInput): Promise<LeadRecord> {
    const id = crypto.randomUUID();
    const res = await this.pool.query<{
      id: string;
      topic: LeadTopic;
      name: string;
      work_email: string;
      company: string;
      use_case: string;
      status: LeadStatus;
      notes: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO early_access_leads (id, topic, name, work_email, company, use_case, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, topic, name, work_email, company, use_case, status, notes, created_at, updated_at`,
      [id, input.topic, input.name, input.workEmail, input.company, input.useCase, input.ipAddress],
    );
    const r = res.rows[0];
    return {
      id: r.id,
      topic: r.topic,
      name: r.name,
      workEmail: r.work_email,
      company: r.company,
      useCase: r.use_case,
      status: r.status,
      notes: r.notes,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    };
  }

  async listLeads(options: { status?: LeadStatus; limit?: number } = {}): Promise<LeadRecord[]> {
    const limit = Math.min(Math.max(options.limit ?? 100, 1), 500);
    const params: unknown[] = [];
    let where = '';
    if (options.status) {
      params.push(options.status);
      where = `WHERE status = $${params.length}`;
    }
    params.push(limit);
    const res = await this.pool.query<{
      id: string;
      topic: LeadTopic;
      name: string;
      work_email: string;
      company: string;
      use_case: string;
      status: LeadStatus;
      notes: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, topic, name, work_email, company, use_case, status, notes, created_at, updated_at
       FROM early_access_leads
       ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((r) => ({
      id: r.id,
      topic: r.topic,
      name: r.name,
      workEmail: r.work_email,
      company: r.company,
      useCase: r.use_case,
      status: r.status,
      notes: r.notes,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    }));
  }

  async updateLead(id: string, patch: { status?: LeadStatus; notes?: string }): Promise<LeadRecord | null> {
    const res = await this.pool.query<{
      id: string;
      topic: LeadTopic;
      name: string;
      work_email: string;
      company: string;
      use_case: string;
      status: LeadStatus;
      notes: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `UPDATE early_access_leads
       SET status = COALESCE($2, status),
           notes = COALESCE($3, notes),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, topic, name, work_email, company, use_case, status, notes, created_at, updated_at`,
      [id, patch.status ?? null, patch.notes ?? null],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      topic: r.topic,
      name: r.name,
      workEmail: r.work_email,
      company: r.company,
      useCase: r.use_case,
      status: r.status,
      notes: r.notes,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    };
  }
}
