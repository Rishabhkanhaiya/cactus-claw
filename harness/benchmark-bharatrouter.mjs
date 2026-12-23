import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { TASKS } from './tasks.mjs';
import { gradeTaskV2_3 } from './gradersV2_3.mjs';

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

const API_KEY = loadEnvKey('BHARATROUTER_API_KEY');
const TAVILY_KEY = loadEnvKey('TAVILY_API_KEY');
if (!API_KEY) throw new Error('BHARATROUTER_API_KEY not found in env or ../server/.env');

const MODELS = [
  { id: 'gpt-oss-20b', inInr: 7.2, outInr: 29 },
  { id: 'gemma-4-26b-a4b-it', inInr: 7.392, outInr: 35.904 },
  { id: 'qwen3.6-35b-a3b', inInr: 10.56, outInr: 100.32 },
  { id: 'gpt-oss-120b', inInr: 13, outInr: 65 },
  { id: 'kimi-k2.7-code', inInr: 91, outInr: 384 },
  { id: 'kimi-k3.1-pro', inInr: 192, outInr: 960 },
];

const TASK_IDS = (process.env.BENCH_TASKS || 'excel-02-region-pivot,pptx-01-client-deck,research-01-competitors,ops-01-organize-50-files')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const MODELS_FILTER = (process.env.BENCH_MODELS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const RUNS_PER_TASK = Number(process.env.BENCH_RUNS || 1);
const MAX_TURNS = Number(process.env.BENCH_MAX_TURNS || 16);
const FIXTURES_DIR = path.resolve('fixtures');
const HARNESS_NODE_MODULES = path.resolve('node_modules');
const RUNS_ROOT = path.resolve('runs_bharatrouter');
const OUT_FILE = path.resolve('results', process.env.BENCH_OUT || 'bharatrouter_benchmark.json');

fs.mkdirSync(RUNS_ROOT, { recursive: true });
fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });

