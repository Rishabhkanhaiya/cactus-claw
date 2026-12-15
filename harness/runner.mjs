import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { TASKS } from './tasks.mjs';
import { generateReport } from './report.mjs';

function loadGeminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.resolve('..', 'server', '.env');
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = /^GEMINI_API_KEY=(.+)$/.exec(line.trim());
    if (m) return m[1].trim();
  }
  throw new Error('GEMINI_API_KEY not found in env or ../server/.env');
}

const API_KEY = loadGeminiKey();
const MODEL = process.env.HARNESS_MODEL || 'gemini-2.5-flash';
const RUNS_PER_TASK = Number(process.env.RUNS_PER_TASK || 3);
const FIXTURES_DIR = path.resolve('fixtures');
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

async function callGemini(body) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    if (resp.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 20000));
      continue;
    }
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`Gemini HTTP ${resp.status}: ${txt.slice(0, 200)}`);
    }
    return resp.json();
  }
}

async function runSingleTask(task, runIndex) {
  const runDir = path.join(RUNS_ROOT, task.id, `run-${runIndex}`);
  fs.rmSync(runDir, { recursive: true, force: true });
  fs.mkdirSync(runDir, { recursive: true });

  for (const fx of task.fixtures || []) {
    const src = path.join(FIXTURES_DIR, fx);
    const dst = path.join(runDir, fx);
    fs.cpSync(src, dst, { recursive: true });
  }

  const start = Date.now();
  let runtimeError = 'none';
  let finalText = '';

  try {
    if (task.mode === 'search') {
      const data = await callGemini({
        contents: [{ role: 'user', parts: [{ text: task.prompt }] }],
        tools: [{ googleSearch: {} }],
      });
      const parts = data.candidates?.[0]?.content?.parts || [];
      finalText = parts.map((p) => p.text || '').join('\n');
    } else {
      const contents = [
        {
          role: 'user',
          parts: [
            {
              text: `${task.prompt}\n\nEnvironment notes: Work strictly inside the current workspace using the provided tools. Write CommonJS (.cjs) scripts using require(...) and execute them with run_node (NODE_PATH already includes xlsx, pptxgenjs, and jszip). Finish with a brief summary once output files are created.`,
            },
          ],
        },
      ];

      for (let turn = 0; turn < 10; turn += 1) {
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
    category: task.category,
    run: runIndex,
    unassistedSuccess: Boolean(validation.ok),
    correctionNeeded: validation.ok ? 'none' : validation.reason,
    durationMs,
    hallucinationDetected: Boolean(validation.hallucinated),
    runtimeError,
  };
}

async function main() {
  const results = [];
  for (const task of TASKS) {
    for (let r = 1; r <= RUNS_PER_TASK; r += 1) {
      const res = await runSingleTask(task, r);
      results.push(res);
      console.log(
        `[${res.taskId}#${r}] ok=${res.unassistedSuccess} ${res.durationMs}ms reason=${res.correctionNeeded}`,
      );
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    fs.writeFileSync(path.join(RESULTS_DIR, 'runs.json'), JSON.stringify(results, null, 2));
  }

  const summary = generateReport(results);
  console.log('Report written to', summary.outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
