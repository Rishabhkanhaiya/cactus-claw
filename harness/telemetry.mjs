import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// DSH core agent-loop (while (await this.turn()) / while (true)) has no fixed step cap;
// DSH Ralph subagent loop defaults maxRounds to 256 (@deepseek-ai/dsh-tool-ralph).
export const DEFAULT_APP_MAX_TURNS = 256;

const SENSITIVE_KEY_RE = /^(?:api_?key|authorization|bearer|token|secret|password|cookie)$/i;

export function truncateString(str, maxChars = 1000) {
  if (typeof str !== 'string') return '';
  if (str.length <= maxChars) return str;
  return `${str.slice(0, maxChars)}... [truncated ${str.length - maxChars} chars]`;
}

export function sanitizeAndTruncate(value, maxChars = 1000, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return truncateString(value, maxChars);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 4) return '[MaxDepth]';

  if (Array.isArray(value)) {
    const sliced = value.slice(0, 20).map((item) => sanitizeAndTruncate(item, maxChars, depth + 1));
    if (value.length > 20) sliced.push(`[... ${value.length - 20} more items truncated]`);
    return sliced;
  }

  if (typeof value === 'object') {
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < Math.min(keys.length, 30); i += 1) {
      const k = keys[i];
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeAndTruncate(value[k], Math.min(maxChars, 500), depth + 1);
      }
    }
    if (keys.length > 30) {
      out._truncatedKeys = keys.length - 30;
    }
    const serialized = JSON.stringify(out);
    if (serialized && serialized.length > maxChars * 2) {
      return { preview: truncateString(serialized, maxChars) };
    }
    return out;
  }

  return truncateString(String(value), maxChars);
}

export function createTokenUsageTracker() {
  const totals = {
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
    callsWithUsage: 0,
  };

  return {
    add(usageMetadata) {
      if (!usageMetadata || typeof usageMetadata !== 'object') return;
      const input = Number(usageMetadata.promptTokenCount || 0);
      const output = Number(usageMetadata.candidatesTokenCount || 0);
      const cached = Number(usageMetadata.cachedContentTokenCount || 0);
      const thinking = Number(usageMetadata.thoughtsTokenCount || 0);
      const total = Number(usageMetadata.totalTokenCount || input + output);
      totals.inputTokens += Number.isFinite(input) ? input : 0;
      totals.outputTokens += Number.isFinite(output) ? output : 0;
      totals.cachedTokens += Number.isFinite(cached) ? cached : 0;
      totals.thinkingTokens += Number.isFinite(thinking) ? thinking : 0;
      totals.totalTokens += Number.isFinite(total) ? total : 0;
      totals.callsWithUsage += 1;
    },
    snapshot() {
      return { ...totals };
    },
  };
}

export function classifyFinalStatus({ runtimeError, infraError, completedWithoutFinalText, hitTurnLimit }) {
  if (infraError) return 'infra_error';
  if (runtimeError && runtimeError !== 'none') return 'runtime_error';
  if (hitTurnLimit || completedWithoutFinalText) return 'turn_limit_exhausted';
  return 'completed';
}

export function formatToolCallTelemetry({ turn, name, args, result, error = null, durationMs = 0 }) {
  return {
    turn,
    name: String(name || 'unknown'),
    args: sanitizeAndTruncate(args ?? {}, 600),
    result: sanitizeAndTruncate(result ?? null, 1000),
    ...(error ? { error: truncateString(String(error), 400) } : {}),
    durationMs: Number(durationMs || 0),
  };
}

export function persistRunTelemetry(runDir, harnessRoot, record) {
  fs.mkdirSync(runDir, { recursive: true });
  const filePath = path.join(runDir, 'telemetry.json');
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2) + '\n', 'utf8');
  return path.relative(harnessRoot, filePath).replace(/\\/g, '/');
}

function sha256Short(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
}

export function collectRunProvenance(repoRoot = path.resolve('..')) {
  let gitCommitSha = 'unknown';
  try {
    gitCommitSha = execFileSync('git', ['rev-parse', '--short=9', 'HEAD'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim() || 'unknown';
  } catch {
    gitCommitSha = 'unknown';
  }

  const promptHashHasher = crypto.createHash('sha256');
  const promptFiles = [
    path.join(repoRoot, 'src', 'main', 'libs', 'officeAgentPrompt.ts'),
    path.join(repoRoot, 'resources', 'SYSTEM_PROMPT.md'),
  ];
  for (const filePath of promptFiles) {
    if (fs.existsSync(filePath)) {
      promptHashHasher.update(path.relative(repoRoot, filePath).replace(/\\/g, '/') + '\n');
      promptHashHasher.update(fs.readFileSync(filePath));
    }
  }
  const promptHash = promptHashHasher.digest('hex').slice(0, 16);

  const skillHashes = {};
  const skillsRoot = path.join(repoRoot, 'SKILLs');
  if (fs.existsSync(skillsRoot)) {
    const entries = fs.readdirSync(skillsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillFile = path.join(skillsRoot, entry.name, 'SKILL.md');
      if (fs.existsSync(skillFile)) {
        skillHashes[entry.name] = sha256Short(fs.readFileSync(skillFile));
      }
    }
  }

  let dshVersion = 'unknown';
  const pkgPath = path.join(repoRoot, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      dshVersion = pkg?.dsh?.version || 'unknown';
    } catch {
      dshVersion = 'unknown';
    }
  }

  return {
    gitCommitSha,
    promptHash,
    skillHashes,
    dshVersion,
  };
}
