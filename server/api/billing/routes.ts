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
}

const CheckoutBody = z.object({
  planId: z.enum(['pro', 'team']),
  successUrl: z.string().url(),
  cancelUrl: z.string().url(),
});

function planFromPriceId(priceId: string | undefined, prices?: { pro?: string; team?: string }): PlanId {
  if (priceId && prices?.team && priceId === prices.team) return 'team';
  if (priceId && prices?.pro && priceId === prices.pro) return 'pro';
  return 'pro';
}

export async function registerBillingRoutes(app: FastifyInstance, opts: BillingRoutesOptions): Promise<void> {
  const stripe = opts.stripeClient ?? (opts.stripeSecretKey ? new Stripe(opts.stripeSecretKey) : null);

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
    if (!stripe) return reply.code(503).send({ error: 'stripe_not_configured' });

    const parsed = CheckoutBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });

    const priceId = opts.stripePrices?.[parsed.data.planId];
    if (!priceId) return reply.code(503).send({ error: 'plan_price_not_configured' });

    let customerId = await opts.store.getOrCreateStripeCustomerId(claims.sub);
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: claims.email,
        metadata: { userId: claims.sub },
      });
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
    });

    return { checkoutUrl: session.url, sessionId: session.id };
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

      const fresh = await opts.store.markWebhookEventProcessed(event.id, event.type);
      if (!fresh) return { received: true, duplicate: true };

      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.userId || (typeof session.customer === 'string' ? await opts.store.findUserIdByStripeCustomerId(session.customer) : null);
        const planId: PlanId = session.metadata?.planId === 'team' ? 'team' : 'pro';
        if (userId) {
          if (typeof session.customer === 'string') {
            await opts.store.saveStripeCustomerId(userId, session.customer);
          }
          await opts.store.setEffectivePlan(userId, planId);
          await opts.store.appendCreditEntry({
            userId,
            deltaMicros: PLAN_POLICIES[planId].monthlySpendCapMicros,
            reason: 'subscription_grant',
            idempotencyKey: `stripe:checkout:${event.id}`,
            referenceId: session.id,
          });
        }
      } else if (event.type === 'invoice.paid') {
        const inv = event.data.object as Stripe.Invoice;
        const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
        const userId = customerId ? await opts.store.findUserIdByStripeCustomerId(customerId) : null;
        if (userId) {
          const priceId = (inv.lines?.data?.[0] as { price?: { id?: string } } | undefined)?.price?.id;
          const planId = planFromPriceId(priceId, opts.stripePrices);
          await opts.store.setEffectivePlan(userId, planId);
          await opts.store.recordInvoice({
            userId,
            stripeInvoiceId: inv.id,
            amountPaidCents: inv.amount_paid ?? 0,
            currency: inv.currency ?? 'usd',
            status: inv.status ?? 'paid',
            hostedInvoiceUrl: inv.hosted_invoice_url ?? '',
          });
          await opts.store.appendCreditEntry({
            userId,
            deltaMicros: PLAN_POLICIES[planId].monthlySpendCapMicros,
            reason: 'subscription_grant',
            idempotencyKey: `stripe:invoice:${inv.id}`,
            referenceId: inv.id,
          });
        }
      } else if (event.type === 'invoice.payment_failed') {
        const inv = event.data.object as Stripe.Invoice;
        const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
        const userId = customerId ? await opts.store.findUserIdByStripeCustomerId(customerId) : null;
        if (userId) {
          await opts.store.setEffectivePlan(userId, 'free');
          const subId = typeof (inv as unknown as { subscription?: string }).subscription === 'string'
            ? (inv as unknown as { subscription: string }).subscription
            : `inv:${inv.id}`;
          await opts.store.upsertSubscription({
            userId,
            stripeSubscriptionId: subId,
            planId: 'free',
            status: 'past_due',
            currentPeriodEnd: null,
          });
        }
      } else if (event.type === 'customer.subscription.deleted') {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
        const userId = customerId ? await opts.store.findUserIdByStripeCustomerId(customerId) : null;
        if (userId) {
          await opts.store.setEffectivePlan(userId, 'free');
          await opts.store.upsertSubscription({
            userId,
            stripeSubscriptionId: sub.id,
            planId: 'free',
            status: 'canceled',
            currentPeriodEnd: null,
          });
        }
      } else if (event.type === 'charge.refunded') {
        const charge = event.data.object as Stripe.Charge;
        const customerId = typeof charge.customer === 'string' ? charge.customer : charge.customer?.id;
        const userId = customerId ? await opts.store.findUserIdByStripeCustomerId(customerId) : null;
        if (userId && charge.amount_refunded > 0) {
          // Convert refunded cents to micros (1 cent = 10,000 micros)
          const debitMicros = -Math.abs(charge.amount_refunded * 10_000);
          await opts.store.appendCreditEntry({
            userId,
            deltaMicros: debitMicros,
            reason: 'refund',
            idempotencyKey: `stripe:refund:${charge.id}:${charge.amount_refunded}`,
            referenceId: charge.id,
          });
        }
      }

      return { received: true };
    });
  });
}
