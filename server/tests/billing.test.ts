import Stripe from 'stripe';
import { describe, expect, test } from 'vitest';

import { signAccessToken } from '../api/auth/crypto.js';
import { registerBillingRoutes } from '../api/billing/routes.js';
import type { BillingStore, BillingSummary, CreditLedgerEntry, InvoiceRecord } from '../api/billing/store.js';
import type { PlanId } from '../api/proxy/plans.js';
import { createServiceApp } from '../shared/health.js';

class InMemoryBillingStore implements BillingStore {
  customers = new Map<string, string>();
  plans = new Map<string, PlanId>();
  statuses = new Map<string, string>();
  ledger: CreditLedgerEntry[] = [];
  invoices: InvoiceRecord[] = [];
  processedEvents = new Set<string>();

  async getOrCreateStripeCustomerId(userId: string) {
    return this.customers.get(userId) ?? null;
  }
  async saveStripeCustomerId(userId: string, customerId: string) {
    this.customers.set(userId, customerId);
  }
  async findUserIdByStripeCustomerId(customerId: string) {
    for (const [uid, cid] of this.customers.entries()) {
      if (cid === customerId) return uid;
    }
    return null;
  }
  async upsertSubscription(input: { userId: string; status: string; planId: PlanId }) {
    this.statuses.set(input.userId, input.status);
    this.plans.set(input.userId, input.planId);
  }
  async setEffectivePlan(userId: string, planId: PlanId) {
    this.plans.set(userId, planId);
  }
  async appendCreditEntry(entry: CreditLedgerEntry) {
    if (this.ledger.some((e) => e.idempotencyKey === entry.idempotencyKey)) return false;
    this.ledger.push(entry);
    return true;
  }
  async recordInvoice(input: { userId: string; stripeInvoiceId: string; amountPaidCents: number; currency: string; status: string; hostedInvoiceUrl: string }) {
    this.invoices.push({ id: `inv-${this.invoices.length + 1}`, ...input, createdAt: new Date() });
  }
  async markWebhookEventProcessed(eventId: string) {
    if (this.processedEvents.has(eventId)) return false;
    this.processedEvents.add(eventId);
    return true;
  }
  async listInvoices(userId: string) {
    return this.invoices.filter((i) => i.userId === userId);
  }
  async getBillingSummary(userId: string): Promise<BillingSummary> {
    const balance = this.ledger.filter((e) => e.userId === userId).reduce((acc, e) => acc + e.deltaMicros, 0);
    return {
      planId: this.plans.get(userId) ?? 'free',
      subscriptionStatus: this.statuses.get(userId) ?? 'none',
      creditBalanceMicros: balance,
      invoices: await this.listInvoices(userId),
    };
  }
}

describe('Stripe billing routes', () => {
  const secret = 's'.repeat(32);
  const webhookSecret = 'whsec_test_secret_123';
  const stripe = new Stripe('sk_test_dummy');

  test('rejects invalid webhook signatures and processes signed checkout, payment_failed, and refund idempotently', async () => {
    const store = new InMemoryBillingStore();
    await store.saveStripeCustomerId('u1', 'cus_123');

    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerBillingRoutes(app, {
      store,
      sessionSecret: secret,
      stripeClient: stripe,
      stripeWebhookSecret: webhookSecret,
      stripePrices: { pro: 'price_pro', team: 'price_team' },
    });

    const badSig = await app.inject({
      method: 'POST',
      url: '/v1/billing/webhook',
      headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=bad' },
      payload: JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed' }),
    });
    expect(badSig.statusCode).toBe(400);

    const checkoutPayload = JSON.stringify({
      id: 'evt_checkout_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_1', customer: 'cus_123', metadata: { userId: 'u1', planId: 'pro' } } },
    });
    const checkoutSig = stripe.webhooks.generateTestHeaderString({ payload: checkoutPayload, secret: webhookSecret });
    const okCheckout = await app.inject({
      method: 'POST',
      url: '/v1/billing/webhook',
      headers: { 'content-type': 'application/json', 'stripe-signature': checkoutSig },
      payload: checkoutPayload,
    });
    expect(okCheckout.statusCode).toBe(200);

    // Duplicate replay must not double-grant credits
    const dupCheckout = await app.inject({
      method: 'POST',
      url: '/v1/billing/webhook',
      headers: { 'content-type': 'application/json', 'stripe-signature': checkoutSig },
      payload: checkoutPayload,
    });
    expect(dupCheckout.json()).toEqual({ received: true, duplicate: true });

    const refundPayload = JSON.stringify({
      id: 'evt_refund_1',
      type: 'charge.refunded',
      data: { object: { id: 'ch_1', customer: 'cus_123', amount_refunded: 500 } },
    });
    const refundSig = stripe.webhooks.generateTestHeaderString({ payload: refundPayload, secret: webhookSecret });
    await app.inject({
      method: 'POST',
      url: '/v1/billing/webhook',
      headers: { 'content-type': 'application/json', 'stripe-signature': refundSig },
      payload: refundPayload,
    });

    const token = await signAccessToken({ sub: 'u1', sid: 's1', email: 'u1@cactusclaw.ai', role: 'user' }, secret);
    const summary = await app.inject({
      method: 'GET',
      url: '/v1/billing/summary',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(summary.statusCode).toBe(200);
    // Pro grant ($25 = 25,000,000 micros) - $5 refund (5,000,000 micros) = 20,000,000 micros
    expect(summary.json().planId).toBe('pro');
    expect(summary.json().creditBalanceMicros).toBe(20_000_000);

    const failPayload = JSON.stringify({
      id: 'evt_fail_1',
      type: 'invoice.payment_failed',
      data: { object: { id: 'in_1', customer: 'cus_123', subscription: 'sub_1' } },
    });
    const failSig = stripe.webhooks.generateTestHeaderString({ payload: failPayload, secret: webhookSecret });
    await app.inject({
      method: 'POST',
      url: '/v1/billing/webhook',
      headers: { 'content-type': 'application/json', 'stripe-signature': failSig },
      payload: failPayload,
    });

    const summaryAfterFail = await app.inject({
      method: 'GET',
      url: '/v1/billing/summary',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(summaryAfterFail.json().planId).toBe('free');
    expect(summaryAfterFail.json().subscriptionStatus).toBe('past_due');

    await app.close();
  });
});
