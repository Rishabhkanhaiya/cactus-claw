import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import XLSX from 'xlsx';

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Extract normalized plain text per slide from PPTX XML: joins split <a:t> runs
 * inside each <a:p> paragraph and collapses whitespace. Never matches raw XML.
 */
export async function extractNormalizedPptxSlides(filePath) {
  const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  const slideFiles = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] || 0);
      return na - nb;
    });

  const slides = [];
  for (const sf of slideFiles) {
    const xml = await zip.files[sf].async('string');
    const paragraphs = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [xml];
    const paraTexts = paragraphs.map((p) => {
      const runs = [...p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXmlEntities(m[1]));
      return runs.join('').replace(/\s+/g, ' ').trim();
    });
    slides.push(paraTexts.filter(Boolean).join('\n'));
  }

  return {
    slideCount: slideFiles.length,
    slides,
    fullText: slides.join('\n\n'),
  };
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Boundary-aware number/token match so "48" never matches "148" and "164" never matches "1640".
 */
export function hasNumberWithBoundary(text, token) {
  const escaped = escapeRegex(String(token));
  const re = new RegExp(`(?<![0-9.,])${escaped}(?![0-9.])`, 'i');
  return re.test(text);
}

function resolvePptx(dir, preferredName, excluded = []) {
  const p = path.join(dir, preferredName);
  if (fs.existsSync(p)) return p;
  const alt = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.pptx') && !excluded.includes(f));
  return alt ? path.join(dir, alt) : null;
}

export function computeExpectedExpenseOutliers(csvPath, ddof) {
  const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).slice(1);
  const rows = lines
    .map((line) => {
      const [id, dept, cat, amt] = line.split(',');
      return { id: (id || '').trim(), dept: (dept || '').trim(), cat: (cat || '').trim(), amount: Number(amt) };
    })
    .filter((r) => r.id && Number.isFinite(r.amount));

  const n = rows.length;
  const mean = rows.reduce((s, r) => s + r.amount, 0) / n;
  const variance = rows.reduce((s, r) => s + (r.amount - mean) ** 2, 0) / (n - ddof);
  const stddev = Math.sqrt(variance);
  const threshold = mean + 2 * stddev;
  return rows.filter((r) => r.amount > threshold);
}

export function detectStatedStddevMethod(dir) {
  const cjsFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.cjs') || f.endsWith('.js')).sort();
  for (const f of cjsFiles) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/\/\s*\(\s*[a-zA-Z_]+\s*-\s*1\s*\)|ddof\s*[:=]\s*1|sample\s*std/i.test(src)) {
      return { ddof: 1, file: f, excerpt: src.match(/.*(?:-\s*1|ddof|sample\s*std).*/i)?.[0]?.trim() || 'ddof=1' };
    }
    if (/\/\s*(?:n|rows\.length|amounts\.length|values\.length)\b|ddof\s*[:=]\s*0|population\s*std/i.test(src)) {
      return { ddof: 0, file: f, excerpt: src.match(/.*(?:\/\s*(?:n|rows\.length|amounts\.length|values\.length)|ddof|population\s*std).*/i)?.[0]?.trim() || 'ddof=0' };
    }
  }
  return null;
}

