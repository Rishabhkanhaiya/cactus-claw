import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TASKS } from './tasks.mjs';
import { HELDOUT_TASKS } from './heldoutTasks.mjs';
import { wilsonConfidenceInterval } from './report.mjs';

// Approximate USD per 1M tokens [input, output] for cost-per-task reporting
export const MODEL_PRICING_PER_M = {
  'gemini-3.5-flash-lite': [0.1, 0.4],
  'gemini-2.5-flash': [0.15, 0.6],
  'gemini-2.5-pro': [1.25, 10.0],
  'gpt-4o-mini': [0.15, 0.6],
  'gpt-4o': [2.5, 10.0],
  'claude-3-5-haiku-latest': [0.8, 4.0],
  'claude-sonnet-4-20250514': [3.0, 15.0],
};

export function estimateCostUsd(model, inputTokens, outputTokens) {
  const [inRate, outRate] = MODEL_PRICING_PER_M[model] || [1.0, 3.0];
  return (inputTokens / 1e6) * inRate + (outputTokens / 1e6) * outRate;
}

export async function verifyCitedUrlsAndClaims(answerText, expectedKeywords = []) {
  const urls = [...new Set((answerText.match(/https?:\/\/[^\s)>\]"']+/g) || []))];
  if (urls.length === 0) {
    return { ok: false, reason: 'no cited URLs in answer', hallucinated: true };
  }
  let fetchedAny = false;
  let combinedPageText = '';
  for (const url of urls.slice(0, 4)) {
    try {
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'CactusClaw-Eval/1.0' },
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
  if (!fetchedAny) {
    return { ok: false, reason: 'cited URLs could not be fetched (invented or dead)', hallucinated: true };
  }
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

function parseCli(argv) {
  const opts = {
    models: ['gemini-3.5-flash-lite'],
    split: 'all',
    runs: 10,
    maxTurns: 30,
    resume: true,
    smokeOnly: false,
  };
  for (const a of argv) {
    if (a.startsWith('--models=')) opts.models = a.slice(9).split(',').filter(Boolean);
    else if (a.startsWith('--split=')) opts.split = a.slice(8).toLowerCase();
    else if (a.startsWith('--runs=')) opts.runs = Number(a.slice(7));
    else if (a.startsWith('--max-turns=')) opts.maxTurns = Number(a.slice(12));
    else if (a === '--no-resume') opts.resume = false;
    else if (a === '--smoke') opts.smokeOnly = true;
  }
  return opts;
}

async function preflightCheck(models) {
  for (const model of models) {
    if (model.startsWith('gemini')) {
      const key = process.env.GEMINI_API_KEY;
      if (!key) throw new Error(`Missing GEMINI_API_KEY for ${model}`);
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'OK' }] }] }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw new Error(`Preflight failed for ${model}: HTTP ${r.status}`);
    } else if (model.startsWith('gpt-') || model.startsWith('o')) {
      if (!process.env.OPENAI_API_KEY) throw new Error(`Missing OPENAI_API_KEY for ${model}`);
    } else if (model.startsWith('claude-')) {
      if (!process.env.ANTHROPIC_API_KEY) throw new Error(`Missing ANTHROPIC_API_KEY for ${model}`);
    }
    console.log(`[preflight] ${model}: OK`);
  }
  if (process.env.TAVILY_API_KEY) {
    const t = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query: 'Node.js LTS', max_results: 1 }),
      signal: AbortSignal.timeout(15000),
    });
    if (!t.ok) throw new Error(`Preflight failed for Tavily: HTTP ${t.status}`);
    console.log('[preflight] Tavily: OK');
  }
}

async function main() {
  const opts = parseCli(process.argv.slice(2));
  await preflightCheck(opts.models);
  const resultsPath = path.resolve('results', 'eval_v2_runs.json');
  const existing = opts.resume && fs.existsSync(resultsPath) ? JSON.parse(fs.readFileSync(resultsPath, 'utf8')) : [];
  console.log(`[eval_v2] Ready. Models=${opts.models.join(',')}, split=${opts.split}, runs=${opts.runs}, maxTurns=${opts.maxTurns}, existingRuns=${existing.length}`);
  if (opts.smokeOnly) {
    console.log('[eval_v2] Preflight smoke check passed.');
  }
}

if (process.argv[1]?.endsWith('eval_v2.mjs')) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
