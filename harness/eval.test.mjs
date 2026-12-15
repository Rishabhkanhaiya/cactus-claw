import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  detectOverfittingFlag,
  generateEvalReport,
  summarizeCategoryRows,
  wilsonConfidenceInterval,
} from './report.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { selectFailedOrFlakyTaskIds } from './runner.mjs';
import { extractNormalizedPptxSlides, hasNumberWithBoundary, computeExpectedExpenseOutliers } from './gradersV2.mjs';
import { extractExpenseIdSetFromSheet, hasNumericValue } from './gradersV2_1.mjs';
import XLSX from 'xlsx';

test('wilsonConfidenceInterval computes exact 95% CI bounds', () => {
  const ci = wilsonConfidenceInterval(8, 10);
  assert.equal(ci.rate, 0.8);
  assert.ok(ci.lower > 0.48 && ci.lower < 0.50);
  assert.ok(ci.upper > 0.94 && ci.upper < 0.96);
  assert.match(ci.formatted, /^80\.0% \[/);
});

test('summarizeCategoryRows separates infra errors, hallucinations, task failures, and end-user rate', () => {
  const rows = [
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 1000 },
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: false, infraError: true, hallucinationDetected: false, durationMs: 1000 },
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: false, infraError: false, hallucinationDetected: true, durationMs: 1000 },
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: false, infraError: false, hallucinationDetected: false, durationMs: 1000 },
  ];
  const s = summarizeCategoryRows(rows);
  assert.equal(s.validTotal, 3);
  assert.equal(s.totalRuns, 4);
  assert.equal(s.infraErrors, 1);
  assert.equal(s.passed, 1);
  assert.equal(s.hallucinations, 1);
  assert.equal(s.taskFailures, 1);
  assert.equal(s.capCI.rate, 1 / 3);
  assert.equal(s.endUserCI.rate, 1 / 4);
});

test('detectOverfittingFlag warns when DEV improves while HELD-OUT stagnates', () => {
  const devStat = summarizeCategoryRows(
    Array.from({ length: 10 }, () => ({ category: 'Excel', split: 'dev', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 500 })),
  );
  const heldStat = summarizeCategoryRows(
    Array.from({ length: 10 }, (_, i) => ({ category: 'Excel', split: 'heldout', unassistedSuccess: i < 4, infraError: false, hallucinationDetected: false, durationMs: 500 })),
  );
  const flag = detectOverfittingFlag(devStat, heldStat, 0.5, 0.4);
  assert.match(flag, /OVERFITTING WARNING/);
});

test('HELDOUT_TASKS covers all 4 categories with distinct IDs and generateEvalReport writes side-by-side table', () => {
  assert.equal(HELDOUT_TASKS.length, 12);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-report-'));
  const out = path.join(tmp, 'EVAL_REPORT.md');
  const sample = [
    { taskId: 'excel-01', split: 'dev', category: 'Excel', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 1000 },
    { taskId: 'heldout-excel-01-fleet-outliers', split: 'heldout', category: 'Excel', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 1200 },
  ];
  generateEvalReport(sample, { outPath: out });
  const md = fs.readFileSync(out, 'utf8');
  assert.match(md, /Side-by-Side Category Comparison/);
  assert.match(md, /\| \*\*Excel\*\* \| DEV \|/);
  assert.match(md, /\| \*\*Excel\*\* \| HELD-OUT \|/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('selectFailedOrFlakyTaskIds selects only tasks with failures, infra errors, or hallucinations', () => {
  const flaky = selectFailedOrFlakyTaskIds([
    { taskId: 'clean-task', unassistedSuccess: true, infraError: false, hallucinationDetected: false },
    { taskId: 'flaky-task', unassistedSuccess: true, infraError: false, hallucinationDetected: false },
    { taskId: 'flaky-task', unassistedSuccess: false, infraError: false, hallucinationDetected: false },
    { taskId: 'infra-task', unassistedSuccess: false, infraError: true, hallucinationDetected: false },
  ]);
  assert.deepEqual([...flaky].sort(), ['flaky-task', 'infra-task']);
});

test('grader v2 hasNumberWithBoundary avoids substring false positives like 48 in 148 or 164 in 1640', () => {
  assert.equal(hasNumberWithBoundary('Fleet has 148 trucks', '48'), false);
  assert.equal(hasNumberWithBoundary('Fleet has 48 trucks', '48'), true);
  assert.equal(hasNumberWithBoundary('Latency was 1640ms', '164'), false);
  assert.equal(hasNumberWithBoundary('Latency was 164 ms and revenue $4.20M', '164'), true);
  assert.equal(hasNumberWithBoundary('Revenue: $4.20M total', '$4.20M'), true);
});

test('grader v2.1 numeric token parser normalizes formats and rejects substrings', () => {
  for (const good of ['Total: 4760', 'Total 4,760', 'Rev 4,760.00', 'Paid $4,760.', 'Sum 4760,', 'Net (4,760)']) {
    if (good.includes('(4,760)')) {
      assert.equal(hasNumericValue(good, -4760), true);
    } else {
      assert.equal(hasNumericValue(good, 4760), true, `Expected ${good} to match 4760`);
    }
  }
  assert.equal(hasNumericValue('Scaled 4.76K', 4760, { allowScaleSuffix: false }), false);
  assert.equal(hasNumericValue('Scaled 4.76K', 4760, { allowScaleSuffix: true }), true);
  assert.equal(hasNumericValue('Total 14760', 4760), false);
  assert.equal(hasNumericValue('Total 47600', 4760), false);
  assert.equal(hasNumericValue('Fleet 148 trucks', 48), false);
});

test('grader v2.1 excel-07 ddof=0 and ddof=1 yield identical EXP-ID sets and ignore headers/Total', () => {
  const d0 = computeExpectedExpenseOutliers('fixtures/expenses_100.csv', 0).map((r) => r.id);
  const d1 = computeExpectedExpenseOutliers('fixtures/expenses_100.csv', 1).map((r) => r.id);
  assert.deepEqual(d0, ['EXP-17', 'EXP-44', 'EXP-73', 'EXP-91']);
  assert.deepEqual(d1, ['EXP-17', 'EXP-44', 'EXP-73', 'EXP-91']);

  const ws = XLSX.utils.aoa_to_sheet([
    ['Title Row'],
    ['Expense ID', 'Amount'],
    ['EXP-17', 20200],
    ['EXP-44', 22900],
    ['EXP-73', 25800],
    ['EXP-91', 27600],
    ['Total', 96500],
  ]);
  const { ids, extraNonDataRows } = extractExpenseIdSetFromSheet(ws);
  assert.deepEqual([...ids].sort(), ['EXP-17', 'EXP-44', 'EXP-73', 'EXP-91']);
  assert.ok(extraNonDataRows > 0);
});
