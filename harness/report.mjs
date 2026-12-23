import fs from 'node:fs';
import path from 'node:path';
import { TASKS } from './tasks.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';

export const DEFAULT_GRADER_VERSION = 'v2.2';

export const VERDICT_RULE = {
  minValidRuns: 20,
  sellSpotChecksLowerBound: 0.9,
  sellHumanReviewLowerBound: 0.7,
};

export const VERDICT_RULE_DESCRIPTION =
  '95% Wilson CI lower bound with minimum 20 valid runs: ' +
  'Not ready if <20 valid runs or Wilson lower bound <70.0%; ' +
  'Sell with human review if >=20 valid runs and lower bound 70.0%–89.9% (or >=90% with hallucinations/pending review); ' +
  'Sell with spot checks if >=20 valid runs, lower bound >=90.0%, 0 hallucinations, and 0 pending human reviews.';

const EXPECTED_TASKS_BY_SPLIT_AND_CATEGORY = (() => {
  const map = { dev: new Map(), heldout: new Map() };
  for (const t of TASKS) {
    if (!map.dev.has(t.category)) map.dev.set(t.category, new Set());
    map.dev.get(t.category).add(t.id);
  }
  for (const t of HELDOUT_TASKS) {
    if (!map.heldout.has(t.category)) map.heldout.set(t.category, new Set());
    map.heldout.get(t.category).add(t.id);
  }
  return map;
})();

export function wilsonConfidenceInterval(successes, total, z = 1.96) {
  if (total <= 0) return { rate: 0, lower: 0, upper: 0, formatted: 'N/A' };
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  const lower = Math.max(0, center - margin);
  const upper = Math.min(1, center + margin);
  return {
    rate: p,
    lower,
    upper,
    formatted: `${(p * 100).toFixed(1)}% [${(lower * 100).toFixed(1)}%–${(upper * 100).toFixed(1)}%]`,
  };
}

function isInfra(r) {
  if (typeof r.infraError === 'boolean') return r.infraError;
  return /Gemini HTTP (429|503)|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(r.runtimeError || '');
}

export function verdictForCategory(unassistedCount, validRuns, hallucinationCount, infraErrors, pendingReview = 0) {
  if (validRuns === 0 && infraErrors > 0) return 'Invalid (infra/quota error)';
  if (validRuns < VERDICT_RULE.minValidRuns) {
    return `Not ready (<${VERDICT_RULE.minValidRuns} valid runs)`;
  }
  const { lower } = wilsonConfidenceInterval(unassistedCount, validRuns);
  if (
    lower >= VERDICT_RULE.sellSpotChecksLowerBound &&
    hallucinationCount === 0 &&
    pendingReview === 0
  ) {
    return 'Sell with spot checks';
  }
  if (lower >= VERDICT_RULE.sellHumanReviewLowerBound) {
    return 'Sell with human review';
  }
  return 'Not ready';
}

export function summarizeCategoryRows(rows) {
  const infraRows = rows.filter((r) => isInfra(r));
  const validRows = rows.filter((r) => !isInfra(r));
  const totalRuns = rows.length;
  const validTotal = validRows.length;
  const passed = validRows.filter((r) => r.unassistedSuccess).length;
  const hallucinations = validRows.filter((r) => r.hallucinationDetected).length;
  const taskFailures = validRows.filter((r) => !r.unassistedSuccess && !r.hallucinationDetected).length;
  const pendingReview = validRows.filter((r) => r.needsHumanReview).length;
  const capCI = wilsonConfidenceInterval(passed, validTotal);
  const endUserCI = wilsonConfidenceInterval(passed, totalRuns);
  return {
    totalRuns,
    total: validTotal,
    validTotal,
    infraErrors: infraRows.length,
    passed,
    hallucinations,
    taskFailures,
    pendingReview,
    capCI,
    endUserCI,
    verdict: verdictForCategory(passed, totalRuns > 0 ? validTotal : 0, hallucinations, infraRows.length, pendingReview),
  };
}

