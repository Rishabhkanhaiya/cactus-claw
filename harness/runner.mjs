import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { TASKS } from './tasks.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { gradeTaskV2 } from './gradersV2.mjs';
import { gradeTaskV2_1 } from './gradersV2_1.mjs';
import { gradeTaskV2_2 } from './gradersV2_2.mjs';
import { gradeTaskV2_3 } from './gradersV2_3.mjs';
import { DEFAULT_GRADER_VERSION, generateEvalReport, generateReport } from './report.mjs';
import {
  DEFAULT_APP_MAX_TURNS,
  classifyFinalStatus,
  collectRunProvenance,
  createTokenUsageTracker,
  formatToolCallTelemetry,
  persistRunTelemetry,
} from './telemetry.mjs';

function loadEnvKey(name) {
  if (process.env[name]) return process.env[name].trim();
  const envPath = path.resolve('..', 'server', '.env');
  if (!fs.existsSync(envPath)) return '';
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const re = new RegExp(`^${name}=(.+)$`);
  for (const line of lines) {
    const m = re.exec(line.trim());
    if (m) return m[1].trim();
  }
  return '';
}

function requireGeminiApiKey() {
  const key = loadEnvKey('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY not found in env or ../server/.env');
  return key;
}

const HARNESS_ROOT = path.resolve('.');
const MODEL = process.env.HARNESS_MODEL || 'gemini-2.5-flash';
const RUNS_PER_TASK = Number(process.env.RUNS_PER_TASK || 10);
const DEV_FIXTURES_DIR = path.resolve('fixtures');
const HELDOUT_FIXTURES_DIR = path.resolve('fixtures_heldout');
const RUNS_ROOT = path.resolve('runs');
const RESULTS_DIR = path.resolve('results');
const HARNESS_NODE_MODULES = path.resolve('node_modules');

fs.mkdirSync(RUNS_ROOT, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const WORKSPACE_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'list_files',
        description: 'List files and directories inside a relative path in the workspace.',
        parameters: {
          type: 'OBJECT',
          properties: { dir: { type: 'STRING' } },
          required: ['dir'],
        },
      },
      {
        name: 'read_file',
        description: 'Read a UTF-8 text file from the workspace (truncated at 16KB).',
        parameters: {
          type: 'OBJECT',
          properties: { filePath: { type: 'STRING' } },
          required: ['filePath'],
        },
      },
      {
        name: 'write_file',
        description: 'Write UTF-8 text content to a file inside the workspace.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: { type: 'STRING' },
            content: { type: 'STRING' },
          },
          required: ['filePath', 'content'],
        },
      },
      {
        name: 'run_node',
        description:
          'Execute a Node.js ESM or CJS script file inside the workspace (NODE_PATH includes xlsx, pptxgenjs, jszip).',
        parameters: {
          type: 'OBJECT',
          properties: { scriptPath: { type: 'STRING' } },
          required: ['scriptPath'],
        },
      },
    ],
  },
];

function safePath(runDir, rel) {
  const resolved = path.resolve(runDir, rel || '.');
  if (resolved !== runDir && !resolved.startsWith(runDir + path.sep)) {
    throw new Error('Path escapes workspace');
  }
  return resolved;
}

function executeTool(runDir, name, args) {
  if (name === 'list_files') {
    const target = safePath(runDir, args.dir || '.');
    if (!fs.existsSync(target)) return { error: 'Directory not found' };
    return { entries: fs.readdirSync(target) };
  }
  if (name === 'read_file') {
    const target = safePath(runDir, args.filePath);
    if (!fs.existsSync(target)) return { error: 'File not found' };
    const text = fs.readFileSync(target, 'utf8');
    return { content: text.slice(0, 16000), truncated: text.length > 16000 };
  }
  if (name === 'write_file') {
    const target = safePath(runDir, args.filePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, String(args.content ?? ''), 'utf8');
    return { ok: true, bytes: Buffer.byteLength(String(args.content ?? ''), 'utf8') };
  }
  if (name === 'run_node') {
    const target = safePath(runDir, args.scriptPath);
    const out = execFileSync(process.execPath, [target], {
      cwd: runDir,
      timeout: 20000,
      encoding: 'utf8',
      env: { ...process.env, NODE_PATH: HARNESS_NODE_MODULES },
    });
    return { stdout: (out || '').slice(0, 4000) };
  }
  return { error: `Unknown tool: ${name}` };
}

