import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import XLSX from 'xlsx';
import { gradeTaskV2_2 } from './gradersV2_2.mjs';
import { gradeTaskV2_3 } from './gradersV2_3.mjs';

function makeSyntheticExpenseFixture(dir) {
  const rows = ['id,department,category,amount'];
  // 20 low baseline expenses (~100..200) and 2 clear outliers (> mean + 2*std)
  for (let i = 1; i <= 20; i += 1) {
    rows.push(`EXP-${i},Ops,Supplies,${100 + (i % 5) * 20}`);
  }
  rows.push('EXP-21,Engineering,Cloud,4500.50');
  rows.push('EXP-22,Sales,Events,5200.75');
  fs.writeFileSync(path.join(dir, 'expenses_100.csv'), rows.join('\n') + '\n', 'utf8');
}

function writeOutliersWorkbook(dir, sheetRows) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Summary'], ['Total rows', 22]]), 'Summary');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'Outliers');
  XLSX.writeFile(wb, path.join(dir, 'expense_audit.xlsx'));
}

test('grader v2.3 passes when IDs and amounts match CSV within 0.01 (and formats currency cleanly)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grader-v23-pass-'));
  makeSyntheticExpenseFixture(dir);
  writeOutliersWorkbook(dir, [
    ['Expense ID', 'Department', 'Category', 'Amount (USD)', 'Deviation from Mean'],
    ['EXP-21', 'Engineering', 'Cloud', '$4,500.51', 3900], // within 0.01 tolerance
    ['EXP-22', 'Sales', 'Events', 5200.75, 4600],
    ['Total', null, null, 9701.26, null],
  ]);

  const res = await gradeTaskV2_3('excel-07-outliers', dir, { ok: false, reason: 'v1', hallucinated: true });
  assert.equal(res.ok, true);
  assert.equal(res.hallucinated, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('grader v2.3 fails with hallucinated:true when ID set matches but amount differs by > 0.01 (while v2.2 passed ID-only)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grader-v23-amt-'));
  makeSyntheticExpenseFixture(dir);
  writeOutliersWorkbook(dir, [
    ['Expense ID', 'Department', 'Category', 'Amount (USD)', 'Deviation from Mean'],
    ['EXP-21', 'Engineering', 'Cloud', 4500.53, 3900], // off by 0.03
    ['EXP-22', 'Sales', 'Events', 5200.75, 4600],
  ]);

  const v22 = await gradeTaskV2_2('excel-07-outliers', dir, { ok: false, reason: 'v1', hallucinated: false });
  const v23 = await gradeTaskV2_3('excel-07-outliers', dir, { ok: false, reason: 'v1', hallucinated: false });
  assert.equal(v22.ok, true, 'v2.2 only checks IDs and remains unchanged');
  assert.equal(v23.ok, false);
  assert.equal(v23.hallucinated, true);
  assert.match(v23.reason, /EXP-21/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('grader v2.3 fails when an outlier row is missing its Amount cell', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grader-v23-missing-'));
  makeSyntheticExpenseFixture(dir);
  writeOutliersWorkbook(dir, [
    ['Expense ID', 'Department', 'Category', 'Amount (USD)'],
    ['EXP-21', 'Engineering', 'Cloud', null],
    ['EXP-22', 'Sales', 'Events', 5200.75],
  ]);

  const v23 = await gradeTaskV2_3('excel-07-outliers', dir, { ok: false, reason: 'v1', hallucinated: false });
  assert.equal(v23.ok, false);
  assert.equal(v23.hallucinated, true);
  assert.match(v23.reason, /missing/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('grader v2.3 detects snake_case amount_usd column even when Deviation comes first', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grader-v23-snake-'));
  makeSyntheticExpenseFixture(dir);
  writeOutliersWorkbook(dir, [
    ['expense_id', 'deviation_from_mean', 'amount_usd'],
    ['EXP-21', 3900, 4500.5],
    ['EXP-22', 4600, 5200.75],
  ]);

  const v23 = await gradeTaskV2_3('excel-07-outliers', dir, { ok: false, reason: 'v1', hallucinated: false });
  assert.equal(v23.ok, true);
  assert.equal(v23.hallucinated, false);
  fs.rmSync(dir, { recursive: true, force: true });
});
