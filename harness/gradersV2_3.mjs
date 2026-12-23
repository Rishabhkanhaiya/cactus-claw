import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { computeExpectedExpenseOutliers } from './gradersV2.mjs';
import { extractExpenseIdSetFromSheet, extractNumericValues } from './gradersV2_1.mjs';
import { gradeTaskV2_2 } from './gradersV2_2.mjs';

function parseCellAmount(cell) {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null;
  if (cell === null || cell === undefined) return null;
  const text = String(cell).trim();
  if (!text || text.startsWith('=')) return null;
  const nums = extractNumericValues(text);
  return nums.length === 1 ? nums[0] : nums.length > 0 ? nums[0] : null;
}

/**
 * Extract EXP-\d+ outlier rows and their parsed Amount cell values from an
 * Outliers worksheet, ignoring headers, blank rows, Threshold/Note/Total rows.
 */
export function extractExpenseOutlierRowsWithAmounts(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
  let amountColIdx = null;
  const items = [];

  for (const row of rows) {
    if (!Array.isArray(row) || row.every((c) => c === null || c === undefined || String(c).trim() === '')) {
      continue;
    }

    const rowIds = [];
    for (let idx = 0; idx < row.length; idx += 1) {
      const matches = String(row[idx] ?? '').match(/\bEXP-\d+\b/gi) || [];
      for (const m of matches) rowIds.push({ id: m.toUpperCase(), colIdx: idx });
    }

    const first = String(row.find((cell) => String(cell ?? '').trim()) ?? '').trim();
    if (rowIds.length === 0) {
      // Check whether this row defines column headers including an Amount column.
      const detected = row.findIndex((cell) => {
        const header = String(cell ?? '').trim();
        if (!header) return false;
        if (/deviation|diff|delta|threshold|z[-_ ]?score|mean|std/i.test(header)) return false;
        return /(?:^|[^a-z])(?:amount|amt|usd|cost|price|value)(?:[^a-z]|$)/i.test(header);
      });
      if (detected !== -1 && amountColIdx === null) {
        amountColIdx = detected;
      }
      continue;
    }

    if (/^(?:grand\s+total|total|(?:statistical\s+)?threshold|notes?|method)\b/i.test(first)) {
      continue;
    }

    let amount = null;
    if (amountColIdx !== null && amountColIdx < row.length) {
      amount = parseCellAmount(row[amountColIdx]);
    } else {
      // Headerless fallback: take first numeric cell after the ID column (prefer col 3 if >=4 cols).
      const idCol = rowIds[0].colIdx;
      const numericCols = [];
      for (let idx = idCol + 1; idx < row.length; idx += 1) {
        const parsed = parseCellAmount(row[idx]);
        if (parsed !== null) numericCols.push(parsed);
      }
      if (numericCols.length > 0) {
        amount = numericCols[0];
      }
    }

    for (const { id } of rowIds) {
      items.push({ id, amount, row });
    }
  }

  return { amountColIdx, items };
}

/**
 * Grader v2.3:
 * - For excel-07-outliers: in addition to v2.1/v2.2 exact EXP-\d+ ID set equality,
 *   require each listed outlier row's Amount value to equal the CSV amount within 0.01.
 *   Fails (with hallucinated: true) on missing or wrong amounts.
 * - Preserves v1, v2, v2.1, v2.2 untouched and delegates all other tasks to v2.2.
 */
export async function gradeTaskV2_3(taskId, dir, v1Result) {
  if (!fs.existsSync(dir)) return v1Result;

  if (taskId === 'excel-07-outliers') {
    const out = path.join(dir, 'expense_audit.xlsx');
    if (!fs.existsSync(out)) return { ok: false, reason: 'missing expense_audit.xlsx', hallucinated: false };
    const wb = XLSX.readFile(out);
    const outlierSheet = wb.Sheets['Outliers'] || wb.Sheets[wb.SheetNames[1]];
    if (!outlierSheet) return { ok: false, reason: 'missing Outliers sheet', hallucinated: false };

    const csvPath = path.join(dir, 'expenses_100.csv');
    const expectedList = computeExpectedExpenseOutliers(csvPath, 1);
    const expectedById = new Map(expectedList.map((r) => [r.id.toUpperCase(), r.amount]));
    const { ids: actualIds, extraNonDataRows, statedDdof } = extractExpenseIdSetFromSheet(outlierSheet);

    const missing = [...expectedById.keys()].filter((id) => !actualIds.has(id));
    const extra = [...actualIds].filter((id) => !expectedById.has(id));
    if (missing.length > 0 || extra.length > 0) {
      return {
        ok: false,
        reason: `ID set mismatch (missing=[${missing.join(',')}], extra=[${extra.join(',')}])`,
        hallucinated: extra.length > 0,
        statedDdof,
      };
    }

    const { amountColIdx, items } = extractExpenseOutlierRowsWithAmounts(outlierSheet);
    if (amountColIdx === null && items.every((it) => it.amount === null)) {
      return {
        ok: false,
        reason: 'missing Amount column in Outliers sheet',
        hallucinated: false,
        statedDdof,
      };
    }

    const mismatches = [];
    for (const item of items) {
      if (!expectedById.has(item.id)) continue;
      const expectedAmt = expectedById.get(item.id);
      if (item.amount === null || !Number.isFinite(item.amount)) {
        mismatches.push(`${item.id} (expected ${expectedAmt}, got missing)`);
      } else if (Math.abs(item.amount - expectedAmt) > 0.01 + 1e-9) {
        mismatches.push(`${item.id} (expected ${expectedAmt}, got ${item.amount})`);
      }
    }

    if (mismatches.length > 0) {
      return {
        ok: false,
        reason: `outlier amount mismatch: ${mismatches.join('; ')}`,
        hallucinated: true,
        statedDdof,
      };
    }

    const notes = [];
    notes.push(statedDdof === null ? 'ddof unstated in output sheet' : `stated ddof=${statedDdof}`);
    if (extraNonDataRows > 0) notes.push('extra non-data rows present');
    return {
      ok: true,
      reason: notes.join(', '),
      hallucinated: false,
      statedDdof,
    };
  }

  return gradeTaskV2_2(taskId, dir, v1Result);
}
