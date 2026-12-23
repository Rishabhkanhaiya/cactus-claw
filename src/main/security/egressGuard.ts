import { AsyncLocalStorage } from 'node:async_hooks';
import * as fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import * as path from 'node:path';

import {
  classifyOutboundRequest,
  type EgressAuditEvent,
  type EgressMode,
  type EgressPolicyConfig,
  normalizeHostname,
  parseEgressMode,
  resolveDefaultAppAllowlistHosts,
  resolveDefaultUserAgentTools,
} from '../../shared/security/outboundAllowlist';

interface ToolContext {
  readonly toolName: string;
}

const toolContextStorage = new AsyncLocalStorage<ToolContext>();

export interface EgressGuardOptions {
  readonly mode?: EgressMode;
  readonly extraAppOrigins?: readonly string[];
  readonly customerHosts?: readonly string[];
  readonly customerAllowlistFilePath?: string;
  readonly auditLogPath?: string;
  readonly onAuditEvent?: (event: EgressAuditEvent) => void;
}

export interface EgressGuardController {
  readonly mode: EgressMode;
  readonly auditLogPath?: string;
  getPolicy(): EgressPolicyConfig;
  getAppAllowlistHosts(): string[];
  getCustomerHosts(): string[];
  addCustomerHost(hostOrUrl: string): boolean;
  setCustomerHosts(hostsOrUrls: readonly string[]): void;
  evaluateUrl(
    url: string,
    source: EgressAuditEvent['source'],
    explicitToolName?: string,
  ): { allowed: boolean; event?: EgressAuditEvent };
  attachElectronSession(sessionLike: {
    webRequest: {
      onBeforeRequest: (
        listener: (
          details: { url: string; resourceType?: string; webContentsId?: number },
          callback: (response: { cancel?: boolean }) => void,
        ) => void,
      ) => void;
    };
  }): void;
  installFetchInterceptor(target?: { fetch: typeof globalThis.fetch }): () => void;
  installNodeHttpInterceptor(): () => void;
  buildChildEnv(): Record<string, string>;
}

/**
 * Run an async operation tagged as user-directed agent tool traffic (Tier b).
 * Requests inside this context are allowed, logged, and labelled with `toolName`.
 */
export function runWithUserAgentToolContext<T>(toolName: string, fn: () => T): T {
  return toolContextStorage.run({ toolName }, fn);
}

function readCustomerHostsFile(filePath: string | undefined): string[] {
  if (!filePath || !fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { hosts?: unknown };
    if (!Array.isArray(raw?.hosts)) return [];
    return raw.hosts
      .filter((item): item is string => typeof item === 'string')
      .map(normalizeHostname)
      .filter(Boolean);
  } catch {
    return [];
  }
}

function writeCustomerHostsFile(filePath: string | undefined, hosts: ReadonlySet<string>): void {
  if (!filePath) return;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      `${JSON.stringify({ version: 1, hosts: [...hosts].sort() }, null, 2)}\n`,
      'utf8',
    );
  } catch (error) {
    console.warn('[EgressGuard] Failed to persist customer allowlist:', error);
  }
}

function appendAuditLine(auditLogPath: string | undefined, event: EgressAuditEvent): void {
  if (!auditLogPath) return;
  try {
    fs.mkdirSync(path.dirname(auditLogPath), { recursive: true });
    fs.appendFileSync(auditLogPath, `${JSON.stringify(event)}\n`, 'utf8');
  } catch {
    // Non-fatal: never crash app operations if log write fails.
  }
}

function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.username = '';
    parsed.password = '';
    parsed.search = '';
    return parsed.toString();
  } catch {
    return rawUrl.slice(0, 200);
  }
}

function resolveNodeRequestUrl(
  protocolDefault: 'http:' | 'https:',
  input: unknown,
  options?: unknown,
): string | null {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  const opts = (input && typeof input === 'object' ? input : options) as
    | { protocol?: string; hostname?: string; host?: string; port?: string | number; path?: string }
    | undefined;
  if (!opts) return null;
  const proto = (opts.protocol || protocolDefault).toLowerCase();
  const rawHost = opts.hostname || opts.host;
  if (!rawHost) return null;
  const hostNoPort = rawHost.replace(/:\d+$/, '');
  const portPart = opts.port ? `:${opts.port}` : '';
  const pathPart = opts.path || '/';
  return `${proto}//${hostNoPort}${portPart}${pathPart.startsWith('/') ? pathPart : `/${pathPart}`}`;
}

