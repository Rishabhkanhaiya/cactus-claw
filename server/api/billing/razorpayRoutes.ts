import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { authenticateRequest } from '../auth/routes.js';
import type { PlanId } from '../proxy/plans.js';
import {
  DEFAULT_TOPUP_PACKS,
  HttpRazorpayClient,
  type RazorpayClient,
  type TopupPackConfig,
  verifyOrderPaymentSignature,
  verifySubscriptionPaymentSignature,
  verifyWebhookSignature,
} from './razorpay.js';
import type { RazorpayBillingStore } from './store.js';

export interface RazorpayPlanMap {
  pro_monthly?: string;
  pro_annual?: string;
  team_monthly?: string;
  team_annual?: string;
}

export interface RazorpayRoutesOptions {
  store: RazorpayBillingStore;
  sessionSecret: string;
  keyId?: string;
  keySecret?: string;
  webhookSecret?: string;
  planIds?: RazorpayPlanMap;
  topupPacks?: TopupPackConfig[];
  razorpayClient?: RazorpayClient;
  currency?: 'USD' | 'INR';
}

const SubscriptionBody = z.object({
  planId: z.enum(['pro', 'team']),
  interval: z.enum(['monthly', 'annual']).default('monthly'),
});

const OrderBody = z.object({
  packId: z.string().min(1).max(64),
});

const VerifyBody = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('order'),
    razorpay_order_id: z.string().min(1).max(128),
    razorpay_payment_id: z.string().min(1).max(128),
    razorpay_signature: z.string().min(1).max(256),
  }),
  z.object({
    kind: z.literal('subscription'),
    planId: z.enum(['pro', 'team']),
    razorpay_subscription_id: z.string().min(1).max(128),
    razorpay_payment_id: z.string().min(1).max(128),
    razorpay_signature: z.string().min(1).max(256),
  }),
]);

function resolveRazorpayPlanId(
  planIds: RazorpayPlanMap | undefined,
  planId: 'pro' | 'team',
  interval: 'monthly' | 'annual',
): string | null {
  if (!planIds) return null;
  const key = `${planId}_${interval}` as keyof RazorpayPlanMap;
  const val = planIds[key]?.trim();
  return val || null;
}

function resolvePlanFromRazorpayPlanId(
  planIds: RazorpayPlanMap | undefined,
  razorpayPlanId: string | undefined,
): PlanId {
  if (!planIds || !razorpayPlanId) return 'pro';
  if (razorpayPlanId === planIds.team_monthly || razorpayPlanId === planIds.team_annual) {
    return 'team';
  }
  return 'pro';
}

