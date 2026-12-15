import { describe, expect, test } from 'vitest';
import {
  computeActiveCustomers,
  computeDuplicates,
  computeNetRevenue,
  computeOutliers,
  detectAmbiguousTerms,
  evaluateDefinitionSensitivity,
} from './deterministicAnalysis';

describe('deterministicAnalysis across multiple datasets and ambiguous terms', () => {
  test('computeOutliers is deterministic across repeated runs and discloses ddof, threshold, and tie-breaking', () => {
    const datasetA = [
      { id: 'tx-01', value: 100 },
      { id: 'tx-02', value: 102 },
      { id: 'tx-03', value: 98 },
      { id: 'tx-04', value: 101 },
      { id: 'tx-05', value: 99 },
      { id: 'tx-06', value: 100 },
      { id: 'tx-07', value: 101 },
      { id: 'tx-08', value: 99 },
      { id: 'tx-09', value: 100 },
      { id: 'tx-10', value: 100 },
      { id: 'tx-11', value: 450 },
      { id: 'tx-12', value: 450 },
    ];

    const run1 = computeOutliers(datasetA);
    const run2 = computeOutliers([...datasetA].reverse());

    expect(run1.answer.items).toEqual(run2.answer.items);
    expect(run1.answer.items.map((x) => x.id)).toEqual(['tx-11', 'tx-12']);
    expect(run1.method.parameters).toMatchObject({ k: 2, ddof: 1, n: 12 });
    expect(run1.formattedSummary).toContain('sample_mean_plus_k_sd');
    expect(run1.formattedSummary).toContain('tie-break id_asc');
  });

  test('computeActiveCustomers, computeDuplicates, and computeNetRevenue apply explicit definitions and tie-breakers', () => {
    const customers = [
      { id: 'cust-b', lastActiveDate: '2026-11-20' },
      { id: 'cust-a', lastActiveDate: '2026-11-20' },
      { id: 'cust-old', lastActiveDate: '2026-08-01' },
    ];
    const active = computeActiveCustomers(customers, '2026-12-01', 30);
    expect(active.answer).toEqual({ count: 2, ids: ['cust-a', 'cust-b'] });
    expect(active.formattedSummary).toContain('trailing_window_activity');

    const orders = [
      { orderId: 'ORD-10', amount: 50 },
      { orderId: 'ord-10', amount: 50 },
      { orderId: 'ORD-11', amount: 75 },
    ];
    const dups = computeDuplicates(orders, 'orderId');
    expect(dups.answer).toEqual({ duplicateCount: 1, duplicateKeys: ['ord-10'], uniqueCount: 2 });
    expect(dups.formattedSummary).toContain('exact_key_keep_first');

    const invoices = [
      { id: 'inv-1', gross: 1000, refund: 100, tax: 50 },
      { id: 'inv-2', gross: 500, voided: true },
      { id: 'inv-3', gross: 300, tax: 30 },
    ];
    const rev = computeNetRevenue(invoices);
    expect(rev.answer).toEqual({ netRevenue: 1120, includedCount: 2 });
    expect(rev.formattedSummary).toContain('net_recognized_revenue');
  });

  test('detectAmbiguousTerms & evaluateDefinitionSensitivity ask once when material and user is available', () => {
    const terms = detectAmbiguousTerms('Find duplicate orders, active customers, and net revenue for Q4.');
    expect(terms).toEqual(['active_customer', 'duplicate', 'quarter', 'revenue']);

    const ask = evaluateDefinitionSensitivity({
      term: 'active_customer',
      standardCountOrValue: 40,
      alternativeCountOrValue: 95,
      userAvailable: true,
    });
    expect(ask.shouldAskOnce).toBe(true);
    expect(ask.question).toContain('trailing_window_activity');

    const autoProceed = evaluateDefinitionSensitivity({
      term: 'active_customer',
      standardCountOrValue: 40,
      alternativeCountOrValue: 95,
      userAvailable: false,
    });
    expect(autoProceed.shouldAskOnce).toBe(false);
    expect(autoProceed.chosenDefinition).toBe('trailing_window_activity');
  });
});
