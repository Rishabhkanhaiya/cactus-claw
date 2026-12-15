import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TASKS } from './tasks.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { wilsonConfidenceInterval } from './report.mjs';

export const MODEL_PRICING_PER_M = {
  'gemini-3.1-flash-lite': [0.1, 0.4],
  'gemini-3.5-flash-lite': [0.1, 0.4],
  'gemini-3-flash-preview': [0.15, 0.6],
  'gemini-2.5-flash': [0.15, 0.6],
  'gemini-2.5-pro': [1.25, 10.0],
  'gpt-4o-mini': [0.15, 0.6],
  'gpt-4o': [2.5, 10.0],
  'claude-3-5-haiku-latest': [0.8, 4.0],
  'claude-sonnet-4-20250514': [3.0, 15.0],
};

export function estimateCostUsd(model, inputTokens, outputTokens) {
  const [inRate, outRate] = MODEL_PRICING_PER_M[model] || [0.5, 1.5];
  return (inputTokens / 1e6) * inRate + (outputTokens / 1e6) * outRate;
}

export async function verifyCitedUrlsAndClaims(answerText, expectedKeywords = []) {
  const urls = [...new Set((answerText.match(/https?:\/\/[^\s)>\]"']+/g) || []))];
  if (urls.length === 0) return { ok: false, reason: 'no cited URLs in answer', hallucinated: true };
  let fetchedAny = false;
  let combinedPageText = '';
  for (const url of urls.slice(0, 4)) {
    try {
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'CactusClaw-Eval/2.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        fetchedAny = true;
        combinedPageText += ' ' + (await resp.text()).replace(/<[^>]+>/g, ' ').toLowerCase();
      }
    } catch {
      // Unreachable URL
    }
  }
  if (!fetchedAny) return { ok: false, reason: 'cited URLs unreachable or invented', hallucinated: true };
  for (const kw of expectedKeywords) {
    if (!combinedPageText.includes(String(kw).toLowerCase())) {
      return { ok: false, reason: `claim keyword "${kw}" not found in fetched pages`, hallucinated: true };
    }
  }
  return { ok: true, reason: 'none', hallucinated: false };
}

export function createResumableQueue(items, completedKeys = new Set(), maxReschedules = 2) {
  const queue = items
    .filter((it) => !completedKeys.has(it.key))
    .map((it) => ({ ...it, reschedules: 0 }));
  return {
    hasNext: () => queue.length > 0,
    next: () => queue.shift(),
    reschedule: (item) => {
      if (item.reschedules < maxReschedules) {
        queue.push({ ...item, reschedules: item.reschedules + 1 });
        return true;
      }
      return false;
    },
    remaining: () => queue.length,
  };
}

const HARNESS_NODE_MODULES = path.resolve('node_modules');

const WORKSPACE_TOOLS = [
  {
    functionDeclarations: [
      { name: 'list_files', description: 'List files in workspace', parameters: { type: 'OBJECT', properties: { dir: { type: 'STRING' } }, required: ['dir'] } },
      { name: 'read_file', description: 'Read UTF-8 text file', parameters: { type: 'OBJECT', properties: { filePath: { type: 'STRING' } }, required: ['filePath'] } },
      { name: 'write_file', description: 'Write UTF-8 text file', parameters: { type: 'OBJECT', properties: { filePath: { type: 'STRING' }, content: { type: 'STRING' } }, required: ['filePath', 'content'] } },
      { name: 'run_node', description: 'Execute Node.js script', parameters: { type: 'OBJECT', properties: { scriptPath: { type: 'STRING' } }, required: ['scriptPath'] } },
    ],
  },
];

const RESEARCH_TOOLS = [
  {
    functionDeclarations: [
      { name: 'tavily_search', description: 'Search live web via Tavily', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING' } }, required: ['query'] } },
    ],
  },
];

function safePath(runDir, rel) {
  const resolved = path.resolve(runDir, rel || '.');
  if (resolved !== runDir && !resolved.startsWith(runDir + path.sep)) throw new Error('Path escapes workspace');
  return resolved;
}

function execWorkspaceTool(runDir, name, args) {
  if (name === 'list_files') {
    const p = safePath(runDir, args.dir || '.');
    return fs.existsSync(p) ? { entries: fs.readdirSync(p) } : { error: 'Directory not found' };
  }
  if (name === 'read_file') {
    const p = safePath(runDir, args.filePath);
    if (!fs.existsSync(p)) return { error: 'File not found' };
    const t = fs.readFileSync(p, 'utf8');
    return { content: t.slice(0, 16000), truncated: t.length > 16000 };
  }
  if (name === 'write_file') {
    const p = safePath(runDir, args.filePath);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, String(args.content ?? ''), 'utf8');
    return { ok: true };
  }
  if (name === 'run_node') {
    const p = safePath(runDir, args.scriptPath);
    const out = execFileSync(process.execPath, [p], {
      cwd: runDir,
      timeout: 20000,
      encoding: 'utf8',
      env: { ...process.env, NODE_PATH: HARNESS_NODE_MODULES },
    });
    return { stdout: (out || '').slice(0, 4000) };
  }
  return { error: `Unknown tool: ${name}` };
}

async function runTavily(query) {
  const r = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, max_results: 5 }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`Tavily HTTP ${r.status}`);
  const d = await r.json();
  return { results: (d.results || []).map((x) => ({ title: x.title, url: x.url, content: (x.content || '').slice(0, 600) })) };
}