const OPENAI_WORKSPACE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List files and directories inside a relative path in the workspace.',
      parameters: {
        type: 'object',
        properties: { dir: { type: 'string' } },
        required: ['dir'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a UTF-8 text file from the workspace (truncated at 16KB).',
      parameters: {
        type: 'object',
        properties: { filePath: { type: 'string' } },
        required: ['filePath'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Write UTF-8 text content to a file inside the workspace.',
      parameters: {
        type: 'object',
        properties: {
          filePath: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['filePath', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_node',
      description: 'Execute a Node.js ESM or CJS script file inside the workspace (NODE_PATH includes exceljs, xlsx, pptxgenjs, jszip).',
      parameters: {
        type: 'object',
        properties: { scriptPath: { type: 'string' } },
        required: ['scriptPath'],
      },
    },
  },
];

const OPENAI_RESEARCH_TOOLS = [
  ...OPENAI_WORKSPACE_TOOLS,
  {
    type: 'function',
    function: {
      name: 'tavily_search',
      description: 'Search the live web using Tavily and return relevant URLs, titles, and content snippets.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string' } },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_fetch',
      description: 'Fetch a known URL and return its plain text content (truncated at 12KB).',
      parameters: {
        type: 'object',
        properties: { url: { type: 'string' } },
        required: ['url'],
      },
    },
  },
];

function safePath(runDir, rel) {
  const resolved = path.resolve(runDir, rel || '.');
  if (resolved !== runDir && !resolved.startsWith(runDir + path.sep)) {
    throw new Error('Path escapes workspace');
  }
  return resolved;
}

async function execTool(runDir, name, args) {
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
  if (name === 'tavily_search') {
    if (!TAVILY_KEY) return { error: 'TAVILY_API_KEY not configured' };
    const resp = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: TAVILY_KEY,
        query: args.query,
        search_depth: 'basic',
        max_results: 5,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!resp.ok) return { error: `Tavily HTTP ${resp.status}` };
    const data = await resp.json();
    return {
      results: (data.results || []).map((r) => ({
        title: r.title,
        url: r.url,
        content: (r.content || '').slice(0, 800),
      })),
    };
  }
  if (name === 'web_fetch') {
    const resp = await fetch(args.url, {
      headers: { 'user-agent': 'CactusClaw-Research/1.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (!resp.ok) return { error: `HTTP ${resp.status}` };
    const html = await resp.text();
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return { url: args.url, content: text.slice(0, 12000), truncated: text.length > 12000 };
  }
  return { error: `Unknown tool: ${name}` };
}

function copyFixtures(task, runDir) {
  fs.rmSync(runDir, { recursive: true, force: true });
  fs.mkdirSync(runDir, { recursive: true });
  for (const fx of task.fixtures || []) {
    const src = path.join(FIXTURES_DIR, fx);
    const dst = path.join(runDir, fx);
    if (fs.existsSync(src)) {
      fs.cpSync(src, dst, { recursive: true });
    }
  }
}

async function callChat(modelId, messages, tools) {
  const resp = await fetch('https://api.bharatrouter.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelId,
      messages,
      tools,
      tool_choice: 'auto',
      max_tokens: 4096,
    }),
    signal: AbortSignal.timeout(90000),
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${text.slice(0, 200)}`);
  }
  return JSON.parse(text);
}

async function runSingle(modelSpec, task, runIdx) {
  const safeModel = modelSpec.id.replace(/[^a-z0-9._-]/gi, '_');
  const runDir = path.join(RUNS_ROOT, safeModel, task.id, `run-${runIdx}`);
  copyFixtures(task, runDir);

  const isResearch = task.category === 'Research';
  const tools = isResearch ? OPENAI_RESEARCH_TOOLS : OPENAI_WORKSPACE_TOOLS;
  const sysPrompt = isResearch
    ? 'You are CactusClaw, a reliable desktop research agent. Use tavily_search and web_fetch to verify facts and cite exact real URLs, then write the requested output file in the workspace using write_file. Finish with a concise plain summary.'
    : 'You are CactusClaw, a reliable desktop AI agent. Complete the task accurately in the workspace using the provided tools. For Excel files (.xlsx), prefer exceljs with native live formula objects ({ formula: "..." }) so formulas are real Excel formulas. Verify output files exist before finishing.';

  const messages = [
    { role: 'system', content: sysPrompt },
    { role: 'user', content: task.prompt },
  ];

  const t0 = Date.now();
  let promptTokens = 0;
  let completionTokens = 0;
  let turns = 0;
  let toolCallsCount = 0;
  let infraError = null;
  let finalText = '';

  const effectiveMaxTurns = isResearch ? Math.min(MAX_TURNS, 10) : MAX_TURNS;
  try {
    for (let turn = 1; turn <= effectiveMaxTurns; turn += 1) {
      turns = turn;
      const data = await callChat(modelSpec.id, messages, tools);
      promptTokens += Number(data.usage?.prompt_tokens || 0);
      completionTokens += Number(data.usage?.completion_tokens || 0);

      const msg = data.choices?.[0]?.message || {};
      const tcs = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
      if (tcs.length === 0) {
        finalText = String(msg.content || '');
        break;
      }

      messages.push({
        role: 'assistant',
        content: msg.content ?? null,
        tool_calls: tcs,
      });

      for (const tc of tcs) {
        toolCallsCount += 1;
        const fnName = tc.function?.name;
        let fnArgs = {};
        try {
          fnArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          fnArgs = {};
        }
        let result;
        try {
          result = await execTool(runDir, fnName, fnArgs);
        } catch (err) {
          result = { error: err instanceof Error ? err.message : String(err) };
        }
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(result).slice(0, 12000),
        });
      }
    }
  } catch (err) {
    infraError = err instanceof Error ? err.message : String(err);
  }

  if (finalText) {
    fs.writeFileSync(path.join(runDir, 'final_reply.md'), finalText, 'utf8');
  }
  const durationMs = Date.now() - t0;
  let grade = { ok: false, reason: infraError || 'not_graded' };
  if (!infraError) {
    try {
      const v1Result = await task.validate(runDir, finalText);
      grade = await gradeTaskV2_3(task.id, runDir, v1Result);
    } catch (err) {
      grade = { ok: false, reason: `grader_error: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  const costInr = (promptTokens / 1e6) * modelSpec.inInr + (completionTokens / 1e6) * modelSpec.outInr;
  const costUsd = costInr / 85;

  const rec = {
    model: modelSpec.id,
    taskId: task.id,
    category: task.category,
    run: runIdx,
    ok: Boolean(grade.ok),
    infraError: Boolean(infraError),
    reason: grade.reason || (grade.ok ? 'none' : 'failed'),
    turns,
    toolCalls: toolCallsCount,
    durationMs,
    promptTokens,
    completionTokens,
    costInr: Number(costInr.toFixed(4)),
    costUsd: Number(costUsd.toFixed(6)),
  };
  console.log(`[${rec.model} | ${rec.taskId}#${rec.run}] ok=${rec.ok} infra=${rec.infraError} turns=${rec.turns} tools=${rec.toolCalls} ${rec.durationMs}ms ₹${rec.costInr} reason=${rec.reason}`);
  return rec;
}

const activeModels = MODELS_FILTER.length > 0
  ? MODELS.filter((m) => MODELS_FILTER.includes(m.id))
  : MODELS;
const activeTasks = TASK_IDS.map((id) => TASKS.find((t) => t.id === id)).filter(Boolean);

console.log(`Running BharatRouter benchmark: ${activeModels.length} models × ${activeTasks.length} tasks × ${RUNS_PER_TASK} runs`);

const allResults = [];
await Promise.all(
  activeModels.map(async (modelSpec) => {
    for (const task of activeTasks) {
      for (let r = 1; r <= RUNS_PER_TASK; r += 1) {
        const res = await runSingle(modelSpec, task, r);
        allResults.push(res);
      }
    }
  }),
);

// Build summary per model
const summary = activeModels.map((m) => {
  const rows = allResults.filter((r) => r.model === m.id);
  const passed = rows.filter((r) => r.ok).length;
  const infra = rows.filter((r) => r.infraError).length;
  const totalCostInr = rows.reduce((s, r) => s + r.costInr, 0);
  const avgMs = rows.length ? Math.round(rows.reduce((s, r) => s + r.durationMs, 0) / rows.length) : 0;
  const byCat = {};
  for (const r of rows) {
    if (!byCat[r.category]) byCat[r.category] = { pass: 0, total: 0 };
    byCat[r.category].total += 1;
    if (r.ok) byCat[r.category].pass += 1;
  }
  return {
    model: m.id,
    passed,
    total: rows.length,
    passRate: rows.length ? `${Math.round((passed / rows.length) * 100)}%` : '0%',
    infraErrors: infra,
    avgSec: Number((avgMs / 1000).toFixed(1)),
    totalCostInr: Number(totalCostInr.toFixed(4)),
    byCat,
  };
});

fs.writeFileSync(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), grader: 'v2.3', summary, runs: allResults }, null, 2));
console.log('\n=== SUMMARY ===');
console.log(JSON.stringify(summary, null, 2));
