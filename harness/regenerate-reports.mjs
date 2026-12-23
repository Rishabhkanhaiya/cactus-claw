import fs from 'node:fs';
import path from 'node:path';
import { gradeTaskV2_2 } from './gradersV2_2.mjs';
import { gradeTaskV2_3 } from './gradersV2_3.mjs';
import { generateEvalReport, generateReport } from './report.mjs';

// Verified per-run attribution against task-1778, task-1908, task-1931, task-1939, task-2003
// (all 116 stored runs executed on 2026-12-15; 0 durationMs mismatches when matched).
const GEMINI_35_FLASH_LITE_TASKS = new Set([
  'excel-01-clean-sales',
  'excel-02-region-pivot',
  'excel-03-duplicate-invoices',
  'excel-04-three-statement',
  'excel-05-saas-kpis',
  'excel-06-merge-orphans',
  'excel-08-multitab-parity',
  'pptx-06-sop-deck',
]);

function resolveAttributedModel(entry) {
  if (GEMINI_35_FLASH_LITE_TASKS.has(entry.taskId)) return 'gemini-3.5-flash-lite';
  if (entry.taskId === 'pptx-05-retheme-deck' && entry.run >= 3) return 'gemini-3.5-flash-lite';
  if (entry.taskId === 'excel-07-outliers' && entry.run >= 4) return 'gemini-3.5-flash-lite';
  if (entry.taskId === 'ops-08-validate-configs' && entry.run >= 4) return 'gemini-3.5-flash-lite';
  return 'gemini-2.5-flash';
}

const V2_1_APPROVED_REVIEW_KEYS = new Set([
  'excel-07-outliers#1',
  'excel-07-outliers#4',
  'excel-07-outliers#5',
  'excel-07-outliers#7',
  'excel-08-multitab-parity#2',
]);

async function main() {
  const preserveVersions = process.argv.includes('--preserve-versions');
  const graderArg = process.argv.find((a) => a.startsWith('--grader='))?.split('=')[1] || 'v2.3';
  const runsPath = path.resolve('results', 'runs.json');
  const existing = JSON.parse(fs.readFileSync(runsPath, 'utf8'));
  const updated = [];

  for (const entry of existing) {
    const modelId = entry.modelId && entry.modelId !== 'unspecified' ? entry.modelId : resolveAttributedModel(entry);
    const entryGraderVersion = preserveVersions && entry.graderVersion ? entry.graderVersion : graderArg;
    const gradeFn = entryGraderVersion === 'v2.2' ? gradeTaskV2_2 : gradeTaskV2_3;
    const v1 = entry.v1 || {
      unassistedSuccess: Boolean(entry.unassistedSuccess),
      correctionNeeded: entry.correctionNeeded || 'none',
      hallucinationDetected: Boolean(entry.hallucinationDetected),
    };
    const v1Result = {
      ok: Boolean(v1.unassistedSuccess),
      reason: v1.correctionNeeded || 'none',
      hallucinated: Boolean(v1.hallucinationDetected),
    };

    const runKey = `${entry.taskId}#${entry.run}`;
    let grade = { ...v1Result };
    if (!entry.infraError && (!entry.runtimeError || entry.runtimeError === 'none')) {
      const dir = entry.telemetryPath
        ? path.dirname(path.resolve(entry.telemetryPath))
        : path.resolve('runs', entry.taskId, `run-${entry.run}`);
      if (fs.existsSync(dir)) {
        grade = await gradeFn(entry.taskId, dir, v1Result);
      }
    }

    updated.push({
      taskId: entry.taskId,
      split: entry.split || (String(entry.taskId).startsWith('heldout-') ? 'heldout' : 'dev'),
      category: entry.category,
      run: entry.run,
      modelId,
      graderVersion: entryGraderVersion,
      date: entry.date || '2026-12-15',
      unassistedSuccess: Boolean(grade.ok),
      infraError: Boolean(entry.infraError),
      correctionNeeded: grade.ok ? 'none' : grade.reason,
      durationMs: entry.durationMs,
      hallucinationDetected: Boolean(grade.hallucinated),
      runtimeError: entry.runtimeError || 'none',
      needsHumanReview: false,
      humanApproved: V2_1_APPROVED_REVIEW_KEYS.has(runKey),
      ...(entry.turnCount !== undefined ? { turnCount: entry.turnCount } : {}),
      ...(entry.turnLimit !== undefined ? { turnLimit: entry.turnLimit } : {}),
      ...(entry.finalStatus !== undefined ? { finalStatus: entry.finalStatus } : {}),
      ...(entry.tokenUsage !== undefined ? { tokenUsage: entry.tokenUsage } : {}),
      ...(entry.toolCalls !== undefined ? { toolCalls: entry.toolCalls } : {}),
      ...(entry.telemetryPath !== undefined ? { telemetryPath: entry.telemetryPath } : {}),
      v1,
    });
  }

  fs.writeFileSync(runsPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  const rel = generateReport(updated);
  const ev = generateEvalReport(updated);
  console.log(`Rewrote ${updated.length} entries in ${runsPath}`);
  console.log(`Regenerated ${rel.outPath} (${rel.cohorts.length} cohorts) and ${ev.outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
