import fs from 'node:fs';
import path from 'node:path';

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

export function summarizeCategoryRows(rows) {
  const infraRows = rows.filter((r) => isInfra(r));
  const validRows = rows.filter((r) => !isInfra(r));
  const totalRuns = rows.length;
  const validTotal = validRows.length;
  const passed = validRows.filter((r) => r.unassistedSuccess).length;
  const hallucinations = validRows.filter((r) => r.hallucinationDetected).length;
  const taskFailures = validRows.filter((r) => !r.unassistedSuccess && !r.hallucinationDetected).length;
  const capCI = wilsonConfidenceInterval(passed, validTotal);
  const endUserCI = wilsonConfidenceInterval(passed, totalRuns);
  return {
    totalRuns,
    validTotal,
    infraErrors: infraRows.length,
    passed,
    hallucinations,
    taskFailures,
    capCI,
    endUserCI,
    verdict: verdictForCategory(passed, validTotal, hallucinations, infraRows.length),
  };
}

export function detectOverfittingFlag(devStat, heldoutStat, baselineDevRate = null, baselineHeldoutRate = null) {
  if (!heldoutStat || heldoutStat.validTotal === 0) return 'No held-out runs yet';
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

  const lines = [
    '# CactusClaw DEV vs HELD-OUT Evaluation Report (`EVAL_REPORT.md`)',
    '',
    `**Generated**: ${new Date().toISOString()}  `,
    `**Total Runs**: ${results.length} (DEV=${devRowsAll.length}, HELD-OUT=${heldRowsAll.length})`,
    '',
    '## 1. Side-by-Side Category Comparison (95% Wilson CI)',
    '',
    '| Category | Split | Valid Unassisted (95% CI) | Infra Errors | End-User Success Rate (95% CI) | Hallucinations | Task Failures | Overfitting Check |',
    '|---|---|---:|---:|---:|---:|---:|---|',
  ];

  for (const cat of categories) {
    const devStat = summarizeCategoryRows(devRowsAll.filter((r) => r.category === cat));
    const heldStat = summarizeCategoryRows(heldRowsAll.filter((r) => r.category === cat));
    const base = baselineByCategory?.[cat];
    const flag = detectOverfittingFlag(devStat, heldStat, base?.devRate ?? null, base?.heldoutRate ?? null);

    lines.push(
      `| **${cat}** | DEV | ${devStat.passed}/${devStat.validTotal} (${devStat.capCI.formatted}) | ${devStat.infraErrors} | ${devStat.passed}/${devStat.totalRuns} (${devStat.endUserCI.formatted}) | ${devStat.hallucinations} | ${devStat.taskFailures} | ${flag} |`,
      `| **${cat}** | HELD-OUT | ${heldStat.passed}/${heldStat.validTotal} (${heldStat.capCI.formatted}) | ${heldStat.infraErrors} | ${heldStat.passed}/${heldStat.totalRuns} (${heldStat.endUserCI.formatted}) | ${heldStat.hallucinations} | ${heldStat.taskFailures} | ${flag} |`,
    );
  }

  lines.push(
    '',
    '## 2. Per-Task Breakdown',
    '',
    '| Task ID | Split | Category | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |',
    '|---|---|---|---:|---:|---:|---:|---:|',
  );

  const byTask = new Map();
  for (const r of results) {
    if (!byTask.has(r.taskId)) byTask.set(r.taskId, []);
    byTask.get(r.taskId).push(r);
  }
  for (const [taskId, runs] of byTask.entries()) {
    const s = summarizeCategoryRows(runs);
    lines.push(
      `| \`${taskId}\` | ${(runs[0].split || 'dev').toUpperCase()} | ${runs[0].category} | ${s.passed}/${s.validTotal} (${s.capCI.formatted}) | ${s.infraErrors} | ${s.passed}/${s.totalRuns} | ${s.hallucinations} | ${s.taskFailures} |`,
    );
  }

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  return { outPath };
}

function isInfra(r) {
  if (typeof r.infraError === 'boolean') return r.infraError;
  return /Gemini HTTP (429|503)|RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(r.runtimeError || '');
}

function verdictForCategory(unassistedCount, validRuns, hallucinationCount, infraErrors) {
  if (validRuns === 0 && infraErrors > 0) return 'Invalid (infra/quota error)';
  const rate = validRuns > 0 ? unassistedCount / validRuns : 0;
  if (rate >= 0.85 && hallucinationCount === 0) return 'Reliable enough to sell on';
  if (rate >= 0.5) return 'Works but needs human review every time';
  return 'Not ready';
}

