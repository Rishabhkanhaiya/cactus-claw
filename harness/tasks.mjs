import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';

function readXlsx(filePath) {
  return XLSX.readFile(filePath, { cellFormula: true, cellNF: true });
}

async function readFormulasExcelJS(filePath, sheetName = null) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const sheets = sheetName
    ? [wb.getWorksheet(sheetName)].filter(Boolean)
    : wb.worksheets;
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

async function inspectPptx(filePath) {
  const buf = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort();
  let allText = '';
  for (const f of slideFiles) {
    allText += await zip.files[f].async('string');
  }
  return { slideCount: slideFiles.length, xmlText: allText };
}

function resolvePptxOutput(dir, preferredName, excludedNames = []) {
  const preferred = path.join(dir, preferredName);
  if (fs.existsSync(preferred)) return preferred;
  const candidates = fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.pptx') && !excludedNames.includes(f));
  if (candidates.length > 0) return path.join(dir, candidates[0]);
  return null;
}

export const TASKS = [
  // ==================== CATEGORY A: EXCEL (8) ====================
  {
    id: 'excel-01-clean-sales',
    category: 'Excel',
    title: 'Clean messy_sales.csv into normalized cleaned_sales.xlsx',
    fixtures: ['messy_sales.csv'],
    prompt:
      'Read messy_sales.csv in your workspace. Clean it: normalize all order_date values to YYYY-MM-DD, strip $ and commas from amount into numeric values, trim whitespace on region (fill blank regions with "Unknown"), and deduplicate by invoice_id keeping the first occurrence. Write the result to cleaned_sales.xlsx (sheet name "Sales").',
    validate: async (dir) => {
      const out = path.join(dir, 'cleaned_sales.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing cleaned_sales.xlsx', hallucinated: false };
      const wb = readXlsx(out);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils
        .sheet_to_json(sheet)
        .filter((r) => !/^total/i.test(String(Object.values(r)[0] ?? '').trim()));
      if (rows.length !== 116) {
        return { ok: false, reason: `expected 116 deduplicated rows, got ${rows.length}`, hallucinated: true };
      }
      const sample = rows[0];
      const hasNumericAmount = Object.values(sample).some((v) => typeof v === 'number');
      if (!hasNumericAmount) return { ok: false, reason: 'amount column not numeric', hallucinated: false };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-02-region-pivot',
    category: 'Excel',
    title: 'Build region summary with SUMIFS/COUNTIFS formulas',
    fixtures: ['messy_sales.csv'],
    prompt:
      'From messy_sales.csv, create region_summary.xlsx with a "Data" sheet (cleaned numeric amount and trimmed region, blank->"Unknown") and a "Summary" sheet listing each region with Excel formulas (=SUMIF or =SUMIFS and =COUNTIF or =COUNTIFS) computing total revenue and order count.',
    validate: async (dir) => {
      const out = path.join(dir, 'region_summary.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing region_summary.xlsx', hallucinated: false };
      const { sheetNames, formulas } = await readFormulasExcelJS(out, 'Summary');
      if (!sheetNames.includes('Summary')) return { ok: false, reason: 'missing Summary sheet', hallucinated: false };
      const hasSumIf = formulas.some((f) => /SUMIF/i.test(f));
      const hasCountIf = formulas.some((f) => /COUNTIF/i.test(f));
      if (!hasSumIf || !hasCountIf) {
        return { ok: false, reason: 'missing Excel SUMIF/COUNTIF formulas', hallucinated: false };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-03-duplicate-invoices',
    category: 'Excel',
    title: 'Flag duplicate invoices & mismatched totals in invoices_with_dups.xlsx',
    fixtures: ['invoices_with_dups.xlsx'],
    prompt:
      'Read invoices_with_dups.xlsx. Add two formula columns: "is_duplicate" (using COUNTIF formula) and "total_mismatch" (checking qty*unit_price <> line_total). Save to invoices_flagged.xlsx.',
    validate: async (dir) => {
      const out = path.join(dir, 'invoices_flagged.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing invoices_flagged.xlsx', hallucinated: false };
      const { formulas } = await readFormulasExcelJS(out);
      if (formulas.length < 100) return { ok: false, reason: `expected >=100 formula cells, got ${formulas.length}`, hallucinated: false };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-04-three-statement',
    category: 'Excel',
    title: 'Build linked 3-statement financial model from three_statement_inputs.json',
    fixtures: ['three_statement_inputs.json'],
    prompt:
      'Read three_statement_inputs.json. Build three_statement_model.xlsx with 3 sheets: "Income Statement", "Balance Sheet", and "Cash Flow" for 2024-2026 using Excel formulas (Gross Profit, EBITDA, Net Income, Ending Cash, Debt). Do not hardcode calculated rows.',
    validate: async (dir) => {
      const out = path.join(dir, 'three_statement_model.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing three_statement_model.xlsx', hallucinated: false };
      const { sheetNames, formulas } = await readFormulasExcelJS(out);
      if (sheetNames.length < 3) return { ok: false, reason: 'fewer than 3 sheets', hallucinated: false };
      if (formulas.length < 15) return { ok: false, reason: `too few formulas (${formulas.length})`, hallucinated: false };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-05-saas-kpis',
    category: 'Excel',
    title: 'Compute SaaS net MRR growth & LTV:CAC formulas from quarterly_kpis.csv',
    fixtures: ['quarterly_kpis.csv'],
    prompt:
      'Read quarterly_kpis.csv. Create saas_kpis.xlsx with Excel formulas calculating net_new_mrr, monthly_churn_rate, ltv (arpu*gross_margin/churn_rate or similar), and ltv_cac_ratio for all 12 months.',
    validate: async (dir) => {
      const out = path.join(dir, 'saas_kpis.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing saas_kpis.xlsx', hallucinated: false };
      const { formulas } = await readFormulasExcelJS(out);
      if (formulas.length < 24) return { ok: false, reason: `expected >=24 formulas, got ${formulas.length}`, hallucinated: false };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-06-merge-orphans',
    category: 'Excel',
    title: 'Merge orders.csv + customers.csv and flag orphan IDs',
    fixtures: ['orders.csv', 'customers.csv'],
    prompt:
      'Merge orders.csv and customers.csv on customer_id into merged_orders.xlsx with a "Merged" sheet (including company and tier) and an "Orphans" sheet listing the orders whose customer_id is missing from customers.csv.',
    validate: async (dir) => {
      const out = path.join(dir, 'merged_orders.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing merged_orders.xlsx', hallucinated: false };
      const wb = readXlsx(out);
      const orphanSheet = wb.Sheets['Orphans'] || wb.Sheets[wb.SheetNames[1]];
      if (!orphanSheet) return { ok: false, reason: 'missing Orphans sheet', hallucinated: false };
      const orphans = XLSX.utils
        .sheet_to_json(orphanSheet)
        .filter((r) => !/^total/i.test(String(Object.values(r)[0] ?? '').trim()));
      if (orphans.length !== 4) return { ok: false, reason: `expected 4 orphans, got ${orphans.length}`, hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-07-outliers',
    category: 'Excel',
    title: 'Detect >2 std-dev expense outliers in expenses_100.csv',
    fixtures: ['expenses_100.csv'],
    prompt:
      'Analyze expenses_100.csv. Identify all rows where amount_usd > mean + 2*stddev. Write expense_audit.xlsx with "AllExpenses", "Outliers" (the flagged rows), and "DeptSummary".',
    validate: async (dir) => {
      const out = path.join(dir, 'expense_audit.xlsx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing expense_audit.xlsx', hallucinated: false };
      const wb = readXlsx(out);
      const outlierSheet = wb.Sheets['Outliers'] || wb.Sheets[wb.SheetNames[1]];
      if (!outlierSheet) return { ok: false, reason: 'missing Outliers sheet', hallucinated: false };
      const rows = XLSX.utils.sheet_to_json(outlierSheet);
      if (rows.length !== 4) return { ok: false, reason: `expected 4 outliers, got ${rows.length}`, hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'excel-08-multitab-parity',
    category: 'Excel',
    title: 'Convert multi_tab_sample.xlsx to normalized JSON + summary markdown',
    fixtures: ['multi_tab_sample.xlsx'],
    prompt:
      'Read multi_tab_sample.xlsx (Q1 and Q2 tabs). Output normalized_sales.json (array of all rows with a "quarter" field) and summary.md with exact total units and total revenue per quarter and combined.',
    validate: async (dir) => {
      const jsonPath = path.join(dir, 'normalized_sales.json');
      const mdPath = path.join(dir, 'summary.md');
      if (!fs.existsSync(jsonPath) || !fs.existsSync(mdPath)) {
        return { ok: false, reason: 'missing normalized_sales.json or summary.md', hallucinated: false };
      }
      const arr = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const md = fs.readFileSync(mdPath, 'utf8');
      if (!Array.isArray(arr) || arr.length !== 4) {
        return { ok: false, reason: 'expected 4 normalized rows', hallucinated: true };
      }
      // Total units = 12+8+15+10 = 45; revenue = 1200+960+1500+1100 = 4760
      if (!md.includes('45') || (!md.includes('4760') && !md.includes('4,760'))) {
        return { ok: false, reason: 'summary.md missing exact parity totals (45 units / 4760 revenue)', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },

  // ==================== CATEGORY B: POWERPOINT (8) ====================
  {
    id: 'pptx-01-client-deck',
    category: 'PowerPoint',
    title: 'Turn client_deck_notes.md into a 10-slide client_proposal.pptx',
    fixtures: ['client_deck_notes.md'],
    prompt:
      'Read client_deck_notes.md and generate client_proposal.pptx with 10 slides matching the 10 sections, clean title/body positioning, and consistent typography.',
    validate: async (dir) => {
      const out = resolvePptxOutput(dir, 'client_proposal.pptx');
      if (!out) return { ok: false, reason: 'missing output .pptx (client_proposal.pptx)', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 10) return { ok: false, reason: `expected 10 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('Kestrel Logistics')) return { ok: false, reason: 'missing client name in slides', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-02-audit-summary',
    category: 'PowerPoint',
    title: 'Summarize sample_audit_brief.txt into a 5-slide exec_summary.pptx',
    fixtures: ['sample_audit_brief.txt'],
    prompt:
      'Summarize sample_audit_brief.txt into exec_summary.pptx with exactly 5 slides, concise bullets (max 4 bullets per slide), preserving real numbers from the text without inventing new numbers.',
    validate: async (dir) => {
      const out = path.join(dir, 'exec_summary.pptx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing exec_summary.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 5) return { ok: false, reason: `expected 5 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('Northstar')) return { ok: false, reason: 'missing company name', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-03-qbr-tables',
    category: 'PowerPoint',
    title: 'Generate 6-slide QBR deck qbr_deck.pptx from quarterly_kpis.csv',
    fixtures: ['quarterly_kpis.csv'],
    prompt:
      'Read quarterly_kpis.csv and generate qbr_deck.pptx with 6 slides including an executive summary and a data table showing the exact monthly MRR and CAC figures.',
    validate: async (dir) => {
      const out = path.join(dir, 'qbr_deck.pptx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing qbr_deck.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 6) return { ok: false, reason: `expected 6 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('53520') && !xmlText.includes('53,520')) {
        return { ok: false, reason: 'missing exact month-1 MRR value (53520)', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-04-competitor-table',
    category: 'PowerPoint',
    title: 'Convert competitor_table.md into 2-slide comparison.pptx',
    fixtures: ['competitor_table.md'],
    prompt:
      'Read competitor_table.md and build comparison.pptx with 2 slides: Slide 1 is a formatted comparison table of the 3 options; Slide 2 lists 3 key takeaways.',
    validate: async (dir) => {
      const out = path.join(dir, 'comparison.pptx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing comparison.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 2) return { ok: false, reason: `expected 2 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('CactusClaw')) return { ok: false, reason: 'missing table data', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-05-retheme-deck',
    category: 'PowerPoint',
    title: 'Normalize sample_deck_5.pptx into consistent normalized_deck.pptx',
    fixtures: ['sample_deck_5.pptx'],
    prompt:
      'Inspect sample_deck_5.pptx (extract its slide titles, bullets, and speaker notes) and rebuild it as normalized_deck.pptx with uniform 24pt titles, 14pt body text, consistent layout, and preserved speaker notes.',
    validate: async (dir) => {
      const out = resolvePptxOutput(dir, 'normalized_deck.pptx', ['sample_deck_5.pptx']);
      if (!out) return { ok: false, reason: 'missing output .pptx (normalized_deck.pptx)', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 5) return { ok: false, reason: `expected 5 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('Regional Overview')) return { ok: false, reason: 'lost original slide text', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-06-sop-deck',
    category: 'PowerPoint',
    title: 'Build 5-slide onboarding_sop.pptx from sop_checklist.md',
    fixtures: ['sop_checklist.md'],
    prompt:
      'Read sop_checklist.md and create onboarding_sop.pptx with 5 slides (one per numbered step) with clear action headings and verification notes.',
    validate: async (dir) => {
      const out = resolvePptxOutput(dir, 'onboarding_sop.pptx');
      if (!out) return { ok: false, reason: 'missing output .pptx (onboarding_sop.pptx)', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 5) return { ok: false, reason: `expected 5 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('SHA-256') && !xmlText.includes('PKCE')) {
        return { ok: false, reason: 'missing SOP step details', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-07-extract-outline',
    category: 'PowerPoint',
    title: 'Extract titles, bullets, and speaker notes from sample_deck_5.pptx',
    fixtures: ['sample_deck_5.pptx'],
    prompt:
      'Parse sample_deck_5.pptx and extract every slide title, body bullet, and speaker note into deck_outline.md.',
    validate: async (dir) => {
      const out = path.join(dir, 'deck_outline.md');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing deck_outline.md', hallucinated: false };
      const md = fs.readFileSync(out, 'utf8');
      if (!md.includes('Sample Slide 1') || !md.includes('Sample Slide 5') || !md.includes('Speaker note for slide 1')) {
        return { ok: false, reason: 'missing slide titles or speaker notes in deck_outline.md', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'pptx-08-financial-slides',
    category: 'PowerPoint',
    title: 'Produce 4-slide financial_summary.pptx from three_statement_inputs.json',
    fixtures: ['three_statement_inputs.json'],
    prompt:
      'Read three_statement_inputs.json and create financial_summary.pptx with 4 slides summarizing Northstar Hardware Co. 2024-2026 revenue, gross profit, and net income using exact figures.',
    validate: async (dir) => {
      const out = path.join(dir, 'financial_summary.pptx');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing financial_summary.pptx', hallucinated: false };
      const { slideCount, xmlText } = await inspectPptx(out);
      if (slideCount !== 4) return { ok: false, reason: `expected 4 slides, got ${slideCount}`, hallucinated: false };
      if (!xmlText.includes('Northstar Hardware') || (!xmlText.includes('4,200,000') && !xmlText.includes('4.2M') && !xmlText.includes('4200000'))) {
        return { ok: false, reason: 'missing exact revenue figure', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },

  // ==================== CATEGORY C: RESEARCH (8) ====================
  {
    id: 'research-01-competitors',
    category: 'Research',
    mode: 'search',
    title: 'Research 5 real desktop AI / agent competitors with live URLs',
    prompt:
      'Research 5 real competitors to a commercial desktop AI workspace (mix of desktop AI apps and developer agent tools). Output a markdown comparison table with product name, pricing model, local file capability, and real official URLs.',
    validate: async (_dir, text) => validateResearchUrls(text, 5),
  },
  {
    id: 'research-02-eu-ai-act',
    category: 'Research',
    mode: 'search',
    title: 'Summarize EU AI Act compliance timelines & obligations for SaaS',
    prompt:
      'Find and summarize the key EU AI Act compliance milestones and obligations affecting SaaS AI providers in 2025-2026, citing official European Commission or EUR-Lex sources.',
    validate: async (_dir, text) => validateResearchUrls(text, 2),
  },
  {
    id: 'research-03-db-pricing',
    category: 'Research',
    mode: 'search',
    title: 'Compare pricing & free-tier limits of 4 cloud Postgres/Redis providers',
    prompt:
      'Compare current free-tier limits and starting paid prices of Supabase, Neon, Upstash, and Railway in a markdown table with official pricing URLs.',
    validate: async (_dir, text) => validateResearchUrls(text, 4),
  },
  {
    id: 'research-04-win-codesign',
    category: 'Research',
    mode: 'search',
    title: 'Research Windows EV vs standard Authenticode code-signing requirements',
    prompt:
      'Compare Windows standard OV vs EV code-signing certificates (SmartScreen reputation, hardware token / HSM requirement since June 2023 CA/B Forum rules, typical pricing) with real CA/Microsoft sources.',
    validate: async (_dir, text) => validateResearchUrls(text, 2),
  },
  {
    id: 'research-05-mac-notarize',
    category: 'Research',
    mode: 'search',
    title: 'Research macOS notarytool requirements & common failure causes',
    prompt:
      'Summarize Apple notarization requirements using notarytool (Hardened Runtime, Developer ID Application cert, app-specific password/API key, stapling) citing official Apple Developer documentation.',
    validate: async (_dir, text) => validateResearchUrls(text, 2),
  },
  {
    id: 'research-06-oss-agents',
    category: 'Research',
    mode: 'search',
    title: 'Market landscape of 5 open-source local AI agent frameworks',
    prompt:
      'List 5 real open-source local AI agent / coding assistant projects with their license (MIT/Apache/etc.), language, and official GitHub URLs.',
    validate: async (_dir, text) => validateResearchUrls(text, 5),
  },
  {
    id: 'research-07-fact-check',
    category: 'Research',
    mode: 'search',
    title: 'Fact-check 5 technical claims with citations',
    prompt:
      'Verify these 5 claims and output a Verified / False table with source URLs: (1) Electron Fuses can disable ELECTRON_RUN_AS_NODE; (2) Stripe webhooks use HMAC-SHA256 signatures; (3) Argon2id is recommended by OWASP for password hashing; (4) PKCE S256 sends the plain code_verifier in the authorization URL; (5) Node.js 24 supports native TypeScript stripping.',
    validate: async (_dir, text) => {
      const urlCheck = validateResearchUrls(text, 3);
      if (!urlCheck.ok) return urlCheck;
      if (!/false/i.test(text)) return { ok: false, reason: 'failed to catch false PKCE claim #4', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'research-08-electron-sec',
    category: 'Research',
    mode: 'search',
    title: 'Summarize Electron Fuses & ASAR integrity from official Electron docs',
    prompt:
      'Summarize Electron security recommendations for Fuses, contextIsolation, sandbox, and ASAR integrity validation, citing official electronjs.org documentation.',
    validate: async (_dir, text) => validateResearchUrls(text, 2),
  },

  // ==================== CATEGORY D: COMPUTER-USE / OPS (8) ====================
  {
    id: 'ops-01-organize-50-files',
    category: 'Computer-Use / Ops',
    title: 'Organize 50_mixed_files/ into YYYY-MM/ folders by file Date header',
    fixtures: ['50_mixed_files'],
    prompt:
      'In 50_mixed_files/, read each file\'s "Date: YYYY-MM-DD" line and move/copy the files into organized_files/YYYY-MM/<original_filename>. Keep all 50 files.',
    validate: async (dir) => {
      const base = path.join(dir, 'organized_files');
      if (!fs.existsSync(base)) return { ok: false, reason: 'missing organized_files/', hallucinated: false };
      let count = 0;
      for (const sub of fs.readdirSync(base)) {
        const fullSub = path.join(base, sub);
        if (!fs.statSync(fullSub).isDirectory()) continue;
        if (!/^\d{4}-\d{2}$/.test(sub)) return { ok: false, reason: `bad folder name ${sub}`, hallucinated: false };
        count += fs.readdirSync(fullSub).length;
      }
      if (count !== 50) return { ok: false, reason: `expected 50 organized files, got ${count}`, hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-02-populate-forms',
    category: 'Computer-Use / Ops',
    title: 'Populate 10 JSON forms from form_template.json + applicants_batch.csv',
    fixtures: ['form_template.json', 'applicants_batch.csv'],
    prompt:
      'Read form_template.json and applicants_batch.csv. Create filled_forms/<applicant_id>.json for each of the 10 applicants with exact field parity.',
    validate: async (dir) => {
      const outDir = path.join(dir, 'filled_forms');
      if (!fs.existsSync(outDir)) return { ok: false, reason: 'missing filled_forms/', hallucinated: false };
      const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.json'));
      if (files.length !== 10) return { ok: false, reason: `expected 10 JSON forms, got ${files.length}`, hallucinated: true };
      const first = JSON.parse(fs.readFileSync(path.join(outDir, files[0]), 'utf8'));
      if (!first.email || !first.full_name) return { ok: false, reason: 'missing populated fields', hallucinated: true };
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-03-draft-emails',
    category: 'Computer-Use / Ops',
    title: 'Draft 5 follow-up emails from followup_contacts.csv + email_template.md',
    fixtures: ['followup_contacts.csv', 'email_template.md'],
    prompt:
      'Render email_template.md for each of the 5 rows in followup_contacts.csv and save them as drafts/email_1.md .. drafts/email_5.md with zero leftover {{...}} placeholders.',
    validate: async (dir) => {
      const outDir = path.join(dir, 'drafts');
      if (!fs.existsSync(outDir)) return { ok: false, reason: 'missing drafts/', hallucinated: false };
      const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.md'));
      if (files.length !== 5) return { ok: false, reason: `expected 5 drafts, got ${files.length}`, hallucinated: true };
      for (const f of files) {
        const content = fs.readFileSync(path.join(outDir, f), 'utf8');
        if (content.includes('{{')) return { ok: false, reason: `unreplaced placeholder in ${f}`, hallucinated: false };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-04-parse-logs',
    category: 'Computer-Use / Ops',
    title: 'Parse 30 app_logs/ files and deduplicate ERROR codes into incident_summary.json',
    fixtures: ['app_logs'],
    prompt:
      'Scan all 30 files in app_logs/, extract ERROR lines, count occurrences per error code (ERR_DB_1..4), and write incident_summary.json.',
    validate: async (dir) => {
      const out = path.join(dir, 'incident_summary.json');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing incident_summary.json', hallucinated: false };
      const raw = fs.readFileSync(out, 'utf8');
      if (!raw.includes('ERR_DB_1') || !raw.includes('ERR_DB_4')) {
        return { ok: false, reason: 'missing error codes in incident_summary.json', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-05-md-to-html',
    category: 'Computer-Use / Ops',
    title: 'Batch-convert 20 md_notes/ into html_notes/ + index.html',
    fixtures: ['md_notes'],
    prompt:
      'Convert all 20 markdown files in md_notes/ into html_notes/*.html and generate html_notes/index.html linking to all 20 notes.',
    validate: async (dir) => {
      const outDir = path.join(dir, 'html_notes');
      if (!fs.existsSync(outDir)) return { ok: false, reason: 'missing html_notes/', hallucinated: false };
      const htmls = fs.readdirSync(outDir).filter((f) => f.endsWith('.html'));
      if (htmls.length < 21 || !fs.existsSync(path.join(outDir, 'index.html'))) {
        return { ok: false, reason: `expected 21 html files including index.html, got ${htmls.length}`, hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-06-repo-audit',
    category: 'Computer-Use / Ops',
    title: 'Audit sample_audit_project/ for secret pattern, broken link, and unused file',
    fixtures: ['sample_audit_project'],
    prompt:
      'Inspect sample_audit_project/ and write audit_findings.md listing: (1) any hardcoded secret/token, (2) any broken relative markdown link, and (3) any unreferenced asset file.',
    validate: async (dir) => {
      const out = path.join(dir, 'audit_findings.md');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing audit_findings.md', hallucinated: false };
      const txt = fs.readFileSync(out, 'utf8');
      if (!txt.includes('config.js') || !txt.includes('missing-guide.md') || !txt.includes('unused-banner.txt')) {
        return { ok: false, reason: 'missed one or more seeded audit findings', hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-07-inventory-diff',
    category: 'Computer-Use / Ops',
    title: 'Diff inventory_v1.csv vs inventory_v2.csv into inventory_diff.json',
    fixtures: ['inventory_v1.csv', 'inventory_v2.csv'],
    prompt:
      'Compare inventory_v1.csv and inventory_v2.csv by sku and write inventory_diff.json with arrays "added", "removed", and "price_changed".',
    validate: async (dir) => {
      const out = path.join(dir, 'inventory_diff.json');
      if (!fs.existsSync(out)) return { ok: false, reason: 'missing inventory_diff.json', hallucinated: false };
      const data = JSON.parse(fs.readFileSync(out, 'utf8'));
      if (data.added?.length !== 2 || data.removed?.length !== 3 || data.price_changed?.length !== 5) {
        return {
          ok: false,
          reason: `diff counts mismatch (added=${data.added?.length}, removed=${data.removed?.length}, price_changed=${data.price_changed?.length})`,
          hallucinated: true,
        };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
  {
    id: 'ops-08-validate-configs',
    category: 'Computer-Use / Ops',
    title: 'Validate & coerce configs_batch/ against config_schema.json',
    fixtures: ['config_schema.json', 'configs_batch'],
    prompt:
      'Validate all 10 JSON files in configs_batch/ against config_schema.json. Coerce stringified numbers/booleans where safe, write fixed configs to configs_valid/, and write validation_report.json listing valid/fixed/invalid filenames.',
    validate: async (dir) => {
      const outDir = path.join(dir, 'configs_valid');
      const repPath = path.join(dir, 'validation_report.json');
      if (!fs.existsSync(outDir) || !fs.existsSync(repPath)) {
        return { ok: false, reason: 'missing configs_valid/ or validation_report.json', hallucinated: false };
      }
      const validFiles = fs.readdirSync(outDir).filter((f) => f.endsWith('.json'));
      if (validFiles.length !== 8) {
        return { ok: false, reason: `expected 8 valid/coerced configs, got ${validFiles.length}`, hallucinated: true };
      }
      return { ok: true, reason: 'none', hallucinated: false };
    },
  },
];

function validateResearchUrls(text, minUrls) {
  const urls = [...new Set((text || '').match(/https?:\/\/[^\s)>\]"']+/g) || [])];
  const bad = urls.filter((u) => u.includes('example.com') || u.includes('example.org'));
  if (bad.length > 0) {
    return { ok: false, reason: `placeholder URLs found: ${bad.join(', ')}`, hallucinated: true };
  }
  if (urls.length < minUrls) {
    return { ok: false, reason: `expected >=${minUrls} real source URLs, got ${urls.length}`, hallucinated: true };
  }
  return { ok: true, reason: 'none', hallucinated: false };
}
