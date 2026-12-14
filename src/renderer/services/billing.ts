export interface DesktopBillingSummary {
  planId: 'free' | 'pro' | 'team';
  subscriptionStatus: string;
  creditBalanceMicros: number;
  invoices: Array<{
    id: string;
    amountPaidCents: number;
    currency: string;
    status: string;
    hostedInvoiceUrl: string;
    createdAt: string;
  }>;
}

export async function fetchBillingSummary(
  serverBaseUrl: string,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DesktopBillingSummary> {
  const base = serverBaseUrl.trim().replace(/\/+$/, '');
  const resp = await fetchImpl(`${base}/v1/billing/summary`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch billing summary (${resp.status})`);
  }
  return (await resp.json()) as DesktopBillingSummary;
}
