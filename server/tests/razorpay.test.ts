import { createHmac } from 'node:crypto';

import Fastify from 'fastify';
import { describe, expect, test } from 'vitest';

import { signAccessToken } from '../api/auth/crypto.js';
import type { RazorpayClient } from '../api/billing/razorpay.js';
import { registerRazorpayRoutes } from '../api/billing/razorpayRoutes.js';
import type {
  ActiveSubscriptionRecord,
  BillingSummary,
  CreditLedgerEntry,
  InvoiceRecord,
  RazorpayBillingStore,
  RazorpayOrderRecord,
} from '../api/billing/store.js';
import type { PlanId } from '../api/proxy/plans.js';

const SECRET = 'test-session-secret-that-is-at-least-32-bytes';
const KEY_ID = 'rzp_test_123456';
const KEY_SECRET = 'rzp_secret_test_abcdef';
const WEBHOOK_SECRET = 'rzp_webhook_secret_xyz';

class MemoryRazorpayBillingStore implements RazorpayBillingStore {
  plans = new Map<string, PlanId>();
  subscriptions = new Map<string, { userId: string; planId: PlanId; status: string; currentPeriodEnd: Date | null }>();
  orders = new Map<string, RazorpayOrderRecord>();
  ledger = new Map<string, CreditLedgerEntry>();
  invoices: InvoiceRecord[] = [];
  webhookEvents = new Set<string>();

  async getOrCreateStripeCustomerId(): Promise<string | null> { return null; }
  async saveStripeCustomerId(): Promise<void> {}
  async findUserIdByStripeCustomerId(): Promise<string | null> { return null; }

  async upsertSubscription(input: {
    userId: string;
    stripeSubscriptionId: string;
    planId: PlanId;
    status: string;
    currentPeriodEnd: Date | null;
  }): Promise<void> {
    this.subscriptions.set(input.stripeSubscriptionId, {
      userId: input.userId,
      planId: input.planId,
      status: input.status,
      currentPeriodEnd: input.currentPeriodEnd,
    });
  }

  async setEffectivePlan(userId: string, planId: PlanId): Promise<void> {
    this.plans.set(userId, planId);
  }

  async appendCreditEntry(entry: CreditLedgerEntry): Promise<boolean> {
    if (this.ledger.has(entry.idempotencyKey)) return false;
    this.ledger.set(entry.idempotencyKey, entry);
    return true;
  }

  async recordInvoice(input: {
    userId: string;
    stripeInvoiceId: string;
    amountPaidCents: number;
    currency: string;
    status: string;
    hostedInvoiceUrl: string;
  }): Promise<void> {
    this.invoices.push({
      id: `inv_${this.invoices.length + 1}`,
      userId: input.userId,
      stripeInvoiceId: input.stripeInvoiceId,
      amountPaidCents: input.amountPaidCents,
      currency: input.currency,
      status: input.status,
      hostedInvoiceUrl: input.hostedInvoiceUrl,
      createdAt: new Date(),
    });
  }

  async processWebhookEvent(): Promise<boolean> { return true; }
  async getRefundedMicros(): Promise<number> { return 0; }

  async listInvoices(userId: string): Promise<InvoiceRecord[]> {
    return this.invoices.filter((i) => i.userId === userId);
  }

  async getBillingSummary(userId: string): Promise<BillingSummary> {
    let balance = 0;
    for (const entry of this.ledger.values()) {
      if (entry.userId === userId) balance += entry.deltaMicros;
    }
    const activeSub = [...this.subscriptions.values()].find((s) => s.userId === userId);
    return {
      planId: this.plans.get(userId) ?? 'free',
      subscriptionStatus: activeSub?.status ?? 'none',
      creditBalanceMicros: balance,
      invoices: await this.listInvoices(userId),
    };
  }

  async createRazorpayOrder(input: {
    userId: string;
    razorpayOrderId: string;
    kind: 'topup' | 'subscription_initial';
    planId: PlanId;
    amountCents: number;
    currency: string;
    creditsMicros: number;
  }): Promise<void> {
    this.orders.set(input.razorpayOrderId, {
      id: `ord_${this.orders.size + 1}`,
      userId: input.userId,
      razorpayOrderId: input.razorpayOrderId,
      kind: input.kind,
      planId: input.planId,
      amountCents: input.amountCents,
      currency: input.currency,
      creditsMicros: input.creditsMicros,
      status: 'created',
      razorpayPaymentId: '',
    });
  }

  async getRazorpayOrder(razorpayOrderId: string): Promise<RazorpayOrderRecord | null> {
    return this.orders.get(razorpayOrderId) ?? null;
  }

  async markRazorpayOrderPaid(razorpayOrderId: string, razorpayPaymentId: string): Promise<RazorpayOrderRecord | null> {
    const existing = this.orders.get(razorpayOrderId);
    if (!existing || existing.status === 'paid') return null;
    existing.status = 'paid';
    existing.razorpayPaymentId = razorpayPaymentId;
    await this.appendCreditEntry({
      userId: existing.userId,
      deltaMicros: existing.creditsMicros,
      reason: 'topup',
      idempotencyKey: `razorpay:order:${razorpayOrderId}`,
      referenceId: razorpayPaymentId,
    });
    await this.recordInvoice({
      userId: existing.userId,
      stripeInvoiceId: `rzp_pay_${razorpayPaymentId}`,
      amountPaidCents: existing.amountCents,
      currency: existing.currency.toLowerCase(),
      status: 'paid',
      hostedInvoiceUrl: '',
    });
    return existing;
  }