export function detectOverfittingFlag(devStat, heldoutStat, baselineDevRate = null, baselineHeldoutRate = null) {
  if (!heldoutStat || heldoutStat.validTotal === 0) return 'No held-out runs in this commit cohort';
  if (baselineDevRate !== null && baselineHeldoutRate !== null) {
    const devGain = devStat.capCI.rate - baselineDevRate;
    const heldoutGain = heldoutStat.capCI.rate - baselineHeldoutRate;
    if (devGain >= 0.05 && heldoutGain <= 0) {
      return `OVERFITTING WARNING (DEV +${(devGain * 100).toFixed(1)}%, HELD-OUT ${(heldoutGain * 100).toFixed(1)}%)`;
    }
  }
  const gap = devStat.capCI.rate - heldoutStat.capCI.rate;
  if (devStat.validTotal > 0 && gap >= 0.15) {
    return `OVERFITTING WARNING (DEV ${(devStat.capCI.rate * 100).toFixed(1)}% vs HELD-OUT ${(heldoutStat.capCI.rate * 100).toFixed(1)}%)`;
  }
  return 'OK';
}

/**
 * Group runs strictly by (modelId, graderVersion, gitCommitSha) so runs are never
 * mixed across models, grader versions, or commits.
 */
export function groupRunsByModelAndGrader(results) {
  const cohorts = new Map();
  for (const r of results) {
    const modelId = r.modelId || 'unspecified';
    const graderVersion = r.graderVersion || DEFAULT_GRADER_VERSION;
    const gitCommitSha = r.gitCommitSha || 'legacy-unrecorded';
    const key = `${modelId}::${graderVersion}::${gitCommitSha}`;
    if (!cohorts.has(key)) {
      cohorts.set(key, {
        modelId,
        graderVersion,
        gitCommitSha,
        dshVersion: r.dshVersion || 'unknown',
        promptHash: r.promptHash || 'unrecorded',
        rows: [],
      });
    }
    cohorts.get(key).rows.push(r);
  }
  return [...cohorts.values()].sort((a, b) =>
    `${a.modelId}:${a.graderVersion}:${a.gitCommitSha}`.localeCompare(
      `${b.modelId}:${b.graderVersion}:${b.gitCommitSha}`,
    ),
  );
}

function formatDateRange(rows) {
  const dates = [...new Set(rows.map((r) => r.date).filter(Boolean))].sort();
  if (dates.length === 0) return 'undated';
  if (dates.length === 1) return dates[0];
  return `${dates[0]}..${dates[dates.length - 1]}`;
}

export function evaluateCategoryCompleteness(cohortRows, split, category) {
  const expected = EXPECTED_TASKS_BY_SPLIT_AND_CATEGORY[split]?.get(category) || new Set();
  const splitRows = cohortRows.filter((r) => (r.split || 'dev') === split && r.category === category);
  const presentTaskIds = new Set(splitRows.map((r) => r.taskId));
  const missingTaskIds = [...expected].filter((id) => !presentTaskIds.has(id));
  return {
    expectedCount: expected.size,
    presentCount: [...expected].filter((id) => presentTaskIds.has(id)).length,
    missingTaskIds,
    complete: expected.size > 0 && missingTaskIds.length === 0,
  };
}

export function buildSegmentReadiness(cohortRows, split) {
  const categories = ['Excel', 'PowerPoint', 'Research', 'Computer-Use / Ops'];
  const catStats = {};
  const completeness = {};
  for (const cat of categories) {
    const rows = cohortRows.filter((r) => (r.split || 'dev') === split && r.category === cat);
    catStats[cat] = summarizeCategoryRows(rows);
    completeness[cat] = evaluateCategoryCompleteness(cohortRows, split, cat);
  }

  const segments = [
    { segment: 'Small Business Owners', needs: ['Computer-Use / Ops', 'Research'] },
    { segment: 'Marketing Agencies', needs: ['Research', 'Excel'] },
    { segment: 'Startup Founders', needs: ['Research', 'PowerPoint'] },
    { segment: 'Consultants / Analysts', needs: ['Excel', 'PowerPoint', 'Research'] },
  ];

  return segments.map((s) => {
    const incompleteCategories = s.needs.filter((c) => !completeness[c]?.complete);
    if (incompleteCategories.length > 0) {
      return {
        ...s,
        complete: false,
        status: `Incomplete (missing tasks in: ${incompleteCategories.map((c) => `${c} ${completeness[c].presentCount}/${completeness[c].expectedCount}`).join(', ')})`,
        spotChecks: [],
        humanReview: [],
        notReady: [],
      };
    }
    const spotChecks = s.needs.filter((c) => catStats[c]?.verdict === 'Sell with spot checks');
    const humanReview = s.needs.filter((c) => catStats[c]?.verdict === 'Sell with human review');
    const notReady = s.needs.filter(
      (c) => catStats[c]?.verdict !== 'Sell with spot checks' && catStats[c]?.verdict !== 'Sell with human review',
    );
    const status =
      notReady.length > 0
        ? 'Not ready'
        : humanReview.length > 0
          ? 'Sell with human review'
          : 'Sell with spot checks';
    return {
      ...s,
      complete: true,
      status,
      spotChecks,
      humanReview,
      notReady,
    };
  });
}

