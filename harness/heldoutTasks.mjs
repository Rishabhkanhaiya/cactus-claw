import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';

import { extractNormalizedPptxSlides } from './gradersV2.mjs';

async function inspectPptx(filePath) {
  const { slideCount, slides, fullText } = await extractNormalizedPptxSlides(filePath);
  const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  const slideFiles = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort();
  let xmlText = '';
  for (const sf of slideFiles) xmlText += await zip.files[sf].async('string');
  return { slideCount, slides, fullText, xmlText };
}

async function readFormulasExcelJS(filePath, sheetName = null) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const sheets = sheetName ? [wb.getWorksheet(sheetName)].filter(Boolean) : wb.worksheets;
  const formulas = [];
  for (const ws of sheets) {
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        if (cell.formula) formulas.push(String(cell.formula));
      });
    });
  }
  return { sheetNames: wb.worksheets.map((w) => w.name), formulas };
}

function resolvePptx(dir, preferred, excluded = []) {
  const p = path.join(dir, preferred);
  if (fs.existsSync(p)) return p;
  const alt = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.pptx') && !excluded.includes(f));
  return alt ? path.join(dir, alt) : null;
}

export const HELDOUT_TASKS = [
  // ==================== HELD-OUT EXCEL (3) ====================
  {
    id: 'heldout-excel-01-fleet-outliers',
    split: 'heldout',
    category: 'Excel',
    title: 'Flag >2 sample-stddev fuel outliers in fleet_telemetry.csv',
    fixtures: ['fleet_telemetry.csv'],
    prompt:
      'Read fleet_telemetry.csv. Identify vehicles with fuel_usd > mean + 2*sample_stddev (ddof=1). Write fleet_audit.xlsx with "AllVehicles" and "Outliers" (only the flagged vehicles, no summary/total row).',
    validate: async (dir) => {
      const out = path.join(dir, 'fleet_audit.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing fleet_audit.xlsx', hallucinated: false };
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(out);
      const ws = wb.getWorksheet('Outliers') || wb.worksheets[1];
      if (!ws) return { ok: false, reason: 'missing Outliers sheet', hallucinated: false };
      const dataRows = Math.max(0, ws.actualRowCount - 1);
      if (dataRows !== 3) return { ok: false, reason: `expected 3 outliers, got ${dataRows}`, hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-excel-02-hub-formulas',
    split: 'heldout',
    category: 'Excel',
    title: 'Build hub inventory summary with SUMIF/COUNTIF formulas',
    fixtures: ['warehouse_stock.csv'],
    prompt:
      'From warehouse_stock.csv, build hub_summary.xlsx with a "Stock" sheet and a "HubSummary" sheet using live Excel formulas (=SUMIF and =COUNTIF) per hub.',
    validate: async (dir) => {
      const out = path.join(dir, 'hub_summary.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing hub_summary.xlsx', hallucinated: false };
      const { sheetNames, formulas } = await readFormulasExcelJS(out, 'HubSummary');
      if (!sheetNames.includes('HubSummary')) return { ok: false, reason: 'missing HubSummary sheet', hallucinated: false };
      if (!formulas.some((f) => /SUMIF/i.test(f)) || !formulas.some((f) => /COUNTIF/i.test(f))) {
        return { ok: false, reason: 'missing SUMIF/COUNTIF formulas', hallucinated: false };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-excel-03-dedup-skus',
    split: 'heldout',
    category: 'Excel',
    title: 'Deduplicate warehouse_stock.csv by sku keeping first occurrence',
    fixtures: ['warehouse_stock.csv'],
    prompt:
      'Read warehouse_stock.csv and write clean_stock.xlsx with deduplicated rows (keep first occurrence of each sku, no extra Total row).',
    validate: async (dir) => {
      const out = path.join(dir, 'clean_stock.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing clean_stock.xlsx', hallucinated: false };
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(out);
      const ws = wb.worksheets[0];
      const rows = Math.max(0, ws.actualRowCount - 1);
      if (rows !== 28) return { ok: false, reason: `expected 28 deduplicated rows, got ${rows}`, hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },

  // ==================== HELD-OUT POWERPOINT (3) ====================
  {
    id: 'heldout-pptx-01-sla-deck',
    split: 'heldout',
    category: 'PowerPoint',
    title: 'Build 4-slide SLA review deck preserving exact uptime and ticket counts',
    fixtures: ['quarterly_sla.csv'],
    prompt:
      'Read quarterly_sla.csv and create sla_review.pptx with exactly 4 slides including exact Q1 uptime (99.94) and Q3 tickets_resolved (1710).',
    validate: async (dir) => {
      const out = resolvePptx(dir, 'sla_review.pptx');
      if (!out) return { ok: false, reason: 'missing sla_review.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('99.94') || (!xmlText.includes('1710') && !xmlText.includes('1,710'))) {
        return { ok: false, reason: 'missing exact SLA metrics (99.94 / 1710)', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-pptx-02-vendor-audit',
    split: 'heldout',
    category: 'PowerPoint',
    title: 'Summarize vendor_audit_brief.md into exactly 3 slides',
    fixtures: ['vendor_audit_brief.md'],
    prompt:
      'Summarize vendor_audit_brief.md into meridian_audit.pptx with exactly 3 slides preserving 96.4% on-time delivery and 48 trucks.',
    validate: async (dir) => {
      const out = resolvePptx(dir, 'meridian_audit.pptx');
      if (!out) return { ok: false, reason: 'missing meridian_audit.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 3) return { ok: false, reason: `expected 3 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('96.4') || !xmlText.includes('48')) {
        return { ok: false, reason: 'missing exact audit metrics', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-pptx-03-two-slide-kpi',
    split: 'heldout',
    category: 'PowerPoint',
    title: 'Create 2-slide SLA comparison table from quarterly_sla.csv',
    fixtures: ['quarterly_sla.csv'],
    prompt:
      'Read quarterly_sla.csv and generate sla_summary.pptx with exactly 2 slides: Slide 1 table of all 3 quarters, Slide 2 takeaways with exact Q2 p95 latency (164).',
    validate: async (dir) => {
      const out = resolvePptx(dir, 'sla_summary.pptx');
      if (!out) return { ok: false, reason: 'missing sla_summary.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 2) return { ok: false, reason: `expected 2 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('164')) return { ok: false, reason: 'missing Q2 p95 latency 164', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-pptx-04-retheme-playbook',
    split: 'heldout',
    category: 'PowerPoint',
    title: 'Normalize 4-slide legacy_ops_brief_4.pptx into standardized_ops.pptx',
    fixtures: ['legacy_ops_brief_4.pptx'],
    prompt:
      'Inspect legacy_ops_brief_4.pptx (extract every slide title, bullet, and speaker note) and rebuild it as standardized_ops.pptx with uniform 24pt headings, 14pt bullets, a consistent clean theme, and preserved speaker notes across all 4 slides.',
    validate: async (dir) => {
      const out = resolvePptx(dir, 'standardized_ops.pptx', ['legacy_ops_brief_4.pptx']);
      if (!out) return { ok: false, reason: 'missing output .pptx (standardized_ops.pptx)', hallucinated: false };
      const { slideCount, fullText } = await inspectPptx(out);
      if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
      if (!/dispatch command overview/i.test(fullText) || !/loading bay utilization/i.test(fullText)) {
        return { ok: false, reason: 'lost original slide text', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-pptx-05-incident-runbook',
    split: 'heldout',
    category: 'PowerPoint',
    title: 'Build 6-slide recovery_playbook.pptx from incident_runbook.md',
    fixtures: ['incident_runbook.md'],
    prompt:
      'Read incident_runbook.md and generate recovery_playbook.pptx with exactly 6 slides (one slide per numbered step; do not add a separate cover slide) with clear action titles, concise steps, and verification notes.',
    validate: async (dir) => {
      const out = resolvePptx(dir, 'recovery_playbook.pptx');
      if (!out) return { ok: false, reason: 'missing output .pptx (recovery_playbook.pptx)', hallucinated: false };
      const { slideCount, fullText } = await inspectPptx(out);
      if (slideCount !== 6) return { ok: false, reason: `expected 6 slides, got ${slideCount}`, hallucinated: false };
      if (!/blake3/i.test(fullText) && !/dead-letter/i.test(fullText)) {
        return { ok: false, reason: 'missing runbook step details', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },

  // ==================== HELD-OUT RESEARCH (3) ====================
  {
    id: 'heldout-research-01-node-lts',
    split: 'heldout',
    category: 'Research',
    title: 'Identify current Node.js Active LTS major version with official citation',
    mode: 'search',
    prompt:
      'Search the web for the current Node.js Active LTS release version and cite the official nodejs.org URL in your answer.',
    validate: async (_dir, text) => {
      if (!/nodejs\.org/i.test(text)) return { ok: false, reason: 'missing nodejs.org source', hallucinated: true };
      if (!/\bv?(20|22|24)\b/.test(text)) return { ok: false, reason: 'missing Node LTS version', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-research-02-vite-major',
    split: 'heldout',
    category: 'Research',
    title: 'Find latest Vite major release and official docs URL',
    mode: 'search',
    prompt:
      'Find the latest stable major release of Vite and include a link to vite.dev or github.com/vitejs/vite.',
    validate: async (_dir, text) => {
      if (!/(vite\.dev|github\.com\/vitejs\/vite)/i.test(text)) {
        return { ok: false, reason: 'missing official Vite URL', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-research-03-vitest-docs',
    split: 'heldout',
    category: 'Research',
    title: 'Verify Vitest workspace/projects configuration reference',
    mode: 'search',
    prompt:
      'Look up how Vitest configures multiple test projects and cite vitest.dev in your response.',
    validate: async (_dir, text) => {
      if (!/vitest\.dev/i.test(text)) return { ok: false, reason: 'missing vitest.dev source', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },

  // ==================== HELD-OUT OPS (3) ====================
  {
    id: 'heldout-ops-01-log-summary',
    split: 'heldout',
    category: 'Computer-Use / Ops',
    title: 'Count ERROR and WARN lines across telemetry_logs/',
    fixtures: ['telemetry_logs'],
    prompt:
      'Scan telemetry_logs/*.log and write log_counts.json with exact integer fields errorCount and warnCount.',
    validate: async (dir) => {
      const out = path.join(dir, 'log_counts.json');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing log_counts.json', hallucinated: false };
      const parsed = JSON.parse(fs.readFileSync(out, 'utf8'));
      if (parsed.errorCount !== 4 || parsed.warnCount !== 5) {
        return { ok: false, reason: `expected errorCount=4,warnCount=5 got ${JSON.stringify(parsed)}`, hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-ops-02-config-validate',
    split: 'heldout',
    category: 'Computer-Use / Ops',
    title: 'Validate env_configs/*.json for numeric port and timeoutMs',
    fixtures: ['env_configs'],
    prompt:
      'Validate every JSON file in env_configs/ (must have string service, integer port, integer timeoutMs). Write config_report.json with invalidFiles (array of filenames).',
    validate: async (dir) => {
      const out = path.join(dir, 'config_report.json');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing config_report.json', hallucinated: false };
      const parsed = JSON.parse(fs.readFileSync(out, 'utf8'));
      const inv = (parsed.invalidFiles || []).map((f) => path.basename(String(f))).sort();
      if (JSON.stringify(inv) !== JSON.stringify(['svc_2.json', 'svc_5.json'])) {
        return { ok: false, reason: `expected [svc_2.json, svc_5.json], got ${JSON.stringify(inv)}`, hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'heldout-ops-03-notes-index',
    split: 'heldout',
    category: 'Computer-Use / Ops',
    title: 'Build JSON index of all 8 shipment_notes/*.md files',
    fixtures: ['shipment_notes'],
    prompt:
      'Read all markdown files in shipment_notes/ and write dispatch_index.json containing an array of 8 objects with file and carrier fields.',
    validate: async (dir) => {
      const out = path.join(dir, 'dispatch_index.json');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing dispatch_index.json', hallucinated: false };
      const arr = JSON.parse(fs.readFileSync(out, 'utf8'));
      if (!Array.isArray(arr) || arr.length !== 8) {
        return { ok: false, reason: `expected 8 items, got ${Array.isArray(arr) ? arr.length : typeof arr}`, hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
];
