import { createHash } from 'node:crypto';

// A bundled, synthetic dataset for the staging workflow. It contains no customer data.
const syntheticOrders = [
  { region: 'East', amountCents: 1250 },
  { region: 'West', amountCents: 700 },
  { region: 'East', amountCents: 300 },
];

export const PILOT_REPORT_ESTIMATE_MICROS = 10_000;

export function generatePilotReport(): string {
  const totals = new Map<string, { count: number; cents: number }>();
  for (const order of syntheticOrders) {
    const total = totals.get(order.region) ?? { count: 0, cents: 0 };
    total.count += 1;
    total.cents += order.amountCents;
    totals.set(order.region, total);
  }
  return ['region,orders,amount_cents', ...[...totals.keys()].sort().map((region) => {
    const { count, cents } = totals.get(region)!;
    return `${region},${count},${cents}`;
  }), ''].join('\n');
}

export function verifyPilotReport(csv: string): string {
  const [header, ...lines] = csv.trimEnd().split('\n');
  if (header !== 'region,orders,amount_cents') throw new Error('Invalid report header');
  const expectedRegions = new Set(syntheticOrders.map((order) => order.region));
  for (const line of lines) {
    const match = /^([A-Za-z]+),(\d+),(\d+)$/.exec(line);
    if (!match || !expectedRegions.delete(match[1])) throw new Error('Invalid report region');
    const source = syntheticOrders.filter((order) => order.region === match[1]);
    if (Number(match[2]) !== source.length || Number(match[3]) !== source.reduce((sum, order) => sum + order.amountCents, 0)) {
      throw new Error('Report totals do not reconcile to the input');
    }
  }
  if (expectedRegions.size) throw new Error('Report is missing regions');
  return createHash('sha256').update(csv).digest('hex');
}
