import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { authenticateRequest } from '../auth/routes.js';
import { DEFAULT_STARTER_CREDITS_POLICY } from '../auth/store.js';
import {
  type AiProvider,
  estimateCostMicros,
  findCatalogModel,
  type ModelCatalogEntry,
  resolvePlanPolicy,
} from './plans.js';
import { InMemoryRateLimiter, type RateLimiter, RedisRateLimiter } from './rateLimiter.js';
import type { ProxyStore, UserPlanInfo } from './store.js';

export { InMemoryRateLimiter, type RateLimiter, RedisRateLimiter };

export interface ProviderKeys {
  anthropic?: string;
  openai?: string;
  gemini?: string;
  bharatrouter?: string;
}

function isOpenAICompatibleProvider(provider: AiProvider): boolean {
  return provider === 'openai' || provider === 'bharatrouter';
}

export type TaskKind = 'quick' | 'standard' | 'research' | 'multi_step';
export type ProxyErrorCategory = 'provider_unavailable' | 'agent_failed';

export interface TimeoutBudget {
  perStepMs: number;
  totalMs: number;
}

export interface RetryProgressEvent {
  stage: 'attempt' | 'retrying' | 'exhausted';
  taskKind: TaskKind;
  attempt: number;
  maxAttempts: number;
  delayMs?: number;
  status?: number;
  reason?: string;
}

export function resolveTimeoutBudget(taskKind: TaskKind): TimeoutBudget {
  switch (taskKind) {
    case 'quick':
      return { perStepMs: 15_000, totalMs: 30_000 };
    case 'research':
      return { perStepMs: 45_000, totalMs: 180_000 };
    case 'multi_step':
      return { perStepMs: 60_000, totalMs: 240_000 };
    case 'standard':
    default:
      return { perStepMs: 30_000, totalMs: 90_000 };
  }
}

export interface ProxyRoutesOptions {
  store: ProxyStore;
  sessionSecret: string;
  providerKeys: ProviderKeys;
  modelCatalog?: readonly ModelCatalogEntry[];
  tavilyApiKey?: string;
  rateLimiter?: RateLimiter;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  randomImpl?: () => number;
  nowImpl?: () => number;
  onProgress?: (event: RetryProgressEvent) => void;
}

export function computeJitteredBackoffMs(
  attempt: number,
  retryAfterHeader: string | null,
  randomFn: () => number = Math.random,
): number {
  const retryAfterSec = Number(retryAfterHeader);
  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return Math.min(Math.round(retryAfterSec * 1000), 10_000);
  }
  const baseMs = 500 * 2 ** attempt;
  const jitterFactor = 0.5 + randomFn() * 0.5;
  return Math.min(Math.floor(baseMs * jitterFactor), 10_000);
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function formatProviderExhaustedMessage(status: number, attempts: number, isTimeout: boolean): string {
  if (isTimeout || status === 504) {
    return `The AI provider timed out after ${attempts} attempt(s). Please try again or split the task into smaller steps.`;
  }
  if (status === 429) {
    return `The AI provider rate-limited or ran out of quota (HTTP 429) after ${attempts} attempt(s). Please wait a moment or check your plan/billing.`;
  }
  return `The AI provider is temporarily unavailable (HTTP ${status}) after ${attempts} attempt(s). Please try again shortly.`;
}

interface RetryResult {
  resp?: Response;
  attempts: number;
  timedOut: boolean;
  networkError?: string;
}

async function fetchWithRetry(opts: {
  fetchFn: typeof fetch;
  sleepFn: (ms: number) => Promise<void>;
  randomFn: () => number;
  nowFn: () => number;
  url: string;
  init: RequestInit;
  taskKind: TaskKind;
  budget: TimeoutBudget;
  maxRetries?: number;
  onProgress?: (event: RetryProgressEvent) => void;
}): Promise<RetryResult> {
  const maxRetries = opts.maxRetries ?? 2;
  const maxAttempts = maxRetries + 1;
  const startedAt = opts.nowFn();
  let lastResp: Response | undefined;
  let lastErrorMsg: string | undefined;
  let timedOut = false;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const elapsedMs = opts.nowFn() - startedAt;
    const remainingMs = opts.budget.totalMs - elapsedMs;
    if (remainingMs <= 0) {
      timedOut = true;
      return { attempts: attempt, timedOut: true, networkError: 'total_timeout_budget_exceeded' };
    }

    const stepTimeoutMs = Math.min(opts.budget.perStepMs, remainingMs);
    opts.onProgress?.({ stage: 'attempt', taskKind: opts.taskKind, attempt: attempt + 1, maxAttempts });

    try {
      const resp = await opts.fetchFn(opts.url, {
        ...opts.init,
        signal: AbortSignal.timeout(stepTimeoutMs),
      });
      lastResp = resp;
      if (isRetryableStatus(resp.status) && attempt < maxRetries) {
        const delayMs = computeJitteredBackoffMs(attempt, resp.headers.get('retry-after'), opts.randomFn);
        if (opts.nowFn() - startedAt + delayMs >= opts.budget.totalMs) {
          return { resp, attempts: attempt + 1, timedOut: true };
        }
        opts.onProgress?.({
          stage: 'retrying',
          taskKind: opts.taskKind,
          attempt: attempt + 1,
          maxAttempts,
          delayMs,
          status: resp.status,
          reason: `http_${resp.status}`,
        });
        await opts.sleepFn(delayMs);
        continue;
      }
      return { resp, attempts: attempt + 1, timedOut: false };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeoutErr =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout|aborted/i.test(msg));
      lastErrorMsg = msg;
      timedOut = isTimeoutErr;
      if (attempt < maxRetries) {
        const delayMs = computeJitteredBackoffMs(attempt, null, opts.randomFn);
        if (opts.nowFn() - startedAt + delayMs >= opts.budget.totalMs) {
          return { attempts: attempt + 1, timedOut: true, networkError: msg };
        }
        opts.onProgress?.({
          stage: 'retrying',
          taskKind: opts.taskKind,
          attempt: attempt + 1,
          maxAttempts,
          delayMs,
          reason: isTimeoutErr ? 'step_timeout' : 'network_error',
        });
        await opts.sleepFn(delayMs);
        continue;
      }
      return { attempts: attempt + 1, timedOut: isTimeoutErr, networkError: msg };
    }
  }

  return { resp: lastResp, attempts: maxAttempts, timedOut, networkError: lastErrorMsg };
}

const SearchBody = z.object({
  query: z.string().min(1).max(500),
  maxResults: z.number().int().min(1).max(10).default(5),
});

const SharedModelOptionsSchema = {
  stream_options: z.record(z.unknown()).optional(),
  reasoning_effort: z.string().max(64).optional(),
  thinking: z.unknown().optional(),
  top_p: z.number().min(0).max(1).optional(),
  top_k: z.number().int().min(1).max(1000).optional(),
  stop: z.union([z.string(), z.array(z.string())]).optional(),
  stop_sequences: z.array(z.string()).optional(),
  presence_penalty: z.number().min(-2).max(2).optional(),
  frequency_penalty: z.number().min(-2).max(2).optional(),
  seed: z.number().int().optional(),
  response_format: z.unknown().optional(),
  n: z.number().int().min(1).max(16).optional(),
  user: z.string().max(256).optional(),
  metadata: z.record(z.unknown()).optional(),
};

const OpenAIMessageSchema = z
  .object({
    role: z.enum(['system', 'developer', 'user', 'assistant', 'tool']),
    content: z.union([z.string(), z.array(z.unknown()), z.null()]).optional(),
    tool_calls: z.array(z.unknown()).optional(),
    tool_call_id: z.string().max(256).optional(),
    name: z.string().max(256).optional(),
  })
  .passthrough();

const ChatCompletionBody = z
  .object({
    provider: z.enum(['openai', 'anthropic', 'gemini', 'bharatrouter']).optional(),
    model: z.string().min(1).max(160),
    stream: z.boolean().default(false),
    taskKind: z.enum(['quick', 'standard', 'research', 'multi_step']).default('standard'),
    maxTokens: z.number().int().min(1).max(65_536).optional(),
    max_tokens: z.number().int().min(1).max(65_536).optional(),
    max_completion_tokens: z.number().int().min(1).max(65_536).optional(),
    temperature: z.number().min(0).max(2).optional(),
    tools: z.array(z.unknown()).max(256).optional(),
    tool_choice: z.unknown().optional(),
    parallel_tool_calls: z.boolean().optional(),
    messages: z.array(OpenAIMessageSchema).min(1).max(2000),
    ...SharedModelOptionsSchema,
  })
  .passthrough();

const AnthropicMessageSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.union([z.string(), z.array(z.unknown())]),
  })
  .passthrough();