function isInfraErrorMessage(msg) {
  if (!msg || msg === 'none') return false;
  return /Gemini HTTP (429|503)|RESOURCE_EXHAUSTED|UNAVAILABLE|TimeoutError|aborted due to timeout|fetch failed|ECONNRESET/i.test(msg);
}

async function callGemini(body) {
  const apiKey = requireGeminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const backoffs = [5000, 15000, 30000];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
      if ((resp.status === 429 || resp.status === 503) && attempt < 3) {
        await new Promise((r) => setTimeout(r, backoffs[attempt]));
        continue;
      }
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        throw new Error(`Gemini HTTP ${resp.status}: ${txt.slice(0, 200)}`);
      }
      return resp.json();
    } catch (err) {
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || /timeout/i.test(err.message));
      if (isTimeout && attempt < 3) {
        await new Promise((r) => setTimeout(r, backoffs[attempt]));
        continue;
      }
      throw err;
    }
  }
}

const RESEARCH_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'tavily_search',
        description: 'Search the live web using Tavily and return relevant URLs, titles, and content snippets.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING' },
          },
          required: ['query'],
        },
      },
      {
        name: 'web_fetch',
        description: 'Fetch a known URL and return its plain text content (truncated at 12KB) to verify facts.',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: { type: 'STRING' },
          },
          required: ['url'],
        },
      },
    ],
  },
];

