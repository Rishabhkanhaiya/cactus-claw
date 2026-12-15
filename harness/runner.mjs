import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { TASKS } from './tasks.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { generateEvalReport, generateReport } from './report.mjs';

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

const API_KEY = loadEnvKey('GEMINI_API_KEY');
if (!API_KEY) throw new Error('GEMINI_API_KEY not found in env or ../server/.env');
const TAVILY_API_KEY = loadEnvKey('TAVILY_API_KEY');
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
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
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
  const resp = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      api_key: TAVILY_API_KEY,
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
  const probeUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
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
    if (TAVILY_API_KEY) {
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

async function runSingleTask(task, runIndex) {
  const runDir = path.join(RUNS_ROOT, task.id, `run-${runIndex}`);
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

  try {
    if (task.mode === 'search') {
      if (TAVILY_API_KEY) {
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
        for (let turn = 0; turn < 6; turn += 1) {
          const data = await callGemini({ contents, tools: RESEARCH_TOOLS });
          const cand = data.candidates?.[0];
          if (!cand?.content) {
            runtimeError = 'empty_model_response';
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
            let result;
            try {
              if (name === 'tavily_search') result = await runTavilySearch(args?.query || '');
              else if (name === 'web_fetch') result = await runWebFetch(args?.url || '');
              else result = { error: `Unknown tool: ${name}` };
            } catch (err) {
              result = { error: err instanceof Error ? err.message : String(err) };
            }
            fnResponses.push({ functionResponse: { name, response: result } });
          }
          contents.push({ role: 'user', parts: fnResponses });
        }
      } else {
        const data = await callGemini({
          contents: [{ role: 'user', parts: [{ text: task.prompt }] }],
          tools: [{ googleSearch: {} }],
        });
        const parts = data.candidates?.[0]?.content?.parts || [];
        finalText = parts.map((p) => p.text || '').join('\n');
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

      const maxTurns = Number(process.env.HARNESS_MAX_TURNS || 20);
      for (let turn = 0; turn < maxTurns; turn += 1) {
        const data = await callGemini({
          contents,
          tools: WORKSPACE_TOOLS,
        });
        const cand = data.candidates?.[0];
        if (!cand?.content) {
          runtimeError = 'empty_model_response';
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
          let result;
          try {
            result = executeTool(runDir, name, args || {});
          } catch (err) {
            result = { error: err instanceof Error ? err.message : String(err) };
          }
          return { functionResponse: { name, response: result } };
        });
        contents.push({ role: 'user', parts: fnResponses });
      }
    }
  } catch (err) {
    runtimeError = err instanceof Error ? err.message : String(err);
  }

  const durationMs = Date.now() - start;
  const infraError = isInfraErrorMessage(runtimeError);
  let validation = { ok: false, reason: runtimeError, hallucinated: false };
  if (runtimeError === 'none') {
    try {
      validation = await task.validate(runDir, finalText);
    } catch (err) {
      validation = { ok: false, reason: `validator_error: ${err.message}`, hallucinated: false };
    }
  }

  return {
    taskId: task.id,
    split: task.split || 'dev',
    category: task.category,
    run: runIndex,
    unassistedSuccess: Boolean(validation.ok),
    infraError,
    correctionNeeded: validation.ok ? 'none' : validation.reason,
    durationMs,
    hallucinationDetected: Boolean(validation.hallucinated),
    runtimeError,
  };
}

function parseArgs(argv) {
  const opts = {
    tasks: null,
    category: null,
    split: 'dev',
    failedOnly: false,
    runs: RUNS_PER_TASK,
    append: false,
    startRun: 1,
    skipReport: false,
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

  const runsJsonPath = path.join(RESULTS_DIR, 'runs.json');
  const priorRuns = fs.existsSync(runsJsonPath) ? JSON.parse(fs.readFileSync(runsJsonPath, 'utf8')) : [];
  if (opts.failedOnly) {
    const flakyIds = selectFailedOrFlakyTaskIds(priorRuns);
    tasksToRun = tasksToRun.filter((t) => flakyIds.has(t.id));
    console.log(`[failed-only] selected ${tasksToRun.length} failed/flaky tasks`);
  }

  await checkQuota(tasksToRun);

  let results = [];
  if (opts.append && priorRuns.length > 0) {
    results = priorRuns.map((r) => ({
      ...r,
      split: r.split || (String(r.taskId).startsWith('heldout-') ? 'heldout' : 'dev'),
      infraError: typeof r.infraError === 'boolean' ? r.infraError : isInfraErrorMessage(r.runtimeError),
    }));
  }

  for (const task of tasksToRun) {
    if (opts.append && opts.startRun === 1) {
      results = results.filter((r) => r.taskId !== task.id);
    }
    for (let i = 0; i < opts.runs; i += 1) {
      const r = opts.startRun + i;
      const res = await runSingleTask(task, r);
      results = results.filter((x) => !(x.taskId === task.id && x.run === r));
      results.push(res);
      console.log(
        `[${res.taskId}#${r}] ok=${res.unassistedSuccess} infra=${res.infraError} ${res.durationMs}ms reason=${res.correctionNeeded}`,
      );
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    fs.writeFileSync(runsJsonPath, JSON.stringify(results, null, 2));
  }

  if (!opts.skipReport) {
    const summary = generateReport(results.filter((r) => (r.split || 'dev') === 'dev'));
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