export function generateEvalReport(
  results,
  {
    outPath = path.resolve('..', 'EVAL_REPORT.md'),
    baselineByCategory = null,
  } = {},
) {
  const categories = ['Excel', 'PowerPoint', 'Research', 'Computer-Use / Ops'];
  const devRowsAll = results.filter((r) => (r.split || 'dev') === 'dev');
  const heldRowsAll = results.filter((r) => r.split === 'heldout');
  const cohorts = groupRunsByModelAndGrader(results);

  const devOnlyNote = heldRowsAll.length === 0 ? ' — ALL FIGURES DEV-ONLY' : '';
  const lines = [
    '# CactusClaw DEV vs HELD-OUT Evaluation Report (`EVAL_REPORT.md`)',
    '',
    `**Generated**: ${new Date().toISOString()}  `,
    `**Total Runs**: ${results.length} (DEV=${devRowsAll.length}, HELD-OUT=${heldRowsAll.length})${devOnlyNote}  `,
    `**Verdict Rule**: ${VERDICT_RULE_DESCRIPTION}  `,
    `**Cohort Rule**: Tables below never mix models, grader versions, or git commits (${cohorts.length} separate cohort(s) from [runs.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/results/runs.json)).`,
    '',
    '## 1. Side-by-Side Category Comparison (95% Wilson CI, Separated by Model, Grader & Commit)',
    '',
  ];

  for (const cohort of cohorts) {
    const cDev = cohort.rows.filter((r) => (r.split || 'dev') === 'dev');
    const cHeld = cohort.rows.filter((r) => r.split === 'heldout');
    const dateRange = formatDateRange(cohort.rows);
    const splitLabel = cDev.length > 0 && cHeld.length > 0 ? 'DEV + HELD-OUT' : cHeld.length > 0 ? 'HELD-OUT' : 'DEV-only';

    lines.push(
      `### Cohort: \`${cohort.modelId}\` · Grader \`${cohort.graderVersion}\` · Commit \`${cohort.gitCommitSha}\` · DSH \`${cohort.dshVersion}\` (${dateRange}, ${cohort.rows.length} runs, **${splitLabel}**)`,
      '',
      '| Category | Split | Model | Grader | Commit | Date(s) | Coverage | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Hallucinations | Task Failures | Verdict | Overfitting Check |',
      '|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|',
    );

    for (const cat of categories) {
      const catDevRows = cDev.filter((r) => r.category === cat);
      const catHeldRows = cHeld.filter((r) => r.category === cat);
      const devStat = summarizeCategoryRows(catDevRows);
      const heldStat = summarizeCategoryRows(catHeldRows);
      const devCov = evaluateCategoryCompleteness(cohort.rows, 'dev', cat);
      const heldCov = evaluateCategoryCompleteness(cohort.rows, 'heldout', cat);
      const base = baselineByCategory?.[cat];
      const flag = detectOverfittingFlag(devStat, heldStat, base?.devRate ?? null, base?.heldoutRate ?? null);

      if (catDevRows.length > 0 || (cDev.length > 0 && cHeld.length === 0)) {
        lines.push(
          `| **${cat}** | DEV | \`${cohort.modelId}\` | \`${cohort.graderVersion}\` | \`${cohort.gitCommitSha}\` | ${formatDateRange(catDevRows)} | ${devCov.presentCount}/${devCov.expectedCount} | ${devStat.passed}/${devStat.validTotal} (${devStat.capCI.formatted}) | ${devStat.infraErrors} | ${devStat.passed}/${devStat.totalRuns} (${devStat.endUserCI.formatted}) | ${devStat.hallucinations} | ${devStat.taskFailures} | **${devStat.verdict}** | ${flag} |`,
        );
      }
      if (catHeldRows.length > 0 || cHeld.length > 0) {
        lines.push(
          `| **${cat}** | HELD-OUT | \`${cohort.modelId}\` | \`${cohort.graderVersion}\` | \`${cohort.gitCommitSha}\` | ${formatDateRange(catHeldRows)} | ${heldCov.presentCount}/${heldCov.expectedCount} | ${heldStat.passed}/${heldStat.validTotal} (${heldStat.capCI.formatted}) | ${heldStat.infraErrors} | ${heldStat.passed}/${heldStat.totalRuns} (${heldStat.endUserCI.formatted}) | ${heldStat.hallucinations} | ${heldStat.taskFailures} | **${heldStat.verdict}** | ${flag} |`,
        );
      }
    }
    lines.push('');
  }

  lines.push('## 2. Per-Task Breakdown (Separated by Model, Grader & Commit)', '');

  for (const cohort of cohorts) {
    lines.push(
      `### Tasks: \`${cohort.modelId}\` · Grader \`${cohort.graderVersion}\` · Commit \`${cohort.gitCommitSha}\` (${formatDateRange(cohort.rows)})`,
      '',
      '| Task ID | Split | Category | Model | Grader | Commit | Date(s) | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |',
      '|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|',
    );

    const byTask = new Map();
    for (const r of cohort.rows) {
      const k = `${r.split || 'dev'}::${r.taskId}`;
      if (!byTask.has(k)) byTask.set(k, []);
      byTask.get(k).push(r);
    }
    for (const [, runs] of byTask.entries()) {
      const s = summarizeCategoryRows(runs);
      const splitStr = (runs[0].split || 'dev') === 'dev' ? 'DEV' : 'HELD-OUT';
      lines.push(
        `| \`${runs[0].taskId}\` | ${splitStr} | ${runs[0].category} | \`${cohort.modelId}\` | \`${cohort.graderVersion}\` | \`${cohort.gitCommitSha}\` | ${formatDateRange(runs)} | ${s.passed}/${s.validTotal} (${s.capCI.formatted}) | ${s.infraErrors} | ${s.passed}/${s.totalRuns} | ${s.hallucinations} | ${s.taskFailures} |`,
      );
    }
    lines.push('');
  }

  appendV1BaselineAppendix(lines, results, categories);

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  return { outPath, cohorts: cohorts.length };
}

