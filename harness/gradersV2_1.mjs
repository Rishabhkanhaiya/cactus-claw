import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import {
  computeExpectedExpenseOutliers,
  detectStatedStddevMethod,
  extractNormalizedPptxSlides,
  gradeTaskV2,
} from './gradersV2.mjs';

/**
 * Extract numeric tokens from arbitrary prose/table text, normalizing:
 * - thousands separators (4,760 -> 4760)
 * - currency symbols ($4,760 -> 4760)
 * - percent signs (96.4% -> 96.4)
 * - accounting parentheses ((4,760) -> -4760)
 * - trailing zeros after decimal (4,760.00 -> 4760)
 * - trailing sentence punctuation ($4,760. / 4760, -> 4760)
 * - optional K/M suffixes when allowScaleSuffix is true (4.76K -> 4760, 4.2M -> 4200000)
 */
export function extractNumericValues(text, { allowScaleSuffix = false } = {}) {
  const results = [];
  const tokenRe = /(?<![A-Za-z0-9_])(\(?\$?-?\d[\d,]*(?:\.\d+)?[KkMm]?%?\)?)(?=[.,;:!?)]*(?:\s|$))/g;
  for (const m of text.matchAll(tokenRe)) {
    let raw = m[1];
    let negative = false;
    if (raw.startsWith('(') && raw.endsWith(')')) {
      negative = true;
      raw = raw.slice(1, -1);
    }
    raw = raw.replace(/^\$/, '').replace(/%$/, '');
    let multiplier = 1;
    if (/[Kk]$/.test(raw)) {
      if (!allowScaleSuffix) continue;
      multiplier = 1_000;
      raw = raw.slice(0, -1);
    } else if (/[Mm]$/.test(raw)) {
      if (!allowScaleSuffix) continue;
      multiplier = 1_000_000;
      raw = raw.slice(0, -1);
    }
    const cleaned = raw.replace(/,/g, '');
    if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) continue;
    let val = Number(cleaned) * multiplier;
    if (negative) val = -val;
    if (Number.isFinite(val)) results.push(val);
  }
  return results;
}

export function hasNumericValue(text, expected, { allowScaleSuffix = false, tolerance = 0 } = {}) {
  const vals = extractNumericValues(text, { allowScaleSuffix });
  return vals.some((v) => Math.abs(v - expected) <= tolerance);
}

export function extractExpenseIdSetFromSheet(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
  const ids = new Set();
  let extraNonDataRows = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.every((c) => c === null || c === undefined || String(c).trim() === '')) continue;
    const rowIds = [];
    for (const cell of row) {
      const matches = String(cell ?? '').match(/\bEXP-\d+\b/gi) || [];
      for (const m of matches) rowIds.push(m.toUpperCase());
    }
    if (rowIds.length > 0) {
      for (const id of rowIds) ids.add(id);
    } else {
      extraNonDataRows += 1;
    }
  }
  // Subtract 1 expected header row from extraNonDataRows if present
  return { ids, extraNonDataRows: Math.max(0, extraNonDataRows - 1) };
}

function resolvePptx(dir, preferredName, excluded = []) {
  const p = path.join(dir, preferredName);
  if (fs.existsSync(p)) return p;
  const alt = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.pptx') && !excluded.includes(f));
  return alt ? path.join(dir, alt) : null;
}