async function callGeminiModel(model, contents, tools) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents, tools, generationConfig: { temperature: 0.2 } }),
    signal: AbortSignal.timeout(45000),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    const err = new Error(`Gemini HTTP ${resp.status}: ${txt.slice(0, 180)}`);
    err.status = resp.status;
    throw err;
  }
  return resp.json();
}

const ARM_NOTES = {
  arm1_upstream_fork:
    'Work inside the workspace. Write CommonJS (.cjs) scripts and run via run_node (NODE_PATH has xlsx, pptxgenjs, jszip).',
  arm2_cactusclaw_head:
    'Work inside the workspace. Write CommonJS (.cjs) scripts via run_node (NODE_PATH has exceljs, xlsx, pptxgenjs, jszip). For Excel use `exceljs` (`cell.value = { formula: "..." }`). For PowerPoint use `pres.layout = "LAYOUT_16x9"` and string shape names (`"rect"`, `"line"`). Reopen and verify counts/formulas from disk before finishing.',
  arm3_placeholder_skill:
    'Work inside the workspace. Write CommonJS (.cjs) scripts via run_node (NODE_PATH has exceljs, xlsx, pptxgenjs, jszip). Checklist: (1) single-pass inspection; (2) ExcelJS `{ formula }` without leading `=`; (3) exact slide/row counts; (4) verify saved file from disk.',
};

async function executeItem(item, maxTurns) {
  const { model, armId, task, run } = item;
  const runDir = path.resolve('runs_eval_v2', model, armId, task.id, `run-${run}`);
  fs.rmSync(runDir, { recursive: true, force: true });
  fs.mkdirSync(runDir, { recursive: true });
  const fxBase = task.split === 'heldout' ? path.resolve('fixtures_heldout') : path.resolve('fixtures');
  for (const fx of task.fixtures || []) {
    fs.cpSync(path.join(fxBase, fx), path.join(runDir, fx), { recursive: true });
  }

  let inputTokens = 0;
  let outputTokens = 0;
  let runtimeError = 'none';
  let finalText = '';
  const start = Date.now();

  try {
    const isSearch = task.mode === 'search';
    const tools = isSearch ? RESEARCH_TOOLS : WORKSPACE_TOOLS;
    const prompt = isSearch
      ? `${task.prompt}\n\nUse tavily_search and cite exact verified URLs.`
      : `${task.prompt}\n\nEnvironment notes: ${ARM_NOTES[armId] || ARM_NOTES.arm2_cactusclaw_head}`;
    const contents = [{ role: 'user', parts: [{ text: prompt }] }];

    for (let turn = 0; turn < maxTurns; turn += 1) {
      const data = await callGeminiModel(model, contents, tools);
      const u = data.usageMetadata;
      if (u) {
        inputTokens += Number(u.promptTokenCount || 0);
        outputTokens += Number(u.candidatesTokenCount || 0);
      }
      const cand = data.candidates?.[0];
      if (!cand?.content) {
        runtimeError = 'empty_model_response';
        break;
      }
      contents.push(cand.content);
      const calls = (cand.content.parts || []).filter((p) => p.functionCall);
      if (calls.length === 0) {
        finalText = (cand.content.parts || []).map((p) => p.text || '').join('\n');
        break;
      }
      const resps = [];
      for (const c of calls) {
        let out;
        try {
          out = isSearch
            ? c.functionCall.name === 'tavily_search'
              ? await runTavily(c.functionCall.args?.query || '')
              : { error: 'unknown tool' }
            : execWorkspaceTool(runDir, c.functionCall.name, c.functionCall.args || {});
        } catch (err) {
          out = { error: err instanceof Error ? err.message : String(err) };
        }
        resps.push({ functionResponse: { name: c.functionCall.name, response: out } });
      }
      contents.push({ role: 'user', parts: resps });
    }
  } catch (err) {
    runtimeError = err instanceof Error ? err.message : String(err);
  }

  const infraError = /HTTP (429|503)|RESOURCE_EXHAUSTED|UNAVAILABLE|TimeoutError/i.test(runtimeError);
  let validation = { ok: false, reason: runtimeError, hallucinated: false };
  if (runtimeError === 'none') {
    validation = await task.validate(runDir, finalText);
    if (validation.ok && task.mode === 'search') {
      const urlCheck = await verifyCitedUrlsAndClaims(finalText, []);
      if (!urlCheck.ok) validation = urlCheck;
    }
  }

  return {
    key: item.key,
    model,
    armId,
    taskId: task.id,
    split: task.split,
    category: task.category,
    run,
    ok: Boolean(validation.ok),
    infraError,
    hallucinated: Boolean(validation.hallucinated),
    reason: validation.ok ? 'none' : validation.reason,
    inputTokens,
    outputTokens,
    costUsd: estimateCostUsd(model, inputTokens, outputTokens),
    durationMs: Date.now() - start,
  };
}

