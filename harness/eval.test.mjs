import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildSegmentReadiness,
  detectOverfittingFlag,
  generateEvalReport,
  generateReport,
  groupRunsByModelAndGrader,
  summarizeCategoryRows,
  verdictForCategory,
  wilsonConfidenceInterval,
} from './report.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { selectFailedOrFlakyTaskIds } from './runner.mjs';

test('wilsonConfidenceInterval computes exact 95% CI bounds', () => {
  const ci = wilsonConfidenceInterval(8, 10);
  assert.equal(ci.rate, 0.8);
  assert.ok(ci.lower > 0.48 && ci.lower < 0.50);
  assert.ok(ci.upper > 0.94 && ci.upper < 0.96);
  assert.match(ci.formatted, /^80\.0% \[/);
});

test('summarizeCategoryRows separates infra errors, hallucinations, task failures, and end-user rate', () => {
  const rows = [
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 1000 },
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: false, infraError: true, hallucinationDetected: false, durationMs: 1000 },
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: false, infraError: false, hallucinationDetected: true, durationMs: 1000 },
    { taskId: 't1', category: 'Excel', split: 'dev', unassistedSuccess: false, infraError: false, hallucinationDetected: false, durationMs: 1000 },
  ];
  const s = summarizeCategoryRows(rows);
  assert.equal(s.validTotal, 3);
  assert.equal(s.totalRuns, 4);
  assert.equal(s.infraErrors, 1);
  assert.equal(s.passed, 1);
  assert.equal(s.hallucinations, 1);
  assert.equal(s.taskFailures, 1);
  assert.equal(s.capCI.rate, 1 / 3);
  assert.equal(s.endUserCI.rate, 1 / 4);
});

test('detectOverfittingFlag warns when DEV improves while HELD-OUT stagnates', () => {
  const devStat = summarizeCategoryRows(
    Array.from({ length: 10 }, () => ({ category: 'Excel', split: 'dev', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 500 })),
  );
  const heldStat = summarizeCategoryRows(
    Array.from({ length: 10 }, (_, i) => ({ category: 'Excel', split: 'heldout', unassistedSuccess: i < 4, infraError: false, hallucinationDetected: false, durationMs: 500 })),
  );
  const flag = detectOverfittingFlag(devStat, heldStat, 0.5, 0.4);
  assert.match(flag, /OVERFITTING WARNING/);
});

