import { createHmac, timingSafeEqual } from 'node:crypto';

export interface RazorpayOrderCreateInput {
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpaySubscriptionCreateInput {
  plan_id: string;
  total_count: number;
  quantity?: number;
  customer_notify?: 0 | 1;
  notes?: Record<string, string>;
}

export interface RazorpaySubscriptionResponse {
  id: string;
  plan_id: string;
  status: string;
  current_end?: number | null;
  short_url?: string;
}

export interface RazorpayClient {
  createOrder(input: RazorpayOrderCreateInput): Promise<RazorpayOrderResponse>;
  createSubscription(input: RazorpaySubscriptionCreateInput): Promise<RazorpaySubscriptionResponse>;
  cancelSubscription(subscriptionId: string, cancelAtCycleEnd?: boolean): Promise<RazorpaySubscriptionResponse>;
}

export interface TopupPackConfig {
  id: string;
  label: string;
  amountCents: number;
  creditsMicros: number;
  currency: 'USD';
}

export const DEFAULT_TOPUP_PACKS: TopupPackConfig[] = [
  {
    id: 'topup_10',
    label: '$10 Credit Pack',
    amountCents: 1000,
    creditsMicros: 10_000_000,
    currency: 'USD',
  },
  {
    id: 'topup_25',
    label: '$25 Credit Pack',
    amountCents: 2500,
    creditsMicros: 25_000_000,
    currency: 'USD',
  },
];

function safeHexEqual(expectedHex: string, actualHex: string): boolean {
  if (!expectedHex || !actualHex || expectedHex.length !== actualHex.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expectedHex, 'utf8'), Buffer.from(actualHex, 'utf8'));
  } catch {
    return false;
  }
}

export function verifyOrderPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeHexEqual(expected, signature.trim().toLowerCase());
}

export function verifySubscriptionPaymentSignature(
  paymentId: string,
  subscriptionId: string,
  signature: string,
  keySecret: string,
): boolean {
  if (!paymentId || !subscriptionId || !signature || !keySecret) return false;
  const expected = createHmac('sha256', keySecret).update(`${paymentId}|${subscriptionId}`).digest('hex');
  return safeHexEqual(expected, signature.trim().toLowerCase());
}

export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!signature || !webhookSecret) return false;
  const expected = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  return safeHexEqual(expected, signature.trim().toLowerCase());
}

export class HttpRazorpayClient implements RazorpayClient {
  private readonly authHeader: string;
  private readonly baseUrl: string;

  constructor(
    keyId: string,
    keySecret: string,
    baseUrl = 'https://api.razorpay.com/v1',
  ) {
    this.authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(path: string, method: 'POST' | 'GET', body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        authorization: this.authHeader,
        'content-type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const msg =
        parsed && typeof parsed === 'object' && 'error' in parsed
        && (parsed as { error?: { description?: string } }).error?.description
          ? String((parsed as { error: { description: string } }).error.description)
          : `Razorpay API error (${res.status})`;
      throw new Error(msg);
    }
    return parsed as T;
  }

  createOrder(input: RazorpayOrderCreateInput): Promise<RazorpayOrderResponse> {
    return this.request<RazorpayOrderResponse>('/orders', 'POST', input);
  }

  createSubscription(input: RazorpaySubscriptionCreateInput): Promise<RazorpaySubscriptionResponse> {
    return this.request<RazorpaySubscriptionResponse>('/subscriptions', 'POST', input);
  }

  cancelSubscription(subscriptionId: string, cancelAtCycleEnd = true): Promise<RazorpaySubscriptionResponse> {
    return this.request<RazorpaySubscriptionResponse>(
      `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
      'POST',
      { cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0 },
    );
  }
}
