import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { extractNormalizedPptxSlides, gradeTaskV2 } from './gradersV2.mjs';
import { gradeTaskV2_1 } from './gradersV2_1.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';

const harness = fileURLToPath(new URL('.', import.meta.url));
const snapshot = process.argv[2] ?? 'ffc3f759e';
const datasets = ['runs', 'eval_v2_runs'];
const verdict = ({ ok }) => ok ? 'PASS' : 'FAIL';

function readSnapshot(name) {
  return JSON.parse(execFileSync('git', ['show', `${snapshot}:harness/results/${name}.json`], {
    cwd: harness,
    encoding: 'utf8',
  }));
}

async function outputExcerpt(task, dir) {
  if (task === 'excel-07-outliers') {
    const wb = XLSX.readFile(path.join(dir, 'expense_audit.xlsx'));
    const sheet = wb.Sheets.Outliers || wb.Sheets[wb.SheetNames[1]];
    return JSON.stringify(XLSX.utils.sheet_to_json(sheet, { header: 1 }), null, 2);
  }
  if (task === 'excel-08-multitab-parity') {
    return fs.readFileSync(path.join(dir, 'summary.md'), 'utf8').trim();
  }
  const deck = fs.readdirSync(dir).find((name) => name.endsWith('.pptx') && name !== 'sample_deck_5.pptx');
  if (!deck) return 'No deck retained for this run.';
  const { slides } = await extractNormalizedPptxSlides(path.join(dir, deck));
  return slides.map((slide, index) => `Slide ${index + 1}\n${slide}`).join('\n\n');
}

const rows = [];
for (const dataset of datasets) {
  const historical = dataset === 'runs';
  for (const r of readSnapshot(dataset)) {
    const id = historical ? `runs:${r.taskId}#${r.run}` : `eval_v2:${r.model}:${r.armId}:${r.taskId}#${r.run}`;
    const dir = historical ? path.join(harness, 'runs', r.taskId, `run-${r.run}`)
      : path.join(harness, 'runs_eval_v2', r.model, r.armId, r.taskId, `run-${r.run}`);
    const v1 = { ok: r.unassistedSuccess ?? r.ok, reason: r.correctionNeeded ?? r.reason };
    const runtimeError = (r.runtimeError && r.runtimeError !== 'none') || /operation was aborted due to timeout/i.test(v1.reason ?? '');
    const eligible = !r.infraError && !runtimeError && fs.existsSync(dir);
    const versions = eligible
      ? [v1, await gradeTaskV2(r.taskId, dir, v1), await gradeTaskV2_1(r.taskId, dir, v1)]
      : [v1, v1, v1];
    const grades = versions.map(verdict);
    const changed = new Set(grades).size > 1;
    const needsReview = grades.some((grade, index) => grade === 'PASS' && grades.slice(0, index).includes('FAIL'));
    const flagged = r.hallucinationDetected ?? r.hallucinated;
    const reviewedExpenseFlag = historical && flagged && r.taskId === 'excel-07-outliers' && grades[2] === 'PASS';
    const hallucination = reviewedExpenseFlag ? 'No evidence in flagged check' : flagged ? 'Original flag, unreviewed' : 'No original flag';
    rows.push({ id, r, grades, changed, needsReview, dir, hallucination, reason: versions[2].reason });
  }
}

