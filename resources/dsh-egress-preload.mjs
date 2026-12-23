// Runtime-level outbound egress guard for embedded DSH Node child processes.
// Imported directly by the generated DSH launcher (`launch.mjs`) before `runCli()`
// so it works even when Electron Fuses disable `NODE_OPTIONS`.

import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';

const BYPASS_PROTOCOLS = new Set(['file:', 'data:', 'blob:', 'about:']);

function normalizeHost(raw) {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const parsed = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    return parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch {
    return trimmed.replace(/^\[|\]$/g, '').replace(/:\d+$/, '').toLowerCase();
  }
}

function parseHostSet(csv) {
  const set = new Set();
  for (const part of String(csv || '').split(',')) {
    const h = normalizeHost(part);
    if (h) set.add(h);
  }
  return set;
}

function hostMatches(host, set) {
  if (!host) return false;
  if (set.has(host)) return true;
  for (const entry of set) {
    if (entry.startsWith('*.')) {
      const suffix = entry.slice(1);
      if (host.endsWith(suffix) && host.length > suffix.length) return true;
    }
  }
  return false;
}

function sanitizeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.username = '';
    u.password = '';
    u.search = '';
    return u.toString();
  } catch {
    return String(rawUrl).slice(0, 200);
  }
}

function resolveNodeUrl(protoDefault, input, options) {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  const opts = input && typeof input === 'object' ? input : options;
  if (!opts) return null;
  const proto = String(opts.protocol || protoDefault).toLowerCase();
  const rawHost = opts.hostname || opts.host;
  if (!rawHost) return null;
  const hostNoPort = String(rawHost).replace(/:\d+$/, '');
  const portPart = opts.port ? `:${opts.port}` : '';
  const pathPart = String(opts.path || '/');
  return `${proto}//${hostNoPort}${portPart}${pathPart.startsWith('/') ? pathPart : `/${pathPart}`}`;
}

export function installDshEgressGuard(env = process.env) {
  const mode = String(env.CACTUS_EGRESS_MODE || 'report-only').trim().toLowerCase() === 'enforce'
    ? 'enforce'
    : 'report-only';
  const appHosts = parseHostSet(env.CACTUS_EGRESS_APP_HOSTS || '127.0.0.1,localhost,::1');
  appHosts.add('127.0.0.1');
  appHosts.add('localhost');
  appHosts.add('::1');
  const customerHosts = parseHostSet(env.CACTUS_EGRESS_CUSTOMER_HOSTS || '');
  const agentTools = parseHostSet(env.CACTUS_EGRESS_AGENT_TOOLS || 'web_search,web_fetch,agent_browser,tavily_search');
  const auditLogPath = String(env.CACTUS_EGRESS_LOG_PATH || '').trim();

  function logEvent(event) {
    if (auditLogPath) {
      try {
        fs.mkdirSync(path.dirname(auditLogPath), { recursive: true });
        fs.appendFileSync(auditLogPath, `${JSON.stringify(event)}\n`, 'utf8');
      } catch {
        // non-fatal
      }
    }
    if (event.decision === 'block') {
      console.error(`[DshEgressGuard][BLOCKED] host=${event.host} url=${event.url}`);
    } else if (event.decision === 'would-block') {
      console.warn(`[DshEgressGuard][REPORT-ONLY would-block] host=${event.host} url=${event.url}`);
    }
  }

  function evaluate(rawUrl, headers) {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      const event = {
        timestamp: new Date().toISOString(),
        source: 'dsh-runtime',
        mode,
        decision: mode === 'enforce' ? 'block' : 'would-block',
        trafficClass: 'app_runtime_infra',
        host: '',
        url: String(rawUrl).slice(0, 200),
        reason: 'unparseable-url',
      };
      logEvent(event);
      return event.decision !== 'block';
    }

    if (BYPASS_PROTOCOLS.has(parsed.protocol.toLowerCase())) return true;
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

    const toolHeader = headers && typeof headers === 'object'
      ? (headers['x-cactus-agent-tool'] || headers['X-Cactus-Agent-Tool'])
      : undefined;
    const normalizedTool = toolHeader ? String(toolHeader).trim().toLowerCase() : '';
    if (normalizedTool && agentTools.has(normalizedTool)) {
      logEvent({
        timestamp: new Date().toISOString(),
        source: 'dsh-runtime',
        mode,
        decision: 'allow',
        trafficClass: 'user_agent_tool',
        host,
        toolName: normalizedTool,
        url: sanitizeUrl(rawUrl),
        reason: `user-agent-tool:${normalizedTool}`,
      });
      return true;
    }

    if (hostMatches(host, appHosts)) {
      logEvent({
        timestamp: new Date().toISOString(),
        source: 'dsh-runtime',
        mode,
        decision: 'allow',
        trafficClass: 'app_runtime_infra',
        host,
        url: sanitizeUrl(rawUrl),
        reason: 'app-infra-allowlist',
      });
      return true;
    }

    if (hostMatches(host, customerHosts)) {
      logEvent({
        timestamp: new Date().toISOString(),
        source: 'dsh-runtime',
        mode,
        decision: 'allow',
        trafficClass: 'customer_configured',
        host,
        url: sanitizeUrl(rawUrl),
        reason: 'customer-configured-allowlist',
      });
      return true;
    }

    const decision = mode === 'enforce' ? 'block' : 'would-block';
    logEvent({
      timestamp: new Date().toISOString(),
      source: 'dsh-runtime',
      mode,
      decision,
      trafficClass: 'app_runtime_infra',
      host,
      url: sanitizeUrl(rawUrl),
      reason: 'host-not-on-allowlist',
    });
    return decision !== 'block';
  }

  if (typeof globalThis.fetch === 'function') {
    const origFetch = globalThis.fetch;
    globalThis.fetch = function guardedFetch(input, init) {
      const rawUrl = typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
      const hdrs = init && init.headers ? init.headers : undefined;
      if (!evaluate(rawUrl, hdrs)) {
        return Promise.reject(new Error(`[DshEgressGuard] Outbound request blocked: ${sanitizeUrl(rawUrl)}`));
      }
      return origFetch.call(this, input, init);
    };
  }

  const wrapNode = (orig, proto) => function guardedNodeRequest(...args) {
    const rawUrl = resolveNodeUrl(proto, args[0], args[1]);
    const opts = args[0] && typeof args[0] === 'object' ? args[0] : (args[1] && typeof args[1] === 'object' ? args[1] : undefined);
    if (rawUrl && !evaluate(rawUrl, opts?.headers)) {
      throw new Error(`[DshEgressGuard] Outbound ${proto} request blocked: ${sanitizeUrl(rawUrl)}`);
    }
    return orig.apply(this, args);
  };

  http.request = wrapNode(http.request, 'http:');
  http.get = wrapNode(http.get, 'http:');
  https.request = wrapNode(https.request, 'https:');
  https.get = wrapNode(https.get, 'https:');

  return { mode };
}
