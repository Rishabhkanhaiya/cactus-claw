import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import Stripe from 'stripe';
import { z } from 'zod';

import { authenticateRequest } from '../auth/routes.js';
import { PLAN_POLICIES, type PlanId } from '../proxy/plans.js';
import type { BillingStore } from './store.js';

export interface BillingRoutesOptions {
  store: BillingStore;
  sessionSecret: string;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  stripePrices?: { pro?: string; team?: string };
  stripeClient?: Stripe;
  publicWebOrigin?: string;
  pilotTestBilling?: boolean;
}

const CheckoutBody = z.object({
  planId: z.enum(['pro', 'team']),
  successUrl: z.string().url(),
  cancelUrl: z.string().url(),
});
const PortalBody = z.object({ returnUrl: z.string().url() });

function isAllowedPortalUrl(raw: string, origin: string): boolean {
  const url = new URL(raw);
  return (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
    && url.origin === origin && url.pathname === '/portal' && !url.username && !url.password;
}

function planFromPriceId(priceId: string | undefined, prices?: { pro?: string; team?: string }): PlanId | null {
  if (priceId && prices?.team && priceId === prices.team) return 'team';
  if (priceId && prices?.pro && priceId === prices.pro) return 'pro';
  return null;
}

function stripeId(resource: string | { id: string } | null | undefined): string | null {
  return typeof resource === 'string' ? resource : resource?.id ?? null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const legacy = invoice as Stripe.Invoice & { subscription?: string | Stripe.Subscription };
  return stripeId(invoice.parent?.subscription_details?.subscription ?? legacy.subscription);
}

async function applyBillingEvent(store: BillingStore, event: Stripe.Event, customerId: string, opts: BillingRoutesOptions): Promise<void> {
  const userId = await store.findUserIdByStripeCustomerId(customerId);
  if (!userId) return;

  if (event.type === 'invoice.paid') {
    const invoice = event.data.object;
    const subscriptionId = invoiceSubscriptionId(invoice);
    if (!subscriptionId) return;
    if (invoice.billing_reason !== 'subscription_create' && invoice.billing_reason !== 'subscription_cycle') return;
    const planIds = new Set(invoice.lines.data.flatMap((line) => {
      if (line.parent?.invoice_item_details?.proration || line.parent?.subscription_item_details?.proration) return [];
      const legacy = line as typeof line & { price?: { id: string }; proration?: boolean };
      if (legacy.proration) return [];
      const plan = planFromPriceId(stripeId(line.pricing?.price_details?.price ?? legacy.price) ?? undefined, opts.stripePrices);
      return plan ? [plan] : [];
    }));
    const [planId] = planIds;
    if (!planId || planIds.size !== 1) return;

    const granted = await store.appendCreditEntry({
      userId,
      deltaMicros: PLAN_POLICIES[planId].monthlySpendCapMicros,
      reason: opts.pilotTestBilling ? 'pilot_subscription_grant' : 'subscription_grant',
      idempotencyKey: `stripe:invoice:${invoice.id}`,
      referenceId: invoice.id,
    });
    if (!granted) return;
    await store.upsertSubscription({
      userId, stripeSubscriptionId: subscriptionId, planId, status: 'active',
      currentPeriodEnd: invoice.period_end ? new Date(invoice.period_end * 1000) : null,
    });
    await store.setEffectivePlan(userId, planId);
    await store.recordInvoice({
      userId, stripeInvoiceId: invoice.id, amountPaidCents: invoice.amount_paid ?? 0,
      currency: invoice.currency, status: invoice.status ?? 'paid', hostedInvoiceUrl: invoice.hosted_invoice_url ?? '',
    });
  } else if (event.type === 'invoice.payment_failed' || event.type === 'customer.subscription.deleted') {
    const subscriptionId = event.type === 'invoice.payment_failed' ? invoiceSubscriptionId(event.data.object) : event.data.object.id;
    if (!subscriptionId) return;
    await store.setEffectivePlan(userId, 'free');
    await store.upsertSubscription({
      userId, stripeSubscriptionId: subscriptionId, planId: 'free',
      status: event.type === 'invoice.payment_failed' ? 'past_due' : 'canceled', currentPeriodEnd: null,
    });
  } else if (event.type === 'charge.refunded') {
    const charge = event.data.object;
    if (charge.currency !== 'usd') return;
    const newRefundMicros = charge.amount_refunded * 10_000 - await store.getRefundedMicros(charge.id);
    if (newRefundMicros <= 0) return;
    await store.appendCreditEntry({
      userId, deltaMicros: -newRefundMicros, reason: opts.pilotTestBilling ? 'pilot_refund' : 'refund',
      idempotencyKey: `stripe:refund:${charge.id}:${charge.amount_refunded}`, referenceId: charge.id,
    });
  }
}

export async function registerBillingRoutes(app: FastifyInstance, opts: BillingRoutesOptions): Promise<void> {
  const stripe = opts.stripeClient ?? (opts.stripeSecretKey ? new Stripe(opts.stripeSecretKey) : null);
  const origin = opts.publicWebOrigin ? new URL(opts.publicWebOrigin).origin : null;

  app.get('/v1/billing/summary', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    return opts.store.getBillingSummary(claims.sub);
  });

  app.get('/v1/billing/invoices', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    return { invoices: await opts.store.listInvoices(claims.sub) };
  });

  app.post('/v1/billing/checkout', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    if (!stripe || !origin || !opts.stripeWebhookSecret) return reply.code(503).send({ error: 'stripe_not_configured' });

    const parsed = CheckoutBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    if (!isAllowedPortalUrl(parsed.data.successUrl, origin) || !isAllowedPortalUrl(parsed.data.cancelUrl, origin)) {
      return reply.code(400).send({ error: 'invalid_return_url' });
    }

    const summary = await opts.store.getBillingSummary(claims.sub);
    if (summary.planId !== 'free' || summary.subscriptionStatus === 'past_due') {
      return reply.code(409).send({ error: 'use_billing_portal' });
    }

    const priceId = opts.stripePrices?.[parsed.data.planId];
    if (!priceId) return reply.code(503).send({ error: 'plan_price_not_configured' });

    let customerId = await opts.store.getOrCreateStripeCustomerId(claims.sub);
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: claims.email,
        metadata: { userId: claims.sub },
      }, { idempotencyKey: `cactus-customer:${claims.sub}` });
      customerId = customer.id;
      await opts.store.saveStripeCustomerId(claims.sub, customerId);
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: parsed.data.successUrl,
      cancel_url: parsed.data.cancelUrl,
      metadata: { userId: claims.sub, planId: parsed.data.planId },
    }, { idempotencyKey: `cactus-checkout:${claims.sub}:${parsed.data.planId}:${Math.floor(Date.now() / 60_000)}` });

    return { checkoutUrl: session.url, sessionId: session.id };
  });

  app.post('/v1/billing/portal', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    if (!stripe || !origin) return reply.code(503).send({ error: 'stripe_not_configured' });
    const parsed = PortalBody.safeParse(req.body);
    if (!parsed.success || !isAllowedPortalUrl(parsed.data.returnUrl, origin)) {
      return reply.code(400).send({ error: 'invalid_return_url' });
    }
    const customer = await opts.store.getOrCreateStripeCustomerId(claims.sub);
    if (!customer) return reply.code(404).send({ error: 'stripe_customer_not_found' });
    const session = await stripe.billingPortal.sessions.create({ customer, return_url: parsed.data.returnUrl });
    return { url: session.url };
  });

  // Encapsulated webhook plugin with raw Buffer body parser for signature verification
  await app.register(async function webhookPlugin(scope) {
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => {
      done(null, body);
    });

    scope.post('/v1/billing/webhook', async (req, reply) => {
      if (!stripe || !opts.stripeWebhookSecret) {
        return reply.code(503).send({ error: 'stripe_webhook_not_configured' });
      }
      const sig = req.headers['stripe-signature'];
      if (typeof sig !== 'string' || !sig) {
        return reply.code(400).send({ error: 'missing_stripe_signature' });
      }

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body as Buffer, sig, opts.stripeWebhookSecret);
      } catch {
        return reply.code(400).send({ error: 'invalid_stripe_signature' });
      }
      if (opts.pilotTestBilling && event.livemode !== false) {
        return reply.code(400).send({ error: 'pilot_requires_test_event' });
      }

      const object = event.data.object;
      const customerId = 'customer' in object ? stripeId(object.customer) : null;
      const fresh = await opts.store.processWebhookEvent(event.id, event.type, customerId, async (store) => {
        if (customerId) await applyBillingEvent(store, event, customerId, opts);
      });
      if (!fresh) return { received: true, duplicate: true };

      return { received: true };
    });

    scope.post('/v1/billing/paddle/webhook', async (req, reply) => {
      const webhookSecret = (process.env.PADDLE_WEBHOOK_SECRET || '').trim();
      if (!webhookSecret) {
        return reply.code(503).send({ error: 'paddle_webhook_not_configured' });
      }
      const rawSig = req.headers['paddle-signature'];
      if (typeof rawSig !== 'string' || !rawSig) {
        return reply.code(400).send({ error: 'missing_paddle_signature' });
      }
      const sigParts = Object.fromEntries(
        rawSig.split(';').map((part) => {
          const [k, v] = part.split('=');
          return [k?.trim(), v?.trim()];
        }),
      );
      if (!sigParts.ts || !sigParts.h1) {
        return reply.code(400).send({ error: 'invalid_paddle_signature' });
      }
      const rawBody = (req.body as Buffer).toString('utf8');
      const expected = crypto
        .createHmac('sha256', webhookSecret)
        .update(`${sigParts.ts}:${rawBody}`)
        .digest('hex');
      const valid =
        expected.length === sigParts.h1.length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sigParts.h1));
      if (!valid) {
        return reply.code(400).send({ error: 'invalid_paddle_signature' });
      }

      const event = JSON.parse(rawBody) as {
        event_id?: string;
        event_type?: string;
        data?: {
          id?: string;
          status?: string;
          custom_data?: { userId?: string; planId?: string };
        };
      };
      const eventId = event.event_id || `paddle_${crypto.randomUUID()}`;
      const eventType = event.event_type || '';
      const userId = event.data?.custom_data?.userId;
      const planRaw = event.data?.custom_data?.planId;
      const planId: PlanId | null = planRaw === 'pro' || planRaw === 'team' ? planRaw : null;

      await opts.store.processWebhookEvent(eventId, eventType, userId ?? null, async (store) => {
        if (!userId) return;
        if ((eventType === 'transaction.completed' || eventType === 'subscription.activated') && planId) {
          await store.appendCreditEntry({
            userId,
            deltaMicros: PLAN_POLICIES[planId].monthlySpendCapMicros,
            reason: 'subscription_grant',
            idempotencyKey: `paddle:evt:${event.data?.id ?? eventId}`,
            referenceId: event.data?.id ?? eventId,
          });
          await store.setEffectivePlan(userId, planId);
        } else if (eventType === 'subscription.canceled' || eventType === 'subscription.past_due') {
          await store.setEffectivePlan(userId, 'free');
        }
      });

      return { received: true };
    });
  });

  app.get('/v1/billing/paddle/config', async (_req, reply) => {
    const apiKey = (process.env.PADDLE_API_KEY || '').trim();
    const env = (process.env.PADDLE_ENV || 'production').trim() === 'sandbox' ? 'sandbox' : 'production';
    const proMonthly = (process.env.PADDLE_PRO_MONTHLY_PRICE_ID || '').trim();
    const proAnnual = (process.env.PADDLE_PRO_ANNUAL_PRICE_ID || '').trim();
    const teamMonthly = (process.env.PADDLE_TEAM_MONTHLY_PRICE_ID || '').trim();
    const teamAnnual = (process.env.PADDLE_TEAM_ANNUAL_PRICE_ID || '').trim();
    const configured = Boolean(apiKey && (proMonthly || proAnnual || teamMonthly || teamAnnual));
    return reply.send({
      configured,
      env,
      clientToken: (process.env.PADDLE_CLIENT_TOKEN || '').trim() || null,
    });
  });

  app.post('/v1/billing/paddle/checkout', async (req, reply) => {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;
    const apiKey = (process.env.PADDLE_API_KEY || '').trim();
    const paddleBase =
      (process.env.PADDLE_ENV || 'production').trim() === 'sandbox'
        ? 'https://sandbox-api.paddle.com'
        : 'https://api.paddle.com';

    const parsed = z
      .object({
        planId: z.enum(['pro', 'team']),
        interval: z.enum(['monthly', 'annual']).default('monthly'),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_input' });

    const priceMap: Record<string, string> = {
      'pro:monthly': (process.env.PADDLE_PRO_MONTHLY_PRICE_ID || '').trim(),
      'pro:annual': (process.env.PADDLE_PRO_ANNUAL_PRICE_ID || '').trim(),
      'team:monthly': (process.env.PADDLE_TEAM_MONTHLY_PRICE_ID || '').trim(),
      'team:annual': (process.env.PADDLE_TEAM_ANNUAL_PRICE_ID || '').trim(),
    };
    const priceId = priceMap[`${parsed.data.planId}:${parsed.data.interval}`];
    if (!apiKey || !priceId) {
      return reply.code(503).send({ error: 'paddle_not_configured' });
    }

    const txnResp = await fetch(`${paddleBase}/transactions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        items: [{ price_id: priceId, quantity: 1 }],
        custom_data: {
          userId: claims.sub,
          email: claims.email,
          planId: parsed.data.planId,
          interval: parsed.data.interval,
        },
      }),
    });
    const txnData = (await txnResp.json().catch(() => ({}))) as {
      data?: { id?: string; checkout?: { url?: string } };
      error?: { detail?: string };
    };
    if (!txnResp.ok || !txnData.data?.id) {
      return reply.code(502).send({ error: txnData.error?.detail || 'paddle_checkout_failed' });
    }
    return {
      transactionId: txnData.data.id,
      checkoutUrl: txnData.data.checkout?.url ?? null,
    };
  });
}
