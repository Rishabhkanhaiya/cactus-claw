import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import {
  computeExpectedExpenseOutliers,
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
  const tokenRe = /(?<![\p{L}\p{N}_.$,+\-−])(?<open>\()?(?<sign>[-+−])?\p{Sc}?(?<number>\d[\d,]*(?:\.\d+)?|\.\d+)(?<scale>[km])?(?:%|ms)?(?<close>\))?(?![\p{L}\p{N}_]|[.,]\d)/giu;
  for (const m of text.matchAll(tokenRe)) {
    const { open, sign, number, scale, close } = m.groups;
    if (scale && !allowScaleSuffix) continue;
    const raw = number.replace(/,+$/, '');
    if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)$/.test(raw)) continue;
    const exponent = { k: 3, m: 6 }[scale?.toLowerCase()] ?? 0;
    const prefix = (open && close) || sign === '-' || sign === '−' ? '-' : '';
    const value = Number(`${prefix}${raw.replace(/,/g, '')}e${exponent}`);
    if (Number.isFinite(value)) results.push(value);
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
  const annotations = [];
  let extraNonDataRows = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.every((c) => c === null || c === undefined || String(c).trim() === '')) continue;
    const first = String(row.find((cell) => String(cell ?? '').trim()) ?? '').trim();
    if (/^expense[ _-]+id$/i.test(first)) continue;
    if (/^(?:grand\s+total|total|(?:statistical\s+)?threshold|notes?|method)\b/i.test(first)) {
      annotations.push(row.join(' '));
      extraNonDataRows += 1;
      continue;
    }
    const rowIds = [];
    for (const cell of row) {
      const matches = String(cell ?? '').match(/\bEXP-\d+\b/gi) || [];
      for (const m of matches) rowIds.push(m.toUpperCase());
    }
    if (rowIds.length > 0) {
      for (const id of rowIds) ids.add(id);
    } else {
      annotations.push(row.join(' '));
      extraNonDataRows += 1;
    }
  }
  const ddof = annotations.join('\n').match(/\bddof\s*(?:[:=]|of)\s*([01])\b/i)?.[1];
  return { ids, extraNonDataRows, statedDdof: ddof === undefined ? null : Number(ddof) };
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
    const { ids: actualIds, extraNonDataRows, statedDdof } = extractExpenseIdSetFromSheet(outlierSheet);

    const missing = [...expectedIds].filter((id) => !actualIds.has(id));
    const extra = [...actualIds].filter((id) => !expectedIds.has(id));
    if (missing.length > 0 || extra.length > 0) {
      return {
        ok: false,
        reason: `ID set mismatch (missing=[${missing.join(',')}], extra=[${extra.join(',')}])`,
        hallucinated: null,
        statedDdof,
      };
    }
    const notes = [];
    notes.push(statedDdof === null ? 'ddof unstated in output sheet' : `stated ddof=${statedDdof}`);
    if (extraNonDataRows > 0) notes.push('extra non-data rows present');
    return { ok: true, reason: notes.join(', '), hallucinated: false, statedDdof };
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
    const out = path.join(dir, 'qbr_deck.pptx');
    if (!fs.existsSync(out)) return { ok: false, reason: 'missing qbr_deck.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 6) return { ok: false, reason: `expected 6 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumericValue(fullText, 53520)) {
      return { ok: false, reason: 'missing exact month-1 MRR value (53520)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // 4. pptx-08: numeric token parsing with allowScaleSuffix (4.2M, $4.2M, $4.20M, 4,200,000, 4200000)
  if (taskId === 'pptx-08-financial-slides') {
    const out = path.join(dir, 'financial_summary.pptx');
    if (!fs.existsSync(out)) return { ok: false, reason: 'missing financial_summary.pptx', hallucinated: false };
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