test('HELDOUT_TASKS covers all 4 categories with distinct IDs and generateEvalReport writes side-by-side table', () => {
  assert.equal(HELDOUT_TASKS.length, 14);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-report-'));
  const out = path.join(tmp, 'EVAL_REPORT.md');
  const sample = [
    { taskId: 'excel-01', split: 'dev', category: 'Excel', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 1000 },
    { taskId: 'heldout-excel-01-fleet-outliers', split: 'heldout', category: 'Excel', unassistedSuccess: true, infraError: false, hallucinationDetected: false, durationMs: 1200 },
  ];
  generateEvalReport(sample, { outPath: out });
  const md = fs.readFileSync(out, 'utf8');
  assert.match(md, /Side-by-Side Category Comparison/);
  assert.match(md, /\| \*\*Excel\*\* \| DEV \|/);
  assert.match(md, /\| \*\*Excel\*\* \| HELD-OUT \|/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('selectFailedOrFlakyTaskIds selects only tasks with failures, infra errors, or hallucinations', () => {
  const flaky = selectFailedOrFlakyTaskIds([
    { taskId: 'clean-task', unassistedSuccess: true, infraError: false, hallucinationDetected: false },
    { taskId: 'flaky-task', unassistedSuccess: true, infraError: false, hallucinationDetected: false },
    { taskId: 'flaky-task', unassistedSuccess: false, infraError: false, hallucinationDetected: false },
    { taskId: 'infra-task', unassistedSuccess: false, infraError: true, hallucinationDetected: false },
  ]);
  assert.deepEqual([...flaky].sort(), ['flaky-task', 'infra-task']);
});

test('reports never mix different models or grader versions in the same cohort table and mark DEV-only figures', () => {
  const mixed = [
    {
      taskId: 'ops-01',
      split: 'dev',
      category: 'Computer-Use / Ops',
      run: 1,
      modelId: 'model-alpha',
      graderVersion: 'v2.2',
      date: '2026-12-15',
      unassistedSuccess: true,
      infraError: false,
      hallucinationDetected: false,
      durationMs: 1000,
    },
    {
      taskId: 'ops-01',
      split: 'dev',
      category: 'Computer-Use / Ops',
      run: 2,
      modelId: 'model-beta',
      graderVersion: 'v2.2',
      date: '2026-12-15',
      unassistedSuccess: false,
      infraError: false,
      hallucinationDetected: false,
      correctionNeeded: 'failed',
      durationMs: 1200,
    },
    {
      taskId: 'ops-01',
      split: 'dev',
      category: 'Computer-Use / Ops',
      run: 3,
      modelId: 'model-beta',
      graderVersion: 'v1',
      date: '2026-12-15',
      unassistedSuccess: true,
      infraError: false,
      hallucinationDetected: false,
      durationMs: 1100,
    },
  ];
  const cohorts = groupRunsByModelAndGrader(mixed);
  assert.equal(cohorts.length, 3);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cohort-sep-'));
  const relPath = path.join(tmp, 'RELIABILITY_REPORT.md');
  const evalPath = path.join(tmp, 'EVAL_REPORT.md');
  const rel = generateReport(mixed, relPath);
  const ev = generateEvalReport(mixed, { outPath: evalPath });
  assert.equal(rel.cohorts.length, 3);
  assert.equal(ev.cohorts, 3);
  // Each cohort keeps 1/1 or 0/1 instead of mixing into 2/3
  const alphaCat = rel.cohorts.find((c) => c.modelId === 'model-alpha').catStats['Computer-Use / Ops'];
  const betaV22Cat = rel.cohorts.find((c) => c.modelId === 'model-beta' && c.graderVersion === 'v2.2').catStats['Computer-Use / Ops'];
  assert.equal(alphaCat.passed, 1);
  assert.equal(alphaCat.total, 1);
  assert.equal(betaV22Cat.passed, 0);
  assert.equal(betaV22Cat.total, 1);

  const relMd = fs.readFileSync(relPath, 'utf8');
  const evalMd = fs.readFileSync(evalPath, 'utf8');
  assert.match(relMd, /DEV-only/);
  assert.match(evalMd, /ALL FIGURES DEV-ONLY/);
  assert.match(evalMd, /Cohort: `model-alpha` · Grader `v2\.2`/);
  assert.match(evalMd, /Cohort: `model-beta` · Grader `v2\.2`/);
  assert.match(evalMd, /Cohort: `model-beta` · Grader `v1`/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('default grader is v2.2 when omitted and v1 historical baseline renders in Appendix A', () => {
  const sample = [
    {
      taskId: 'excel-07-outliers',
      split: 'dev',
      category: 'Excel',
      run: 1,
      modelId: 'model-gamma',
      date: '2026-12-15',
      unassistedSuccess: true,
      infraError: false,
      hallucinationDetected: false,
      needsHumanReview: false,
      humanApproved: true,
      durationMs: 900,
      v1: {
        unassistedSuccess: false,
        correctionNeeded: 'expected 4 outliers, got 6',
        hallucinationDetected: true,
      },
    },
  ];
  const cohorts = groupRunsByModelAndGrader(sample);
  assert.equal(cohorts[0].graderVersion, 'v2.2');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v1-appendix-'));
  const relPath = path.join(tmp, 'RELIABILITY_REPORT.md');
  const evalPath = path.join(tmp, 'EVAL_REPORT.md');
  generateReport(sample, relPath);
  generateEvalReport(sample, { outPath: evalPath });
  const relMd = fs.readFileSync(relPath, 'utf8');
  const evalMd = fs.readFileSync(evalPath, 'utf8');
  assert.match(relMd, /human-approved/);
  assert.match(relMd, /Appendix A\. Historical `v1` Baseline Numbers/);
  assert.match(evalMd, /Appendix A\. Historical `v1` Baseline Numbers/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('verdictForCategory enforces 95% Wilson CI lower bound and minimum 20 valid runs', () => {
  assert.match(verdictForCategory(19, 19, 0, 0), /Not ready \(<20 valid runs\)/);
  assert.equal(verdictForCategory(18, 20, 0, 0), 'Not ready'); // Wilson lower 69.9% < 70%
  assert.equal(verdictForCategory(19, 20, 0, 0), 'Sell with human review'); // Wilson lower 76.4%
  assert.equal(verdictForCategory(40, 40, 0, 0), 'Sell with spot checks'); // Wilson lower 91.2% >= 90%
  assert.equal(verdictForCategory(40, 40, 1, 0), 'Sell with human review'); // hallucination blocks spot checks
});

test('cohorts never merge runs across different git commits and incomplete cohorts mark segments Incomplete', () => {
  const crossCommit = [
    {
      taskId: 'excel-01-clean-sales',
      split: 'dev',
      category: 'Excel',
      run: 1,
      modelId: 'model-x',
      graderVersion: 'v2.3',
      gitCommitSha: 'aaa111111',
      date: '2026-12-15',
      unassistedSuccess: true,
      infraError: false,
      hallucinationDetected: false,
      durationMs: 1000,
    },
    {
      taskId: 'excel-02-region-pivot',
      split: 'dev',
      category: 'Excel',
      run: 1,
      modelId: 'model-x',
      graderVersion: 'v2.3',
      gitCommitSha: 'bbb222222',
      date: '2026-12-16',
      unassistedSuccess: true,
      infraError: false,
      hallucinationDetected: false,
      durationMs: 1000,
    },
  ];
  const cohorts = groupRunsByModelAndGrader(crossCommit);
  assert.equal(cohorts.length, 2);
  const seg = buildSegmentReadiness(cohorts[0].rows, 'dev');
  assert.ok(seg.every((s) => s.complete === false && s.status.startsWith('Incomplete')));
});
