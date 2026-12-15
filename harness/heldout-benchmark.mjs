import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import ExcelJS from 'exceljs';

import { createDelegationAdmission, DELEGATE_MAX_ACTIVE_PER_ROOT } from '../dsh-bundles/lobsterai-host/plugins/agent-delegation-helpers.mjs';
import { CASES } from './fixtures_heldout/benchmark-ladder.mjs';
import { githubFixtureToDigest, notionFixtureToReport } from './workflow-fixtures.mjs';

const { values } = parseArgs({ options: { repetitions: { type: 'string', default: '20' }, output: { type: 'string' } } });
const repetitions = Number(values.repetitions);
if (!Number.isInteger(repetitions) || repetitions < 1 || !values.output) throw new Error('Use --output <new JSON file> and optional --repetitions <positive integer>');
const evidenceUrl = (label) => `https://${label}.example.test/verified-weekly-record`;
const utcDay = (week, offset) => new Date(Date.parse(`${week}T00:00:00Z`) + offset * 86_400_000).toISOString();
const fixtureHash = createHash('sha256').update(await fs.readFile(new URL('./fixtures_heldout/benchmark-ladder.mjs', import.meta.url))).digest('hex');

function researchFixture(fixture, check) {
  // The same fixture-only evidence source is used by both modes. Includes one stale and one off-topic record.
  const records = fixture.evidence.map(([id, host, successes, observations]) => ({
    id, source: evidenceUrl(host), successes, observations, week: fixture.week, topic: fixture.id,
  }));
  const searched = [
    { ...records[0], id: 'stale', week: utcDay(fixture.week, -7).slice(0, 10), successes: 0 },
    ...records,
    { ...records[1], id: 'unrelated', source: evidenceUrl('different-topic'), topic: 'another-task' },
  ];
  const selected = searched.filter((item) => item.week === fixture.week && item.topic === fixture.id);
  check('current and relevant sources only', () => assert.deepEqual(selected.map(({ id }) => id), fixture.expected.ids));
  check('independent source origins', () => assert.equal(new Set(selected.map(({ source }) => new URL(source).origin)).size, fixture.expected.ids.length));
  return selected;
}

async function buildMetricsWorkbook(fixture, records, dir, check) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Evidence', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: 'Source ID', width: 14 }, { header: 'Successes', width: 14 }, { header: 'Observations', width: 16 },
    { header: 'Rate', width: 12 }, { header: 'Source URL', width: 56 },
  ];
  sheet.getRow(1).font = { bold: true };
  for (const item of records) {
    const row = sheet.addRow([item.id, item.successes, item.observations, null, { text: item.source, hyperlink: item.source }]);
    row.getCell(4).value = { formula: `B${row.number}/C${row.number}`, result: item.successes / item.observations };
    row.getCell(4).numFmt = '0.00%';
  }
  const totalRow = sheet.addRow(['Total']);
  const last = totalRow.number - 1;
  const successes = records.reduce((count, item) => count + item.successes, 0);
  const observations = records.reduce((count, item) => count + item.observations, 0);
  totalRow.getCell(2).value = { formula: `SUM(B2:B${last})`, result: successes };
  totalRow.getCell(3).value = { formula: `SUM(C2:C${last})`, result: observations };
  totalRow.getCell(4).value = { formula: `B${totalRow.number}/C${totalRow.number}`, result: successes / observations };
  totalRow.getCell(4).numFmt = '0.00%';
  const file = path.join(dir, 'evidence.xlsx');
  await workbook.xlsx.writeFile(file);

  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.readFile(file);
  const actual = reopened.getWorksheet('Evidence');
  check('workbook structure and formatting', () => {
    assert.equal(reopened.worksheets.length, 1);
    assert.equal(actual.rowCount, fixture.expected.ids.length + 2);
    assert.equal(actual.getCell('A1').font.bold, true);
    assert.equal(actual.views[0].state, 'frozen');
    assert.equal(actual.getCell(`D${totalRow.number}`).numFmt, '0.00%');
  });
  check('worksheet source URLs and all row formulas', () => {
    for (const [index, [id, host, sourceSuccesses, sourceObservations]] of fixture.evidence.entries()) {
      const n = index + 2;
      assert.equal(actual.getCell(`A${n}`).value, id);
      assert.equal(actual.getCell(`B${n}`).value, sourceSuccesses);
      assert.equal(actual.getCell(`C${n}`).value, sourceObservations);
      assert.equal(actual.getCell(`E${n}`).hyperlink, evidenceUrl(host));
      assert.equal(actual.getCell(`D${n}`).formula, `B${n}/C${n}`);
      assert.equal(actual.getCell(`D${n}`).result, sourceSuccesses / sourceObservations);
    }
  });
  check('total formulas and independently reconciled caches', () => {
    assert.equal(actual.getCell(`B${totalRow.number}`).formula, `SUM(B2:B${last})`);
    assert.equal(actual.getCell(`C${totalRow.number}`).formula, `SUM(C2:C${last})`);
    assert.equal(actual.getCell(`D${totalRow.number}`).formula, `B${totalRow.number}/C${totalRow.number}`);
    assert.equal(actual.getCell(`B${totalRow.number}`).result, fixture.expected.successes);
    assert.equal(actual.getCell(`C${totalRow.number}`).result, fixture.expected.observations);
    assert.equal(actual.getCell(`D${totalRow.number}`).result, fixture.expected.successes / fixture.expected.observations);
  });
}