export async function registerRazorpayRoutes(
  app: FastifyInstance,
  opts: RazorpayRoutesOptions,
): Promise<void> {
  const keyId = opts.keyId?.trim() || '';
  const keySecret = opts.keySecret?.trim() || '';
  const webhookSecret = opts.webhookSecret?.trim() || '';
  const currency = opts.currency ?? 'USD';
  const topupPacks = opts.topupPacks ?? DEFAULT_TOPUP_PACKS;
  const client: RazorpayClient | null =
    opts.razorpayClient ?? (keyId && keySecret ? new HttpRazorpayClient(keyId, keySecret) : null);

  const availableSubscriptionPlans = {
    pro: {
      monthly: Boolean(resolveRazorpayPlanId(opts.planIds, 'pro', 'monthly')),
      annual: Boolean(resolveRazorpayPlanId(opts.planIds, 'pro', 'annual')),
    },
    team: {
      monthly: Boolean(resolveRazorpayPlanId(opts.planIds, 'team', 'monthly')),
      annual: Boolean(resolveRazorpayPlanId(opts.planIds, 'team', 'annual')),
    },
  };

  app.get('/v1/billing/razorpay/config', async () => {
    const enabled = Boolean(client && keyId);
    return {
      enabled,
      provider: 'razorpay',
      keyId: enabled ? keyId : null,
      currency,
      subscriptions: availableSubscriptionPlans,
      topupPacks: enabled ? topupPacks : [],
    };
  });

  app.post('/v1/billing/razorpay/subscription', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    if (!client || !keyId) {
      return reply.code(503).send({ error: 'razorpay_not_configured' });
    }

    const parsed = SubscriptionBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request' });
    }

    const rzpPlanId = resolveRazorpayPlanId(opts.planIds, parsed.data.planId, parsed.data.interval);
    if (!rzpPlanId) {
      return reply.code(503).send({ error: 'razorpay_plan_not_configured' });
    }

    const existing = await opts.store.getActiveSubscription(claims.sub);
    if (existing && existing.status === 'active') {
      return reply.code(409).send({ error: 'already_subscribed' });
    }

    const sub = await client.createSubscription({
      plan_id: rzpPlanId,
      total_count: parsed.data.interval === 'annual' ? 10 : 120,
      customer_notify: 1,
      notes: {
        userId: claims.sub,
        planId: parsed.data.planId,
        interval: parsed.data.interval,
      },
    });

    await opts.store.upsertSubscription({
      userId: claims.sub,
      stripeSubscriptionId: sub.id,
      planId: parsed.data.planId,
      status: 'created',
      currentPeriodEnd: sub.current_end ? new Date(sub.current_end * 1000) : null,
    });

    return {
      subscriptionId: sub.id,
      keyId,
      planId: parsed.data.planId,
      interval: parsed.data.interval,
      email: claims.email,
    };
  });

  app.post('/v1/billing/razorpay/order', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    if (!client || !keyId) {
      return reply.code(503).send({ error: 'razorpay_not_configured' });
    }

    const parsed = OrderBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request' });
    }

    const pack = topupPacks.find((p) => p.id === parsed.data.packId);
    if (!pack) {
      return reply.code(400).send({ error: 'invalid_topup_pack' });
    }

    const order = await client.createOrder({
      amount: pack.amountCents,
      currency: pack.currency,
      receipt: `cc_${claims.sub.slice(0, 8)}_${Date.now()}`,
      notes: {
        userId: claims.sub,
        packId: pack.id,
        kind: 'topup',
      },
    });

    await opts.store.createRazorpayOrder({
      userId: claims.sub,
      razorpayOrderId: order.id,
      kind: 'topup',
      planId: 'free',
      amountCents: pack.amountCents,
      currency: pack.currency,
      creditsMicros: pack.creditsMicros,
    });

    return {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      packId: pack.id,
      packLabel: pack.label,
      creditsMicros: pack.creditsMicros,
      email: claims.email,
    };
  });

  app.post('/v1/billing/razorpay/verify', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    if (!keySecret) {
      return reply.code(503).send({ error: 'razorpay_not_configured' });
    }

    const parsed = VerifyBody.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request' });
    }

    const body = parsed.data;
    if (body.kind === 'order') {
      const existingOrder = await opts.store.getRazorpayOrder(body.razorpay_order_id);
      if (!existingOrder || existingOrder.userId !== claims.sub) {
        return reply.code(404).send({ error: 'order_not_found' });
      }
      const valid = verifyOrderPaymentSignature(
        body.razorpay_order_id,
        body.razorpay_payment_id,
        body.razorpay_signature,
        keySecret,
      );
      if (!valid) {
        return reply.code(400).send({ error: 'invalid_razorpay_signature' });
      }
      await opts.store.markRazorpayOrderPaid(body.razorpay_order_id, body.razorpay_payment_id);
      const summary = await opts.store.getBillingSummary(claims.sub);
      return { verified: true, summary };
    }

    const valid = verifySubscriptionPaymentSignature(
      body.razorpay_payment_id,
      body.razorpay_subscription_id,
      body.razorpay_signature,
      keySecret,
    );
    if (!valid) {
      return reply.code(400).send({ error: 'invalid_razorpay_signature' });
    }

    const subOwner = await opts.store.findSubscriptionByExternalId(body.razorpay_subscription_id);
    if (!subOwner || subOwner.userId !== claims.sub) {
      return reply.code(404).send({ error: 'subscription_not_found' });
    }

    const planId: PlanId = body.planId;
    await opts.store.upsertSubscription({
      userId: claims.sub,
      stripeSubscriptionId: body.razorpay_subscription_id,
      planId,
      status: 'active',
      currentPeriodEnd: null,
    });
    await opts.store.setEffectivePlan(claims.sub, planId);
    const summary = await opts.store.getBillingSummary(claims.sub);
    return { verified: true, summary };
  });

  app.post('/v1/billing/razorpay/cancel', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    if (!client) {
      return reply.code(503).send({ error: 'razorpay_not_configured' });
    }

    const active = await opts.store.getActiveSubscription(claims.sub);
    if (!active || !active.externalSubscriptionId.startsWith('sub_')) {
      return reply.code(404).send({ error: 'active_subscription_not_found' });
    }

    await client.cancelSubscription(active.externalSubscriptionId, true);
    await opts.store.upsertSubscription({
      userId: claims.sub,
      stripeSubscriptionId: active.externalSubscriptionId,
      planId: active.planId,
      status: 'cancel_at_period_end',
      currentPeriodEnd: active.currentPeriodEnd,
    });
    const summary = await opts.store.getBillingSummary(claims.sub);
    return { cancelled: true, summary };
  });

  // Encapsulated webhook plugin with raw Buffer body parser for HMAC-SHA256 verification
  await app.register(async function razorpayWebhookPlugin(scope) {
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => {
      done(null, body);
    });

    scope.post('/v1/billing/razorpay/webhook', async (req, reply) => {
      if (!webhookSecret) {
        return reply.code(503).send({ error: 'razorpay_webhook_not_configured' });
      }
      const sig = req.headers['x-razorpay-signature'];
      if (typeof sig !== 'string' || !sig) {
        return reply.code(400).send({ error: 'missing_razorpay_signature' });
      }
      const rawBody = req.body as Buffer;
      if (!verifyWebhookSignature(rawBody, sig, webhookSecret)) {
        return reply.code(400).send({ error: 'invalid_razorpay_signature' });
      }

      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        return reply.code(400).send({ error: 'invalid_json' });
      }

      const eventType = typeof payload.event === 'string' ? payload.event : '';
      const eventIdHeader = req.headers['x-razorpay-event-id'];
      const payloadData = (payload.payload && typeof payload.payload === 'object' ? payload.payload : {}) as Record<string, unknown>;
      const subEntity = (payloadData.subscription && typeof payloadData.subscription === 'object'
        ? (payloadData.subscription as { entity?: Record<string, unknown> }).entity
        : undefined);
      const payEntity = (payloadData.payment && typeof payloadData.payment === 'object'
        ? (payloadData.payment as { entity?: Record<string, unknown> }).entity
        : undefined);
      const refundEntity = (payloadData.refund && typeof payloadData.refund === 'object'
        ? (payloadData.refund as { entity?: Record<string, unknown> }).entity
        : undefined);

      const fallbackId = `${eventType}:${String(subEntity?.id ?? payEntity?.id ?? refundEntity?.id ?? '')}:${String(payload.created_at ?? '')}`;
      const eventId = typeof eventIdHeader === 'string' && eventIdHeader.trim() ? eventIdHeader.trim() : fallbackId;

      const fresh = await opts.store.processRazorpayWebhookEvent(eventId, eventType, async (store) => {
        if (eventType === 'subscription.activated' || eventType === 'subscription.charged') {
          const subId = typeof subEntity?.id === 'string' ? subEntity.id : '';
          if (!subId) return;
          const notes = (subEntity?.notes && typeof subEntity.notes === 'object' ? subEntity.notes : {}) as Record<string, unknown>;
          const subOwner = await store.findSubscriptionByExternalId(subId);
          const userId = subOwner?.userId ?? (typeof notes.userId === 'string' ? notes.userId : '');
          if (!userId) return;

          const notePlan = notes.planId === 'team' ? 'team' : notes.planId === 'pro' ? 'pro' : undefined;
          const planId: PlanId = notePlan ?? resolvePlanFromRazorpayPlanId(opts.planIds, typeof subEntity?.plan_id === 'string' ? subEntity.plan_id : undefined);
          const currentEndSec = typeof subEntity?.current_end === 'number' ? subEntity.current_end : null;
          await store.upsertSubscription({
            userId,
            stripeSubscriptionId: subId,
            planId,
            status: 'active',
            currentPeriodEnd: currentEndSec ? new Date(currentEndSec * 1000) : null,
          });
          await store.setEffectivePlan(userId, planId);

          const paymentId = typeof payEntity?.id === 'string' ? payEntity.id : eventId;
          if (payEntity && typeof payEntity.amount === 'number') {
            await store.recordInvoice({
              userId,
              stripeInvoiceId: `rzp_pay_${paymentId}`,
              amountPaidCents: Math.round(payEntity.amount),
              currency: typeof payEntity.currency === 'string' ? payEntity.currency.toLowerCase() : 'usd',
              status: 'paid',
              hostedInvoiceUrl: '',
            });
          }
        } else if (eventType === 'subscription.halted' || eventType === 'subscription.pending') {
          const subId = typeof subEntity?.id === 'string' ? subEntity.id : '';
          if (!subId) return;
          const subOwner = await store.findSubscriptionByExternalId(subId);
          if (!subOwner) return;
          await store.upsertSubscription({
            userId: subOwner.userId,
            stripeSubscriptionId: subId,
            planId: subOwner.planId,
            status: 'past_due',
            currentPeriodEnd: null,
          });
        } else if (eventType === 'subscription.cancelled' || eventType === 'subscription.completed') {
          const subId = typeof subEntity?.id === 'string' ? subEntity.id : '';
          if (!subId) return;
          const subOwner = await store.findSubscriptionByExternalId(subId);
          if (!subOwner) return;
          await store.upsertSubscription({
            userId: subOwner.userId,
            stripeSubscriptionId: subId,
            planId: subOwner.planId,
            status: 'canceled',
            currentPeriodEnd: null,
          });
          await store.setEffectivePlan(subOwner.userId, 'free');
        } else if (eventType === 'payment.captured') {
          const orderId = typeof payEntity?.order_id === 'string' ? payEntity.order_id : '';
          const paymentId = typeof payEntity?.id === 'string' ? payEntity.id : '';
          if (orderId && paymentId) {
            await store.markRazorpayOrderPaid(orderId, paymentId);
          }
        } else if (eventType === 'refund.created' || eventType === 'refund.processed') {
          const paymentId = typeof refundEntity?.payment_id === 'string' ? refundEntity.payment_id : '';
          const refundId = typeof refundEntity?.id === 'string' ? refundEntity.id : eventId;
          const amountCents = typeof refundEntity?.amount === 'number' ? refundEntity.amount : 0;
          const notes = (refundEntity?.notes && typeof refundEntity.notes === 'object' ? refundEntity.notes : {}) as Record<string, unknown>;
          const userId = typeof notes.userId === 'string' ? notes.userId : '';
          if (userId && amountCents > 0) {
            await store.appendCreditEntry({
              userId,
              deltaMicros: -Math.round(amountCents * 10_000),
              reason: 'refund',
              idempotencyKey: `razorpay:refund:${refundId}`,
              referenceId: paymentId || refundId,
            });
          }
        }
      });

      return { received: true, duplicate: !fresh };
    });
  });
}