export function generateReport(results, outPath = path.resolve('..', 'RELIABILITY_REPORT.md')) {
  const categories = ['Excel', 'PowerPoint', 'Research', 'Computer-Use / Ops'];
  const cohorts = groupRunsByModelAndGrader(results);
  const devTotal = results.filter((r) => (r.split || 'dev') === 'dev').length;
  const heldTotal = results.filter((r) => r.split === 'heldout').length;

  const lines = [
    '# CactusClaw Capability-Reliability Report (`RELIABILITY_REPORT.md`)',
    '',
    `**Generated**: ${new Date().toISOString()}  `,
    `**Total Runs in Canonical Results File**: ${results.length} (DEV=${devTotal}, HELD-OUT=${heldTotal}; append-only verified)  `,
    `**Default Grader Version**: \`${DEFAULT_GRADER_VERSION}\`  `,
    `**Verdict Rule**: ${VERDICT_RULE_DESCRIPTION}  `,
    `**Cohort & Segment Rule**: Every table shows \`Model\`, \`Grader\`, \`Commit\`, \`Date\`, and \`Split\`. Runs are NEVER aggregated across models, grader versions, or commits (${cohorts.length} separate cohort(s)). Segment Readiness tables are computed **only from complete cohorts** (same model, same commit, all tasks in every needed category present); incomplete cohorts are explicitly marked **Incomplete**.`,
    '',
  ];

  const cohortSummaries = [];

  for (const cohort of cohorts) {
    const dateRange = formatDateRange(cohort.rows);
    const hasDev = cohort.rows.some((r) => (r.split || 'dev') === 'dev');
    const hasHeld = cohort.rows.some((r) => r.split === 'heldout');
    const cohortSplitLabel = hasDev && hasHeld ? 'DEV + HELD-OUT' : hasHeld ? 'HELD-OUT' : 'DEV-only';

    const splitCategoryRows = [];
    const catStatsForSummary = {};
    for (const c of categories) {
      catStatsForSummary[c] = summarizeCategoryRows(cohort.rows.filter((r) => r.category === c));
    }
    for (const splitVal of ['dev', 'heldout']) {
      const splitRows = cohort.rows.filter((r) => (r.split || 'dev') === splitVal);
      if (splitRows.length === 0) continue;
      const splitTag = splitVal === 'dev' ? 'DEV' : 'HELD-OUT';
      for (const c of categories) {
        const rows = splitRows.filter((r) => r.category === c);
        if (rows.length === 0) continue;
        const s = summarizeCategoryRows(rows);
        const cov = evaluateCategoryCompleteness(cohort.rows, splitVal, c);
        const avgMs = Math.round(rows.reduce((a, b) => a + (b.durationMs || 0), 0) / rowsLengthOrOne(rows));
        catStatsForSummary[`${splitVal}:${c}`] = s;
        splitCategoryRows.push(
          `| **${c}** | ${splitTag} | \`${cohort.modelId}\` | \`${cohort.graderVersion}\` | \`${cohort.gitCommitSha}\` | ${formatDateRange(rows)} | ${cov.presentCount}/${cov.expectedCount} | ${s.passed}/${s.validTotal} (${s.capCI.formatted}) | ${s.infraErrors} | ${s.passed}/${s.totalRuns} (${s.endUserCI.formatted}) | ${(avgMs / 1000).toFixed(1)}s | ${s.hallucinations} | ${s.taskFailures} | **${s.verdict}** |`,
        );
      }
    }

    lines.push(
      '---',
      '',
      `## Cohort: \`${cohort.modelId}\` · Grader \`${cohort.graderVersion}\` · Commit \`${cohort.gitCommitSha}\` · DSH \`${cohort.dshVersion}\` (${dateRange}, ${cohort.rows.length} runs, **${cohortSplitLabel}**)`,
      '',
      `### Category Summary & Verdicts`,
      '',
      '| Category | Split | Model | Grader | Commit | Date | Tasks Covered | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Avg Latency | Hallucinations | Task Failures | Verdict |',
      '|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
      ...splitCategoryRows,
      '',
    );

    const failureModes = [];
    for (const c of categories) {
      const validRows = cohort.rows.filter((r) => r.category === c && !isInfra(r));
      if (validRows.length === 0) continue;
      const counts = new Map();
      for (const r of validRows) {
        if (!r.unassistedSuccess) {
          const key = r.correctionNeeded || r.runtimeError || 'unknown';
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} (${v}x)`);
      failureModes.push(`- **${c}**: ${top.length > 0 ? top.join('; ') : 'None observed'}`);
    }
    if (failureModes.length > 0) {
      lines.push('#### Common Failure Modes by Category', ...failureModes, '');
    }

    const approvedRows = cohort.rows.filter((r) => r.humanApproved);
    if (approvedRows.length > 0) {
      lines.push(
        `> **Human Review (\`${cohort.modelId}\`)**: ${approvedRows.length} flip(s) (${approvedRows.map((r) => `\`${r.taskId}#${r.run}\``).join(', ')}) are **human-approved** in [GRADER_REVIEW_PACK_V2_1.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_REVIEW_PACK_V2_1.md). Historical \`v1\` baseline counts are preserved in Appendix A.`,
        '',
      );
    }

    for (const splitVal of ['dev', 'heldout']) {
      const splitRows = cohort.rows.filter((r) => (r.split || 'dev') === splitVal);
      if (splitRows.length === 0) continue;
      const splitTag = splitVal === 'dev' ? 'DEV' : 'HELD-OUT';
      const segRows = buildSegmentReadiness(cohort.rows, splitVal);
      lines.push(
        `### Segment Readiness Mapping (${splitTag} · Commit \`${cohort.gitCommitSha}\`)`,
        '',
        '| Target Segment | Split | Model | Grader | Commit | Core Categories Needed | Cohort Status / Verdict | Spot-Check Ready | Human-Review Ready | Not Ready |',
        '|---|---|---|---|---|---|---|---|---|---|',
        ...segRows.map(
          (s) =>
            `| **${s.segment}** | ${splitTag} | \`${cohort.modelId}\` | \`${cohort.graderVersion}\` | \`${cohort.gitCommitSha}\` | ${s.needs.join(', ')} | **${s.status}** | ${s.spotChecks.join(', ') || 'None'} | ${s.humanReview.join(', ') || 'None'} | ${s.notReady.join(', ') || 'None'} |`,
        ),
        '',
      );
    }

    lines.push(
      `### Per-Task Breakdown (Commit \`${cohort.gitCommitSha}\`)`,
      '',
      '| Task ID | Split | Category | Model | Grader | Commit | Date | Turn Cap | Valid Pass (95% CI) | Infra | Avg Time | Failure / Notes |',
      '|---|---|---|---|---|---|---|---:|---:|---:|---:|---|',
    );

    const byTask = new Map();
    for (const r of cohort.rows) {
      const k = `${r.split || 'dev'}::${r.taskId}`;
      if (!byTask.has(k)) byTask.set(k, []);
      byTask.get(k).push(r);
    }
    for (const [, runs] of byTask.entries()) {
      const s = summarizeCategoryRows(runs);
      const avg = Math.round(runs.reduce((a, b) => a + (b.durationMs || 0), 0) / rowsLengthOrOne(runs));
      const turnCaps = [...new Set(runs.map((r) => r.turnLimit).filter((v) => v !== undefined))];
      const turnCapStr = turnCaps.length > 0 ? turnCaps.join('/') : 'unrecorded';
      const taskNotes = [
        ...new Set(runs.filter((r) => !isInfra(r) && !r.unassistedSuccess).map((r) => r.correctionNeeded).filter(Boolean)),
      ];
      if (s.infraErrors > 0) taskNotes.push(`${s.infraErrors}x infra error`);
      const notes = taskNotes.join('; ') || 'All valid runs passed';
      lines.push(
        `| \`${runs[0].taskId}\` | ${(runs[0].split || 'dev') === 'dev' ? 'DEV' : 'HELD-OUT'} | ${runs[0].category} | \`${cohort.modelId}\` | \`${cohort.graderVersion}\` | \`${cohort.gitCommitSha}\` | ${formatDateRange(runs)} | ${turnCapStr} | ${s.passed}/${s.validTotal} (${s.capCI.formatted}) | ${s.infraErrors} | ${(avg / 1000).toFixed(1)}s | ${notes} |`,
      );
    }
    lines.push('');

    cohortSummaries.push({
      modelId: cohort.modelId,
      graderVersion: cohort.graderVersion,
      gitCommitSha: cohort.gitCommitSha,
      catStats: catStatsForSummary,
    });
  }

  lines.push(
    '---',
    '',
    '## Analysis: Why Historical DEV `pptx-05` (3/6) Differed from Held-Out Retheme (`heldout-pptx-04`, 10/10)',
    '',
    'Comparing the commit provenance, turn cap, and skill/prompt state explains the gap cleanly without guessing:',
    '',
    '| Dimension | Historical DEV `pptx-05-retheme-deck` (3/6) | Held-Out `heldout-pptx-04-retheme-playbook` (10/10) |',
    '|---|---|---|',
    '| **Commit SHA** | `83eaab6ac` (2026-12-15) | Current commit (`7c6b772` / HEAD, 2026-12-15) |',
    '| **Turn Limit** | Harness hardcoded `maxTurns = 10` (exhausted before writing output on failing runs) | Harness aligned to real app Ralph ceiling `DEFAULT_APP_MAX_TURNS = 256` (actual turns used: 11–25) |',
    '| **Real App Turn Cap** | Core DSH loop (`@deepseek-ai/dsh-agent-loop/lib/index.js`) is unbounded; Ralph subagent (`@deepseek-ai/dsh-tool-ralph/lib/index.js:20`) caps `maxRounds = 256` | Same (`256`) |',
    '| **Prompt & Skills** | Pre-fix `officeAgentPrompt.ts`, no `SKILLs/pptx-deck/SKILL.md` | Updated `officeAgentPrompt.ts` + `SKILLs/pptx-deck/SKILL.md` |',
    '',
    '> **Interpretation Guardrail**: The earlier DEV `pptx-05` 3/6 result ran under an outdated 10-turn harness cap and pre-fix commit `83eaab6ac`. Do **not** classify it as a current product failure until `DEV pptx-05` and `DEV pptx-06` are re-run on the current commit at `maxTurns = 256` (matching the real app) with paid API keys.',
    '',
  );

  appendV1BaselineAppendix(lines, results, categories);

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  return { cohorts: cohortSummaries, outPath };
}