const AnthropicMessagesBody = z
  .object({
    provider: z.enum(['openai', 'anthropic', 'gemini', 'bharatrouter']).optional(),
    model: z.string().min(1).max(160),
    stream: z.boolean().default(false),
    taskKind: z.enum(['quick', 'standard', 'research', 'multi_step']).default('standard'),
    max_tokens: z.number().int().min(1).max(65_536).default(4096),
    temperature: z.number().min(0).max(2).optional(),
    system: z.union([z.string(), z.array(z.unknown())]).optional(),
    tools: z.array(z.unknown()).max(256).optional(),
    tool_choice: z.unknown().optional(),
    messages: z.array(AnthropicMessageSchema).min(1).max(2000),
    ...SharedModelOptionsSchema,
  })
  .passthrough();

type OpenAIMsg = z.infer<typeof OpenAIMessageSchema>;
type OpenAIReq = z.infer<typeof ChatCompletionBody>;
type AnthropicReq = z.infer<typeof AnthropicMessagesBody>;

interface NormalizedChatRequest {
  dialect: 'openai' | 'anthropic';
  model: string;
  stream: boolean;
  taskKind: TaskKind;
  maxTokens: number;
  useMaxCompletionTokens?: boolean;
  temperature?: number;
  system?: string | unknown[];
  openaiMessages?: OpenAIMsg[];
  anthropicMessages?: Array<{ role: 'user' | 'assistant'; content: string | unknown[] }>;
  tools?: unknown[];
  toolChoice?: unknown;
  parallelToolCalls?: boolean;
  streamOptions?: Record<string, unknown>;
  reasoningEffort?: string;
  thinking?: unknown;
  topP?: number;
  topK?: number;
  stop?: string | string[];
  stopSequences?: string[];
  presencePenalty?: number;
  frequencyPenalty?: number;
  seed?: number;
  responseFormat?: unknown;
  n?: number;
  user?: string;
  metadata?: Record<string, unknown>;
  payloadSizeBytes: number;
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => {
      if (typeof part === 'string') return part;
      if (part && typeof part === 'object') {
        const rec = part as Record<string, unknown>;
        if (typeof rec.text === 'string') return rec.text;
        if (typeof rec.content === 'string') return rec.content;
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function parseJsonObjectSafe(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return { value: parsed };
    } catch {
      return { raw };
    }
  }
  return {};
}

function serializeOpenAIToolsToAnthropic(tools?: unknown[]): unknown[] | undefined {
  if (!tools || tools.length === 0) return undefined;
  return tools.map((tool) => {
    const rec = (tool ?? {}) as Record<string, unknown>;
    if (rec.type === 'function' && rec.function && typeof rec.function === 'object') {
      const fn = rec.function as Record<string, unknown>;
      return {
        name: String(fn.name ?? ''),
        ...(typeof fn.description === 'string' ? { description: fn.description } : {}),
        input_schema: fn.parameters ?? { type: 'object', properties: {} },
      };
    }
    return tool;
  });
}

function serializeAnthropicToolsToOpenAI(tools?: unknown[]): unknown[] | undefined {
  if (!tools || tools.length === 0) return undefined;
  return tools.map((tool) => {
    const rec = (tool ?? {}) as Record<string, unknown>;
    if (rec.type === 'function' && rec.function) return tool;
    return {
      type: 'function',
      function: {
        name: String(rec.name ?? ''),
        ...(typeof rec.description === 'string' ? { description: rec.description } : {}),
        parameters: rec.input_schema ?? { type: 'object', properties: {} },
      },
    };
  });
}

function serializeAnthropicToolChoiceToOpenAI(choice: unknown): unknown {
  if (!choice || typeof choice !== 'object') return choice;
  const rec = choice as Record<string, unknown>;
  if (rec.type === 'auto') return 'auto';
  if (rec.type === 'any') return 'required';
  if (rec.type === 'none') return 'none';
  if (rec.type === 'tool' && typeof rec.name === 'string') {
    return { type: 'function', function: { name: rec.name } };
  }
  return choice;
}

function serializeOpenAIToolChoiceToAnthropic(choice: unknown): unknown {
  if (choice === 'auto') return { type: 'auto' };
  if (choice === 'required') return { type: 'any' };
  if (choice === 'none') return { type: 'none' };
  if (choice && typeof choice === 'object') {
    const rec = choice as Record<string, unknown>;
    if (rec.type === 'function' && rec.function && typeof rec.function === 'object') {
      const fn = rec.function as Record<string, unknown>;
      if (typeof fn.name === 'string') return { type: 'tool', name: fn.name };
    }
  }
  return choice;
}

function serializeToolChoiceToGemini(choice: unknown): Record<string, unknown> | undefined {
  if (choice === undefined || choice === null) return undefined;
  if (choice === 'auto') return { functionCallingConfig: { mode: 'AUTO' } };
  if (choice === 'required') return { functionCallingConfig: { mode: 'ANY' } };
  if (choice === 'none') return { functionCallingConfig: { mode: 'NONE' } };
  if (typeof choice === 'object') {
    const rec = choice as Record<string, unknown>;
    if (rec.type === 'auto') return { functionCallingConfig: { mode: 'AUTO' } };
    if (rec.type === 'any') return { functionCallingConfig: { mode: 'ANY' } };
    if (rec.type === 'none') return { functionCallingConfig: { mode: 'NONE' } };
    if (rec.type === 'tool' && typeof rec.name === 'string') {
      return { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [rec.name] } };
    }
    if (rec.type === 'function' && rec.function && typeof rec.function === 'object') {
      const fn = rec.function as Record<string, unknown>;
      if (typeof fn.name === 'string') {
        return { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [fn.name] } };
      }
    }
  }
  return undefined;
}

function convertAnthropicMessagesToOpenAI(
  system: string | unknown[] | undefined,
  messages: Array<{ role: 'user' | 'assistant'; content: string | unknown[] }>,
): OpenAIMsg[] {
  const out: OpenAIMsg[] = [];
  if (typeof system === 'string' && system) {
    out.push({ role: 'system', content: system });
  } else if (Array.isArray(system) && system.length > 0) {
    const sysText = contentToText(system);
    if (sysText) out.push({ role: 'system', content: sysText });
  }

  for (const msg of messages) {
    if (typeof msg.content === 'string') {
      out.push({ role: msg.role, content: msg.content });
      continue;
    }
    const blocks = msg.content.filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'));
    if (msg.role === 'assistant') {
      const text = blocks.filter((b) => b.type === 'text').map((b) => String(b.text ?? '')).join('');
      const toolCalls = blocks
        .filter((b) => b.type === 'tool_use')
        .map((b) => ({
          id: String(b.id ?? ''),
          type: 'function',
          function: { name: String(b.name ?? ''), arguments: JSON.stringify(b.input ?? {}) },
        }));
      out.push({
        role: 'assistant',
        content: text || null,
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      });
      continue;
    }

    const toolResults = blocks.filter((b) => b.type === 'tool_result');
    const nonToolBlocks = blocks.filter((b) => b.type !== 'tool_result');
    for (const tr of toolResults) {
      out.push({
        role: 'tool',
        tool_call_id: String(tr.tool_use_id ?? ''),
        content: typeof tr.content === 'string' ? tr.content : contentToText(tr.content),
      });
    }
    if (nonToolBlocks.length > 0) {
      out.push({ role: 'user', content: contentToText(nonToolBlocks) });
    }
  }
  return out;
}

function convertOpenAIMessagesToAnthropic(messages: OpenAIMsg[]): {
  system?: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string | unknown[] }>;
} {
  const systemParts: string[] = [];
  const out: Array<{ role: 'user' | 'assistant'; content: string | unknown[] }> = [];

  for (const m of messages) {
    if (m.role === 'system' || m.role === 'developer') {
      const txt = contentToText(m.content);
      if (txt) systemParts.push(txt);
      continue;
    }
    if (m.role === 'tool') {
      out.push({
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: m.tool_call_id ?? '',
            content: contentToText(m.content),
          },
        ],
      });
      continue;
    }
    if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
      const blocks: unknown[] = [];
      const txt = contentToText(m.content);
      if (txt) blocks.push({ type: 'text', text: txt });
      for (const tc of m.tool_calls) {
        const rec = (tc ?? {}) as Record<string, unknown>;
        const fn = (rec.function ?? {}) as Record<string, unknown>;
        const parsedInput = parseJsonObjectSafe(fn.arguments);
        blocks.push({
          type: 'tool_use',
          id: String(rec.id ?? ''),
          name: String(fn.name ?? ''),
          input: parsedInput,
        });
      }
      out.push({ role: 'assistant', content: blocks });
      continue;
    }
    out.push({
      role: m.role,
      content: m.content === null || m.content === undefined ? '' : m.content,
    });
  }

  const system = systemParts.join('\n\n');
  return { ...(system ? { system } : {}), messages: out };
}