function notionInput(records) {
  return { has_more: false, results: records.map(({ id, successes, observations, source }) => ({
    id, type: 'paragraph', paragraph: { rich_text: [{ plain_text: `${successes}/${observations} observations succeeded. Source ${source}` }] },
  })) };
}

function issueInput(fixture) {
  const issue = (offset, day, state = 'open') => ({
    number: fixture.issueBase + offset, title: `Synthetic issue ${offset}`, updated_at: utcDay(fixture.week, day), state,
  });
  return [issue(0, 0), issue(0, 2, 'closed'), issue(4, 6), issue(8, 7), { ...issue(9, 2), pull_request: {} }];
}

async function checkPresentation(records, dir, check) {
  const result = await notionFixtureToReport(notionInput(records), dir);
  check('presentation matches source IDs, metrics and URLs on each slide', () => assert.equal(result.verifiedFindings, records.length));
}

async function checkDigest(fixture, dir, check) {
  const result = await githubFixtureToDigest(issueInput(fixture), fixture.week, dir);
  const digest = await fs.readFile(result.digest, 'utf8');
  check('digest excludes the duplicate, PR and next-week rows', () => {
    assert.equal(result.verifiedIssues, fixture.expected.issueIds.length);
    assert.deepEqual([...digest.matchAll(/^- #(\d+) /gm)].map((match) => Number(match[1])), fixture.expected.issueIds);
    assert.match(digest, /1 closed · 1 open/);
  });
}

async function settleTogether(tasks) {
  const results = await Promise.allSettled(tasks.map((task) => task()));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
}

const LEVELS = {
  async 'single-deliverable'(fixture, dir, check) {
    const csv = `case,successes,observations\n${fixture.id},${fixture.evidence.reduce((n, row) => n + row[2], 0)},${fixture.evidence.reduce((n, row) => n + row[3], 0)}\n`;
    const file = path.join(dir, 'summary.csv');
    await fs.writeFile(file, csv);
    const saved = await fs.readFile(file, 'utf8');
    check('one readable CSV with the exact fixture totals', () => assert.equal(saved, `case,successes,observations\n${fixture.id},${fixture.expected.successes},${fixture.expected.observations}\n`));
    return { expectedDeliverables: 1 };
  },
  async 'research-to-office'(fixture, dir, check) {
    const records = researchFixture(fixture, check);
    await buildMetricsWorkbook(fixture, records, dir, check);
    return { expectedDeliverables: 1 };
  },
  async 'bounded-agent-fixtures'(fixture, dir, check, mode) {
    const records = researchFixture(fixture, check);
    const admit = createDelegationAdmission();
    const signal = new AbortController().signal;
    let active = 0;
    let peak = 0;
    const specialists = [
      () => buildMetricsWorkbook(fixture, records, dir, check),
      () => checkPresentation(records, dir, check),
      () => checkDigest(fixture, dir, check),
    ];
    const run = async (task) => {
      const activation = await admit(fixture.id, signal, async () => {
        active++;
        peak = Math.max(peak, active);
        // Yield once so independent fixture roles exercise real overlapping admission.
        const result = delay(0).then(task).finally(() => { active--; });
        return { result, dispose: async () => { await result; } };
      });
      return activation.result;
    };
    if (mode === 'serial') {
      for (const task of specialists) await run(task);
    } else {
      await settleTogether(specialists.map((task) => () => run(task)));
    }
    check('bounded specialist admission and completed roles', () => {
      assert.equal(peak, mode === 'serial' ? 1 : DELEGATE_MAX_ACTIVE_PER_ROOT);
      assert.equal(active, 0);
    });
    return { expectedDeliverables: 5, peakActive: peak };
  },
  async 'cross-tool-fixtures'(fixture, dir, check, mode) {
    const records = researchFixture(fixture, check);
    if (mode === 'serial') {
      await checkPresentation(records, dir, check);
      await checkDigest(fixture, dir, check);
    } else {
      await settleTogether([() => checkPresentation(records, dir, check), () => checkDigest(fixture, dir, check)]);
    }
    return { expectedDeliverables: 4 };
  },
};

async function exercise(level, fixture, mode, batch) {
  const checks = [];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'heldout-ladder-'));
  const start = performance.now();
  const cpuAtStart = process.cpuUsage();
  let result;
  let error;
  const check = (name, assertion) => {
    try {
      assertion();
      checks.push({ name, passed: true });
    } catch (failure) {
      checks.push({ name, passed: false });
      throw failure;
    }
  };
  try {
    result = await LEVELS[level](fixture, dir, check, mode);
  } catch (failure) {
    error = String(failure);
  }
  const elapsedMs = performance.now() - start;
  const { user, system } = process.cpuUsage(cpuAtStart);
  await fs.rm(dir, { recursive: true, force: true });
  return { level, fixture: fixture.id, mode, batch, passed: !error, checks, error, elapsedMs,
    cpuMs: (user + system) / 1000, verifiedDeliverables: error ? 0 : result.expectedDeliverables, peakActive: result?.peakActive };
}

function summarize(runs) {
  const samples = runs.map(({ elapsedMs }) => elapsedMs).sort((a, b) => a - b);
  const cpu = runs.reduce((sum, run) => sum + run.cpuMs, 0);
  const deliverables = runs.reduce((sum, run) => sum + run.verifiedDeliverables, 0);
  const quantile = (fraction) => Math.round(samples[Math.ceil(samples.length * fraction) - 1] * 100) / 100;
  const middle = Math.floor(samples.length / 2);
  const median = samples.length % 2 ? samples[middle] : (samples[middle - 1] + samples[middle]) / 2;
  return { trials: runs.length, passes: runs.filter(({ passed }) => passed).length, medianMs: Math.round(median * 100) / 100,
    p95Ms: runs.length >= 100 ? quantile(0.95) : null, verifiedDeliverables: deliverables,
    hostCpuMsPerVerifiedDeliverable: deliverables ? Math.round(cpu / deliverables * 100) / 100 : null,
    externalFeesUsdPerVerifiedDeliverable: deliverables ? 0 : null };
}

const trials = [];
const startedAt = new Date().toISOString();
for (let batch = 0; batch < repetitions; batch++) {
  for (const [i, fixture] of CASES.entries()) {
    for (const level of Object.keys(LEVELS)) {
      const modes = (batch + i) % 2 === 0 ? ['serial', 'parallel'] : ['parallel', 'serial'];
      for (const mode of modes) trials.push(await exercise(level, fixture, mode, batch));
    }
  }
}
const summary = Object.fromEntries(Object.keys(LEVELS).map((level) => [level, Object.fromEntries(
  ['serial', 'parallel'].map((mode) => [mode, summarize(trials.filter((run) => run.level === level && run.mode === mode))]),
)]));
const report = { startedAt, node: process.version, platform: process.platform, fixtureHash, repetitions,
  execution: 'Deterministic offline fixtures with no model, live research or MCP transport', externalFeesUsd: 0,
  liveModelCostsUsd: null, pricedHostCostUsd: null, workbookFormulaEngine: null, summary, trials };
await fs.writeFile(path.resolve(values.output), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
console.log(JSON.stringify(summary, null, 2));
if (trials.some(({ passed }) => !passed)) process.exitCode = 1;
