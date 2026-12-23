import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, test, vi } from 'vitest';
import * as XLSX from 'xlsx';

vi.mock('electron', () => ({
  net: {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init),
  },
}));

import { classifyErrorKey, CoworkErrorI18nKey } from '../../common/coworkErrorClassify';
import { resolveHomeCreditsViewModel } from '../../renderer/components/homeCreditsBadgeState';
import { recalculateAndValidateWorkbook } from '../office/sheet/sheetRecalcValidator';
import { setActiveClientFingerprint } from '../security/clientFingerprint';
import { getModelAuthProxyUrl, startModelAuthProxy, stopModelAuthProxy } from './modelAuthProxy';
import { consumeRecentOpenClawTokenProxyQuotaError } from './openclawTokenProxy';

type PgModule = {
  Pool: new (opts: { connectionString: string }) => {
    query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
    end: () => Promise<void>;
  };
};

type RedisClient = {
  connect: () => Promise<void>;
  ping: () => Promise<string>;
  keys: (pattern: string) => Promise<string[]>;
  del: (...keys: string[]) => Promise<number>;
  quit: () => Promise<void>;
};

const requireFromServer = createRequire(
  path.resolve(__dirname, '../../../server/package.json'),
);

function readDotEnvKey(envPath: string, key: string): string {
  if (!fs.existsSync(envPath)) return '';
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    if (trimmed.slice(0, eq).trim() !== key) continue;
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    return val;
  }
  return '';
}

function getEnvOrServerDotEnv(name: string): string {
  const fromEnv = (process.env[name] || '').trim();
  if (fromEnv) return fromEnv;
  return readDotEnvKey(path.resolve(__dirname, '../../../server/.env'), name);
}

const TEST_DB_URL = (process.env.CACTUS_TEST_DATABASE_URL || process.env.DATABASE_URL || '').trim();
const TEST_REDIS_URL = (process.env.CACTUS_TEST_REDIS_URL || process.env.REDIS_URL || '').trim();
const REAL_GEMINI_KEY = getEnvOrServerDotEnv('GEMINI_API_KEY');
const hasInfra = Boolean(TEST_DB_URL && TEST_REDIS_URL);

function createPkcePair() {
  const verifier = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function parseOpenAiSseEvents(rawSse: string): Array<Record<string, unknown>> {
  const events: Array<Record<string, unknown>> = [];
  for (const line of rawSse.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data: ')) continue;
    const payload = trimmed.slice(6).trim();
    if (!payload || payload === '[DONE]') continue;
    events.push(JSON.parse(payload) as Record<string, unknown>);
  }
  return events;
}

function assembleOpenAiStreamTurn(rawSse: string): {
  content: string;
  toolCalls: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
    extra_content?: Record<string, unknown>;
  }>;
  finishReason: string | null;
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null;
} {
  let content = '';
  let finishReason: string | null = null;
  let usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null = null;
  const tcMap = new Map<
    number,
    { id: string; name: string; arguments: string; extra_content?: Record<string, unknown> }
  >();

  for (const ev of parseOpenAiSseEvents(rawSse)) {
    if (ev.usage && typeof ev.usage === 'object') {
      usage = ev.usage as { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    }
    const choices = Array.isArray(ev.choices) ? ev.choices : [];
    const first = (choices[0] ?? {}) as Record<string, unknown>;
    if (typeof first.finish_reason === 'string') {
      finishReason = first.finish_reason;
    }
    const delta = (first.delta ?? {}) as Record<string, unknown>;
    if (typeof delta.content === 'string') {
      content += delta.content;
    }
    if (Array.isArray(delta.tool_calls)) {
      for (const tc of delta.tool_calls as Array<Record<string, unknown>>) {
        const idx = typeof tc.index === 'number' ? tc.index : 0;
        const cur = tcMap.get(idx) ?? { id: '', name: '', arguments: '' };
        if (typeof tc.id === 'string' && tc.id) cur.id = tc.id;
        const fn = (tc.function ?? {}) as Record<string, unknown>;
        if (typeof fn.name === 'string' && fn.name) cur.name += fn.name;
        if (typeof fn.arguments === 'string' && fn.arguments) cur.arguments += fn.arguments;
        if (tc.extra_content && typeof tc.extra_content === 'object') {
          cur.extra_content = tc.extra_content as Record<string, unknown>;
        }
        tcMap.set(idx, cur);
      }
    }
  }

  const toolCalls = [...tcMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, tc]) => ({
      id: tc.id || `call_${randomUUID().slice(0, 8)}`,
      type: 'function' as const,
      function: { name: tc.name, arguments: tc.arguments },
      ...(tc.extra_content ? { extra_content: tc.extra_content } : {}),
    }));

  return { content, toolCalls, finishReason, usage };
}

