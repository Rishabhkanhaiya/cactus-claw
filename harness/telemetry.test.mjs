import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_APP_MAX_TURNS,
  classifyFinalStatus,
  createTokenUsageTracker,
  formatToolCallTelemetry,
  persistRunTelemetry,
  sanitizeAndTruncate,
} from './telemetry.mjs';
import { parseArgs } from './runner.mjs';

test('parseArgs defaults maxTurns to DEFAULT_APP_MAX_TURNS (256) and grader to v2.2 and parses overrides', () => {
  const def = parseArgs([]);
  assert.equal(def.maxTurns, 256);
  assert.equal(def.grader, 'v2.2');
  const custom = parseArgs(['--max-turns=20', '--grader=v2.3', '--results-file=results/exp.json', '--run-subdir=cap-20']);
  assert.equal(custom.maxTurns, 20);
  assert.equal(custom.grader, 'v2.3');
  assert.equal(custom.resultsFile, 'results/exp.json');
  assert.equal(custom.runSubdir, 'cap-20');
});

test('DEFAULT_APP_MAX_TURNS matches DSH Ralph 256-round ceiling', () => {
  assert.equal(DEFAULT_APP_MAX_TURNS, 256);
});

test('sanitizeAndTruncate redacts credentials and caps oversized strings safely', () => {
  const big = 'x'.repeat(2500);
  const clean = sanitizeAndTruncate({ api_key: 'tvly-secret-123', scriptPath: 'build.cjs', content: big }, 200);
  assert.equal(clean.api_key, '[REDACTED]');
  assert.equal(clean.scriptPath, 'build.cjs');
  assert.match(clean.content, /\[truncated \d+ chars\]/);
  assert.ok(clean.content.length < 300);
});

test('createTokenUsageTracker sums prompt, candidates, cached, thinking, and total tokens across turns', () => {
  const tracker = createTokenUsageTracker();
  tracker.add({ promptTokenCount: 1000, candidatesTokenCount: 150, cachedContentTokenCount: 200, thoughtsTokenCount: 40, totalTokenCount: 1190 });
  tracker.add({ promptTokenCount: 1400, candidatesTokenCount: 250, totalTokenCount: 1650 });
  assert.deepEqual(tracker.snapshot(), {
    inputTokens: 2400,
    outputTokens: 400,
    cachedTokens: 200,
    thinkingTokens: 40,
    totalTokens: 2840,
    callsWithUsage: 2,
  });
});

test('classifyFinalStatus distinguishes infra_error, runtime_error, turn_limit_exhausted, and completed', () => {
  assert.equal(classifyFinalStatus({ infraError: true, runtimeError: 'Gemini HTTP 429', hitTurnLimit: false, completedWithoutFinalText: true }), 'infra_error');
  assert.equal(classifyFinalStatus({ infraError: false, runtimeError: 'empty_model_response', hitTurnLimit: false, completedWithoutFinalText: true }), 'runtime_error');
  assert.equal(classifyFinalStatus({ infraError: false, runtimeError: 'none', hitTurnLimit: true, completedWithoutFinalText: true }), 'turn_limit_exhausted');
  assert.equal(classifyFinalStatus({ infraError: false, runtimeError: 'none', hitTurnLimit: false, completedWithoutFinalText: false }), 'completed');
});

test('persistRunTelemetry writes complete telemetry.json with tool calls and relative path', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'telemetry-test-'));
  const runDir = path.join(root, 'runs', 'sample-task', 'run-1');
  const tc = formatToolCallTelemetry({
    turn: 1,
    name: 'write_file',
    args: { filePath: 'out.cjs', content: 'A'.repeat(2000) },
    result: { ok: true, bytes: 2000 },
    durationMs: 12,
  });
  const payload = {
    taskId: 'sample-task',
    modelId: 'gemini-3.5-flash-lite',
    graderVersion: 'v2.2',
    date: '2026-12-16',
    turnCount: 3,
    turnLimit: 256,
    finalStatus: 'completed',
    tokenUsage: { inputTokens: 100, outputTokens: 20, cachedTokens: 0, thinkingTokens: 0, totalTokens: 120, callsWithUsage: 3 },
    toolCalls: [tc],
  };
  const rel = persistRunTelemetry(runDir, root, payload);
  assert.equal(rel, 'runs/sample-task/run-1/telemetry.json');
  const disk = JSON.parse(fs.readFileSync(path.join(runDir, 'telemetry.json'), 'utf8'));
  assert.equal(disk.turnCount, 3);
  assert.equal(disk.turnLimit, 256);
  assert.equal(disk.toolCalls.length, 1);
  assert.match(disk.toolCalls[0].args.content, /\[truncated \d+ chars\]/);
  fs.rmSync(root, { recursive: true, force: true });
});