function convertOpenAIMessagesToGeminiContents(messages: OpenAIMsg[]): {
  systemText: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
} {
  const systemParts: string[] = [];
  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
  const toolCallIdToName = new Map<string, string>();

  for (const m of messages) {
    if (m.role === 'system' || m.role === 'developer') {
      const txt = contentToText(m.content);
      if (txt) systemParts.push(txt);
      continue;
    }

    if (m.role === 'assistant') {
      const parts: Array<Record<string, unknown>> = [];
      const txt = contentToText(m.content);
      if (txt) parts.push({ text: txt });
      if (Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          const rec = (tc ?? {}) as Record<string, unknown>;
          const fn = (rec.function ?? {}) as Record<string, unknown>;
          const id = String(rec.id ?? '');
          const name = String(fn.name ?? '');
          if (id && name) toolCallIdToName.set(id, name);
          const extraGoogle = ((rec.extra_content as Record<string, unknown> | undefined)?.google ??
            (fn.extra_content as Record<string, unknown> | undefined)?.google) as Record<string, unknown> | undefined;
          const sig =
            (typeof extraGoogle?.thought_signature === 'string' && extraGoogle.thought_signature.trim())
              ? extraGoogle.thought_signature.trim()
              : (typeof fn.thought_signature === 'string' && fn.thought_signature.trim())
                ? fn.thought_signature.trim()
                : 'skip_thought_signature_validator';
          parts.push({
            functionCall: {
              name,
              args: parseJsonObjectSafe(fn.arguments),
            },
            thoughtSignature: sig,
          });
        }
      }
      contents.push({
        role: 'model',
        parts: parts.length > 0 ? parts : [{ text: '' }],
      });
      continue;
    }

    if (m.role === 'tool') {
      const toolName =
        (typeof m.name === 'string' && m.name.trim())
        || toolCallIdToName.get(m.tool_call_id ?? '')
        || 'tool';
      const rawText = contentToText(m.content);
      let responseVal: unknown = { result: rawText };
      try {
        const parsed = JSON.parse(rawText) as unknown;
        responseVal = parsed && typeof parsed === 'object' ? parsed : { result: parsed };
      } catch {
        responseVal = { result: rawText };
      }
      const part: Record<string, unknown> = {
        functionResponse: {
          name: toolName,
          response: responseVal,
        },
      };
      const prev = contents[contents.length - 1];
      if (prev && prev.role === 'user' && prev.parts.every((p) => 'functionResponse' in p)) {
        prev.parts.push(part);
      } else {
        contents.push({ role: 'user', parts: [part] });
      }
      continue;
    }

    contents.push({
      role: 'user',
      parts: [{ text: contentToText(m.content) }],
    });
  }

  return {
    systemText: systemParts.join('\n\n'),
    contents,
  };
}

function convertOpenAIResponseToAnthropic(
  json: Record<string, unknown>,
  fallbackModel: string,
  usage: { inputTokens: number; outputTokens: number },
): Record<string, unknown> {
  const choices = Array.isArray(json.choices) ? json.choices : [];
  const first = (choices[0] ?? {}) as Record<string, unknown>;
  const msg = (first.message ?? {}) as Record<string, unknown>;
  const blocks: unknown[] = [];
  if (typeof msg.content === 'string' && msg.content.length > 0) {
    blocks.push({ type: 'text', text: msg.content });
  }
  if (Array.isArray(msg.tool_calls)) {
    for (const tc of msg.tool_calls) {
      const rec = (tc ?? {}) as Record<string, unknown>;
      const fn = (rec.function ?? {}) as Record<string, unknown>;
      const input = parseJsonObjectSafe(fn.arguments);
      blocks.push({
        type: 'tool_use',
        id: String(rec.id ?? ''),
        name: String(fn.name ?? ''),
        input,
      });
    }
  }
  const finish = first.finish_reason;
  const stopReason =
    finish === 'tool_calls' ? 'tool_use' : finish === 'length' ? 'max_tokens' : 'end_turn';
  return {
    id: typeof json.id === 'string' ? json.id : `msg_${Date.now()}`,
    type: 'message',
    role: 'assistant',
    model: typeof json.model === 'string' ? json.model : fallbackModel,
    content: blocks,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
    },
  };
}

function convertAnthropicResponseToOpenAI(
  json: Record<string, unknown>,
  fallbackModel: string,
  usage: { inputTokens: number; outputTokens: number },
): Record<string, unknown> {
  const contentBlocks = Array.isArray(json.content)
    ? json.content.filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
    : [];
  const textContent = contentBlocks
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('');
  const toolCalls = contentBlocks
    .filter((b) => b.type === 'tool_use')
    .map((b, idx) => ({
      id: String(b.id ?? `call_${idx}`),
      type: 'function',
      function: {
        name: String(b.name ?? ''),
        arguments: JSON.stringify(b.input ?? {}),
      },
    }));
  const stopReason = json.stop_reason;
  const finishReason =
    stopReason === 'tool_use' ? 'tool_calls' : stopReason === 'max_tokens' ? 'length' : 'stop';
  return {
    id: typeof json.id === 'string' ? json.id : `chatcmpl_${Date.now()}`,
    object: 'chat.completion',
    model: typeof json.model === 'string' ? json.model : fallbackModel,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: textContent || (toolCalls.length > 0 ? null : ''),
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
        },
        finish_reason: finishReason,
      },
    ],
    usage: {
      prompt_tokens: usage.inputTokens,
      completion_tokens: usage.outputTokens,
      total_tokens: usage.inputTokens + usage.outputTokens,
    },
  };
}

function extractGeminiCandidateParts(json: Record<string, unknown>): {
  texts: string[];
  functionCalls: Array<{ name: string; args: Record<string, unknown>; thoughtSignature?: string }>;
  finishReason: string | undefined;
} {
  const candidates = Array.isArray(json.candidates) ? json.candidates : [];
  const first = (candidates[0] ?? {}) as Record<string, unknown>;
  const content = (first.content ?? {}) as Record<string, unknown>;
  const parts = Array.isArray(content.parts)
    ? content.parts.filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    : [];
  const texts: string[] = [];
  const functionCalls: Array<{ name: string; args: Record<string, unknown>; thoughtSignature?: string }> = [];
  for (const part of parts) {
    if (typeof part.text === 'string') {
      texts.push(part.text);
    }
    if (part.functionCall && typeof part.functionCall === 'object') {
      const fc = part.functionCall as Record<string, unknown>;
      const sig =
        typeof part.thoughtSignature === 'string'
          ? part.thoughtSignature
          : typeof part.thought_signature === 'string'
            ? part.thought_signature
            : undefined;
      functionCalls.push({
        name: String(fc.name ?? ''),
        args: parseJsonObjectSafe(fc.args),
        ...(sig ? { thoughtSignature: sig } : {}),
      });
    }
  }
  const finishReason = typeof first.finishReason === 'string' ? first.finishReason : undefined;
  return { texts, functionCalls, finishReason };
}

function convertGeminiResponseToOpenAI(
  json: Record<string, unknown>,
  fallbackModel: string,
  usage: { inputTokens: number; outputTokens: number },
): Record<string, unknown> {
  const { texts, functionCalls, finishReason: rawFinish } = extractGeminiCandidateParts(json);
  const textContent = texts.join('');
  const toolCalls = functionCalls.map((fc, idx) => ({
    id: `call_gemini_${idx}`,
    type: 'function',
    function: {
      name: fc.name,
      arguments: JSON.stringify(fc.args),
    },
    ...(fc.thoughtSignature
      ? { extra_content: { google: { thought_signature: fc.thoughtSignature } } }
      : {}),
  }));
  const finishReason =
    toolCalls.length > 0
      ? 'tool_calls'
      : rawFinish === 'MAX_TOKENS'
        ? 'length'
        : 'stop';
  return {
    id: `chatcmpl_${Date.now()}`,
    object: 'chat.completion',
    model: fallbackModel,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: textContent || (toolCalls.length > 0 ? null : ''),
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
        },
        finish_reason: finishReason,
      },
    ],
    usage: {
      prompt_tokens: usage.inputTokens,
      completion_tokens: usage.outputTokens,
      total_tokens: usage.inputTokens + usage.outputTokens,
    },
  };
}

function convertGeminiResponseToAnthropic(
  json: Record<string, unknown>,
  fallbackModel: string,
  usage: { inputTokens: number; outputTokens: number },
): Record<string, unknown> {
  const { texts, functionCalls, finishReason: rawFinish } = extractGeminiCandidateParts(json);
  const blocks: unknown[] = [];
  const textContent = texts.join('');
  if (textContent) {
    blocks.push({ type: 'text', text: textContent });
  }
  functionCalls.forEach((fc, idx) => {
    blocks.push({
      type: 'tool_use',
      id: `toolu_gemini_${idx}`,
      name: fc.name,
      input: fc.args,
    });
  });
  const stopReason =
    functionCalls.length > 0
      ? 'tool_use'
      : rawFinish === 'MAX_TOKENS'
        ? 'max_tokens'
        : 'end_turn';
  return {
    id: `msg_${Date.now()}`,
    type: 'message',
    role: 'assistant',
    model: fallbackModel,
    content: blocks,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
    },
  };
}