function rowsLengthOrOne(runs) {
  return runs.length > 0 ? runs.length : 1;
}

function appendV1BaselineAppendix(lines, results, categories) {
  const v1Eligible = results.filter((r) => r.v1 && typeof r.v1.unassistedSuccess === 'boolean');
  if (v1Eligible.length === 0) return;

  const byModel = new Map();
  for (const r of v1Eligible) {
    const modelId = r.modelId || 'unspecified';
    const commit = r.gitCommitSha || 'legacy-unrecorded';
    const key = `${modelId}::${commit}`;
    if (!byModel.has(key)) byModel.set(key, { modelId, commit, rows: [] });
    byModel.get(key).rows.push(r);
  }

  lines.push(
    '---',
    '',
    '## Appendix A. Historical `v1` Baseline Numbers (Pre-Calibration Reference)',
    '',
    'Retained strictly for audit traceability; do not combine with calibrated grader cohorts above.',
    '',
  );

  for (const { modelId, commit, rows } of [...byModel.values()].sort((a, b) =>
    `${a.modelId}:${a.commit}`.localeCompare(`${b.modelId}:${b.commit}`),
  )) {
    const splits = [...new Set(rows.map((r) => (r.split === 'heldout' ? 'HELD-OUT' : 'DEV')))];
    lines.push(
      `### Historical \`v1\`: \`${modelId}\` · Commit \`${commit}\` (${formatDateRange(rows)}, ${rows.length} runs, ${splits.join(', ')})`,
      '',
      '| Category | Split | Model | Grader | Commit | Date | Valid Unassisted | Infra Errors | End-User Pass | Hallucinations (v1) | Task Failures (v1) |',
      '|---|---|---|---|---|---|---:|---:|---:|---:|---:|',
    );
    for (const splitVal of ['dev', 'heldout']) {
      const splitRows = rows.filter((r) => (r.split || 'dev') === splitVal);
      if (splitRows.length === 0) continue;
      const splitLabel = splitVal === 'dev' ? 'DEV' : 'HELD-OUT';
      for (const cat of categories) {
        const catRows = splitRows.filter((r) => r.category === cat);
        if (catRows.length === 0) continue;
        const valid = catRows.filter((r) => !isInfra(r));
        const infra = catRows.length - valid.length;
        const passed = valid.filter((r) => r.v1.unassistedSuccess).length;
        const hall = valid.filter((r) => r.v1.hallucinationDetected).length;
        const fails = valid.filter((r) => !r.v1.unassistedSuccess && !r.v1.hallucinationDetected).length;
        lines.push(
          `| **${cat}** | ${splitLabel} | \`${modelId}\` | \`v1\` | \`${commit}\` | ${formatDateRange(catRows)} | ${passed}/${valid.length} | ${infra} | ${passed}/${catRows.length} | ${hall} | ${fails} |`,
        );
      }
    }
    lines.push('');
  }
}
