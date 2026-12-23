#!/usr/bin/env node
'use strict';

/**
 * CI integrity check for harness/results/runs.json:
 *   1. Must be a valid JSON array of run records.
 *   2. Strictly append-only: fails if total run count ever decreases relative to git history.
 *   3. Every record must carry modelId, graderVersion, date, split, category, taskId, and gitCommitSha.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RUNS_PATH = path.join(ROOT, 'harness', 'results', 'runs.json');

function readGitRunsCount(ref) {
  try {
    const raw = execFileSync('git', ['show', `${ref}:harness/results/runs.json`], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 50 * 1024 * 1024,
    });
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : null;
  } catch {
    return null;
  }
}

function verifyResultsIntegrity(runsPath = RUNS_PATH, compareRefs = ['HEAD', 'HEAD~1']) {
  const errors = [];
  if (!fs.existsSync(runsPath)) {
    return { ok: false, count: 0, errors: [`Missing canonical results file: ${runsPath}`] };
  }

  let runs;
  try {
    runs = JSON.parse(fs.readFileSync(runsPath, 'utf8'));
  } catch (err) {
    return { ok: false, count: 0, errors: [`Invalid JSON in runs.json: ${err.message}`] };
  }

  if (!Array.isArray(runs)) {
    return { ok: false, count: 0, errors: ['runs.json must be a JSON array'] };
  }

  const requiredFields = ['taskId', 'split', 'category', 'modelId', 'graderVersion', 'date', 'gitCommitSha'];
  runs.forEach((entry, idx) => {
    for (const field of requiredFields) {
      if (entry?.[field] === undefined || entry?.[field] === null || String(entry[field]).trim() === '') {
        errors.push(`runs[${idx}] (${entry?.taskId || 'unknown'}) missing required metadata field "${field}"`);
      }
    }
  });

  // Check strictly non-decreasing count vs git baseline refs
  let maxPriorCount = 0;
  let maxPriorRef = null;
  for (const ref of compareRefs) {
    const priorCount = readGitRunsCount(ref);
    if (priorCount !== null && priorCount > maxPriorCount) {
      maxPriorCount = priorCount;
      maxPriorRef = ref;
    }
  }
  if (maxPriorRef && runs.length < maxPriorCount) {
    errors.push(
      `Append-only violation: harness/results/runs.json shrank from ${maxPriorCount} (${maxPriorRef}) to ${runs.length}`,
    );
  }

  return {
    ok: errors.length === 0,
    count: runs.length,
    maxPriorCount,
    maxPriorRef,
    errors,
  };
}

if (require.main === module) {
  const baseRef = (process.env.GITHUB_BASE_REF || '').trim();
  const refs = baseRef ? [`origin/${baseRef}`, 'HEAD', 'HEAD~1'] : ['HEAD', 'HEAD~1'];
  const result = verifyResultsIntegrity(RUNS_PATH, refs);
  if (!result.ok) {
    console.error('[ResultsIntegrity] FAIL:');
    for (const e of result.errors.slice(0, 30)) console.error(`  - ${e}`);
    if (result.errors.length > 30) console.error(`  ... and ${result.errors.length - 30} more`);
    process.exit(1);
  }
  console.log(
    `[ResultsIntegrity] PASS: ${result.count} runs (append-only verified against ${result.maxPriorRef || 'working tree'}: ${result.maxPriorCount})`,
  );
}

module.exports = { verifyResultsIntegrity };