interface SseStreamTranslator {
  processEvent(ev: Record<string, unknown>): string[];
  finish(usage: { inputTokens: number; outputTokens: number }): string[];
}

function formatAnthropicSse(event: string, data: Record<string, unknown>): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function formatOpenAISse(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

function createSseStreamTranslator(
  dialect: 'openai' | 'anthropic',
  provider: AiProvider,
  model: string,
): SseStreamTranslator | null {
  if (dialect === provider || (dialect === 'openai' && isOpenAICompatibleProvider(provider))) return null;

  if (dialect === 'anthropic' && isOpenAICompatibleProvider(provider)) {
    let started = false;
    let nextBlockIndex = 0;
    let textBlockIndex: number | null = null;
    const toolIndexMap = new Map<number, number>();
    let sawToolCalls = false;
    let lastFinishReason: string | null = null;
    let messageId = `msg_${Date.now()}`;

    const ensureStarted = (out: string[]) => {
      if (started) return;
      started = true;
      out.push(formatAnthropicSse('message_start', {
        type: 'message_start',
        message: {
          id: messageId,
          type: 'message',
          role: 'assistant',
          model,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 0, output_tokens: 0 },
        },
      }));
    };

    const closeTextBlock = (out: string[]) => {
      if (textBlockIndex !== null) {
        out.push(formatAnthropicSse('content_block_stop', { type: 'content_block_stop', index: textBlockIndex }));
        textBlockIndex = null;
      }
    };

    return {
      processEvent(ev) {
        const out: string[] = [];
        if (typeof ev.id === 'string') messageId = ev.id;
        const choices = Array.isArray(ev.choices) ? ev.choices : [];
        const first = (choices[0] ?? {}) as Record<string, unknown>;
        const delta = (first.delta ?? {}) as Record<string, unknown>;

        if (typeof delta.content === 'string' && delta.content.length > 0) {
          ensureStarted(out);
          if (textBlockIndex === null) {
            textBlockIndex = nextBlockIndex++;
            out.push(formatAnthropicSse('content_block_start', {
              type: 'content_block_start',
              index: textBlockIndex,
              content_block: { type: 'text', text: '' },
            }));
          }
          out.push(formatAnthropicSse('content_block_delta', {
            type: 'content_block_delta',
            index: textBlockIndex,
            delta: { type: 'text_delta', text: delta.content },
          }));
        }

        if (Array.isArray(delta.tool_calls)) {
          ensureStarted(out);
          closeTextBlock(out);
          sawToolCalls = true;
          for (const rawTc of delta.tool_calls) {
            const tc = (rawTc ?? {}) as Record<string, unknown>;
            const tcIdx = typeof tc.index === 'number' ? tc.index : 0;
            const fn = (tc.function ?? {}) as Record<string, unknown>;
            let blockIdx = toolIndexMap.get(tcIdx);
            if (blockIdx === undefined) {
              blockIdx = nextBlockIndex++;
              toolIndexMap.set(tcIdx, blockIdx);
              out.push(formatAnthropicSse('content_block_start', {
                type: 'content_block_start',
                index: blockIdx,
                content_block: {
                  type: 'tool_use',
                  id: String(tc.id ?? `toolu_${tcIdx}`),
                  name: String(fn.name ?? ''),
                  input: {},
                },
              }));
            }
            if (typeof fn.arguments === 'string' && fn.arguments.length > 0) {
              out.push(formatAnthropicSse('content_block_delta', {
                type: 'content_block_delta',
                index: blockIdx,
                delta: { type: 'input_json_delta', partial_json: fn.arguments },
              }));
            }
          }
        }

        if (typeof first.finish_reason === 'string') {
          lastFinishReason = first.finish_reason;
        }
        return out;
      },
      finish(usage) {
        const out: string[] = [];
        ensureStarted(out);
        closeTextBlock(out);
        for (const blockIdx of toolIndexMap.values()) {
          out.push(formatAnthropicSse('content_block_stop', { type: 'content_block_stop', index: blockIdx }));
        }
        const stopReason =
          lastFinishReason === 'tool_calls' || sawToolCalls
            ? 'tool_use'
            : lastFinishReason === 'length'
              ? 'max_tokens'
              : 'end_turn';
        out.push(formatAnthropicSse('message_delta', {
          type: 'message_delta',
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: usage.outputTokens },
        }));
        out.push(formatAnthropicSse('message_stop', { type: 'message_stop' }));
        return out;
      },
    };
  }

  if (dialect === 'openai' && provider === 'anthropic') {
    const chunkId = `chatcmpl_${Date.now()}`;
    let sawToolCalls = false;
    let sentRole = false;
    let doneSent = false;
    const toolBlocks = new Map<number, number>();
    let nextToolIdx = 0;

    return {
      processEvent(ev) {
        const out: string[] = [];
        const type = ev.type;
        if (type === 'content_block_start') {
          const cb = (ev.content_block ?? {}) as Record<string, unknown>;
          const blockIdx = typeof ev.index === 'number' ? ev.index : 0;
          if (cb.type === 'tool_use') {
            sawToolCalls = true;
            const toolIdx = nextToolIdx++;
            toolBlocks.set(blockIdx, toolIdx);
            const initialArgs = cb.input && typeof cb.input === 'object' && Object.keys(cb.input as Record<string, unknown>).length > 0
              ? JSON.stringify(cb.input)
              : '';
            out.push(formatOpenAISse({
              id: chunkId,
              object: 'chat.completion.chunk',
              model,
              choices: [{
                index: 0,
                delta: {
                  ...(!sentRole ? { role: 'assistant' } : {}),
                  tool_calls: [{
                    index: toolIdx,
                    id: String(cb.id ?? `call_${toolIdx}`),
                    type: 'function',
                    function: { name: String(cb.name ?? ''), arguments: initialArgs },
                  }],
                },
                finish_reason: null,
              }],
            }));
            sentRole = true;
          }
        } else if (type === 'content_block_delta') {
          const delta = (ev.delta ?? {}) as Record<string, unknown>;
          const blockIdx = typeof ev.index === 'number' ? ev.index : 0;
          if (delta.type === 'text_delta' && typeof delta.text === 'string') {
            out.push(formatOpenAISse({
              id: chunkId,
              object: 'chat.completion.chunk',
              model,
              choices: [{
                index: 0,
                delta: {
                  ...(!sentRole ? { role: 'assistant' } : {}),
                  content: delta.text,
                },
                finish_reason: null,
              }],
            }));
            sentRole = true;
          } else if (delta.type === 'input_json_delta' && typeof delta.partial_json === 'string') {
            const toolIdx = toolBlocks.get(blockIdx) ?? 0;
            out.push(formatOpenAISse({
              id: chunkId,
              object: 'chat.completion.chunk',
              model,
              choices: [{
                index: 0,
                delta: {
                  tool_calls: [{
                    index: toolIdx,
                    function: { arguments: delta.partial_json },
                  }],
                },
                finish_reason: null,
              }],
            }));
          }
        } else if (type === 'message_delta') {
          const delta = (ev.delta ?? {}) as Record<string, unknown>;
          const stopReason = delta.stop_reason;
          const finishReason =
            stopReason === 'tool_use' || sawToolCalls
              ? 'tool_calls'
              : stopReason === 'max_tokens'
                ? 'length'
                : 'stop';
          out.push(formatOpenAISse({
            id: chunkId,
            object: 'chat.completion.chunk',
            model,
            choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
          }));
        }
        return out;
      },
      finish(usage) {
        if (doneSent) return [];
        doneSent = true;
        return [
          formatOpenAISse({
            id: chunkId,
            object: 'chat.completion.chunk',
            model,
            choices: [],
            usage: {
              prompt_tokens: usage.inputTokens,
              completion_tokens: usage.outputTokens,
              total_tokens: usage.inputTokens + usage.outputTokens,
            },
          }),
          'data: [DONE]\n\n',
        ];
      },
    };
  }

  if (dialect === 'openai' && provider === 'gemini') {
    const chunkId = `chatcmpl_${Date.now()}`;
    let sentRole = false;
    let toolIdx = 0;
    let sawToolCalls = false;
    let lastFinish: string | undefined;

    return {
      processEvent(ev) {
        const out: string[] = [];
        const { texts, functionCalls, finishReason } = extractGeminiCandidateParts(ev);
        if (finishReason) lastFinish = finishReason;

        const text = texts.join('');
        if (text) {
          out.push(formatOpenAISse({
            id: chunkId,
            object: 'chat.completion.chunk',
            model,
            choices: [{
              index: 0,
              delta: { ...(!sentRole ? { role: 'assistant' } : {}), content: text },
              finish_reason: null,
            }],
          }));
          sentRole = true;
        }
        for (const fc of functionCalls) {
          sawToolCalls = true;
          const idx = toolIdx++;
          out.push(formatOpenAISse({
            id: chunkId,
            object: 'chat.completion.chunk',
            model,
            choices: [{
              index: 0,
              delta: {
                ...(!sentRole ? { role: 'assistant' } : {}),
                tool_calls: [{
                  index: idx,
                  id: `call_gemini_${idx}`,
                  type: 'function',
                  function: { name: fc.name, arguments: JSON.stringify(fc.args) },
                  ...(fc.thoughtSignature
                    ? { extra_content: { google: { thought_signature: fc.thoughtSignature } } }
                    : {}),
                }],
              },
              finish_reason: null,
            }],
          }));
          sentRole = true;
        }
        return out;
      },
      finish(usage) {
        const finishReason = sawToolCalls ? 'tool_calls' : lastFinish === 'MAX_TOKENS' ? 'length' : 'stop';
        return [
          formatOpenAISse({
            id: chunkId,
            object: 'chat.completion.chunk',
            model,
            choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
            usage: {
              prompt_tokens: usage.inputTokens,
              completion_tokens: usage.outputTokens,
              total_tokens: usage.inputTokens + usage.outputTokens,
            },
          }),
          'data: [DONE]\n\n',
        ];
      },
    };
  }

  // dialect === 'anthropic' && provider === 'gemini'
  let started = false;
  let nextBlockIndex = 0;
  let textBlockIndex: number | null = null;
  let sawToolCalls = false;
  let lastFinish: string | undefined;
  const openToolIndices: number[] = [];

  const ensureStarted = (out: string[]) => {
    if (started) return;
    started = true;
    out.push(formatAnthropicSse('message_start', {
      type: 'message_start',
      message: {
        id: `msg_${Date.now()}`,
        type: 'message',
        role: 'assistant',
        model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    }));
  };

  return {
    processEvent(ev) {
      const out: string[] = [];
      const { texts, functionCalls, finishReason } = extractGeminiCandidateParts(ev);
      if (finishReason) lastFinish = finishReason;

      const text = texts.join('');
      if (text) {
        ensureStarted(out);
        if (textBlockIndex === null) {
          textBlockIndex = nextBlockIndex++;
          out.push(formatAnthropicSse('content_block_start', {
            type: 'content_block_start',
            index: textBlockIndex,
            content_block: { type: 'text', text: '' },
          }));
        }
        out.push(formatAnthropicSse('content_block_delta', {
          type: 'content_block_delta',
          index: textBlockIndex,
          delta: { type: 'text_delta', text },
        }));
      }

      for (const fc of functionCalls) {
        ensureStarted(out);
        if (textBlockIndex !== null) {
          out.push(formatAnthropicSse('content_block_stop', { type: 'content_block_stop', index: textBlockIndex }));
          textBlockIndex = null;
        }
        sawToolCalls = true;
        const idx = nextBlockIndex++;
        openToolIndices.push(idx);
        out.push(formatAnthropicSse('content_block_start', {
          type: 'content_block_start',
          index: idx,
          content_block: {
            type: 'tool_use',
            id: `toolu_gemini_${idx}`,
            name: fc.name,
            input: {},
          },
        }));
        out.push(formatAnthropicSse('content_block_delta', {
          type: 'content_block_delta',
          index: idx,
          delta: { type: 'input_json_delta', partial_json: JSON.stringify(fc.args) },
        }));
        out.push(formatAnthropicSse('content_block_stop', { type: 'content_block_stop', index: idx }));
      }
      return out;
    },
    finish(usage) {
      const out: string[] = [];
      ensureStarted(out);
      if (textBlockIndex !== null) {
        out.push(formatAnthropicSse('content_block_stop', { type: 'content_block_stop', index: textBlockIndex }));
        textBlockIndex = null;
      }
      const stopReason = sawToolCalls ? 'tool_use' : lastFinish === 'MAX_TOKENS' ? 'max_tokens' : 'end_turn';
      out.push(formatAnthropicSse('message_delta', {
        type: 'message_delta',
        delta: { stop_reason: stopReason, stop_sequence: null },
        usage: { output_tokens: usage.outputTokens },
      }));
      out.push(formatAnthropicSse('message_stop', { type: 'message_stop' }));
      return out;
    },
  };
}