async function runWebFetch(url) {
  const resp = await fetch(url, {
    headers: { 'user-agent': 'CactusClaw-Research/1.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} fetching ${url}`);
  }
  const html = await resp.text();
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { url, content: text.slice(0, 12000), truncated: text.length > 12000 };
}

async function runTavilySearch(query) {
  const tavilyKey = loadEnvKey('TAVILY_API_KEY');
  const resp = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: tavilyKey,
      query,
      search_depth: 'basic',
      max_results: 5,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Tavily HTTP ${resp.status}: ${txt.slice(0, 200)}`);
  }
  const data = await resp.json();
  return {
    results: (data.results || []).map((r) => ({
      title: r.title,
      url: r.url,
      content: (r.content || '').slice(0, 800),
    })),
  };
}

async function checkQuota(tasksToRun) {
  const apiKey = requireGeminiApiKey();
  const tavilyKey = loadEnvKey('TAVILY_API_KEY');
  const probeUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
  const baseResp = await fetch(probeUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'Reply OK' }] }],
      generationConfig: { maxOutputTokens: 16 },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!baseResp.ok) {
    const txt = await baseResp.text().catch(() => '');
    throw new Error(`Pre-flight quota check failed (${MODEL} base): HTTP ${baseResp.status} ${txt.slice(0, 200)}`);
  }
  console.log(`[quota-check] ${MODEL} base generation: OK`);

  if (tasksToRun.some((t) => t.mode === 'search')) {
    if (tavilyKey) {
      await runTavilySearch('Electron latest stable release');
      console.log('[quota-check] Tavily web search: OK');
    } else {
      const searchResp = await fetch(probeUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'What is the latest stable Electron version?' }] }],
          tools: [{ googleSearch: {} }],
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!searchResp.ok) {
        const txt = await searchResp.text().catch(() => '');
        throw new Error(
          `Pre-flight quota check failed (${MODEL} googleSearch, and no TAVILY_API_KEY set): HTTP ${searchResp.status} — ${txt.slice(0, 220)}`,
        );
      }
      console.log(`[quota-check] ${MODEL} googleSearch grounding: OK`);
    }
  }
}

async function runGraderByVersion(graderVersion, taskId, runDir, v1Result) {
  if (graderVersion === 'v1') return v1Result;
  if (graderVersion === 'v2') return gradeTaskV2(taskId, runDir, v1Result);
  if (graderVersion === 'v2.1') return gradeTaskV2_1(taskId, runDir, v1Result);
  if (graderVersion === 'v2.3') return gradeTaskV2_3(taskId, runDir, v1Result);
  return gradeTaskV2_2(taskId, runDir, v1Result);
}

async function runSingleTask(task, runIndex, opts = {}) {
  const maxTurns = Number.isFinite(opts.maxTurns) && opts.maxTurns > 0
    ? opts.maxTurns
    : Number(process.env.HARNESS_MAX_TURNS || DEFAULT_APP_MAX_TURNS);
  const graderVersion = opts.grader || process.env.HARNESS_GRADER_VERSION || DEFAULT_GRADER_VERSION;
  const runDir = opts.runSubdir
    ? path.join(RUNS_ROOT, task.id, opts.runSubdir, `run-${runIndex}`)
    : path.join(RUNS_ROOT, task.id, `run-${runIndex}`);
  fs.rmSync(runDir, { recursive: true, force: true });
  fs.mkdirSync(runDir, { recursive: true });

  const fixturesBase = task.split === 'heldout' ? HELDOUT_FIXTURES_DIR : DEV_FIXTURES_DIR;
  for (const fx of task.fixtures || []) {
    const src = path.join(fixturesBase, fx);
    const dst = path.join(runDir, fx);
    fs.cpSync(src, dst, { recursive: true });
  }

  const start = Date.now();
  let runtimeError = 'none';
  let finalText = '';
  let turnCount = 0;
  let completedWithoutFinalText = false;
  let hitTurnLimit = false;
  const toolCalls = [];
  const usageTracker = createTokenUsageTracker();

  try {
    if (task.mode === 'search') {
      const tavilyKey = loadEnvKey('TAVILY_API_KEY');
      if (tavilyKey) {
        const contents = [
          {
            role: 'user',
            parts: [
              {
                text: `${task.prompt}\n\nUse tavily_search (and web_fetch if needed) to gather current sources. You MUST include the exact https:// URLs from tool results in your final response (either inline or in a Sources section) — never omit URLs or invent them.`,
              },
            ],
          },
        ];
        for (let turn = 0; turn < maxTurns; turn += 1) {
          turnCount = turn + 1;
          const data = await callGemini({ contents, tools: RESEARCH_TOOLS });
          usageTracker.add(data.usageMetadata);
          const cand = data.candidates?.[0];
          if (!cand?.content) {
            runtimeError = 'empty_model_response';
            completedWithoutFinalText = true;
            break;
          }
          contents.push(cand.content);
          const fnCalls = (cand.content.parts || []).filter((p) => p.functionCall);
          if (fnCalls.length === 0) {
            finalText = (cand.content.parts || []).map((p) => p.text || '').join('\n');
            break;
          }
          const fnResponses = [];
          for (const part of fnCalls) {
            const { name, args } = part.functionCall;
            const tStart = Date.now();
            let result;
            let callErr = null;
            try {
              if (name === 'tavily_search') result = await runTavilySearch(args?.query || '');
              else if (name === 'web_fetch') result = await runWebFetch(args?.url || '');
              else result = { error: `Unknown tool: ${name}` };
            } catch (err) {
              callErr = err instanceof Error ? err.message : String(err);
              result = { error: callErr };
            }
            toolCalls.push(
              formatToolCallTelemetry({
                turn: turnCount,
                name,
                args,
                result,
                error: callErr || result?.error || null,
                durationMs: Date.now() - tStart,
              }),
            );
            fnResponses.push({ functionResponse: { name, response: result } });
          }
          contents.push({ role: 'user', parts: fnResponses });
          if (turn + 1 === maxTurns) {
            hitTurnLimit = true;
            completedWithoutFinalText = true;
          }
        }
      } else {
        turnCount = 1;
        const data = await callGemini({
          contents: [{ role: 'user', parts: [{ text: task.prompt }] }],
          tools: [{ googleSearch: {} }],
        });
        usageTracker.add(data.usageMetadata);
        const parts = data.candidates?.[0]?.content?.parts || [];
        finalText = parts.map((p) => p.text || '').join('\n');
        if (!finalText) completedWithoutFinalText = true;
      }
    } else {
      const extraHints =
        task.category === 'Excel'
          ? " For Excel workbooks, ALWAYS use `const ExcelJS = require('exceljs')` (NOT `xlsx` `aoa_to_sheet`). Write live formulas using `cell.value = { formula: 'SUMIF(...)' }` (without leading `=`) and save with `await workbook.xlsx.writeFile(...)`."
          : task.category === 'PowerPoint'
            ? " For PowerPoint decks: inspect any input .pptx in a single script with `jszip` (all slides at once), use `pptxgenjs` with `pres.layout = 'LAYOUT_16x9'` and string shape names (`'rect'`, `'line'`), follow exact slide-count requirements (never prepend an unrequested cover slide), preserve exact unrounded source figures, and reopen the saved .pptx from disk to verify path, slide count, and key figures before finishing."
            : '';
      const contents = [
        {
          role: 'user',
          parts: [
            {
              text: `${task.prompt}\n\nEnvironment notes: Work strictly inside the current workspace using the provided tools. Write CommonJS (.cjs) scripts using require(...) and execute them with run_node (NODE_PATH already includes exceljs, xlsx, pptxgenjs, and jszip).${extraHints} Finish with a brief summary once output files are created.`,
            },
          ],
        },
      ];

      for (let turn = 0; turn < maxTurns; turn += 1) {
        turnCount = turn + 1;
        const data = await callGemini({
          contents,
          tools: WORKSPACE_TOOLS,
        });
        usageTracker.add(data.usageMetadata);
        const cand = data.candidates?.[0];
        if (!cand?.content) {
          runtimeError = 'empty_model_response';
          completedWithoutFinalText = true;
          break;
        }
        contents.push(cand.content);
        const fnCalls = (cand.content.parts || []).filter((p) => p.functionCall);
        if (fnCalls.length === 0) {
          finalText = (cand.content.parts || []).map((p) => p.text || '').join('\n');
          break;
        }
        const fnResponses = fnCalls.map((part) => {
          const { name, args } = part.functionCall;
          const tStart = Date.now();
          let result;
          let callErr = null;
          try {
            result = executeTool(runDir, name, args || {});
          } catch (err) {
            callErr = err instanceof Error ? err.message : String(err);
            result = { error: callErr };
          }
          toolCalls.push(
            formatToolCallTelemetry({
              turn: turnCount,
              name,
              args,
              result,
              error: callErr || result?.error || null,
              durationMs: Date.now() - tStart,
            }),
          );
          return { functionResponse: { name, response: result } };
        });
        contents.push({ role: 'user', parts: fnResponses });
        if (turn + 1 === maxTurns) {
          hitTurnLimit = true;
          completedWithoutFinalText = true;
        }
      }
    }
  } catch (err) {
    runtimeError = err instanceof Error ? err.message : String(err);
    completedWithoutFinalText = true;
  }

  const durationMs = Date.now() - start;
  const infraError = isInfraErrorMessage(runtimeError);
  const finalStatus = classifyFinalStatus({
    runtimeError,
    infraError,
    completedWithoutFinalText,
    hitTurnLimit,
  });
  const tokenUsage = usageTracker.snapshot();
  const runDate = new Date().toISOString().slice(0, 10);

  let v1Validation = { ok: false, reason: runtimeError !== 'none' ? runtimeError : finalStatus, hallucinated: false };
  let validation = { ok: false, reason: runtimeError !== 'none' ? runtimeError : finalStatus, hallucinated: false };
  if (runtimeError === 'none') {
    try {
      v1Validation = await task.validate(runDir, finalText);
      validation = await runGraderByVersion(graderVersion, task.id, runDir, v1Validation);
    } catch (err) {
      validation = { ok: false, reason: `validator_error: ${err.message}`, hallucinated: false };
    }
  }

  const provenance = collectRunProvenance(path.resolve(HARNESS_ROOT, '..'));
  const fullRecord = {
    taskId: task.id,
    split: task.split || 'dev',
    category: task.category,
    run: runIndex,
    modelId: MODEL,
    graderVersion,
    date: runDate,
    gitCommitSha: provenance.gitCommitSha,
    promptHash: provenance.promptHash,
    skillHashes: provenance.skillHashes,
    dshVersion: provenance.dshVersion,
    turnCount,
    turnLimit: maxTurns,
    finalStatus,
    tokenUsage,
    toolCalls,
    unassistedSuccess: Boolean(validation.ok),
    infraError,
    correctionNeeded: validation.ok ? 'none' : validation.reason,
    durationMs,
    hallucinationDetected: Boolean(validation.hallucinated),
    runtimeError,
    v1: {
      unassistedSuccess: Boolean(v1Validation.ok),
      correctionNeeded: v1Validation.ok ? 'none' : v1Validation.reason,
      hallucinationDetected: Boolean(v1Validation.hallucinated),
    },
  };
  const telemetryPath = persistRunTelemetry(runDir, HARNESS_ROOT, fullRecord);

  return {
    ...fullRecord,
    telemetryPath,
  };
}