function parseCli(argv) {
  const opts = {
    models: ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'],
    arms: ['arm2_cactusclaw_head'],
    tasks: null,
    runs: 10,
    maxTurns: 30,
    resume: true,
    smokeOnly: false,
  };
  for (const a of argv) {
    if (a.startsWith('--models=')) opts.models = a.slice(9).split(',').filter(Boolean);
    else if (a.startsWith('--arms=')) opts.arms = a.slice(7).split(',').filter(Boolean);
    else if (a.startsWith('--tasks=')) opts.tasks = a.slice(8).split(',').filter(Boolean);
    else if (a.startsWith('--runs=')) opts.runs = Number(a.slice(7));
    else if (a.startsWith('--max-turns=')) opts.maxTurns = Number(a.slice(12));
    else if (a === '--no-resume') opts.resume = false;
    else if (a === '--smoke') opts.smokeOnly = true;
  }
  return opts;
}

async function preflightCheck(models) {
  for (const model of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'OK' }] }] }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`Preflight failed for ${model}: HTTP ${r.status}`);
    console.log(`[preflight] ${model}: OK`);
  }
  if (process.env.TAVILY_API_KEY) {
    await runTavily('Node.js LTS');
    console.log('[preflight] Tavily: OK');
  }
}

async function main() {
  const opts = parseCli(process.argv.slice(2));
  await preflightCheck(opts.models);
  if (opts.smokeOnly) return;

  const allTasks = [...TASKS.map((t) => ({ ...t, split: 'dev' })), ...HELDOUT_TASKS];
  const selectedTasks = opts.tasks ? allTasks.filter((t) => opts.tasks.includes(t.id)) : allTasks;

  const resultsPath = path.resolve('results', 'eval_v2_runs.json');
  const results = opts.resume && fs.existsSync(resultsPath) ? JSON.parse(fs.readFileSync(resultsPath, 'utf8')) : [];
  const completedKeys = new Set(results.filter((r) => !r.infraError).map((r) => r.key));

  const workItems = [];
  for (const model of opts.models) {
    for (const armId of opts.arms) {
      for (const task of selectedTasks) {
        for (let r = 1; r <= opts.runs; r += 1) {
          workItems.push({ key: `${model}::${armId}::${task.id}::${r}`, model, armId, task, run: r });
        }
      }
    }
  }

  const q = createResumableQueue(workItems, completedKeys, 2);
  console.log(`[eval_v2] Queued ${q.remaining()} items (skipped ${completedKeys.size} completed).`);

  while (q.hasNext()) {
    const item = q.next();
    const res = await executeItem(item, opts.maxTurns);
    if (res.infraError && q.reschedule(item)) {
      console.log(`[RESCHEDULED] ${item.key} (${res.reason.slice(0, 60)})`);
      await new Promise((r) => setTimeout(r, 8000));
      continue;
    }
    const idx = results.findIndex((x) => x.key === res.key);
    if (idx >= 0) results[idx] = res;
    else results.push(res);
    fs.mkdirSync(path.dirname(resultsPath), { recursive: true });
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2));
    console.log(`[${res.model}][${res.armId}][${res.taskId}#${res.run}] ok=${res.ok} infra=${res.infraError} cost=$${res.costUsd.toFixed(5)} reason=${res.reason}`);
    await new Promise((r) => setTimeout(r, 1500));
  }

  console.log('\n=== MODEL MATRIX SUMMARY ===');
  for (const model of opts.models) {
    const mRows = results.filter((r) => r.model === model);
    const valid = mRows.filter((r) => !r.infraError);
    const ok = valid.filter((r) => r.ok).length;
    const avgCost = mRows.length > 0 ? mRows.reduce((s, r) => s + (r.costUsd || 0), 0) / mRows.length : 0;
    console.log(`${model}: valid=${ok}/${valid.length} (${wilsonConfidenceInterval(ok, valid.length).formatted}), endUser=${ok}/${mRows.length} (${wilsonConfidenceInterval(ok, mRows.length).formatted}), avgCost=$${avgCost.toFixed(5)}/run`);
  }
}

if (process.argv[1]?.endsWith('eval_v2.mjs')) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