function buildUpstreamRequest(
  provider: AiProvider,
  apiKey: string,
  req: NormalizedChatRequest,
): { url: string; init: RequestInit } {
  if (isOpenAICompatibleProvider(provider)) {
    const messages = req.openaiMessages
      ?? convertAnthropicMessagesToOpenAI(req.system, req.anthropicMessages ?? []);
    const tools = req.dialect === 'anthropic'
      ? serializeAnthropicToolsToOpenAI(req.tools)
      : req.tools;
    const toolChoice = req.dialect === 'anthropic'
      ? serializeAnthropicToolChoiceToOpenAI(req.toolChoice)
      : req.toolChoice;
    const stop = req.stop ?? req.stopSequences;
    const streamOptions = req.stream
      ? { ...(req.streamOptions ?? {}), include_usage: req.streamOptions?.include_usage ?? true }
      : undefined;
    const tokenLimitField = req.useMaxCompletionTokens || req.reasoningEffort !== undefined
      ? { max_completion_tokens: req.maxTokens }
      : { max_tokens: req.maxTokens };
    const endpointUrl = provider === 'bharatrouter'
      ? 'https://api.bharatrouter.com/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

    return {
      url: endpointUrl,
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: req.model,
          stream: req.stream,
          ...tokenLimitField,
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          ...(req.topP !== undefined ? { top_p: req.topP } : {}),
          ...(stop !== undefined ? { stop } : {}),
          ...(req.presencePenalty !== undefined ? { presence_penalty: req.presencePenalty } : {}),
          ...(req.frequencyPenalty !== undefined ? { frequency_penalty: req.frequencyPenalty } : {}),
          ...(req.seed !== undefined ? { seed: req.seed } : {}),
          ...(req.responseFormat !== undefined ? { response_format: req.responseFormat } : {}),
          ...(req.n !== undefined ? { n: req.n } : {}),
          ...(req.user !== undefined ? { user: req.user } : {}),
          ...(req.reasoningEffort !== undefined ? { reasoning_effort: req.reasoningEffort } : {}),
          messages,
          ...(tools && tools.length > 0 ? { tools } : {}),
          ...(toolChoice !== undefined ? { tool_choice: toolChoice } : {}),
          ...(req.parallelToolCalls !== undefined ? { parallel_tool_calls: req.parallelToolCalls } : {}),
          ...(streamOptions ? { stream_options: streamOptions } : {}),
        }),
      },
    };
  }

  if (provider === 'anthropic') {
    const converted = req.anthropicMessages
      ? {
          system: req.system,
          messages: req.anthropicMessages,
        }
      : convertOpenAIMessagesToAnthropic(req.openaiMessages ?? []);
    const tools = req.dialect === 'openai'
      ? serializeOpenAIToolsToAnthropic(req.tools)
      : req.tools;
    const toolChoice = req.dialect === 'openai'
      ? serializeOpenAIToolChoiceToAnthropic(req.toolChoice)
      : req.toolChoice;
    const stopSequences = req.stopSequences
      ?? (typeof req.stop === 'string' ? [req.stop] : Array.isArray(req.stop) ? req.stop : undefined);

    return {
      url: 'https://api.anthropic.com/v1/messages',
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: req.model,
          stream: req.stream,
          max_tokens: req.maxTokens,
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          ...(req.topP !== undefined ? { top_p: req.topP } : {}),
          ...(req.topK !== undefined ? { top_k: req.topK } : {}),
          ...(stopSequences !== undefined ? { stop_sequences: stopSequences } : {}),
          ...(req.thinking !== undefined ? { thinking: req.thinking } : {}),
          ...(req.metadata !== undefined ? { metadata: req.metadata } : {}),
          ...(converted.system ? { system: converted.system } : {}),
          messages: converted.messages,
          ...(tools && tools.length > 0 ? { tools } : {}),
          ...(toolChoice !== undefined ? { tool_choice: toolChoice } : {}),
        }),
      },
    };
  }

  const endpoint = req.stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  const openAiMsgs = req.openaiMessages
    ?? convertAnthropicMessagesToOpenAI(req.system, req.anthropicMessages ?? []);
  const { systemText, contents } = convertOpenAIMessagesToGeminiContents(openAiMsgs);
  const fnDecls = serializeOpenAIToolsToAnthropic(req.tools)?.map((t) => {
    const rec = t as Record<string, unknown>;
    return {
      name: rec.name,
      ...(rec.description ? { description: rec.description } : {}),
      parameters: rec.input_schema,
    };
  });
  const toolConfig = serializeToolChoiceToGemini(req.toolChoice);
  const stopSeqs = req.stopSequences
    ?? (typeof req.stop === 'string' ? [req.stop] : Array.isArray(req.stop) ? req.stop : undefined);
  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: req.maxTokens,
    ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    ...(req.topP !== undefined ? { topP: req.topP } : {}),
    ...(req.topK !== undefined ? { topK: req.topK } : {}),
    ...(stopSeqs !== undefined ? { stopSequences: stopSeqs } : {}),
  };

  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:${endpoint}`,
    init: {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
        contents,
        generationConfig,
        ...(fnDecls && fnDecls.length > 0 ? { tools: [{ functionDeclarations: fnDecls }] } : {}),
        ...(toolConfig ? { toolConfig } : {}),
      }),
    },
  };
}

interface ExtractedUsage {
  inputTokens: number;
  outputTokens: number;
  hasInput: boolean;
  hasOutput: boolean;
  deltaTextLength: number;
}

function finiteNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function extractUsageTokens(provider: AiProvider, json: Record<string, unknown>): ExtractedUsage {
  if (isOpenAICompatibleProvider(provider)) {
    const u = json.usage as { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined;
    const inVal = finiteNumberOrNull(u?.prompt_tokens);
    const outVal = finiteNumberOrNull(u?.completion_tokens);
    let deltaTextLength = 0;
    if (Array.isArray(json.choices)) {
      for (const ch of json.choices) {
        const c = (ch ?? {}) as Record<string, unknown>;
        const delta = (c.delta ?? {}) as Record<string, unknown>;
        if (typeof delta.content === 'string') deltaTextLength += delta.content.length;
        if (Array.isArray(delta.tool_calls)) deltaTextLength += JSON.stringify(delta.tool_calls).length;
      }
    }
    return {
      inputTokens: inVal ?? 0,
      outputTokens: outVal ?? 0,
      hasInput: inVal !== null,
      hasOutput: outVal !== null,
      deltaTextLength,
    };
  }

  if (provider === 'anthropic') {
    const directUsage = json.usage as Record<string, unknown> | undefined;
    const msgUsage = (json.message as { usage?: Record<string, unknown> } | undefined)?.usage;

    const baseIn = finiteNumberOrNull(directUsage?.input_tokens ?? msgUsage?.input_tokens);
    const cacheReadIn = finiteNumberOrNull(directUsage?.cache_read_input_tokens ?? msgUsage?.cache_read_input_tokens);
    const cacheCreateIn = finiteNumberOrNull(directUsage?.cache_creation_input_tokens ?? msgUsage?.cache_creation_input_tokens);
    const hasInput = baseIn !== null || cacheReadIn !== null || cacheCreateIn !== null;
    const inputTokens = (baseIn ?? 0) + (cacheReadIn ?? 0) + (cacheCreateIn ?? 0);

    // On SSE `message_start`, `message.usage.output_tokens` is a placeholder (0 or 1);
    // only treat direct top-level `usage.output_tokens` (e.g. `message_delta` or non-stream `message`) as final.
    const directOut = finiteNumberOrNull(directUsage?.output_tokens);
    const hasOutput = directOut !== null;
    const outputTokens = directOut ?? 0;

    let deltaTextLength = 0;
    if (json.type === 'content_block_start') {
      const cb = json.content_block as Record<string, unknown> | undefined;
      if (cb?.type === 'tool_use') {
        deltaTextLength += JSON.stringify({ name: cb.name ?? '', input: cb.input ?? {} }).length;
      } else if (cb?.type === 'text' && typeof cb.text === 'string') {
        deltaTextLength += cb.text.length;
      }
    }
    const delta = json.delta as { text?: unknown; partial_json?: unknown; thinking?: unknown } | undefined;
    if (typeof delta?.text === 'string') deltaTextLength += delta.text.length;
    if (typeof delta?.partial_json === 'string') deltaTextLength += delta.partial_json.length;
    if (typeof delta?.thinking === 'string') deltaTextLength += delta.thinking.length;

    return {
      inputTokens,
      outputTokens,
      hasInput,
      hasOutput,
      deltaTextLength,
    };
  }

  const u = json.usageMetadata as { promptTokenCount?: unknown; candidatesTokenCount?: unknown } | undefined;
  const inVal = finiteNumberOrNull(u?.promptTokenCount);
  const outVal = finiteNumberOrNull(u?.candidatesTokenCount);
  let deltaTextLength = 0;
  if (Array.isArray(json.candidates)) {
    for (const cand of json.candidates) {
      const content = (cand as { content?: { parts?: Array<Record<string, unknown>> } } | undefined)?.content;
      for (const p of content?.parts ?? []) {
        if (typeof p.text === 'string') deltaTextLength += p.text.length;
        if (p.functionCall) deltaTextLength += JSON.stringify(p.functionCall).length;
      }
    }
  }
  return {
    inputTokens: inVal ?? 0,
    outputTokens: outVal ?? 0,
    hasInput: inVal !== null,
    hasOutput: outVal !== null,
    deltaTextLength,
  };
}

export async function registerProxyRoutes(app: FastifyInstance, opts: ProxyRoutesOptions): Promise<void> {
  const limiter = opts.rateLimiter ?? new InMemoryRateLimiter();
  const fetchFn = opts.fetchImpl ?? fetch;
  const sleepFn = opts.sleepImpl ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const randomFn = opts.randomImpl ?? Math.random;
  const nowFn = opts.nowImpl ?? Date.now;
  const catalog = opts.modelCatalog ?? [];

  async function checkAccountEligibility(
    planInfo: UserPlanInfo,
    reply: FastifyReply,
  ): Promise<boolean> {
    if (planInfo.status === 'suspended') {
      await reply.code(403).send({ error: 'account_suspended' });
      return false;
    }
    if (planInfo.emailVerified === false) {
      await reply.code(403).send({ error: 'email_verification_required' });
      return false;
    }
    return true;
  }

  async function checkFreeTierPolicy(
    planInfo: UserPlanInfo,
    estimateMicros: number,
    reply: FastifyReply,
  ): Promise<boolean> {
    if (planInfo.planId !== 'free') return true;
    const starterPolicy = opts.store.getStarterCreditsPolicy
      ? await opts.store.getStarterCreditsPolicy()
      : DEFAULT_STARTER_CREDITS_POLICY;
    const paidCredits = planInfo.paidCreditBalanceMicros ?? planInfo.creditBalanceMicros ?? 0;
    if (!starterPolicy.enabled && paidCredits <= 0 && (planInfo.customCapMicros ?? 0) <= 0) {
      await reply.code(402).send({
        code: 40202,
        error: 'starter_credits_disabled',
        message: 'Starter credits are currently disabled.',
      });
      return false;
    }
    if (opts.store.getDailyFreeUsageTotal) {
      const dailyTotal = await opts.store.getDailyFreeUsageTotal();
      if (dailyTotal + estimateMicros > starterPolicy.dailyGlobalCapMicros || (estimateMicros === 0 && dailyTotal >= starterPolicy.dailyGlobalCapMicros)) {
        await reply.code(429).send({ error: 'starter_daily_cap_reached' });
        return false;
      }
    }
    return true;
  }

  async function handleModelProxyRequest(
    req: FastifyRequest,
    reply: FastifyReply,
    normalized: NormalizedChatRequest,
    requestedProvider?: AiProvider,
  ) {
    const claims = await authenticateRequest(req, reply, opts.sessionSecret);
    if (!claims) return;

    if (normalized.payloadSizeBytes > 1_500_000) {
      return reply.code(400).send({ error: 'payload_too_large' });
    }

    const planInfo = await opts.store.getUserPlan(claims.sub);
    if (!(await checkAccountEligibility(planInfo, reply))) return;

    const policy = resolvePlanPolicy(planInfo.planId, catalog);
    const catalogEntry = findCatalogModel(normalized.model, catalog);
    const provider = requestedProvider ?? catalogEntry?.provider;

    if (!policy.allowedModels.has(normalized.model) || !provider) {
      return reply.code(403).send({
        error: 'model_not_allowed_for_plan',
        plan: policy.id,
        model: normalized.model,
      });
    }
    if (catalogEntry && catalogEntry.provider !== provider) {
      return reply.code(403).send({
        error: 'model_provider_mismatch',
        model: normalized.model,
        provider: catalogEntry.provider,
      });
    }

    const withinRateLimit = await limiter.consume(claims.sub, policy.rpmLimit);
    if (!withinRateLimit) {
      return reply.code(429).send({ error: 'rate_limit_exceeded' });
    }

    const apiKey = opts.providerKeys[provider];
    if (!apiKey) {
      return reply.code(503).send({ error: 'provider_not_configured', provider });
    }

    const estimatedInputTokens = Math.max(1, Math.ceil(normalized.payloadSizeBytes / 4));
    const estimate = estimateCostMicros(normalized.model, estimatedInputTokens, normalized.maxTokens, catalog);
    const maxRequestCap = planInfo.maxRequestCostMicros ?? policy.maxRequestCostMicros;
    if (estimate > maxRequestCap) {
      return reply.code(403).send({
        error: 'request_cost_cap_exceeded',
        maxRequestCostMicros: maxRequestCap,
        estimatedCostMicros: estimate,
      });
    }

    let reservationId: string | null = null;
    if (opts.store.reserveBudgetDetailed) {
      const detailed = await opts.store.reserveBudgetDetailed(
        claims.sub,
        estimate,
        policy.monthlySpendCapMicros,
        planInfo.planId,
      );
      if (!detailed.ok) {
        if (detailed.reason === 'starter_daily_cap_reached') {
          return reply.code(429).send({ error: detailed.reason });
        }
        if (detailed.reason === 'five_hour_cap_reached' || detailed.reason === 'weekly_cap_reached') {
          return reply.code(429).send({
            code: 42901,
            error: detailed.reason,
            message:
              detailed.reason === 'five_hour_cap_reached'
                ? '5-hour usage limit reached. Upgrade your plan or wait for the 5-hour window to reset.'
                : 'Weekly usage limit reached. Upgrade your plan or wait for the weekly window to reset.',
          });
        }
        return reply.code(402).send({
          code: 40202,
          error: detailed.reason,
          message:
            detailed.reason === 'starter_credits_disabled'
              ? 'Starter credits are currently disabled.'
              : 'Monthly credits limit reached.',
        });
      }
      reservationId = detailed.reservationId;
    } else {
      if (!(await checkFreeTierPolicy(planInfo, estimate, reply))) return;
      const baseCap = planInfo.customCapMicros ?? policy.monthlySpendCapMicros;
      const effectiveCap = Math.max(0, baseCap + (planInfo.creditBalanceMicros ?? 0));
      reservationId = opts.store.reserveBudget
        ? await opts.store.reserveBudget(claims.sub, estimate, policy.monthlySpendCapMicros)
        : await opts.store.reserveUsage(claims.sub, estimate, effectiveCap);
      if (!reservationId) {
        return reply.code(402).send({
          code: 40202,
          error: 'monthly_spend_cap_reached',
          message: 'Monthly credits limit reached.',
        });
      }
    }

    let settled = false;
    try {
      const upstream = buildUpstreamRequest(provider, apiKey, normalized);
      const budget = resolveTimeoutBudget(normalized.taskKind);
      const emitProgress = (ev: RetryProgressEvent) => {
        req.log.info(ev, 'ai proxy progress');
        opts.onProgress?.(ev);
      };

      const result = await fetchWithRetry({
        fetchFn,
        sleepFn,
        randomFn,
        nowFn,
        url: upstream.url,
        init: upstream.init,
        taskKind: normalized.taskKind,
        budget: normalized.stream ? { ...budget, perStepMs: budget.totalMs } : budget,
        maxRetries: normalized.stream ? 0 : undefined,
        onProgress: emitProgress,
      });

      if (!result.resp) {
        emitProgress({ stage: 'exhausted', taskKind: normalized.taskKind, attempt: result.attempts, maxAttempts: normalized.stream ? 1 : 3, status: 504, reason: result.networkError });
        req.log.warn({ userId: claims.sub, provider, model: normalized.model, attempts: result.attempts, timedOut: result.timedOut, errorCategory: 'provider_unavailable' }, 'ai proxy provider unavailable');
        return reply.code(504).send({
          error: 'provider_unavailable',
          errorCategory: 'provider_unavailable',
          retryable: true,
          attempts: result.attempts,
          message: formatProviderExhaustedMessage(504, result.attempts, result.timedOut),
        });
      }

      if (!result.resp.ok) {
        const isProvUnavailable = isRetryableStatus(result.resp.status);
        const errorCategory: ProxyErrorCategory = isProvUnavailable ? 'provider_unavailable' : 'agent_failed';
        if (isProvUnavailable) {
          emitProgress({ stage: 'exhausted', taskKind: normalized.taskKind, attempt: result.attempts, maxAttempts: normalized.stream ? 1 : 3, status: result.resp.status });
        }
        req.log.warn({ userId: claims.sub, provider, model: normalized.model, status: result.resp.status, attempts: result.attempts, errorCategory }, 'ai proxy upstream error');
        return reply.code(result.resp.status).send({
          error: isProvUnavailable ? 'provider_unavailable' : 'upstream_provider_error',
          errorCategory,
          retryable: isProvUnavailable,
          status: result.resp.status,
          attempts: result.attempts,
          message: isProvUnavailable
            ? formatProviderExhaustedMessage(result.resp.status, result.attempts, false)
            : `Upstream request rejected (HTTP ${result.resp.status}).`,
        });
      }
      const upstreamResp = result.resp;

      if (!normalized.stream) {
        const data = (await upstreamResp.json()) as Record<string, unknown>;
        const usage = extractUsageTokens(provider, data);
        const estimated = !usage.hasInput || !usage.hasOutput;
        const inputTokens = usage.hasInput ? usage.inputTokens : estimatedInputTokens;
        const fallbackOutputTokens = Math.max(1, Math.ceil(Buffer.byteLength(JSON.stringify(data), 'utf8') / 4));
        const outputTokens = usage.hasOutput ? usage.outputTokens : fallbackOutputTokens;
        const costMicros = estimateCostMicros(normalized.model, inputTokens, outputTokens, catalog);
        await opts.store.recordUsage({
          userId: claims.sub,
          planId: policy.id,
          provider,
          model: normalized.model,
          inputTokens,
          outputTokens,
          costMicros,
          estimated,
          aborted: false,
        }, reservationId);
        settled = true;
        req.log.info(
          { userId: claims.sub, provider, model: normalized.model, inputTokens, outputTokens, costMicros, estimated, aborted: false },
          'ai proxy completed',
        );
        let responsePayload: Record<string, unknown> = data;
        if (normalized.dialect === 'anthropic' && isOpenAICompatibleProvider(provider)) {
          responsePayload = convertOpenAIResponseToAnthropic(data, normalized.model, { inputTokens, outputTokens });
        } else if (normalized.dialect === 'openai' && provider === 'anthropic') {
          responsePayload = convertAnthropicResponseToOpenAI(data, normalized.model, { inputTokens, outputTokens });
        } else if (normalized.dialect === 'openai' && provider === 'gemini') {
          responsePayload = convertGeminiResponseToOpenAI(data, normalized.model, { inputTokens, outputTokens });
        } else if (normalized.dialect === 'anthropic' && provider === 'gemini') {
          responsePayload = convertGeminiResponseToAnthropic(data, normalized.model, { inputTokens, outputTokens });
        }
        return reply.code(200).send(responsePayload);
      }

      reply.raw.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });

      const translator = createSseStreamTranslator(normalized.dialect, provider, normalized.model);
      let inputTokens = 0;
      let outputTokens = 0;
      let hasInput = false;
      let hasOutput = false;
      let streamedOutputChars = 0;
      let sseBuffer = '';
      let aborted = false;
      let responseCompleted = false;

      const onReplyClose = () => {
        if (!responseCompleted) aborted = true;
      };
      reply.raw.once('close', onReplyClose);

      const consumeSseDataLine = (rawLine: string, countRawFallback = false) => {
        const trimmed = rawLine.trim();
        if (!trimmed.startsWith('data: ')) return;
        const payload = trimmed.slice(6).trim();
        if (!payload || payload === '[DONE]') return;
        try {
          const ev = JSON.parse(payload) as Record<string, unknown>;
          const u = extractUsageTokens(provider, ev);
          if (u.hasInput) {
            hasInput = true;
            inputTokens = u.inputTokens;
          }
          if (u.hasOutput) {
            hasOutput = true;
            outputTokens = u.outputTokens;
          }
          streamedOutputChars += u.deltaTextLength;
          if (translator && !aborted && !reply.raw.destroyed && !reply.raw.writableEnded) {
            for (const outChunk of translator.processEvent(ev)) {
              reply.raw.write(outChunk);
            }
          }
        } catch {
          if (countRawFallback) streamedOutputChars += payload.length;
        }
      };

      try {
        if (upstreamResp.body) {
          const decoder = new TextDecoder();
          for await (const chunk of upstreamResp.body as AsyncIterable<Uint8Array>) {
            if (aborted || reply.raw.destroyed || reply.raw.writableEnded) {
              aborted = true;
              break;
            }
            if (!translator) {
              reply.raw.write(chunk);
            }
            sseBuffer += decoder.decode(chunk, { stream: true });
            const lines = sseBuffer.split(/\r?\n/);
            sseBuffer = lines.pop() ?? '';
            for (const line of lines) consumeSseDataLine(line);
          }
        }
      } catch {
        aborted = true;
      } finally {
        responseCompleted = true;
        reply.raw.off('close', onReplyClose);
        if (sseBuffer.trim()) consumeSseDataLine(sseBuffer, true);
      }

      const estimated = !hasInput || !hasOutput;
      const finalInputTokens = hasInput ? inputTokens : estimatedInputTokens;
      const finalOutputTokens = hasOutput
        ? outputTokens
        : streamedOutputChars > 0
          ? Math.max(1, Math.ceil(streamedOutputChars / 4))
          : 0;
      if (translator && !aborted && !reply.raw.destroyed && !reply.raw.writableEnded) {
        for (const outChunk of translator.finish({ inputTokens: finalInputTokens, outputTokens: finalOutputTokens })) {
          reply.raw.write(outChunk);
        }
      }
      const costMicros = estimateCostMicros(normalized.model, finalInputTokens, finalOutputTokens, catalog);
      await opts.store.recordUsage({
        userId: claims.sub,
        planId: policy.id,
        provider,
        model: normalized.model,
        inputTokens: finalInputTokens,
        outputTokens: finalOutputTokens,
        costMicros,
        estimated,
        aborted,
      }, reservationId);
      settled = true;
      req.log.info(
        { userId: claims.sub, provider, model: normalized.model, inputTokens: finalInputTokens, outputTokens: finalOutputTokens, costMicros, estimated, aborted },
        aborted ? 'ai proxy stream aborted and metered' : 'ai proxy stream completed',
      );
      if (!reply.raw.destroyed && !reply.raw.writableEnded) {
        reply.raw.end();
      }
      return reply;
    } finally {
      if (!settled) await opts.store.releaseUsage(reservationId);
    }
  }

  function parseOpenAIRequest(body: unknown): { ok: true; data: NormalizedChatRequest; provider?: AiProvider } | { ok: false } {
    const parsed = ChatCompletionBody.safeParse(body);
    if (!parsed.success) return { ok: false };
    const reqData: OpenAIReq = parsed.data;
    const maxTokens = reqData.maxTokens ?? reqData.max_completion_tokens ?? reqData.max_tokens ?? 4096;
    const payloadSizeBytes = Buffer.byteLength(
      JSON.stringify({ messages: reqData.messages, tools: reqData.tools ?? [] }),
      'utf8',
    );
    return {
      ok: true,
      provider: reqData.provider,
      data: {
        dialect: 'openai',
        model: reqData.model,
        stream: reqData.stream,
        taskKind: reqData.taskKind,
        maxTokens,
        useMaxCompletionTokens: reqData.max_completion_tokens !== undefined,
        temperature: reqData.temperature,
        openaiMessages: reqData.messages,
        tools: reqData.tools,
        toolChoice: reqData.tool_choice,
        parallelToolCalls: reqData.parallel_tool_calls,
        streamOptions: reqData.stream_options,
        reasoningEffort: reqData.reasoning_effort,
        thinking: reqData.thinking,
        topP: reqData.top_p,
        topK: reqData.top_k,
        stop: reqData.stop,
        stopSequences: reqData.stop_sequences,
        presencePenalty: reqData.presence_penalty,
        frequencyPenalty: reqData.frequency_penalty,
        seed: reqData.seed,
        responseFormat: reqData.response_format,
        n: reqData.n,
        user: reqData.user,
        metadata: reqData.metadata,
        payloadSizeBytes,
      },
    };
  }

  function parseAnthropicRequest(body: unknown): { ok: true; data: NormalizedChatRequest; provider?: AiProvider } | { ok: false } {
    const parsed = AnthropicMessagesBody.safeParse(body);
    if (!parsed.success) return { ok: false };
    const reqData: AnthropicReq = parsed.data;
    const payloadSizeBytes = Buffer.byteLength(
      JSON.stringify({ system: reqData.system ?? '', messages: reqData.messages, tools: reqData.tools ?? [] }),
      'utf8',
    );
    return {
      ok: true,
      provider: reqData.provider,
      data: {
        dialect: 'anthropic',
        model: reqData.model,
        stream: reqData.stream,
        taskKind: reqData.taskKind,
        maxTokens: reqData.max_tokens,
        temperature: reqData.temperature,
        system: reqData.system,
        anthropicMessages: reqData.messages,
        tools: reqData.tools,
        toolChoice: reqData.tool_choice,
        streamOptions: reqData.stream_options,
        reasoningEffort: reqData.reasoning_effort,
        thinking: reqData.thinking,
        topP: reqData.top_p,
        topK: reqData.top_k,
        stop: reqData.stop,
        stopSequences: reqData.stop_sequences,
        presencePenalty: reqData.presence_penalty,
        frequencyPenalty: reqData.frequency_penalty,
        seed: reqData.seed,
        responseFormat: reqData.response_format,
        n: reqData.n,
        user: reqData.user,
        metadata: reqData.metadata,
        payloadSizeBytes,
      },
    };
  }

  for (const openaiPath of [
    '/v1/ai/chat/completions',
    '/v1/chat/completions',
    '/api/proxy/v1/chat/completions',
    '/api/proxy/v1/ai/chat/completions',
  ]) {
    app.post(openaiPath, async (req, reply) => {
      const parsed = parseOpenAIRequest(req.body);
      if (!parsed.ok) {
        const claims = await authenticateRequest(req, reply, opts.sessionSecret);
        if (!claims) return;
        return reply.code(400).send({ error: 'invalid_request' });
      }
      return handleModelProxyRequest(req, reply, parsed.data, parsed.provider);
    });
  }

  for (const anthropicPath of [
    '/v1/messages',
    '/v1/ai/messages',
    '/api/proxy/v1/messages',
    '/api/proxy/v1/ai/messages',
  ]) {
    app.post(anthropicPath, async (req, reply) => {
      const parsed = parseAnthropicRequest(req.body);
      if (!parsed.ok) {
        const claims = await authenticateRequest(req, reply, opts.sessionSecret);
        if (!claims) return;
        return reply.code(400).send({ error: 'invalid_request' });
      }
      return handleModelProxyRequest(req, reply, parsed.data, parsed.provider);
    });
  }

  for (const searchPath of ['/v1/ai/search', '/api/proxy/v1/ai/search']) {
    app.post(searchPath, async (req, reply) => {
      const claims = await authenticateRequest(req, reply, opts.sessionSecret);
      if (!claims) return;

      const parsed = SearchBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });

      const planInfo = await opts.store.getUserPlan(claims.sub);
      if (!(await checkAccountEligibility(planInfo, reply))) return;
      if (!(await checkFreeTierPolicy(planInfo, 0, reply))) return;
      if (!opts.tavilyApiKey) {
        return reply.code(503).send({ error: 'search_not_configured' });
      }
      const policy = resolvePlanPolicy(planInfo.planId, catalog);
      const withinRateLimit = await limiter.consume(claims.sub, policy.rpmLimit);
      if (!withinRateLimit) {
        return reply.code(429).send({ error: 'rate_limit_exceeded' });
      }

      const searchResult = await fetchWithRetry({
        fetchFn,
        sleepFn,
        randomFn,
        nowFn,
        url: 'https://api.tavily.com/search',
        init: {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            api_key: opts.tavilyApiKey,
            query: parsed.data.query,
            search_depth: 'basic',
            max_results: parsed.data.maxResults,
          }),
        },
        taskKind: 'research',
        budget: resolveTimeoutBudget('research'),
        onProgress: (ev) => {
          req.log.info(ev, 'search proxy progress');
          opts.onProgress?.(ev);
        },
      });

      if (!searchResult.resp || !searchResult.resp.ok) {
        const status = searchResult.resp?.status ?? 504;
        const isProvUnavailable = !searchResult.resp || isRetryableStatus(status);
        const errorCategory: ProxyErrorCategory = isProvUnavailable ? 'provider_unavailable' : 'agent_failed';
        req.log.warn({ userId: claims.sub, status, attempts: searchResult.attempts, errorCategory }, 'search proxy failed');
        return reply.code(status).send({
          error: isProvUnavailable ? 'provider_unavailable' : 'search_upstream_error',
          errorCategory,
          retryable: isProvUnavailable,
          status,
          attempts: searchResult.attempts,
          message: 'Web search is temporarily unavailable; do not invent results.',
          results: [],
        });
      }

      const data = (await searchResult.resp.json()) as {
        results?: Array<{ title?: string; url?: string; content?: string }>;
      };
      const results = (data.results ?? []).map((r) => ({
        title: r.title ?? '',
        url: r.url ?? '',
        snippet: (r.content ?? '').slice(0, 800),
      }));
      return reply.code(200).send({ query: parsed.data.query, results });
    });
  }
}