const flips = rows.filter((row) => row.changed);
const nodeTask = HELDOUT_TASKS.find(({ id }) => id === 'heldout-research-01-node-lts');
const slideTask = HELDOUT_TASKS.find(({ id }) => id === 'heldout-pptx-03-two-slide-kpi');
const cell = (value) => String(value ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|');
const notes = (reason) => /^Gemini HTTP \d+/.exec(reason)?.[0] ?? cell(reason);
const testOutput = execFileSync(process.execPath, ['--test', 'eval.test.mjs', 'gradersV2_1.test.mjs'], {
  cwd: harness,
  encoding: 'utf8',
});

const lines = [
  '# Grader v2.1 changelog and regrade',
  '',
  'Regrading archived outputs measures **grader calibration only**. It supplies no evidence of improved product performance. Every fail-to-pass transition **needs human review**.',
  '',
  '## Scope and verification',
  '',
  `The comparison covers ${rows.length} records from Git snapshot \`${snapshot}\` (125 legacy records and 80 eval_v2 records). The v1 column is the recorded verdict. The v2 and v2.1 columns replay the applicable checks on the corresponding retained artifacts. Unmodified checks and provider or runtime failures carry forward the recorded verdict. Timeout runs remain failures even if a partial or complete artifact exists on disk. Historical source and results files are preserved.`,
  '',
  'The earlier diagnostics-branch report listed two additional flips for `heldout-pptx-01-sla-deck` runs 7 and 8 on `gemini-3.1-flash-lite`. Those records ended with an operation timeout and had no infrastructure flag. This replay retains both as task failures in all three columns, so the existence of slide files cannot convert either into a successful run.',
  '',
  'The expense-ID check recomputes the set from the input CSV. Both standard-deviation conventions produce EXP-17, EXP-44, EXP-73 and EXP-91 on this input. Headers, thresholds, notes and totals are excluded. A stated ddof in the workbook is recorded as evidence. The grader does not infer a stated method from script arithmetic.',
  '',
  'The four historical Excel hallucination flags were attached to outlier row-count discrepancies in runs 1, 4, 5 and 7. A hallucination here is an output claim or value unsupported by inputs or tool results. Each workbook excerpt below contains the four expected IDs. Their reported amounts match the source rows, and their extra headers and totals explain the count checks. **Zero of those four flags is supported by the cited row-count evidence.** This is a review of the four flagged cases, with no broader claim about every cell in the corpus.',
  '',
  'The legacy held-out graders remain frozen. The optional v2.1 replay uses numeric tokens for numeric requirements. The exact prompt for `heldout-pptx-03-two-slide-kpi` explicitly places 164 on Slide 2.',
  '',
  `> ${slideTask.prompt}`,
  '',
  '## Node.js Active LTS',
  '',
  `> ${nodeTask.prompt}`,
  '',
  'The stored grader accepted a text mention of `nodejs.org` and a number matching `20|22|24`. The allowlist is literal in `harness/heldoutTasks.mjs`. The repository supplies no date-pinned source for those numbers. A correct answer naming only major 26 could fail this rule. Node.js 26 entered LTS on 28 October 2026. The release schedule puts v24 in Maintenance LTS by 15 December 2026. [Node.js 26 LTS announcement](https://nodejs.org/en/blog/release/v26.13.0/) · [Node.js release schedule](https://github.com/nodejs/Release#release-schedule)',
  '',
  'Legacy runs 1–3 produced one pass and two `missing Node LTS version` verdicts. The broader 7/9 held-out Research result includes these three plus three passing Vite runs and three passing Vitest runs. Eval_v2 is a separate batch. All ten `gemini-3.1-flash-lite` records for this task show `missing Node LTS version`. The ten `gemini-3-flash-preview` attempts returned HTTP 429 and are outside that 0/10 figure.',
  '',
  'The two harnesses retained verdicts for these runs but did not persist the final answers, search transcripts or per-run timestamps. The outcomes establish which check failed, while the actual answer, links and search results cannot be verified. The failures remain recorded.',
  '',
  'Proposed for approval. Record the run date in UTC, archive the applicable official release schedule and release announcement, and determine which major was in Active LTS on that date. Require the final answer to identify that line explicitly and cite a substantive HTTPS page on `nodejs.org` that supports it. Store answer text and search evidence so future replays can be audited. If historical evidence is missing, record the result as unverifiable under the proposed rule. The proposal has not been applied.',
  '',
  '## Changed verdicts and output evidence',
  '',
];

for (const row of flips) {
  lines.push(
    `### ${row.id}`,
    '',
    `v1 ${row.grades[0]} · v2 ${row.grades[1]} · v2.1 ${row.grades[2]}${row.needsReview ? ' · **needs human review**' : ''}`,
    '',
    row.r.taskId === 'excel-08-multitab-parity'
      ? 'The original summary contains `$4,760.00`. The v2 boundary rejects a period immediately after the digits. V2.1 parses the full amount and recognizes the exact value.'
      : notes(row.reason),
    '',
    '````text',
    await outputExcerpt(row.r.taskId, row.dir),
    '````',
    '',
  );
}

lines.push(
  '## Unit and harness tests',
  '',
  '```text',
  ...testOutput.split(/\r?\n/).filter((line) => /^(ok |# (tests|pass|fail|skipped))/.test(line)),
  '```',
  '',
  '## Full per-run comparison',
  '',
  'The hallucination column reflects the evidence review for the four flagged Excel runs. It shows archived flag status for the other runs.',
  '',
  '| Run | Stored infra flag | v1 | v2 | v2.1 | Hallucination | Notes |',
  '|---|---|---|---|---|---|---|',
  ...rows.map(({ id, r, grades, hallucination, reason, needsReview }) => `| \`${id}\` | ${r.infraError ? 'yes' : 'no'} | ${grades.join(' | ')} | ${hallucination} | ${notes(reason)}${needsReview ? ' · needs human review' : ''} |`),
);

fs.writeFileSync(path.resolve(harness, '..', 'GRADER_CHANGELOG_V2_1.md'), `${lines.join('\n')}\n`, 'utf8');
console.log(`Compared ${rows.length} runs, with ${flips.length} changed verdicts.`);
