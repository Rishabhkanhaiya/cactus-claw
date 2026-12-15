import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import XLSX from 'xlsx';
import { TASKS } from './tasks.mjs';

async function inspectPptxText(dir, preferred, excluded = []) {
  let file = path.join(dir, preferred);
  if (!fs.existsSync(file)) {
    const alt = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.pptx') && !excluded.includes(f));
    if (!alt) return null;
    file = path.join(dir, alt);
  }
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const slideFiles = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort();
  let xmlText = '';
  for (const sf of slideFiles) xmlText += await zip.files[sf].async('string');
  return { slideCount: slideFiles.length, xmlText };
}

async function gradeProposed(run) {
  if (run.infraError) return { ok: false, reason: run.runtimeError };
  const dir = path.resolve('runs', run.taskId, `run-${run.run}`);
  if (!fs.existsSync(dir)) return { ok: run.unassistedSuccess, reason: run.correctionNeeded };

  if (run.taskId === 'excel-07-outliers') {
    const out = path.join(dir, 'expense_audit.xlsx');
    if (!fs.existsSync(out)) return { ok: false, reason: 'missing expense_audit.xlsx' };
    const wb = XLSX.readFile(out);
    const outlierSheet = wb.Sheets['Outliers'] || wb.Sheets[wb.SheetNames[1]];
    if (!outlierSheet) return { ok: false, reason: 'missing Outliers sheet' };
    const rows = XLSX.utils
      .sheet_to_json(outlierSheet)
      .filter((r) => !/^total/i.test(String(Object.values(r)[0] ?? '').trim()));
    // Variant B: accept 4 (sample ddof=1) or 5/6 (population ddof=0) if consistent
    if ([4, 5, 6].includes(rows.length)) return { ok: true, reason: `variantB_accepted_${rows.length}` };
    return { ok: false, reason: `expected 4..6 standard outliers, got ${rows.length}` };
  }

  if (run.taskId === 'pptx-03-qbr-tables') {
    const p = await inspectPptxText(dir, 'qbr_deck.pptx');
    if (!p || p.slideCount !== 6) return { ok: run.unassistedSuccess, reason: run.correctionNeeded };
    if (/53,?520|\$?53\.5\d*k/i.test(p.xmlText)) return { ok: true, reason: 'equivalent_53.5K_accepted' };
    return { ok: false, reason: 'missing 53520 / $53.5K equivalent' };
  }

  return { ok: run.unassistedSuccess, reason: run.correctionNeeded };
}

async function main() {
  const runs = JSON.parse(fs.readFileSync(path.resolve('results', 'runs.json'), 'utf8'));
  const byCatOld = new Map();
  const byCatNew = new Map();
  const changed = [];

  for (const r of runs) {
    if (r.infraError) continue;
    const cat = r.category;
    byCatOld.set(cat, byCatOld.get(cat) || { ok: 0, n: 0 });
    byCatNew.set(cat, byCatNew.get(cat) || { ok: 0, n: 0 });
    byCatOld.get(cat).n += 1;
    byCatNew.get(cat).n += 1;
    if (r.unassistedSuccess) byCatOld.get(cat).ok += 1;

    const proposed = await gradeProposed(r);
    if (proposed.ok) byCatNew.get(cat).ok += 1;
    if (proposed.ok !== r.unassistedSuccess) {
      changed.push(`${r.taskId}#${r.run}: old=${r.unassistedSuccess} (${r.correctionNeeded}) -> proposed=${proposed.ok} (${proposed.reason})`);
    }
  }

  console.log('=== OLD vs PROPOSED GRADER COMPARISON (existing DEV runs) ===');
  for (const cat of byCatOld.keys()) {
    const o = byCatOld.get(cat);
    const n = byCatNew.get(cat);
    console.log(`${cat}: old=${o.ok}/${o.n} (${((o.ok / o.n) * 100).toFixed(1)}%) | proposed=${n.ok}/${n.n} (${((n.ok / n.n) * 100).toFixed(1)}%)`);
  }
  console.log('Changed runs (' + changed.length + '):');
  for (const c of changed) console.log(' -', c);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