export function generateReport(results, outPath = path.resolve('..', 'RELIABILITY_REPORT.md')) {
  const categories = ['Excel', 'PowerPoint', 'Research', 'Computer-Use / Ops'];
  const catStats = {};

  for (const cat of categories) {
    const rows = results.filter((r) => r.category === cat);
    const infraRows = rows.filter((r) => isInfra(r));
    const validRows = rows.filter((r) => !isInfra(r));
    const total = validRows.length;
    const passed = validRows.filter((r) => r.unassistedSuccess).length;
    const hallucinations = validRows.filter((r) => r.hallucinationDetected).length;
    const taskErrors = validRows.filter((r) => !r.unassistedSuccess).length;
    const avgMs = rows.length > 0 ? Math.round(rows.reduce((a, b) => a + b.durationMs, 0) / rows.length) : 0;

    const failureCounts = new Map();
    for (const r of validRows) {
      if (!r.unassistedSuccess) {
        const key = r.correctionNeeded || r.runtimeError || 'unknown';
        failureCounts.set(key, (failureCounts.get(key) || 0) + 1);
      }
    }
    const topFailures = [...failureCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([k, v]) => `${k} (${v}x)`);

    catStats[cat] = {
      total,
      rawTotal: rows.length,
      infraErrors: infraRows.length,
      passed,
      pct: total > 0 ? ((passed / total) * 100).toFixed(1) : 'N/A',
      hallucinations,
      taskErrors,
      avgMs,
      topFailures,
      verdict: verdictForCategory(passed, total, hallucinations, infraRows.length),
    };
  }

  const segmentRows = [
    {
      segment: 'Small Business Owners',
      needs: ['Computer-Use / Ops', 'Research'],
    },
    {
      segment: 'Marketing Agencies',
      needs: ['Research', 'Excel'],
    },
    {
      segment: 'Startup Founders',
      needs: ['Research', 'PowerPoint'],
    },
    {
      segment: 'Consultants / Analysts',
      needs: ['Excel', 'PowerPoint', 'Research'],
    },
  ].map((s) => {
    const reliable = s.needs.filter((c) => catStats[c]?.verdict === 'Reliable enough to sell on');
    const review = s.needs.filter((c) => catStats[c]?.verdict === 'Works but needs human review every time');
    const notReady = s.needs.filter((c) => catStats[c]?.verdict === 'Not ready');
    return { ...s, reliable, review, notReady };
  });

  const rankedSegments = [...segmentRows].sort(
    (a, b) =>
      b.reliable.length - a.reliable.length ||
      a.notReady.length - b.notReady.length ||
      b.review.length - a.review.length,
  );

  const lines = [
    '# CactusClaw Capability-Reliability Report (`RELIABILITY_REPORT.md`)',
    '',
    `**Generated**: ${new Date().toISOString()}  `,
    `**Total Runs Executed**: ${results.length} (real LLM + tool runs in isolated workspaces)`,
    '',
    '---',
    '',
    '## 1. Category Summary & Verdicts',
    '',
    '| Category | Valid Unassisted | Infra Errors (Excluded) | Avg Latency | Hallucinations | Task Failures | Verdict |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...categories.map((c) => {
      const s = catStats[c];
      const rateStr = s.total > 0 ? `${s.passed}/${s.total} (${s.pct}%)` : `0/0 (N/A)`;
      return `| **${c}** | ${rateStr} | ${s.infraErrors} | ${(s.avgMs / 1000).toFixed(1)}s | ${s.hallucinations} | ${s.taskErrors} | **${s.verdict}** |`;
    }),
    '',
    '### Common Failure Modes by Category',
    ...categories.map((c) => {
      const s = catStats[c];
      const modes = s.topFailures.length > 0 ? s.topFailures.join('; ') : 'None observed';
      return `- **${c}**: ${modes}`;
    }),
    '',
    '---',
    '',
    '## 2. Segment Readiness Mapping',
    '',
    '| Target Segment | Core Categories Needed | Reliable Today | Needs Human Review | Not Ready |',
    '|---|---|---|---|---|',
    ...segmentRows.map(
      (s) =>
        `| **${s.segment}** | ${s.needs.join(', ')} | ${s.reliable.join(', ') || 'None'} | ${s.review.join(', ') || 'None'} | ${s.notReady.join(', ') || 'None'} |`,
    ),
    '',
    '### Recommended First 1–2 Segments to Pursue',
    `1. **${rankedSegments[0].segment}** — strongest fit on currently reliable capabilities (${rankedSegments[0].reliable.join(', ') || 'review-assisted only'}).`,
    `2. **${rankedSegments[1].segment}** — second-best readiness (${rankedSegments[1].reliable.join(', ') || 'review-assisted only'}).`,
    '',
    '---',
    '',
    '## 3. Per-Task Breakdown',
    '',
    '| Task ID | Category | Unassisted | Avg Time | Failure / Notes |',
    '|---|---|---:|---:|---|',
  ];

  const byTask = new Map();
  for (const r of results) {
    if (!byTask.has(r.taskId)) byTask.set(r.taskId, []);
    byTask.get(r.taskId).push(r);
  }
  for (const [taskId, runs] of byTask.entries()) {
    const valid = runs.filter((r) => !isInfra(r));
    const infraCount = runs.length - valid.length;
    const okCount = valid.filter((r) => r.unassistedSuccess).length;
    const avg = Math.round(runs.reduce((a, b) => a + b.durationMs, 0) / runs.length);
    const taskNotes = [...new Set(valid.filter((r) => !r.unassistedSuccess).map((r) => r.correctionNeeded))];
    if (infraCount > 0) taskNotes.push(`${infraCount}x infra error (excluded)`);
    const notes = taskNotes.join('; ') || 'All runs clean';
    lines.push(`| \`${taskId}\` | ${runs[0].category} | ${okCount}/${valid.length} | ${(avg / 1000).toFixed(1)}s | ${notes} |`);
  }

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  return { catStats, rankedSegments, outPath };
}