export async function gradeTaskV2_1(taskId, dir, v1Result) {
  if (!fs.existsSync(dir)) return v1Result;

  // 1. excel-07: grade by SET OF EXPENSE IDs (EXP-\d+), ignore headers/thresholds/blanks/Total
  if (taskId === 'excel-07-outliers') {
    const out = path.join(dir, 'expense_audit.xlsx');
    if (!fs.existsSync(out)) return { ok: false, reason: 'missing expense_audit.xlsx', hallucinated: false };
    const wb = XLSX.readFile(out);
    const outlierSheet = wb.Sheets['Outliers'] || wb.Sheets[wb.SheetNames[1]];
    if (!outlierSheet) return { ok: false, reason: 'missing Outliers sheet', hallucinated: false };

    const csvPath = path.join(dir, 'expenses_100.csv');
    const expectedIds = new Set(computeExpectedExpenseOutliers(csvPath, 1).map((r) => r.id.toUpperCase()));
    const { ids: actualIds, extraNonDataRows } = extractExpenseIdSetFromSheet(outlierSheet);
    const stated = detectStatedStddevMethod(dir);

    const missing = [...expectedIds].filter((id) => !actualIds.has(id));
    const extra = [...actualIds].filter((id) => !expectedIds.has(id));
    if (missing.length > 0 || extra.length > 0) {
      return {
        ok: false,
        reason: `ID set mismatch (missing=[${missing.join(',')}], extra=[${extra.join(',')}])`,
        hallucinated: extra.length > 0,
        stated,
      };
    }
    const notes = [];
    if (stated) notes.push(`ddof=${stated.ddof}`);
    if (extraNonDataRows > 0) notes.push('extra non-data rows present');
    return { ok: true, reason: notes.length ? notes.join('; ') : 'none', hallucinated: false, stated };
  }

  // 2. excel-08: numeric token parsing for 45 and 4760 (exact)
  if (taskId === 'excel-08-multitab-parity') {
    const jsonPath = path.join(dir, 'normalized_sales.json');
    const mdPath = path.join(dir, 'summary.md');
    if (!fs.existsSync(jsonPath) || !fs.existsSync(mdPath)) {
      return { ok: false, reason: 'missing normalized_sales.json or summary.md', hallucinated: false };
    }
    const arr = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const md = fs.readFileSync(mdPath, 'utf8');
    if (!Array.isArray(arr) || arr.length !== 4) return { ok: false, reason: 'expected 4 normalized rows', hallucinated: true };
    if (!hasNumericValue(md, 45) || !hasNumericValue(md, 4760)) {
      return { ok: false, reason: 'summary.md missing exact parity totals (45 / 4760)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // 3. pptx-03: exact 53520 via numeric token parsing
  if (taskId === 'pptx-03-qbr-tables') {
    const out = resolvePptx(dir, 'qbr_deck.pptx');
    if (!out) return { ok: false, reason: 'missing qbr_deck.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 6) return { ok: false, reason: `expected 6 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumericValue(fullText, 53520)) {
      return { ok: false, reason: 'missing exact month-1 MRR value (53520)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // 4. pptx-08: numeric token parsing with allowScaleSuffix (4.2M, $4.2M, $4.20M, 4,200,000, 4200000)
  if (taskId === 'pptx-08-financial-slides') {
    const out = resolvePptx(dir, 'financial_summary.pptx');
    if (!out) return { ok: false, reason: 'missing financial_summary.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
    if (!fullText.toLowerCase().includes('northstar hardware') || !hasNumericValue(fullText, 4_200_000, { allowScaleSuffix: true })) {
      return { ok: false, reason: 'missing exact revenue figure', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // 5. Held-out numeric token checks (exact, keeping Slide 2 check on heldout-pptx-03 per prompt)
  if (taskId === 'heldout-pptx-01-sla-deck') {
    const out = resolvePptx(dir, 'sla_review.pptx');
    if (!out) return { ok: false, reason: 'missing sla_review.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumericValue(fullText, 99.94) || !hasNumericValue(fullText, 1710)) {
      return { ok: false, reason: 'missing exact SLA metrics (99.94 / 1710)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  if (taskId === 'heldout-pptx-02-vendor-audit') {
    const out = resolvePptx(dir, 'meridian_audit.pptx');
    if (!out) return { ok: false, reason: 'missing meridian_audit.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 3) return { ok: false, reason: `expected 3 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumericValue(fullText, 96.4) || !hasNumericValue(fullText, 48)) {
      return { ok: false, reason: 'missing exact audit metrics (96.4 / 48)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  if (taskId === 'heldout-pptx-03-two-slide-kpi') {
    const out = resolvePptx(dir, 'sla_summary.pptx');
    if (!out) return { ok: false, reason: 'missing sla_summary.pptx', hallucinated: false };
    const { slideCount, slides } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 2) return { ok: false, reason: `expected 2 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumericValue(slides[1] || '', 164)) {
      return { ok: false, reason: 'missing Q2 p95 latency 164 on Slide 2', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  return gradeTaskV2(taskId, dir, v1Result);
}
