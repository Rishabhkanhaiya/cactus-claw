import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { TASKS } from './tasks.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { wilsonConfidenceInterval } from './report.mjs';

const API_KEY = process.env.GEMINI_API_KEY;
if (!API_KEY) throw new Error('Set GEMINI_API_KEY env var');
const MODEL = process.env.HARNESS_MODEL || 'gemini-3.5-flash-lite';
const RUNS_PER_ARM = Number(process.env.ABLATION_RUNS || 10);
const TEMPERATURE = 0.2;

const HARNESS_NODE_MODULES = path.resolve('node_modules');
const RUNS_ROOT = path.resolve('runs_ablation');
const RESULTS_FILE = path.resolve('results', 'ablation_runs.json');

const ARMS = [
  {
    id: 'arm1_upstream_fork',
    label: 'Upstream LobsterAI (129c2f0e prompt/xlsx, no creation guidance)',
    envNote:
      'Work strictly inside the current workspace using the provided tools. Write CommonJS (.cjs) scripts using require(...) and execute them with run_node (NODE_PATH includes xlsx, pptxgenjs, jszip). Finish with a brief summary once output files are created.',
  },
  {
    id: 'arm2_cactusclaw_head',
    label: 'CactusClaw HEAD (exceljs + officeAgentPrompt creation/verify guidance)',
    envNote:
      'Work strictly inside the current workspace using the provided tools. Write CommonJS (.cjs) scripts using require(...) and execute them with run_node (NODE_PATH includes exceljs, xlsx, pptxgenjs, jszip). For Excel workbooks, use `exceljs` (`cell.value = { formula: "..." }`) rather than `xlsx` `aoa_to_sheet()`. For PowerPoint with `pptxgenjs`, use `pres.layout = "LAYOUT_16x9"` and string shape names (`"rect"`, `"line"`). Reopen and verify counts/formulas from disk before finishing.',
  },
  {
    id: 'arm3_placeholder_skill',
    label: 'CactusClaw HEAD + minimal MIT placeholder Excel/PPTX checklist skill',
    envNote:
      'Work strictly inside the current workspace using the provided tools. Write CommonJS (.cjs) scripts using require(...) and execute them with run_node (NODE_PATH includes exceljs, xlsx, pptxgenjs, jszip). Checklist: (1) Single-pass inspection; (2) ExcelJS `cell.value = { formula: "..." }` without leading `=`; (3) Exact slide/row count check (no unrequested Title/Total rows); (4) Reopen saved file from disk with ExcelJS/JSZip to verify before finishing.',
  },
];

const SELECTED_IDS = [
  'excel-02-region-pivot',
  'heldout-excel-02-hub-formulas',
  'heldout-pptx-01-sla-deck',
];

const ALL_TASKS = [...TASKS.map((t) => ({ ...t, split: 'dev' })), ...HELDOUT_TASKS];
const TARGET_TASKS = ALL_TASKS.filter((t) => SELECTED_IDS.includes(t.id));

const TOOLS = [
  {
    functionDeclarations: [
      { name: 'list_files', description: 'List files in workspace', parameters: { type: 'OBJECT', properties: { dir: { type: 'STRING' } }, required: ['dir'] } },
      { name: 'read_file', description: 'Read UTF-8 text file', parameters: { type: 'OBJECT', properties: { filePath: { type: 'STRING' } }, required: ['filePath'] } },
      { name: 'write_file', description: 'Write UTF-8 text file', parameters: { type: 'OBJECT', properties: { filePath: { type: 'STRING' }, content: { type: 'STRING' } }, required: ['filePath', 'content'] } },
      { name: 'run_node', description: 'Execute Node.js script', parameters: { type: 'OBJECT', properties: { scriptPath: { type: 'STRING' } }, required: ['scriptPath'] } },
    ],
  },
];

function safePath(runDir, rel) {
  const resolved = path.resolve(runDir, rel || '.');
  if (resolved !== runDir && !resolved.startsWith(runDir + path.sep)) throw new Error('Path escapes workspace');
  return resolved;
}

function execTool(runDir, name, args) {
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

async function callModel(contents) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  const backoffs = [4000, 10000, 20000];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contents,
        tools: TOOLS,
        generationConfig: { temperature: TEMPERATURE },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if ((resp.status === 429 || resp.status === 503) && attempt < 3) {
      await new Promise((r) => setTimeout(r, backoffs[attempt]));
      continue;
    }
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`Gemini HTTP ${resp.status}: ${txt.slice(0, 180)}`);
    }
    return resp.json();
  }
}

async function runOne(arm, task, runIdx) {
  const runDir = path.join(RUNS_ROOT, arm.id, task.id, `run-${runIdx}`);
  fs.rmSync(runDir, { recursive: true, force: true });
  fs.mkdirSync(runDir, { recursive: true });
  const fxBase = task.split === 'heldout' ? path.resolve('fixtures_heldout') : path.resolve('fixtures');
  for (const fx of task.fixtures || []) {
    fs.cpSync(path.join(fxBase, fx), path.join(runDir, fx), { recursive: true });
  }

  const contents = [{ role: 'user', parts: [{ text: `${task.prompt}\n\nEnvironment notes: ${arm.envNote}` }] }];
  let runtimeError = 'none';
  let finalText = '';
  const start = Date.now();

  try {
    for (let turn = 0; turn < 10; turn += 1) {
      const data = await callModel(contents);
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
      const resps = calls.map((c) => {
        let out;
        try {
          out = execTool(runDir, c.functionCall.name, c.functionCall.args || {});
        } catch (err) {
          out = { error: err instanceof Error ? err.message : String(err) };
        }
        return { functionResponse: { name: c.functionCall.name, response: out } };
      });
      contents.push({ role: 'user', parts: resps });
    }
  } catch (err) {
    runtimeError = err instanceof Error ? err.message : String(err);
  }

  const infraError = /Gemini HTTP (429|503)|RESOURCE_EXHAUSTED|UNAVAILABLE|TimeoutError/i.test(runtimeError);
  let validation = { ok: false, reason: runtimeError, hallucinated: false };
  if (runtimeError === 'none') {
    validation = await task.validate(runDir, finalText);
  }
  return {
    armId: arm.id,
    taskId: task.id,
    split: task.split,
    run: runIdx,
    ok: Boolean(validation.ok),
    infraError,
    hallucinated: Boolean(validation.hallucinated),
    reason: validation.ok ? 'none' : validation.reason,
    durationMs: Date.now() - start,
  };
}

async function main() {
  const results = [];
  for (const arm of ARMS) {
    for (const task of TARGET_TASKS) {
      for (let i = 1; i <= RUNS_PER_ARM; i += 1) {
        const res = await runOne(arm, task, i);
        results.push(res);
        console.log(`[${arm.id}][${task.id}#${i}] ok=${res.ok} infra=${res.infraError} reason=${res.reason}`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    fs.mkdirSync(path.dirname(RESULTS_FILE), { recursive: true });
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
  }

  console.log('\n=== SUMMARY ===');
  for (const arm of ARMS) {
    const rows = results.filter((r) => r.armId === arm.id);
    const valid = rows.filter((r) => !r.infraError);
    const passed = valid.filter((r) => r.ok).length;
    const capCI = wilsonConfidenceInterval(passed, valid.length);
    const euCI = wilsonConfidenceInterval(passed, rows.length);
    console.log(`${arm.id}: valid=${passed}/${valid.length} (${capCI.formatted}), endUser=${passed}/${rows.length} (${euCI.formatted}), infra=${rows.length - valid.length}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