export function createEgressGuard(options: EgressGuardOptions = {}): EgressGuardController {
  const mode: EgressMode = options.mode ?? parseEgressMode(process.env.CACTUS_EGRESS_MODE);
  const appAllowlistHosts = resolveDefaultAppAllowlistHosts(options.extraAppOrigins);
  const userAgentToolNames = resolveDefaultUserAgentTools();
  const customerHosts = new Set<string>([
    ...readCustomerHostsFile(options.customerAllowlistFilePath),
    ...(options.customerHosts ?? []).map(normalizeHostname).filter(Boolean),
  ]);

  const emitAudit = (event: EgressAuditEvent) => {
    appendAuditLine(options.auditLogPath, event);
    options.onAuditEvent?.(event);
    if (event.decision === 'block') {
      console.warn(
        `[EgressGuard][BLOCKED] class=${event.trafficClass} source=${event.source} host=${event.host} reason=${event.reason} url=${event.url}`,
      );
    } else if (event.decision === 'would-block') {
      console.warn(
        `[EgressGuard][REPORT-ONLY would-block] class=${event.trafficClass} source=${event.source} host=${event.host} reason=${event.reason} url=${event.url}`,
      );
    } else if (event.trafficClass === 'user_agent_tool') {
      console.log(
        `[EgressGuard][AGENT-TOOL] tool=${event.toolName} source=${event.source} host=${event.host}`,
      );
    }
  };

  const getPolicy = (): EgressPolicyConfig => ({
    mode,
    appAllowlistHosts,
    customerHosts,
    userAgentToolNames,
  });

  const evaluateUrl: EgressGuardController['evaluateUrl'] = (rawUrl, source, explicitToolName) => {
    const toolName = explicitToolName ?? toolContextStorage.getStore()?.toolName;
    const verdict = classifyOutboundRequest({
      url: rawUrl,
      policy: getPolicy(),
      toolName,
    });
    if (verdict.bypass) {
      return { allowed: true };
    }
    const event: EgressAuditEvent = {
      timestamp: new Date().toISOString(),
      source,
      mode,
      decision: verdict.decision,
      trafficClass: verdict.trafficClass,
      host: verdict.host,
      url: sanitizeUrlForLog(rawUrl),
      ...(verdict.toolName ? { toolName: verdict.toolName } : {}),
      reason: verdict.reason,
    };
    if (
      verdict.decision !== 'allow'
      || verdict.trafficClass === 'user_agent_tool'
      || verdict.trafficClass === 'customer_configured'
      || options.auditLogPath
      || options.onAuditEvent
    ) {
      emitAudit(event);
    }
    return {
      allowed: verdict.decision !== 'block',
      event,
    };
  };

  const controller: EgressGuardController = {
    mode,
    auditLogPath: options.auditLogPath,
    getPolicy,
    getAppAllowlistHosts: () => [...appAllowlistHosts].sort(),
    getCustomerHosts: () => [...customerHosts].sort(),
    addCustomerHost(hostOrUrl: string) {
      const host = normalizeHostname(hostOrUrl);
      if (!host) return false;
      const before = customerHosts.size;
      customerHosts.add(host);
      if (customerHosts.size !== before) {
        writeCustomerHostsFile(options.customerAllowlistFilePath, customerHosts);
      }
      return true;
    },
    setCustomerHosts(hostsOrUrls: readonly string[]) {
      customerHosts.clear();
      for (const item of hostsOrUrls) {
        const host = normalizeHostname(item);
        if (host) customerHosts.add(host);
      }
      writeCustomerHostsFile(options.customerAllowlistFilePath, customerHosts);
    },
    evaluateUrl,
    attachElectronSession(sessionLike) {
      sessionLike.webRequest.onBeforeRequest((details, callback) => {
        const result = evaluateUrl(details.url, 'electron-webrequest');
        callback({ cancel: !result.allowed });
      });
    },
    installFetchInterceptor(target = globalThis) {
      const originalFetch = target.fetch;
      if (typeof originalFetch !== 'function') return () => {};
      const wrappedFetch: typeof globalThis.fetch = (input, init) => {
        const rawUrl =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        const result = evaluateUrl(rawUrl, 'electron-fetch');
        if (!result.allowed) {
          return Promise.reject(
            new Error(
              `[EgressGuard] Outbound request blocked by allowlist policy: ${result.event?.host || rawUrl}`,
            ),
          );
        }
        return originalFetch.call(target, input, init);
      };
      target.fetch = wrappedFetch;
      return () => {
        if (target.fetch === wrappedFetch) {
          target.fetch = originalFetch;
        }
      };
    },
    installNodeHttpInterceptor() {
      const origHttpRequest = http.request;
      const origHttpGet = http.get;
      const origHttpsRequest = https.request;
      const origHttpsGet = https.get;

      const wrap = (
        orig: typeof http.request,
        proto: 'http:' | 'https:',
      ): typeof http.request => {
        return function wrappedRequest(this: unknown, ...args: unknown[]) {
          const url = resolveNodeRequestUrl(proto, args[0], args[1]);
          if (url) {
            const result = evaluateUrl(url, 'node-http');
            if (!result.allowed) {
              throw new Error(
                `[EgressGuard] Outbound ${proto} request blocked by allowlist policy: ${result.event?.host || url}`,
              );
            }
          }
          return (orig as (...a: unknown[]) => http.ClientRequest).apply(this, args);
        } as typeof http.request;
      };

      (http as { request: typeof http.request }).request = wrap(origHttpRequest, 'http:');
      (http as { get: typeof http.get }).get = wrap(origHttpGet, 'http:');
      (https as { request: typeof https.request }).request = wrap(origHttpsRequest, 'https:');
      (https as { get: typeof https.get }).get = wrap(origHttpsGet, 'https:');

      return () => {
        (http as { request: typeof http.request }).request = origHttpRequest;
        (http as { get: typeof http.get }).get = origHttpGet;
        (https as { request: typeof https.request }).request = origHttpsRequest;
        (https as { get: typeof https.get }).get = origHttpsGet;
      };
    },
    buildChildEnv() {
      const env: Record<string, string> = {
        CACTUS_EGRESS_MODE: mode,
        CACTUS_EGRESS_APP_HOSTS: [...appAllowlistHosts].sort().join(','),
        CACTUS_EGRESS_CUSTOMER_HOSTS: [...customerHosts].sort().join(','),
        CACTUS_EGRESS_AGENT_TOOLS: [...userAgentToolNames].sort().join(','),
      };
      if (options.auditLogPath) {
        env.CACTUS_EGRESS_LOG_PATH = options.auditLogPath;
      }
      return env;
    },
  };

  return controller;
}

let activeEgressGuard: EgressGuardController | null = null;

export function setActiveEgressGuard(guard: EgressGuardController | null): void {
  activeEgressGuard = guard;
}

export function getActiveEgressGuard(): EgressGuardController | null {
  return activeEgressGuard;
}