export function parseArgs(argv) {
  const opts = {
    tasks: null,
    category: null,
    split: 'dev',
    failedOnly: false,
    runs: RUNS_PER_TASK,
    append: false,
    startRun: 1,
    skipReport: false,
    maxTurns: Number(process.env.HARNESS_MAX_TURNS || DEFAULT_APP_MAX_TURNS),
    grader: process.env.HARNESS_GRADER_VERSION || DEFAULT_GRADER_VERSION,
    resultsFile: null,
    runSubdir: null,
  };
  for (const a of argv) {
    if (a.startsWith('--tasks=')) opts.tasks = a.slice(8).split(',').filter(Boolean);
    else if (a.startsWith('--category=')) opts.category = a.slice(11);
    else if (a.startsWith('--split=')) opts.split = a.slice(8).toLowerCase();
    else if (a === '--failed-only') opts.failedOnly = true;
    else if (a.startsWith('--runs=')) opts.runs = Number(a.slice(7));
    else if (a.startsWith('--start-run=')) opts.startRun = Number(a.slice(12));
    else if (a === '--append') opts.append = true;
    else if (a === '--skip-report') opts.skipReport = true;
    else if (a.startsWith('--max-turns=')) opts.maxTurns = Number(a.slice(12));
    else if (a.startsWith('--grader=')) opts.grader = a.slice(9);
    else if (a.startsWith('--results-file=')) opts.resultsFile = a.slice(15);
    else if (a.startsWith('--run-subdir=')) opts.runSubdir = a.slice(13);
  }
  return opts;
}