function executeWorkspaceTool(
  workspaceDir: string,
  name: string,
  argsJson: string,
): string {
  const args = JSON.parse(argsJson || '{}') as Record<string, unknown>;
  if (name === 'read_csv') {
    const rel = String(args.path || 'sales.csv');
    const resolved = path.resolve(workspaceDir, rel);
    return fs.readFileSync(resolved, 'utf8');
  }
  if (name === 'create_excel_summary') {
    const rel = String(args.outputPath || 'sales_summary.xlsx');
    const resolved = path.resolve(workspaceDir, rel);
    const rows = Array.isArray(args.rows)
      ? (args.rows as Array<{ region: string; units: number; unit_price: number }>)
      : [];
    const wb = XLSX.utils.book_new();
    const detailCells: Record<string, XLSX.CellObject> = {
      A1: { t: 's', v: 'Region' },
      B1: { t: 's', v: 'Units' },
      C1: { t: 's', v: 'UnitPrice' },
      D1: { t: 's', v: 'Revenue' },
    };
    rows.forEach((row, i) => {
      const r = i + 2;
      detailCells[`A${r}`] = { t: 's', v: String(row.region) };
      detailCells[`B${r}`] = { t: 'n', v: Number(row.units) };
      detailCells[`C${r}`] = { t: 'n', v: Number(row.unit_price) };
      detailCells[`D${r}`] = { t: 'n', f: `B${r}*C${r}`, v: Number(row.units) * Number(row.unit_price) };
    });
    const lastRow = rows.length + 1;
    const totalRow = lastRow + 1;
    detailCells[`A${totalRow}`] = { t: 's', v: 'Total' };
    detailCells[`B${totalRow}`] = { t: 'n', f: `SUM(B2:B${lastRow})`, v: rows.reduce((s, r) => s + Number(r.units), 0) };
    detailCells[`D${totalRow}`] = { t: 'n', f: `SUM(D2:D${lastRow})`, v: rows.reduce((s, r) => s + Number(r.units) * Number(r.unit_price), 0) };
    XLSX.utils.book_append_sheet(wb, { ...detailCells, '!ref': `A1:D${totalRow}` }, 'Sales');
    XLSX.utils.book_append_sheet(
      wb,
      {
        A1: { t: 's', v: 'Metric' },
        B1: { t: 's', v: 'Value' },
        A2: { t: 's', v: 'TotalRevenue' },
        B2: { t: 'n', f: `Sales!D${totalRow}`, v: rows.reduce((s, r) => s + Number(r.units) * Number(r.unit_price), 0) },
        A3: { t: 's', v: 'NorthRevenue' },
        B3: { t: 'n', f: `SUMIF(Sales!A2:A${lastRow},"North",Sales!D2:D${lastRow})`, v: 450 },
        '!ref': 'A1:B3',
      },
      'Summary',
    );
    XLSX.writeFile(wb, resolved);
    return JSON.stringify({ created: rel, rowsWritten: rows.length });
  }
  return JSON.stringify({ error: `Unknown tool ${name}` });
}

