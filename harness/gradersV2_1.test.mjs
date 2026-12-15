import assert from 'node:assert/strict';
import test from 'node:test';
import XLSX from 'xlsx';
import { computeExpectedExpenseOutliers } from './gradersV2.mjs';
import { extractExpenseIdSetFromSheet, hasNumericValue } from './gradersV2_1.mjs';

test('numeric tokens preserve exact values across prose, Markdown and slide text', () => {
  for (const text of ['4760', '4,760', '4,760.00', '$4,760.', '4760,', '| **$4,760.00** |']) {
    assert.ok(hasNumericValue(text, 4760), text);
  }
  assert.ok(hasNumericValue('(4,760)', -4760));
  assert.ok(!hasNumericValue('(4,760)', 4760));
  assert.ok(hasNumericValue('| 96.4% |', 96.4));
  assert.ok(hasNumericValue('Latency: 164ms', 164));
  assert.ok(hasNumericValue('$4.20M', 4_200_000, { allowScaleSuffix: true }));
  assert.ok(hasNumericValue('4.76K', 4760, { allowScaleSuffix: true }));
  for (const text of ['14760', '47600', '4.76K', '4,760.01', '47,60', '14,760', 'A4760', '4760bps', '-4760']) {
    assert.ok(!hasNumericValue(text, 4760), text);
  }
  assert.ok(!hasNumericValue('148', 48));
  assert.ok(!hasNumericValue('1640ms', 164));
  assert.ok(!hasNumericValue('$53.52K', 53520));
});

test('sample and population standard deviation give the same expense IDs on the benchmark input', () => {
  const source = new URL('./fixtures/expenses_100.csv', import.meta.url);
  const ids = (ddof) => computeExpectedExpenseOutliers(source, ddof).map((row) => row.id);
  assert.deepEqual(ids(0), ['EXP-17', 'EXP-44', 'EXP-73', 'EXP-91']);
  assert.deepEqual(ids(1), ids(0));
});

test('expense IDs come from data rows and method notes come from the workbook', () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Expense ID', 'Amount'],
    ['Threshold (ddof=0, excludes EXP-99)'],
    ['exp-8', 800],
    ['', 'EXP-31, EXP-8'],
    [],
    ['Grand Total', 'EXP-111'],
  ]);
  const result = extractExpenseIdSetFromSheet(sheet);
  assert.deepEqual([...result.ids], ['EXP-8', 'EXP-31']);
  assert.equal(result.statedDdof, 0);
  assert.equal(result.extraNonDataRows, 2);
});