export function selectFailedOrFlakyTaskIds(existingRuns) {
  const byTask = new Map();
  for (const r of existingRuns) {
    if (!byTask.has(r.taskId)) byTask.set(r.taskId, []);
    byTask.get(r.taskId).push(r);
  }
  const flaky = new Set();
  for (const [taskId, runs] of byTask.entries()) {
    if (runs.some((r) => !r.unassistedSuccess || r.infraError || r.hallucinationDetected)) {
      flaky.add(taskId);
    }
  }
  return flaky;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const allTasks = [
    ...TASKS.map((t) => ({ ...t, split: 'dev' })),
    ...HELDOUT_TASKS.map((t) => ({ ...t, split: 'heldout' })),
  ];
  let tasksToRun =
    opts.split === 'all'
      ? allTasks
      : opts.split === 'heldout'
        ? allTasks.filter((t) => t.split === 'heldout')
        : allTasks.filter((t) => t.split === 'dev');

  if (opts.tasks) tasksToRun = tasksToRun.filter((t) => opts.tasks.includes(t.id));
  if (opts.category) tasksToRun = tasksToRun.filter((t) => t.category.toLowerCase() === opts.category.toLowerCase());

  const runsJsonPath = opts.resultsFile
    ? path.resolve(opts.resultsFile)
    : path.join(RESULTS_DIR, 'runs.json');
  fs.mkdirSync(path.dirname(runsJsonPath), { recursive: true });
  const priorRuns = fs.existsSync(runsJsonPath) ? JSON.parse(fs.readFileSync(runsJsonPath, 'utf8')) : [];
  if (opts.failedOnly) {
    const flakyIds = selectFailedOrFlakyTaskIds(priorRuns);
    tasksToRun = tasksToRun.filter((t) => flakyIds.has(t.id));
    console.log(`[failed-only] selected ${tasksToRun.length} failed/flaky tasks`);
  }

  await checkQuota(tasksToRun);

  // Canonical results/runs.json is strictly append-only: never drop prior runs.
  const isCanonicalRunsFile = !opts.resultsFile;
  let results = (isCanonicalRunsFile || opts.append) && priorRuns.length > 0
    ? priorRuns.map((r) => ({
        ...r,
        split: r.split || (String(r.taskId).startsWith('heldout-') ? 'heldout' : 'dev'),
        infraError: typeof r.infraError === 'boolean' ? r.infraError : isInfraErrorMessage(r.runtimeError),
      }))
    : [];

  for (const task of tasksToRun) {
    for (let i = 0; i < opts.runs; i += 1) {
      const r = opts.startRun + i;
      const res = await runSingleTask(task, r, opts);
      results.push(res);
      console.log(
        `[${res.taskId}#${r}] commit=${res.gitCommitSha} status=${res.finalStatus} turns=${res.turnCount}/${res.turnLimit} tokens=${res.tokenUsage.totalTokens} ok=${res.unassistedSuccess} infra=${res.infraError} ${res.durationMs}ms reason=${res.correctionNeeded}`,
      );
      await new Promise((resolve) => setTimeout(resolve, 4200));
    }
    fs.writeFileSync(runsJsonPath, JSON.stringify(results, null, 2));
  }

  if (!opts.skipReport && !opts.resultsFile) {
    const summary = generateReport(results);
    const evalSummary = generateEvalReport(results);
    console.log('Reports written to', summary.outPath, 'and', evalSummary.outPath);
  }
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('runner.mjs')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