  async findSubscriptionByExternalId(externalSubscriptionId: string): Promise<{ userId: string; planId: PlanId } | null> {
    const sub = this.subscriptions.get(externalSubscriptionId);
    return sub ? { userId: sub.userId, planId: sub.planId } : null;
  }

  async getActiveSubscription(userId: string): Promise<ActiveSubscriptionRecord | null> {
    for (const [id, sub] of this.subscriptions.entries()) {
      if (sub.userId === userId && (sub.status === 'active' || sub.status === 'past_due')) {
        return { externalSubscriptionId: id, planId: sub.planId, status: sub.status, currentPeriodEnd: sub.currentPeriodEnd };
      }
    }
    return null;
  }

  async processRazorpayWebhookEvent(
    eventId: string,
    _eventType: string,
    apply: (store: RazorpayBillingStore) => Promise<void>,
  ): Promise<boolean> {
    if (this.webhookEvents.has(eventId)) return false;
    this.webhookEvents.add(eventId);
    await apply(this);
    return true;
  }
}

describe('Razorpay billing routes', () => {
  test('config endpoint reports disabled when keys are missing and enabled when configured', async () => {
    const disabledApp = Fastify();
    await registerRazorpayRoutes(disabledApp, {
      store: new MemoryRazorpayBillingStore(),
      sessionSecret: SECRET,
    });
    const r1 = await disabledApp.inject({ method: 'GET', url: '/v1/billing/razorpay/config' });
    expect(r1.statusCode).toBe(200);
    expect(r1.json().enabled).toBe(false);
    expect(r1.json().keyId).toBeNull();
    await disabledApp.close();
  });

  test('supports one-time top-up order creation, HMAC verification, and idempotent webhook credit grant', async () => {
    const store = new MemoryRazorpayBillingStore();
    const fakeClient: RazorpayClient = {
      async createOrder(input) {
        return { id: 'order_rzp_1', amount: input.amount, currency: input.currency, receipt: input.receipt, status: 'created' };
      },
      async createSubscription(input) {
        return { id: 'sub_rzp_1', plan_id: input.plan_id, status: 'created' };
      },
      async cancelSubscription(id) {
        return { id, plan_id: 'plan_pro_m', status: 'cancelled' };
      },
    };

    const app = Fastify();
    await registerRazorpayRoutes(app, {
      store,
      sessionSecret: SECRET,
      keyId: KEY_ID,
      keySecret: KEY_SECRET,
      webhookSecret: WEBHOOK_SECRET,
      razorpayClient: fakeClient,
      planIds: { pro_monthly: 'plan_pro_m' },
    });

    const accessToken = await signAccessToken(
      { sub: 'user-1', sid: 'sess-1', email: 'buyer@example.com', role: 'user' },
      SECRET,
    );

    const cfgRes = await app.inject({ method: 'GET', url: '/v1/billing/razorpay/config' });
    expect(cfgRes.json().enabled).toBe(true);
    expect(cfgRes.json().keyId).toBe(KEY_ID);

    const orderRes = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/order',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { packId: 'topup_10' },
    });
    expect(orderRes.statusCode).toBe(200);
    expect(orderRes.json().orderId).toBe('order_rzp_1');

    const badSig = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/verify',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        kind: 'order',
        razorpay_order_id: 'order_rzp_1',
        razorpay_payment_id: 'pay_rzp_1',
        razorpay_signature: 'deadbeef',
      },
    });
    expect(badSig.statusCode).toBe(400);

    const goodSig = createHmac('sha256', KEY_SECRET).update('order_rzp_1|pay_rzp_1').digest('hex');
    const okVerify = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/verify',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        kind: 'order',
        razorpay_order_id: 'order_rzp_1',
        razorpay_payment_id: 'pay_rzp_1',
        razorpay_signature: goodSig,
      },
    });
    expect(okVerify.statusCode).toBe(200);
    expect(okVerify.json().summary.creditBalanceMicros).toBe(10_000_000);

    // Duplicate webhook payment.captured must not double-credit
    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      created_at: 1798017000,
      payload: { payment: { entity: { id: 'pay_rzp_1', order_id: 'order_rzp_1', amount: 1000, currency: 'USD' } } },
    });
    const webhookSig = createHmac('sha256', WEBHOOK_SECRET).update(webhookBody).digest('hex');
    const whRes = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/webhook',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': webhookSig,
        'x-razorpay-event-id': 'evt_rzp_1',
      },
      payload: webhookBody,
    });
    expect(whRes.statusCode).toBe(200);
    expect((await store.getBillingSummary('user-1')).creditBalanceMicros).toBe(10_000_000);

    // Subscription flow
    const subRes = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/subscription',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { planId: 'pro', interval: 'monthly' },
    });
    expect(subRes.statusCode).toBe(200);
    expect(subRes.json().subscriptionId).toBe('sub_rzp_1');

    const subSig = createHmac('sha256', KEY_SECRET).update('pay_sub_1|sub_rzp_1').digest('hex');
    const subVerify = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/verify',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: {
        kind: 'subscription',
        planId: 'pro',
        razorpay_subscription_id: 'sub_rzp_1',
        razorpay_payment_id: 'pay_sub_1',
        razorpay_signature: subSig,
      },
    });
    expect(subVerify.statusCode).toBe(200);
    expect(subVerify.json().summary.planId).toBe('pro');
    expect(subVerify.json().summary.creditBalanceMicros).toBe(10_000_000);

    const cancelRes = await app.inject({
      method: 'POST',
      url: '/v1/billing/razorpay/cancel',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().cancelled).toBe(true);

    await app.close();
  });
});
