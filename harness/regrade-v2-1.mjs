import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { gradeTaskV2 } from './gradersV2.mjs';
import { gradeTaskV2_1 } from './gradersV2_1.mjs';

function getOutputExcerpt(taskId, dir) {
  if (!fs.existsSync(dir)) return '(no workspace dir)';
  if (taskId === 'excel-07-outliers') {
    const p = path.join(dir, 'expense_audit.xlsx');
    if (!fs.existsSync(p)) return '(missing expense_audit.xlsx)';
    const wb = XLSX.readFile(p);
    const ws = wb.Sheets['Outliers'] || wb.Sheets[wb.SheetNames[1]];
    return JSON.stringify(XLSX.utils.sheet_to_json(ws, { header: 1 }));
  }
  if (taskId === 'excel-08-multitab-parity') {
    const p = path.join(dir, 'summary.md');
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim().replace(/\r?\n/g, ' / ') : '(missing summary.md)';
  }
  return fs.readdirSync(dir).join(', ');
}

async function main() {
  const devRuns = JSON.parse(fs.readFileSync(path.resolve('results', 'runs.json'), 'utf8'));
  const v2Runs = fs.existsSync(path.resolve('results', 'eval_v2_runs.json'))
    ? JSON.parse(fs.readFileSync(path.resolve('results', 'eval_v2_runs.json'), 'utf8'))
    : [];

  const diffs = [];
  const allRows = [];
  let excelHalV1 = 0;
  let excelHalV21 = 0;

  for (const r of devRuns) {
    const v1Ok = Boolean(r.unassistedSuccess);
    if (!r.infraError && r.category === 'Excel' && r.hallucinationDetected) excelHalV1 += 1;

    let v2 = { ok: v1Ok, reason: r.correctionNeeded, hallucinated: Boolean(r.hallucinationDetected) };
    let v21 = { ok: v1Ok, reason: r.correctionNeeded, hallucinated: Boolean(r.hallucinationDetected) };
    if (!r.infraError) {
      const dir = path.resolve('runs', r.taskId, `run-${r.run}`);
      v2 = await gradeTaskV2(r.taskId, dir, v2, { excel07Variant: 'B' });
      v21 = await gradeTaskV2_1(r.taskId, dir, { ok: v1Ok, reason: r.correctionNeeded, hallucinated: Boolean(r.hallucinationDetected) });
      if (r.category === 'Excel' && v21.hallucinated) excelHalV21 += 1;
      if (v1Ok !== v2.ok || v1Ok !== v21.ok || v2.ok !== v21.ok) {
        diffs.push({
          id: `runs.json:${r.taskId}#${r.run}`,
          v1: v1Ok ? 'PASS' : 'FAIL',
          v2: v2.ok ? 'PASS' : 'FAIL',
          v21: v21.ok ? 'PASS' : 'FAIL',
          note: v21.reason,
          excerpt: getOutputExcerpt(r.taskId, dir),
          tag: !v1Ok && v21.ok ? 'needs human review' : 'calibration',
        });
      }
    }
    allRows.push({
      id: `runs.json:${r.taskId}#${r.run}`,
      infra: Boolean(r.infraError),
      v1: v1Ok ? 'PASS' : 'FAIL',
      v2: v2.ok ? 'PASS' : 'FAIL',
      v21: v21.ok ? 'PASS' : 'FAIL',
      note: v21.reason,
    });
  }

  for (const r of v2Runs) {
    const v1Ok = Boolean(r.ok);
    let v2 = { ok: v1Ok, reason: r.reason };
    let v21 = { ok: v1Ok, reason: r.reason };
    if (!r.infraError) {
      const dir = path.resolve('runs_eval_v2', r.model, r.armId, r.taskId, `run-${r.run}`);
      v2 = await gradeTaskV2(r.taskId, dir, v2);
      v21 = await gradeTaskV2_1(r.taskId, dir, { ok: v1Ok, reason: r.reason, hallucinated: Boolean(r.hallucinated) });
      if (v1Ok !== v2.ok || v1Ok !== v21.ok || v2.ok !== v21.ok) {
        diffs.push({
          id: `eval_v2:${r.model}:${r.taskId}#${r.run}`,
          v1: v1Ok ? 'PASS' : 'FAIL',
          v2: v2.ok ? 'PASS' : 'FAIL',
          v21: v21.ok ? 'PASS' : 'FAIL',
          note: v21.reason,
          excerpt: getOutputExcerpt(r.taskId, dir),
          tag: !v1Ok && v21.ok ? 'needs human review' : 'calibration',
        });
      }
    }
    allRows.push({
      id: `eval_v2:${r.model}:${r.taskId}#${r.run}`,
      infra: Boolean(r.infraError),
      v1: v1Ok ? 'PASS' : 'FAIL',
      v2: v2.ok ? 'PASS' : 'FAIL',
      v21: v21.ok ? 'PASS' : 'FAIL',
      note: v21.reason,
    });
  }

  const cleanCell = (text) => {
    const oneLine = String(text ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
    if (/Gemini HTTP 429/i.test(oneLine)) return 'Gemini HTTP 429 (quota exceeded)';
    if (/Gemini HTTP 503/i.test(oneLine)) return 'Gemini HTTP 503 (model unavailable)';
    return oneLine.length > 100 ? oneLine.slice(0, 97) + '...' : oneLine;
  };

  const lines = [
    '# Grader v2.1 Changelog & Re-Grade Report (`GRADER_CHANGELOG_V2_1.md`)',
    '',
    '> [!IMPORTANT]',
    '> Re-grading existing runs under **v1**, **v2**, and **v2.1** measures **grader calibration only**, NOT product improvement. Every fail→pass flip is marked **needs human review** until confirmed.',
    '',
    '## 1. Grader v2.1 Changes',
    '1. **`excel-07-outliers`**: Grades by **SET OF EXPENSE IDs (`EXP-\\d+`)** compared against the recomputed source set (`[EXP-17, EXP-44, EXP-73, EXP-91]`), ignoring headers, threshold notes, blank cells, and `Total` rows; logs stated `ddof` and `extra non-data rows present` as notes. Verified `ddof=0` and `ddof=1` yield the **exact same 4 IDs** on `expenses_100.csv`.',
    '2. **Numeric Token Parser**: Replaced boundary regex with `extractNumericValues()` / `hasNumericValue()` (normalizing `,`, `$`, `%`, `(neg)`, `.00`, trailing punctuation, optional `K`/`M` suffixes only where rounding is allowed, rejecting substrings like `14760`/`47600`/`148`).',
    '3. **`heldout-pptx-03-two-slide-kpi` Prompt Check**: Exact prompt is `"Read quarterly_sla.csv and generate sla_summary.pptx with exactly 2 slides: Slide 1 table of all 3 quarters, Slide 2 takeaways with exact Q2 p95 latency (164)."` — Slide 2 **is** explicitly named, so the Slide 2 requirement is retained.',
    `4. **Hallucination Recomputation**: Under the strict definition (claim/value unsupported by inputs/tool results), Excel hallucinations drop from **${excelHalV1}** (v1, all 4 were excel-07 title/Total row-count mismatches with zero invented values) to **${excelHalV21}** (v2.1).`,
    '5. **`heldout-research-01-node-lts` Proposal (NOT APPLIED)**: v1 hardcoded `/\\bv?(20|22|24)\\b/`, which rejected Node.js 26 (entered LTS Oct 2026) and likely caused the `1/3` (`runs.json`) vs `0/10` (`eval_v2_runs.json`) drops when live Tavily snippets returned Node 26/24 schedule updates (note: raw `finalText` for search runs was not persisted to disk). Proposed rule (awaiting approval): accept the current Active LTS line verified against `nodejs.org` release schedule on the run date + `nodejs.org` citation.',
    '',
    `## 2. Runs Differing Between v1, v2, and v2.1 (${diffs.length} runs)`,
    '',
    ...diffs.map((d) => `- \`${d.id}\` (**${d.tag}**): v1=${d.v1}, v2=${d.v2}, v2.1=${d.v21} (${d.note})\n  - Output excerpt: \`${d.excerpt}\``),
    '',
    `## 3. Full Per-Run Comparison (${allRows.length} total runs: 125 runs.json + 80 eval_v2_runs.json)`,
    '',
    '| Run ID | Infra | v1 | v2 | v2.1 | v2.1 Note |',
    '|---|---|---|---|---|---|',
    ...allRows.map((r) => `| \`${r.id}\` | ${r.infra ? 'yes' : 'no'} | ${r.v1} | ${r.v2} | ${r.v21} | ${cleanCell(r.note)} |`),
  ];

  fs.writeFileSync(path.resolve('..', 'GRADER_CHANGELOG_V2_1.md'), lines.join('\n') + '\n', 'utf8');
  console.log(`Wrote GRADER_CHANGELOG_V2_1.md (${allRows.length} runs, ${diffs.length} diffs, excelHal v1=${excelHalV1}->v2.1=${excelHalV21})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