describe.skipIf(!hasInfra)('Desktop -> openclawTokenProxy -> Local Server -> AI Provider E2E', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterAll(async () => {
    setActiveClientFingerprint(null as unknown as Parameters<typeof setActiveClientFingerprint>[0]);
    stopModelAuthProxy();
    for (const fn of cleanups.reverse()) {
      await fn().catch(() => {});
    }
  });

  test(
    'signs in, runs multi-tool CSV->Excel task through openclawTokenProxy + server proxy, deducts credits atomically, tests real GEMINI_API_KEY if set, and handles mid-task credit exhaustion',
    { timeout: 45_000 },
    async () => {
      const { Pool } = requireFromServer('pg') as PgModule;
      const RedisCtor = requireFromServer('ioredis') as new (
        url: string,
        opts?: { maxRetriesPerRequest?: number; lazyConnect?: boolean },
      ) => RedisClient;

      const dbUrl = new URL(TEST_DB_URL);
      const tempDbName = `cactus_e2e_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
      const controlPool = new Pool({ connectionString: dbUrl.toString() });
      const tempDbUrl = new URL(dbUrl.toString());
      tempDbUrl.pathname = `/${tempDbName}`;
      await controlPool.query(`CREATE DATABASE ${tempDbName}`);

      const { assertDedicatedDatabase, createDedicatedPool } = await import(
        '../../../server/dist/shared/db.js'
      );
      const { migrateUp } = await import('../../../server/dist/db/migrate.js');
      const { createServiceApp } = await import('../../../server/dist/shared/health.js');
      const { registerClientIntegrityHook, PgClientIntegrityStore } = await import(
        '../../../server/dist/api/integrity/middleware.js'
      );
      const { registerAuthRoutes } = await import('../../../server/dist/api/auth/routes.js');
      const { PgAuthStore } = await import('../../../server/dist/api/auth/store.js');
      const { registerAccountRoutes } = await import('../../../server/dist/api/account/routes.js');
      const { PgAccountStore } = await import('../../../server/dist/api/account/store.js');
      const { registerProxyRoutes, RedisRateLimiter } = await import(
        '../../../server/dist/api/proxy/routes.js'
      );
      const { PgProxyStore } = await import('../../../server/dist/api/proxy/store.js');
      const { registerTrackingRoutes } = await import(
        '../../../server/dist/api/tracking/routes.js'
      );
      const { PgTrackingStore } = await import('../../../server/dist/api/tracking/store.js');

      const pool = createDedicatedPool(tempDbUrl.toString(), { max: 5 });
      const redis = new RedisCtor(TEST_REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: true });
      const runNs = `e2e:${randomUUID().slice(0, 8)}:`;

      // Start mock OpenAI + Anthropic HTTP upstream server on ephemeral localhost port.
      const upstreamCalls: Array<{ path: string; body: Record<string, unknown> }> = [];
      const mockProviderServer = http.createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>;
        const reqPath = req.url || '/';
        upstreamCalls.push({ path: reqPath, body });

        if (reqPath === '/v1/chat/completions') {
          const msgs = Array.isArray(body.messages) ? (body.messages as Array<Record<string, unknown>>) : [];
          const hasToolReadCsv = msgs.some((m) => m.role === 'tool' && String(m.content || '').includes('Widget A'));
          const hasToolCreatedXlsx = msgs.some((m) => m.role === 'tool' && String(m.content || '').includes('sales_summary.xlsx'));
          const promptTokens = 1000 + msgs.length * 250;

          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache',
          });

          if (!hasToolReadCsv) {
            res.write(
              `data: ${JSON.stringify({
                id: 'chatcmpl_step1',
                object: 'chat.completion.chunk',
                model: body.model,
                choices: [{
                  index: 0,
                  delta: {
                    role: 'assistant',
                    tool_calls: [{
                      index: 0,
                      id: 'call_read_1',
                      type: 'function',
                      function: { name: 'read_csv', arguments: JSON.stringify({ path: 'sales.csv' }) },
                    }],
                  },
                  finish_reason: null,
                }],
              })}\n\n`,
            );
            res.write(
              `data: ${JSON.stringify({
                id: 'chatcmpl_step1',
                object: 'chat.completion.chunk',
                model: body.model,
                choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
                usage: { prompt_tokens: promptTokens, completion_tokens: 450, total_tokens: promptTokens + 450 },
              })}\n\n`,
            );
            res.end('data: [DONE]\n\n');
            return;
          }

          if (!hasToolCreatedXlsx) {
            res.write(
              `data: ${JSON.stringify({
                id: 'chatcmpl_step2',
                object: 'chat.completion.chunk',
                model: body.model,
                choices: [{
                  index: 0,
                  delta: {
                    role: 'assistant',
                    tool_calls: [{
                      index: 0,
                      id: 'call_xlsx_2',
                      type: 'function',
                      function: {
                        name: 'create_excel_summary',
                        arguments: JSON.stringify({
                          outputPath: 'sales_summary.xlsx',
                          rows: [
                            { region: 'North', units: 10, unit_price: 25 },
                            { region: 'South', units: 5, unit_price: 40 },
                            { region: 'North', units: 4, unit_price: 50 },
                          ],
                        }),
                      },
                    }],
                  },
                  finish_reason: null,
                }],
              })}\n\n`,
            );
            res.write(
              `data: ${JSON.stringify({
                id: 'chatcmpl_step2',
                object: 'chat.completion.chunk',
                model: body.model,
                choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
                usage: { prompt_tokens: promptTokens, completion_tokens: 650, total_tokens: promptTokens + 650 },
              })}\n\n`,
            );
            res.end('data: [DONE]\n\n');
            return;
          }

          res.write(
            `data: ${JSON.stringify({
              id: 'chatcmpl_step3',
              object: 'chat.completion.chunk',
              model: body.model,
              choices: [{
                index: 0,
                delta: { role: 'assistant', content: 'Created sales_summary.xlsx with formulas (Total Revenue $650, North $450).' },
                finish_reason: null,
              }],
            })}\n\n`,
          );
          res.write(
            `data: ${JSON.stringify({
              id: 'chatcmpl_step3',
              object: 'chat.completion.chunk',
              model: body.model,
              choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
              usage: { prompt_tokens: promptTokens, completion_tokens: 300, total_tokens: promptTokens + 300 },
            })}\n\n`,
          );
          res.end('data: [DONE]\n\n');
          return;
        }

        if (reqPath === '/v1/messages') {
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache',
          });
          res.write(
            `event: message_start\ndata: ${JSON.stringify({
              type: 'message_start',
              message: {
                id: 'msg_ant_1',
                type: 'message',
                role: 'assistant',
                model: body.model,
                content: [],
                usage: { input_tokens: 900, cache_read_input_tokens: 100, output_tokens: 0 },
              },
            })}\n\n`,
          );
          res.write(
            `event: content_block_start\ndata: ${JSON.stringify({
              type: 'content_block_start',
              index: 0,
              content_block: { type: 'tool_use', id: 'toolu_1', name: 'read_csv', input: {} },
            })}\n\n`,
          );
          res.write(
            `event: content_block_delta\ndata: ${JSON.stringify({
              type: 'content_block_delta',
              index: 0,
              delta: { type: 'input_json_delta', partial_json: '{"path":"sales.csv"}' },
            })}\n\n`,
          );
          res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: 0 })}\n\n`);
          res.write(
            `event: message_delta\ndata: ${JSON.stringify({
              type: 'message_delta',
              delta: { stop_reason: 'tool_use' },
              usage: { output_tokens: 400 },
            })}\n\n`,
          );
          res.end(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
          return;
        }

        res.writeHead(404).end();
      });

      await new Promise<void>((resolve) => mockProviderServer.listen(0, '127.0.0.1', resolve));
      const mockProviderPort = (mockProviderServer.address() as AddressInfo).port;

      const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-desktop-e2e-'));
      cleanups.push(async () => {
        fs.rmSync(workDir, { recursive: true, force: true });
      });

      cleanups.push(async () => {
        await new Promise<void>((r) => mockProviderServer.close(() => r()));
      });

      await migrateUp(pool);
      await assertDedicatedDatabase(pool);
      await redis.connect();
      expect(await redis.ping()).toBe('PONG');

      const sessionSecret = `e2e-session-secret-${randomUUID()}-0123456789`;
      let verifyToken = '';
      const starterPolicy = {
        enabled: true,
        starterCreditsMicros: 500_000,
        dailyGlobalCapMicros: 25_000_000,
      };
      const catalog = [
        {
          id: 'e2e-openai-model',
          provider: 'openai' as const,
          displayName: 'E2E OpenAI',
          inputMicrosPer1M: 1_000_000,
          outputMicrosPer1M: 4_000_000,
          plans: ['free', 'pro', 'team'] as const,
        },
        {
          id: 'e2e-anthropic-model',
          provider: 'anthropic' as const,
          displayName: 'E2E Anthropic',
          inputMicrosPer1M: 3_000_000,
          outputMicrosPer1M: 15_000_000,
          plans: ['free', 'pro', 'team'] as const,
        },
        ...(REAL_GEMINI_KEY
          ? [
              {
                id: 'gemini-3.5-flash-lite',
                provider: 'gemini' as const,
                displayName: 'Gemini 3.5 Flash Lite',
                inputMicrosPer1M: 100_000,
                outputMicrosPer1M: 400_000,
                plans: ['free', 'pro', 'team'] as const,
              },
            ]
          : []),
      ];

      const app = createServiceApp('e2e-api', 'silent', {
        checkDb: async () => { await pool.query('SELECT 1'); },
        checkRedis: async () => { await redis.ping(); },
      });

      cleanups.push(async () => {
        await app.close();
        const keys = await redis.keys(`${runNs}*`);
        if (keys.length > 0) await redis.del(...keys);
        await redis.quit();
        await pool.end();
        await controlPool.query(`DROP DATABASE IF EXISTS ${tempDbName} WITH (FORCE)`);
        await controlPool.end();
      });

      const integrityStore = new PgClientIntegrityStore(pool);
      const trackingStore = new PgTrackingStore(pool);
      const authStore = new PgAuthStore(pool, starterPolicy);
      const proxyStore = new PgProxyStore(pool, starterPolicy);
      const accountStore = new PgAccountStore(pool);

      registerClientIntegrityHook(app, {
        store: integrityStore,
        enforce: true,
        minVersion: '2026.12.0',
        sessionSecret,
      });
      await registerTrackingRoutes(app, { store: trackingStore, sessionSecret });
      await registerAuthRoutes(app, {
        store: authStore,
        sessionSecret,
        redis,
        rateLimitNamespace: `${runNs}auth:`,
        trackingStore,
        mailer: {
          sendVerificationEmail: async (_email, token) => { verifyToken = token; },
          sendPasswordResetEmail: async () => {},
        },
      });
      await registerAccountRoutes(app, {
        store: accountStore,
        sessionSecret,
        proxyStore,
        modelCatalog: catalog,
        trackingStore,
        checkRedis: async () => { await redis.ping(); },
      });
      await registerProxyRoutes(app, {
        store: proxyStore,
        sessionSecret,
        providerKeys: {
          openai: 'sk-mock-openai',
          anthropic: 'sk-ant-mock',
          ...(REAL_GEMINI_KEY ? { gemini: REAL_GEMINI_KEY } : {}),
        },
        modelCatalog: catalog,
        rateLimiter: new RedisRateLimiter(redis, { keyPrefix: `${runNs}proxy:` }),
        fetchImpl: (input, init) => {
          const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
          if (urlStr.startsWith('https://api.openai.com/')) {
            return globalThis.fetch(
              urlStr.replace('https://api.openai.com', `http://127.0.0.1:${mockProviderPort}`),
              init,
            );
          }
          if (urlStr.startsWith('https://api.anthropic.com/')) {
            return globalThis.fetch(
              urlStr.replace('https://api.anthropic.com', `http://127.0.0.1:${mockProviderPort}`),
              init,
            );
          }
          return globalThis.fetch(input, init);
        },
      });

      const serverBaseUrl = await app.listen({ port: 0, host: '127.0.0.1' });

      // 1. Desktop client identity & fingerprint headers (required by CLIENT_INTEGRITY_ENFORCE=true)
      const clientHeaders = {
        'x-cactus-version': '2026.12.11',
        'x-cactus-build-hash': 'e2e-build-sha256',
        'x-cactus-asar-hash': 'e2e-asar-sha256',
        'x-cactus-device-id': `desktop-dev-${randomUUID().slice(0, 8)}`,
        'x-cactus-os': 'win32',
        'x-cactus-arch': 'x64',
      };
      setActiveClientFingerprint({
        version: clientHeaders['x-cactus-version'],
        buildHash: clientHeaders['x-cactus-build-hash'],
        asarHash: clientHeaders['x-cactus-asar-hash'],
        deviceId: clientHeaders['x-cactus-device-id'],
      });
      await pool.query(
        `INSERT INTO cactusclaw.client_releases (id, version, platform, build_hash, asar_hash, status)
         VALUES ($1, $2, 'all', $3, $4, 'active')`,
        [
          randomUUID(),
          clientHeaders['x-cactus-version'],
          clientHeaders['x-cactus-build-hash'],
          clientHeaders['x-cactus-asar-hash'],
        ],
      );

      // 2. Register, verify email (grants 500,000 starter credits), and PKCE sign in like desktop app
      const email = `desktop-e2e-${randomUUID().slice(0, 8)}@cactusclaw.test`;
      const regRes = await fetch(`${serverBaseUrl}/v1/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...clientHeaders },
        body: JSON.stringify({ email, password: 'DesktopE2EPassword1!', name: 'Desktop User' }),
      });
      expect(regRes.status).toBe(201);
      const { id: userId } = (await regRes.json()) as { id: string };
      expect(verifyToken.length).toBeGreaterThan(10);

      const verifyRes = await fetch(`${serverBaseUrl}/v1/auth/verify-email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...clientHeaders },
        body: JSON.stringify({ token: verifyToken }),
      });
      expect(verifyRes.status).toBe(200);

      const pkce = createPkcePair();
      const loginForPkce = await fetch(`${serverBaseUrl}/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...clientHeaders },
        body: JSON.stringify({ email, password: 'DesktopE2EPassword1!', deviceName: 'Windows Desktop' }),
      });
      expect(loginForPkce.status).toBe(200);
      const loginJson = (await loginForPkce.json()) as { accessToken: string };

      const authzRes = await fetch(`${serverBaseUrl}/v1/auth/pkce/authorize`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${loginJson.accessToken}`,
          ...clientHeaders,
        },
        body: JSON.stringify({
          codeChallenge: pkce.challenge,
          redirectUri: 'http://127.0.0.1:49999/auth/callback',
        }),
      });
      expect(authzRes.status).toBe(200);
      const { code: pkceCode } = (await authzRes.json()) as { code: string };

      const tokenRes = await fetch(`${serverBaseUrl}/v1/auth/pkce/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...clientHeaders },
        body: JSON.stringify({
          code: pkceCode,
          codeVerifier: pkce.verifier,
          redirectUri: 'http://127.0.0.1:49999/auth/callback',
          deviceName: 'Windows Desktop',
        }),
      });
      expect(tokenRes.status).toBe(200);
      let desktopTokens = (await tokenRes.json()) as { accessToken: string; refreshToken: string };

      const quotaBeforeRes = await fetch(`${serverBaseUrl}/api/user/quota`, {
        headers: { authorization: `Bearer ${desktopTokens.accessToken}` },
      });
      expect(quotaBeforeRes.status).toBe(200);
      const quotaBefore = ((await quotaBeforeRes.json()) as { data: Record<string, unknown> }).data;
      expect(quotaBefore.creditsRemaining).toBe(500_000);

      // 3. Start REAL desktop openclawTokenProxy (via modelAuthProxy)
      const proxyToken = `loopback-${randomUUID()}`;
      await startModelAuthProxy({
        getAuthTokens: () => desktopTokens,
        refreshToken: async () => ({
          outcome: 'refreshed' as never,
          accessToken: desktopTokens.accessToken,
        }),
        getServerBaseUrl: () => serverBaseUrl,
        getClientVersion: () => clientHeaders['x-cactus-version'],
        getInboundAuthToken: () => proxyToken,
      });
      const localProxyBase = getModelAuthProxyUrl();

      // 4. Write CSV fixture & run multi-tool desktop agent loop through openclawTokenProxy
      fs.writeFileSync(
        path.join(workDir, 'sales.csv'),
        'region,product,units,unit_price\nNorth,Widget A,10,25\nSouth,Widget B,5,40\nNorth,Widget C,4,50\n',
      );

      const tools = [
        {
          type: 'function',
          function: {
            name: 'read_csv',
            description: 'Read CSV data from workspace',
            parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
          },
        },
        {
          type: 'function',
          function: {
            name: 'create_excel_summary',
            description: 'Create an Excel summary workbook with formulas',
            parameters: {
              type: 'object',
              properties: {
                outputPath: { type: 'string' },
                rows: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      region: { type: 'string' },
                      units: { type: 'number' },
                      unit_price: { type: 'number' },
                    },
                  },
                },
              },
              required: ['outputPath', 'rows'],
            },
          },
        },
      ];

      const agentMessages: Array<Record<string, unknown>> = [
        { role: 'system', content: 'You build Excel summaries from CSV files using tools.' },
        { role: 'user', content: 'Read sales.csv and create sales_summary.xlsx with formulas.' },
      ];

      let finalAssistantText = '';
      for (let step = 0; step < 5; step++) {
        const resp = await fetch(`${localProxyBase}/v1/lobsterai-server/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${proxyToken}`,
          },
          body: JSON.stringify({
            model: 'e2e-openai-model',
            stream: true,
            taskKind: 'multi_step',
            tools,
            messages: agentMessages,
          }),
        });
        expect(resp.status).toBe(200);
        const sseText = await resp.text();
        const turn = assembleOpenAiStreamTurn(sseText);
        if (turn.toolCalls.length > 0) {
          agentMessages.push({
            role: 'assistant',
            content: turn.content || null,
            tool_calls: turn.toolCalls,
          });
          for (const tc of turn.toolCalls) {
            const output = executeWorkspaceTool(workDir, tc.function.name, tc.function.arguments);
            agentMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.function.name,
              content: output,
            });
          }
          continue;
        }
        finalAssistantText = turn.content;
        break;
      }

      expect(finalAssistantText).toContain('sales_summary.xlsx');
      const createdXlsx = path.join(workDir, 'sales_summary.xlsx');
      expect(fs.existsSync(createdXlsx)).toBe(true);
      const sheetCheck = await recalculateAndValidateWorkbook(createdXlsx, { sofficePath: null });
      expect(sheetCheck.deadRefs).toHaveLength(0);
      expect(sheetCheck.formulaCount).toBe(7);

      // Verify proxy auto-injected stream_options.include_usage=true on OpenAI upstream requests
      expect(upstreamCalls.some((c) => (c.body.stream_options as Record<string, unknown>)?.include_usage === true)).toBe(true);

      // Also verify Anthropic Messages streaming + tool_use + cache token accounting through openclawTokenProxy
      const anthropicResp = await fetch(`${localProxyBase}/v1/lobsterai-server/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${proxyToken}`,
        },
        body: JSON.stringify({
          model: 'e2e-anthropic-model',
          stream: true,
          max_tokens: 1024,
          messages: [{ role: 'user', content: 'Inspect sales.csv' }],
        }),
      });
      expect(anthropicResp.status).toBe(200);
      const antSse = await anthropicResp.text();
      expect(antSse).toContain('toolu_1');

      // Query real Postgres usage_events & credit deduction
      const { rows: usageRows } = await pool.query<{
        provider: string;
        model: string;
        input_tokens: number;
        output_tokens: number;
        cost_micros: string;
        estimated: boolean;
        aborted: boolean;
      }>(
        `SELECT provider, model, input_tokens, output_tokens, cost_micros::text, estimated, aborted
         FROM cactusclaw.usage_events
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [userId],
      );
      expect(usageRows.length).toBe(4); // 3 OpenAI turns + 1 Anthropic turn
      expect(usageRows.every((r) => !r.estimated && !r.aborted && Number(r.cost_micros) > 0)).toBe(true);
      expect(usageRows[3].provider).toBe('anthropic');
      expect(usageRows[3].input_tokens).toBe(1000); // 900 + 100 cache_read
      expect(usageRows[3].output_tokens).toBe(400);

      const quotaAfterRes = await fetch(`${serverBaseUrl}/api/user/quota`, {
        headers: { authorization: `Bearer ${desktopTokens.accessToken}` },
      });
      expect(quotaAfterRes.status).toBe(200);
      const quotaAfter = ((await quotaAfterRes.json()) as { data: Record<string, unknown> }).data;
      const totalDeducted = usageRows.reduce((s, r) => s + Number(r.cost_micros), 0);
      expect(Number(quotaAfter.usedMicros)).toBe(totalDeducted);
      expect(Number(quotaAfter.remainingMicros)).toBe(500_000 - totalDeducted);

      console.info('[E2E_MOCK_USAGE_ROWS]', JSON.stringify(usageRows));
      console.info(
        '[E2E_MOCK_QUOTA_DIFF]',
        JSON.stringify({
          beforeRemaining: quotaBefore.creditsRemaining,
          afterRemaining: quotaAfter.creditsRemaining,
          usedMicros: quotaAfter.usedMicros,
          totalDeducted,
        }),
      );

      // 5. Real GEMINI_API_KEY E2E test if configured
      if (REAL_GEMINI_KEY) {
        const realMessages: Array<Record<string, unknown>> = [
          {
            role: 'system',
            content: 'Always call read_csv("sales.csv") first, then answer with total units.',
          },
          {
            role: 'user',
            content: 'Use read_csv to inspect sales.csv and state the total units.',
          },
        ];
        const geminiResp = await fetch(`${localProxyBase}/v1/lobsterai-server/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${proxyToken}`,
          },
          body: JSON.stringify({
            model: 'gemini-3.5-flash-lite',
            stream: true,
            tools: [tools[0]],
            messages: realMessages,
          }),
        });
        expect(geminiResp.status).toBe(200);
        const gemSse = await geminiResp.text();
        const gemTurn1 = assembleOpenAiStreamTurn(gemSse);
        let gemToolTurns = 0;
        if (gemTurn1.toolCalls.length > 0) {
          gemToolTurns += 1;
          realMessages.push({
            role: 'assistant',
            content: gemTurn1.content || null,
            tool_calls: gemTurn1.toolCalls,
          });
          for (const tc of gemTurn1.toolCalls) {
            realMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.function.name,
              content: executeWorkspaceTool(workDir, tc.function.name, tc.function.arguments),
            });
          }
          const gemTurn2Resp = await fetch(`${localProxyBase}/v1/lobsterai-server/chat/completions`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${proxyToken}`,
            },
            body: JSON.stringify({
              model: 'gemini-3.5-flash-lite',
              stream: true,
              tools: [tools[0]],
              messages: realMessages,
            }),
          });
          expect(gemTurn2Resp.status).toBe(200);
          const gemTurn2 = assembleOpenAiStreamTurn(await gemTurn2Resp.text());
          expect(gemTurn2.content).toMatch(/19/); // 10 + 5 + 4 units
        }
        const { rows: gemRows } = await pool.query<{
          provider: string;
          model: string;
          input_tokens: number;
          output_tokens: number;
          cost_micros: string;
        }>(
          `SELECT provider, model, input_tokens, output_tokens, cost_micros::text
           FROM cactusclaw.usage_events
           WHERE user_id = $1 AND provider = 'gemini'
           ORDER BY created_at ASC`,
          [userId],
        );
        expect(gemRows.length).toBeGreaterThanOrEqual(1);
        console.info('[E2E_REAL_GEMINI_ROWS]', JSON.stringify({ gemToolTurns, gemRows }));
      }

      // 6. Mid-task credit exhaustion: exhaust remaining credits cleanly on step 1, then hit limit on step 2
      const { rows: spendRows } = await pool.query<{ spend: string; credit: string }>(
        `SELECT
           COALESCE((SELECT SUM(cost_micros) FROM cactusclaw.usage_events WHERE user_id = $1), 0)::text AS spend,
           COALESCE((SELECT SUM(delta_micros) FROM cactusclaw.credit_ledger WHERE user_id = $1), 0)::text AS credit`,
        [userId],
      );
      const currentRemaining = Number(spendRows[0].credit) - Number(spendRows[0].spend);
      // Adjust ledger so user has exactly 5,500 micros left: enough to reserve & run Step 1 (max_tokens=800 -> ~4,400 reserve),
      // so Step 1 succeeds and deducts real usage, leaving too little credit for Step 2 mid-task.
      await pool.query(
        `INSERT INTO cactusclaw.credit_ledger (id, user_id, delta_micros, reason, idempotency_key)
         VALUES ($1, $2, $3, 'admin_adjustment', $4)`,
        [randomUUID(), userId, 5500 - currentRemaining, `e2e_mid_task_limit_${randomUUID()}`],
      );

      // Step 1 of mid-task flow succeeds (200) and streams tool_call while deducting real usage
      const step1Resp = await fetch(`${localProxyBase}/v1/lobsterai-server/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${proxyToken}`,
        },
        body: JSON.stringify({
          model: 'e2e-openai-model',
          stream: true,
          max_tokens: 800,
          tools,
          messages: [{ role: 'user', content: 'Start final task' }],
        }),
      });
      expect(step1Resp.status).toBe(200);
      const step1Turn = assembleOpenAiStreamTurn(await step1Resp.text());
      expect(step1Turn.toolCalls.length).toBeGreaterThanOrEqual(1);

      const midTaskBlockedResp = await fetch(`${localProxyBase}/v1/lobsterai-server/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${proxyToken}`,
        },
        body: JSON.stringify({
          model: 'e2e-openai-model',
          stream: true,
          max_tokens: 800,
          tools,
          messages: [
            { role: 'user', content: 'Start final task' },
            { role: 'assistant', content: null, tool_calls: step1Turn.toolCalls },
            { role: 'tool', tool_call_id: step1Turn.toolCalls[0].id, content: 'region,product\nNorth,Widget A' },
          ],
        }),
      });
      expect(midTaskBlockedResp.status).toBe(402);
      const blockedBody = (await midTaskBlockedResp.json()) as {
        code?: number;
        error?: string;
        message?: string;
      };
      expect(blockedBody.error).toBe('monthly_spend_cap_reached');
      expect(blockedBody.code).toBe(40202);
      expect(blockedBody.message).toContain('Monthly credits limit reached');

      const recentQuotaErr = consumeRecentOpenClawTokenProxyQuotaError();
      expect(recentQuotaErr).not.toBeNull();
      expect(String(recentQuotaErr?.code)).toBe('40202');
      expect(recentQuotaErr?.message).toContain('Monthly credits limit reached');

      const classifiedErrorKey = classifyErrorKey(
        `Request failed with status 402: ${JSON.stringify(blockedBody)}`,
        'lobsterai-server',
      );
      expect(classifiedErrorKey).toBe(CoworkErrorI18nKey.QuotaExhausted);

      const finalQuotaRes = await fetch(`${serverBaseUrl}/api/user/quota`, {
        headers: { authorization: `Bearer ${desktopTokens.accessToken}` },
      });
      const finalQuota = ((await finalQuotaRes.json()) as { data: Record<string, unknown> }).data;
      expect(Number(finalQuota.creditsRemaining)).toBeLessThan(3500);
      expect(Number(finalQuota.creditsRemaining)).toBeGreaterThanOrEqual(0);

      const uiVm = resolveHomeCreditsViewModel({
        isLoggedIn: true,
        isAuthLoading: false,
        connectionState: null,
        profileSummary: null,
        quota: {
          planName: String(finalQuota.planName || 'Free'),
          subscriptionStatus: String(finalQuota.subscriptionStatus || 'free'),
          creditsLimit: Number(finalQuota.creditsLimit ?? 0),
          creditsUsed: Number(finalQuota.creditsUsed ?? 0),
          creditsRemaining: Number(finalQuota.creditsRemaining ?? 0),
        },
        creditQuotaSnapshot: null,
        enterpriseContext: null,
        isRefreshing: false,
      });
      expect(uiVm?.mode).toBe('personal');
      const uiVmZero = resolveHomeCreditsViewModel({
        isLoggedIn: true,
        isAuthLoading: false,
        connectionState: null,
        profileSummary: null,
        quota: {
          planName: 'Free',
          subscriptionStatus: 'free',
          creditsLimit: 500_000,
          creditsUsed: 500_000,
          creditsRemaining: 0,
        },
        creditQuotaSnapshot: null,
        enterpriseContext: null,
        isRefreshing: false,
      });
      expect(uiVmZero?.mode).toBe('personal');
      if (uiVmZero?.mode === 'personal') {
        expect(uiVmZero.limitReached).toBe(true);
        expect(uiVmZero.remaining).toBe(0);
        expect(uiVmZero.compactText).toBe('0');
      }

      console.info(
        '[E2E_EXHAUSTED_STATE]',
        JSON.stringify({
          httpStatus: midTaskBlockedResp.status,
          blockedBody,
          recentQuotaErr,
          classifiedErrorKey,
          uiViewModel: uiVm,
        }),
      );
    },
  );
});
