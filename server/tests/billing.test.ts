import Stripe from 'stripe';
import { describe, expect, test, vi } from 'vitest';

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
  async processWebhookEvent(eventId: string, _eventType: string, _customerId: string | null, apply: (store: BillingStore) => Promise<void>) {
    if (this.processedEvents.has(eventId)) return false;
    await apply(this);
    this.processedEvents.add(eventId);
    return true;
  }
  async getRefundedMicros(chargeId: string) {
    return -this.ledger.filter((entry) => entry.reason === 'refund' && entry.referenceId === chargeId)
      .reduce((total, entry) => total + entry.deltaMicros, 0);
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

  test('authenticated customers use Stripe-hosted sessions and return to the configured portal', async () => {
    const store = new InMemoryBillingStore();
    await store.saveStripeCustomerId('u1', 'cus_123');
    const fakeStripe = new Stripe('sk_test_dummy');
    const checkout = vi.spyOn(fakeStripe.checkout.sessions, 'create').mockResolvedValue({
      id: 'cs_123', url: 'https://checkout.stripe.com/session',
    } as Stripe.Response<Stripe.Checkout.Session>);
    const portal = vi.spyOn(fakeStripe.billingPortal.sessions, 'create').mockResolvedValue({
      url: 'https://billing.stripe.com/session',
    } as Stripe.Response<Stripe.BillingPortal.Session>);
    const app = createServiceApp('api', 'silent', { checkDb: async () => {}, checkRedis: async () => {} });
    await registerBillingRoutes(app, {
      store, sessionSecret: secret, stripeClient: fakeStripe, stripeWebhookSecret: webhookSecret,
      stripePrices: { pro: 'price_pro', team: 'price_team' }, publicWebOrigin: 'https://app.example.test',
    });
    const token = await signAccessToken({ sub: 'u1', sid: 's1', email: 'u1@example.test', role: 'user' }, secret);
    const headers = { authorization: `Bearer ${token}` };
    const checkoutBody = { planId: 'pro', successUrl: 'https://app.example.test/portal?billing=success', cancelUrl: 'https://app.example.test/portal' };
    const bad = await app.inject({ method: 'POST', url: '/v1/billing/checkout', headers, payload: { ...checkoutBody, cancelUrl: 'https://other.example.test/portal' } });
    expect(bad.statusCode).toBe(400);
    expect(checkout).not.toHaveBeenCalled();
    const ok = await app.inject({ method: 'POST', url: '/v1/billing/checkout', headers, payload: checkoutBody });
    expect(ok.json()).toMatchObject({ checkoutUrl: 'https://checkout.stripe.com/session' });
    expect(checkout).toHaveBeenCalledWith(expect.objectContaining({ customer: 'cus_123', line_items: [{ price: 'price_pro', quantity: 1 }] }), expect.any(Object));
    await store.setEffectivePlan('u1', 'pro');
    const paidCheckout = await app.inject({ method: 'POST', url: '/v1/billing/checkout', headers, payload: checkoutBody });
    expect(paidCheckout.statusCode).toBe(409);
    const manage = await app.inject({ method: 'POST', url: '/v1/billing/portal', headers, payload: { returnUrl: checkoutBody.cancelUrl } });
    expect(manage.json()).toEqual({ url: 'https://billing.stripe.com/session' });
    expect(portal).toHaveBeenCalledWith({ customer: 'cus_123', return_url: checkoutBody.cancelUrl });
    await app.close();
  });

  test('grants credits only once per eligible paid invoice and debits incremental refunds', async () => {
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
    expect(store.ledger).toHaveLength(0);

    const send = async (id: string, type: string, object: object) => {
      const payload = JSON.stringify({ id, type, data: { object } });
      return app.inject({
        method: 'POST', url: '/v1/billing/webhook', payload,
        headers: { 'content-type': 'application/json', 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret }) },
      });
    };
    const invoice = {
      id: 'in_1', customer: 'cus_123', currency: 'usd', billing_reason: 'subscription_create',
      parent: { subscription_details: { subscription: 'sub_1' } },
      amount_paid: 9900,
      lines: { data: [{ pricing: { price_details: { price: 'price_pro' } } }] },
    };
    expect((await send('evt_unknown_price', 'invoice.paid', {
      ...invoice, lines: { data: [{ pricing: { price_details: { price: 'price_unknown' } } }] },
    })).statusCode).toBe(200);
    expect(store.ledger).toHaveLength(0);
    expect((await send('evt_paid', 'invoice.paid', invoice)).statusCode).toBe(200);
    expect((await send('evt_paid_other_id', 'invoice.paid', invoice)).statusCode).toBe(200);
    expect(store.ledger).toHaveLength(1);
    expect(store.invoices).toHaveLength(1);
    expect(store.statuses.get('u1')).toBe('active');

    const refundPayload = JSON.stringify({
      id: 'evt_refund_1',
      type: 'charge.refunded',
      data: { object: { id: 'ch_1', customer: 'cus_123', currency: 'usd', amount_refunded: 200 } },
    });
    await send('evt_refund_2', 'charge.refunded', { id: 'ch_1', customer: 'cus_123', currency: 'usd', amount_refunded: 500 });
    await send('evt_refund_older', 'charge.refunded', { id: 'ch_1', customer: 'cus_123', currency: 'usd', amount_refunded: 100 });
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
