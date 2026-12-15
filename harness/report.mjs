import fs from 'node:fs';
import path from 'node:path';

function verdictForCategory(unassistedCount, totalRuns, hallucinationCount) {
  const rate = totalRuns > 0 ? unassistedCount / totalRuns : 0;
  if (rate >= 0.85 && hallucinationCount === 0) return 'Reliable enough to sell on';
  if (rate >= 0.5) return 'Works but needs human review every time';
  return 'Not ready';
}

export function generateReport(results, outPath = path.resolve('..', 'RELIABILITY_REPORT.md')) {
  const categories = ['Excel', 'PowerPoint', 'Research', 'Computer-Use / Ops'];
  const catStats = {};

  for (const cat of categories) {
    const rows = results.filter((r) => r.category === cat);
    const total = rows.length;
    const passed = rows.filter((r) => r.unassistedSuccess).length;
    const hallucinations = rows.filter((r) => r.hallucinationDetected).length;
    const errors = rows.filter((r) => r.runtimeError && r.runtimeError !== 'none').length;
    const avgMs = total > 0 ? Math.round(rows.reduce((a, b) => a + b.durationMs, 0) / total) : 0;

    const failureCounts = new Map();
    for (const r of rows) {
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
      passed,
      pct: total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0',
      hallucinations,
      errors,
      avgMs,
      topFailures,
      verdict: verdictForCategory(passed, total, hallucinations),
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
    '| Category | Unassisted Completion | Avg Latency | Hallucinations | Crashes/Errors | Verdict |',
    '|---|---:|---:|---:|---:|---|',
    ...categories.map((c) => {
      const s = catStats[c];
      return `| **${c}** | ${s.passed}/${s.total} (${s.pct}%) | ${(s.avgMs / 1000).toFixed(1)}s | ${s.hallucinations} | ${s.errors} | **${s.verdict}** |`;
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
    const okCount = runs.filter((r) => r.unassistedSuccess).length;
    const avg = Math.round(runs.reduce((a, b) => a + b.durationMs, 0) / runs.length);
    const notes = [...new Set(runs.filter((r) => !r.unassistedSuccess).map((r) => r.correctionNeeded))].join('; ') || 'All runs clean';
    lines.push(`| \`${taskId}\` | ${runs[0].category} | ${okCount}/${runs.length} | ${(avg / 1000).toFixed(1)}s | ${notes} |`);
  }

  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  return { catStats, rankedSegments, outPath };
}
