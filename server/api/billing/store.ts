import { randomUUID } from 'node:crypto';

import type pg from 'pg';

import type { PlanId } from '../proxy/plans.js';

export interface CreditLedgerEntry {
  userId: string;
  deltaMicros: number;
  reason: 'subscription_grant' | 'topup' | 'usage' | 'refund' | 'adjustment' | 'pilot_subscription_grant' | 'pilot_refund';
  idempotencyKey: string;
  referenceId?: string;
}

export interface InvoiceRecord {
  id: string;
  userId: string;
  stripeInvoiceId: string;
  amountPaidCents: number;
  currency: string;
  status: string;
  hostedInvoiceUrl: string;
  createdAt: Date;
}

export interface BillingSummary {
  planId: PlanId;
  subscriptionStatus: string;
  creditBalanceMicros: number;
  invoices: InvoiceRecord[];
}

export interface BillingStore {
  getOrCreateStripeCustomerId(userId: string): Promise<string | null>;
  saveStripeCustomerId(userId: string, customerId: string): Promise<void>;
  findUserIdByStripeCustomerId(customerId: string): Promise<string | null>;
  upsertSubscription(input: {
    userId: string;
    stripeSubscriptionId: string;
    planId: PlanId;
    status: string;
    currentPeriodEnd: Date | null;
  }): Promise<void>;
  setEffectivePlan(userId: string, planId: PlanId): Promise<void>;
  appendCreditEntry(entry: CreditLedgerEntry): Promise<boolean>;
  recordInvoice(input: {
    userId: string;
    stripeInvoiceId: string;
    amountPaidCents: number;
    currency: string;
    status: string;
    hostedInvoiceUrl: string;
  }): Promise<void>;
  processWebhookEvent(eventId: string, eventType: string, customerId: string | null, apply: (store: BillingStore) => Promise<void>): Promise<boolean>;
  getRefundedMicros(chargeId: string): Promise<number>;
  getBillingSummary(userId: string): Promise<BillingSummary>;
  listInvoices(userId: string): Promise<InvoiceRecord[]>;
}

export class PgBillingStore implements BillingStore {
  constructor(private readonly pool: pg.Pool, private readonly db: pg.Pool | pg.PoolClient = pool) {}

  async getOrCreateStripeCustomerId(userId: string): Promise<string | null> {
    const res = await this.db.query('SELECT stripe_customer_id FROM billing_customers WHERE user_id = $1', [userId]);
    return res.rows[0]?.stripe_customer_id ?? null;
  }

  async saveStripeCustomerId(userId: string, customerId: string): Promise<void> {
    await this.db.query(
      'INSERT INTO billing_customers (user_id, stripe_customer_id) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING',
      [userId, customerId],
    );
  }

  async findUserIdByStripeCustomerId(customerId: string): Promise<string | null> {
    const res = await this.db.query('SELECT user_id FROM billing_customers WHERE stripe_customer_id = $1', [customerId]);
    return res.rows[0]?.user_id ?? null;
  }

  async upsertSubscription(input: {
    userId: string;
    stripeSubscriptionId: string;
    planId: PlanId;
    status: string;
    currentPeriodEnd: Date | null;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO subscriptions (id, user_id, stripe_subscription_id, plan_id, status, current_period_end)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (stripe_subscription_id)
       DO UPDATE SET plan_id = EXCLUDED.plan_id, status = EXCLUDED.status, current_period_end = EXCLUDED.current_period_end, updated_at = NOW()`,
      [randomUUID(), input.userId, input.stripeSubscriptionId, input.planId, input.status, input.currentPeriodEnd],
    );
  }

  async setEffectivePlan(userId: string, planId: PlanId): Promise<void> {
    await this.db.query(
      `INSERT INTO user_plans (user_id, plan_id) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, updated_at = NOW()`,
      [userId, planId],
    );
  }

  async appendCreditEntry(entry: CreditLedgerEntry): Promise<boolean> {
    const res = await this.db.query(
      `INSERT INTO credit_ledger (id, user_id, delta_micros, reason, idempotency_key, reference_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [randomUUID(), entry.userId, entry.deltaMicros, entry.reason, entry.idempotencyKey, entry.referenceId ?? ''],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async recordInvoice(input: {
    userId: string;
    stripeInvoiceId: string;
    amountPaidCents: number;
    currency: string;
    status: string;
    hostedInvoiceUrl: string;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO billing_invoices (id, user_id, stripe_invoice_id, amount_paid_cents, currency, status, hosted_invoice_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (stripe_invoice_id) DO UPDATE SET status = EXCLUDED.status, amount_paid_cents = EXCLUDED.amount_paid_cents`,
      [randomUUID(), input.userId, input.stripeInvoiceId, input.amountPaidCents, input.currency, input.status, input.hostedInvoiceUrl],
    );
  }

  async processWebhookEvent(eventId: string, eventType: string, customerId: string | null, apply: (store: BillingStore) => Promise<void>): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (customerId) {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [customerId]);
        await client.query(`SELECT u.id FROM users u JOIN billing_customers b ON b.user_id = u.id
          WHERE b.stripe_customer_id = $1 FOR NO KEY UPDATE OF u`, [customerId]);
      }
      const res = await client.query(
        'INSERT INTO stripe_webhook_events (event_id, event_type) VALUES ($1, $2) ON CONFLICT (event_id) DO NOTHING',
        [eventId, eventType],
      );
      const fresh = (res.rowCount ?? 0) > 0;
      if (fresh) await apply(new PgBillingStore(this.pool, client));
      await client.query('COMMIT');
      return fresh;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getRefundedMicros(chargeId: string): Promise<number> {
    const res = await this.db.query(
      `SELECT COALESCE(-SUM(delta_micros), 0) AS total FROM credit_ledger
       WHERE reference_id = $1 AND reason IN ('refund', 'pilot_refund')`,
      [chargeId],
    );
    return Number(res.rows[0]?.total ?? 0);
  }

  async listInvoices(userId: string): Promise<InvoiceRecord[]> {
    const res = await this.db.query(
      `SELECT id, user_id, stripe_invoice_id, amount_paid_cents, currency, status, hosted_invoice_url, created_at
       FROM billing_invoices WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [userId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      stripeInvoiceId: r.stripe_invoice_id,
      amountPaidCents: Number(r.amount_paid_cents),
      currency: r.currency,
      status: r.status,
      hostedInvoiceUrl: r.hosted_invoice_url,
      createdAt: r.created_at,
    }));
  }

  async getBillingSummary(userId: string): Promise<BillingSummary> {
    const [planRes, subRes, balRes, invoices] = await Promise.all([
      this.db.query('SELECT plan_id FROM user_plans WHERE user_id = $1', [userId]),
      this.db.query('SELECT status FROM subscriptions WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1', [userId]),
      this.db.query('SELECT COALESCE(SUM(delta_micros), 0) AS balance FROM credit_ledger WHERE user_id = $1', [userId]),
      this.listInvoices(userId),
    ]);
    const rawPlan = planRes.rows[0]?.plan_id;
    const planId: PlanId = rawPlan === 'pro' || rawPlan === 'team' ? rawPlan : 'free';
    return {
      planId,
      subscriptionStatus: subRes.rows[0]?.status ?? 'none',
      creditBalanceMicros: Number(balRes.rows[0]?.balance ?? 0),
      invoices,
    };
  }
}