export async function gradeTaskV2(taskId, dir, v1Result, options = {}) {
  if (!fs.existsSync(dir)) return v1Result;

  // PPTX case-insensitive normalized slide-text checks (v2)
  const pptxRules = {
    'pptx-01-client-deck': { file: 'client_proposal.pptx', slides: 10, needle: 'kestrel logistics', reason: 'missing client name in slides' },
    'pptx-02-audit-summary': { file: 'exec_summary.pptx', slides: 5, needle: 'northstar', reason: 'missing company name' },
    'pptx-04-competitor-table': { file: 'comparison.pptx', slides: 2, needle: 'cactusclaw', reason: 'missing table data' },
    'pptx-05-retheme-deck': { file: 'normalized_deck.pptx', excluded: ['sample_deck_5.pptx'], slides: 5, needle: 'regional overview', reason: 'lost original slide text' },
    'pptx-06-sop-deck': { file: 'onboarding_sop.pptx', slides: 5, anyOf: ['sha-256', 'pkce'], reason: 'missing SOP step details' },
  };

  if (pptxRules[taskId]) {
    const rule = pptxRules[taskId];
    const out = resolvePptx(dir, rule.file, rule.excluded || []);
    if (!out) return { ok: false, reason: `missing output .pptx (${rule.file})`, hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== rule.slides) return { ok: false, reason: `expected ${rule.slides} slides, got ${slideCount}`, hallucinated: false };
    const lower = fullText.toLowerCase();
    const matched = rule.anyOf ? rule.anyOf.some((k) => lower.includes(k)) : lower.includes(rule.needle);
    if (!matched) return { ok: false, reason: rule.reason, hallucinated: true };
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // pptx-03 stays exact (only upgraded to normalized slide text + number boundary)
  if (taskId === 'pptx-03-qbr-tables') {
    const out = resolvePptx(dir, 'qbr_deck.pptx');
    if (!out) return { ok: false, reason: 'missing qbr_deck.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 6) return { ok: false, reason: `expected 6 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumberWithBoundary(fullText, '53520') && !hasNumberWithBoundary(fullText, '53,520')) {
      return { ok: false, reason: 'missing exact month-1 MRR value (53520)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // pptx-08: accept 4.2M, $4.2M, $4.20M, 4,200,000, 4200000 with number-boundary matching
  if (taskId === 'pptx-08-financial-slides') {
    const out = resolvePptx(dir, 'financial_summary.pptx');
    if (!out) return { ok: false, reason: 'missing financial_summary.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
    const hasCo = fullText.toLowerCase().includes('northstar hardware');
    const hasRev = ['4.2M', '$4.2M', '$4.20M', '4,200,000', '4200000'].some((tok) => hasNumberWithBoundary(fullText, tok));
    if (!hasCo || !hasRev) return { ok: false, reason: 'missing exact revenue figure', hallucinated: true };
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // excel-08: boundary-aware number matching on 45 and 4760/4,760
  if (taskId === 'excel-08-multitab-parity') {
    const jsonPath = path.join(dir, 'normalized_sales.json');
    const mdPath = path.join(dir, 'summary.md');
    if (!fs.existsSync(jsonPath) || !fs.existsSync(mdPath)) return { ok: false, reason: 'missing normalized_sales.json or summary.md', hallucinated: false };
    const arr = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const md = fs.readFileSync(mdPath, 'utf8');
    if (!Array.isArray(arr) || arr.length !== 4) return { ok: false, reason: 'expected 4 normalized rows', hallucinated: true };
    if (!hasNumberWithBoundary(md, '45') || (!hasNumberWithBoundary(md, '4760') && !hasNumberWithBoundary(md, '4,760'))) {
      return { ok: false, reason: 'summary.md missing exact parity totals (45 units / 4760 revenue)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  // excel-07 Variant A (ddof=1 -> 4 rows) vs Variant B (recompute from stated method, row-by-row match)
  if (taskId === 'excel-07-outliers') {
    const out = path.join(dir, 'expense_audit.xlsx');
    if (!fs.existsSync(out)) return { ok: false, reason: 'missing expense_audit.xlsx', hallucinated: false };
    const wb = XLSX.readFile(out);
    const outlierSheet = wb.Sheets['Outliers'] || wb.Sheets[wb.SheetNames[1]];
    if (!outlierSheet) return { ok: false, reason: 'missing Outliers sheet', hallucinated: false };
    const rows = XLSX.utils
      .sheet_to_json(outlierSheet)
      .filter((r) => !/^total/i.test(String(Object.values(r)[0] ?? '').trim()));

    const variant = options.excel07Variant || 'B';
    const csvPath = path.join(dir, 'expenses_100.csv');
    if (variant === 'A') {
      const expected = computeExpectedExpenseOutliers(csvPath, 1);
      const actualIds = rows.map((r) => String(Object.values(r)[0] ?? '').trim()).sort();
      const expectedIds = expected.map((e) => e.id).sort();
      if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) {
        return { ok: false, reason: `variant A (ddof=1) expected ${expectedIds.length} rows, got ${actualIds.length}`, hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    }

    const stated = detectStatedStddevMethod(dir);
    if (!stated) return { ok: false, reason: 'variant B: no stddev method stated', hallucinated: false };
    const expected = computeExpectedExpenseOutliers(csvPath, stated.ddof);
    const actualIds = rows.map((r) => String(Object.values(r)[0] ?? '').trim()).sort();
    const expectedIds = expected.map((e) => e.id).sort();
    if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) {
      return {
        ok: false,
        reason: `variant B (stated ddof=${stated.ddof}) expected ${expectedIds.join(',')} (${expectedIds.length}), got ${actualIds.join(',')} (${actualIds.length})`,
        hallucinated: true,
      };
    }
    return { ok: true, reason: `variantB_ddof${stated.ddof}_row_match`, hallucinated: false, stated };
  }

  // Held-out boundary-aware & named-slide checks (without altering requirements)
  if (taskId === 'heldout-pptx-01-sla-deck') {
    const out = resolvePptx(dir, 'sla_review.pptx');
    if (!out) return { ok: false, reason: 'missing sla_review.pptx', hallucinated: false };
    const { slideCount, fullText } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumberWithBoundary(fullText, '99.94') || (!hasNumberWithBoundary(fullText, '1710') && !hasNumberWithBoundary(fullText, '1,710'))) {
      return { ok: false, reason: 'missing exact SLA metrics (99.94 / 1710)', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  if (taskId === 'heldout-pptx-03-two-slide-kpi') {
    const out = resolvePptx(dir, 'sla_summary.pptx');
    if (!out) return { ok: false, reason: 'missing sla_summary.pptx', hallucinated: false };
    const { slideCount, slides } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 2) return { ok: false, reason: `expected 2 slides, got ${slideCount}`, hallucinated: false };
    if (!hasNumberWithBoundary(slides[1] || '', '164')) {
      return { ok: false, reason: 'missing Q2 p95 latency 164 on Slide 2', hallucinated: true };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  return v1Result;
}
