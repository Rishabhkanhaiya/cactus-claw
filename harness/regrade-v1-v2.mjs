import fs from 'node:fs';
import path from 'node:path';
import { gradeTaskV2 } from './gradersV2.mjs';

async function main() {
  const runs = JSON.parse(fs.readFileSync(path.resolve('results', 'runs.json'), 'utf8'));
  const rows = [];
  const failToPass = [];
  const passToFail = [];

  for (const r of runs) {
    const v1Ok = Boolean(r.unassistedSuccess);
    let v2 = { ok: v1Ok, reason: r.correctionNeeded };
    if (!r.infraError) {
      const dir = path.resolve('runs', r.taskId, `run-${r.run}`);
      v2 = await gradeTaskV2(r.taskId, dir, { ok: v1Ok, reason: r.correctionNeeded, hallucinated: r.hallucinationDetected }, { excel07Variant: 'B' });
    }
    rows.push({ taskId: r.taskId, run: r.run, category: r.category, infra: Boolean(r.infraError), v1Ok, v1Reason: r.correctionNeeded, v2Ok: Boolean(v2.ok), v2Reason: v2.reason, stated: v2.stated });
    if (!r.infraError && !v1Ok && v2.ok) failToPass.push({ ...r, v2 });
    if (!r.infraError && v1Ok && !v2.ok) passToFail.push({ ...r, v2 });
  }

  const lines = [
    '# Grader v1 vs v2 Changelog & Re-Grade Report (`GRADER_CHANGELOG.md`)',
    '',
    '> [!IMPORTANT]',
    '> Re-grading existing runs under **grader v2** measures **grader calibration only**, NOT product improvement. Both `v1` (`tasks.mjs`) and `v2` (`gradersV2.mjs`) remain available.',
    '',
    '## 1. Approved Grader v2 Changes Implemented',
    '1. `pptx-01`, `pptx-02`, `pptx-04`, `pptx-05`, `pptx-06`: Case-insensitive matching on **per-slide normalized plain text** (joining split `<a:t>` runs per `<a:p>`, never raw XML).',
    '2. `pptx-08`: Accepts `4.2M`, `$4.2M`, `$4.20M`, `4,200,000`, `4200000` using **number-boundary matching**.',
    '3. Replaced bare `includes()` number checks (`excel-08`, `pptx-03`, `pptx-08`, `heldout-pptx-01`, `heldout-pptx-03`) with **boundary-aware matching** (`(?<![0-9.,])token(?![0-9.])`), and required `164` on Slide 2 for `heldout-pptx-03`.',
    '4. `excel-07-outliers`: Added Variant A (explicit `ddof=1`, exact 4 rows) and Variant B (parses agent-stated `ddof=0` or `ddof=1`, recomputes outliers from `expenses_100.csv`, requires exact row-by-row match excluding `Total` rows; fails if no method stated).',
    '5. **Not changed (per approval)**: `pptx-03` stays exact (`53520`/`53,520`); `heldout` requirements unchanged; `pptx-07` unchanged (confirmed prompt *does not* fix `"Sample Slide 1"`/`"Sample Slide 5"` — those strings come from `sample_deck_5.pptx`).',
    '',
    `## 2. Flipped Runs Summary (Total Stored Runs: ${rows.length})`,
    `- **Fail → Pass**: ${failToPass.length}`,
    `- **Pass → Fail**: ${passToFail.length}`,
    '',
    '### Fail → Pass Flips (with Script Excerpt Justifying Flip)',
  ];

  if (failToPass.length === 0) {
    lines.push('- None');
  } else {
    for (const f of failToPass) {
      const excerpt = f.v2.stated ? `\`${f.v2.stated.file}\`: \`${f.v2.stated.excerpt}\`` : f.v2.reason;
      lines.push(`- \`${f.taskId}#${f.run}\` (v1: \`${f.correctionNeeded}\` → v2: \`${f.v2.reason}\`) — ${excerpt}`);
    }
  }

  lines.push('', '### Pass → Fail Flips');
  if (passToFail.length === 0) {
    lines.push('- None');
  } else {
    for (const p of passToFail) {
      lines.push(`- \`${p.taskId}#${p.run}\` (v1: \`${p.correctionNeeded}\` → v2: \`${p.v2.reason}\`)`);
    }
  }

  lines.push(
    '',
    '## 3. Full Per-Run Comparison (v1 vs v2)',
    '',
    '| Task ID | Run | Category | Infra | v1 Result | v2 Result | v2 Note |',
    '|---|---:|---|---|---|---|---|',
    ...rows.map((r) => `| \`${r.taskId}\` | ${r.run} | ${r.category} | ${r.infra ? 'yes' : 'no'} | ${r.v1Ok ? 'PASS' : 'FAIL'} | ${r.v2Ok ? 'PASS' : 'FAIL'} | ${r.v2Reason} |`),
  );

  fs.writeFileSync(path.resolve('..', 'GRADER_CHANGELOG.md'), lines.join('\n') + '\n', 'utf8');
  console.log(`Updated GRADER_CHANGELOG.md: total=${rows.length}, failToPass=${failToPass.length}, passToFail=${passToFail.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
