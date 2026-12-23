/**
 * Three-tier outbound egress classification shared by Electron main and DSH runtime:
 *   (a) app_runtime_infra   — strict allowlist (report-only by default, switchable to enforce)
 *   (b) user_agent_tool     — user-directed agent web search/fetch/browser traffic; allowed, logged & labelled
 *   (c) customer_configured — customer-configured hosts (mail servers, custom providers, MCP); stored in user allowlist
 */

import outboundAllowlistPolicy from '../../../security/outbound-allowlist.json';

export type EgressMode = 'report-only' | 'enforce';

export type EgressTrafficClass =
  | 'app_runtime_infra'
  | 'user_agent_tool'
  | 'customer_configured';

export type EgressDecision = 'allow' | 'would-block' | 'block';

export interface EgressAuditEvent {
  readonly timestamp: string;
  readonly source: 'electron-webrequest' | 'electron-fetch' | 'node-http' | 'dsh-runtime';
  readonly mode: EgressMode;
  readonly decision: EgressDecision;
  readonly trafficClass: EgressTrafficClass;
  readonly host: string;
  readonly url: string;
  readonly toolName?: string;
  readonly reason: string;
}

export interface EgressPolicyConfig {
  readonly mode: EgressMode;
  readonly appAllowlistHosts: ReadonlySet<string>;
  readonly customerHosts: ReadonlySet<string>;
  readonly userAgentToolNames: ReadonlySet<string>;
}

const BYPASS_PROTOCOLS = new Set([
  'file:',
  'data:',
  'blob:',
  'about:',
  'devtools:',
  'chrome:',
  'chrome-extension:',
  'javascript:',
  'mailto:',
  'cactusclaw:',
  'lobsterai:',
]);

export function normalizeHostname(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const parsed = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    return parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch {
    return trimmed.replace(/^\[|\]$/g, '').replace(/:\d+$/, '').toLowerCase();
  }
}

export function extractHostnameFromUrl(rawUrl: string): { protocol: string; host: string } | null {
  try {
    const parsed = new URL(rawUrl);
    return {
      protocol: parsed.protocol.toLowerCase(),
      host: parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function isBypassProtocol(protocol: string): boolean {
  return BYPASS_PROTOCOLS.has(protocol.toLowerCase());
}

export function hostMatchesAllowlist(host: string, allowlist: ReadonlySet<string>): boolean {
  const normalized = host.trim().toLowerCase();
  if (!normalized) return false;
  if (allowlist.has(normalized)) return true;
  for (const entry of allowlist) {
    if (entry.startsWith('*.')) {
      const suffix = entry.slice(1); // ".example.com"
      if (normalized.endsWith(suffix) && normalized.length > suffix.length) {
        return true;
      }
    }
  }
  return false;
}

export function resolveDefaultAppAllowlistHosts(extraOrigins: readonly string[] = []): Set<string> {
  const hosts = new Set<string>();
  for (const entry of outboundAllowlistPolicy.appAndRuntimeInfra) {
    const host = normalizeHostname(entry.host);
    if (host) hosts.add(host);
  }
  for (const origin of extraOrigins) {
    const host = normalizeHostname(origin);
    if (host) {
      hosts.add(host);
      // Allow updates.<brand-domain> and app.<brand-domain> when a bare brand domain is supplied
      if (!origin.includes('://') && host.includes('.')) {
        hosts.add(`*.${host}`);
      }
    }
  }
  return hosts;
}

export function resolveDefaultUserAgentTools(): Set<string> {
  return new Set(outboundAllowlistPolicy.userAgentTools.map(entry => entry.toolName.toLowerCase()));
}

export function parseEgressMode(raw: string | undefined): EgressMode {
  const normalized = (raw || '').trim().toLowerCase();
  if (normalized === 'enforce') return 'enforce';
  return 'report-only';
}

export function classifyOutboundRequest(params: {
  url: string;
  policy: EgressPolicyConfig;
  toolName?: string;
}): {
  bypass?: boolean;
  decision: EgressDecision;
  trafficClass: EgressTrafficClass;
  host: string;
  reason: string;
  toolName?: string;
} {
  const parsed = extractHostnameFromUrl(params.url);
  if (!parsed) {
    return {
      decision: params.policy.mode === 'enforce' ? 'block' : 'would-block',
      trafficClass: 'app_runtime_infra',
      host: '',
      reason: 'unparseable-url',
    };
  }

  if (isBypassProtocol(parsed.protocol)) {
    return {
      bypass: true,
      decision: 'allow',
      trafficClass: 'app_runtime_infra',
      host: parsed.host,
      reason: 'non-network-protocol',
    };
  }

  const host = parsed.host;

  // Tier (b): User-directed agent tool traffic (web_search, web_fetch, agent_browser, etc.)
  const normalizedTool = params.toolName?.trim().toLowerCase();
  if (normalizedTool && params.policy.userAgentToolNames.has(normalizedTool)) {
    return {
      decision: 'allow',
      trafficClass: 'user_agent_tool',
      host,
      toolName: normalizedTool,
      reason: `user-agent-tool:${normalizedTool}`,
    };
  }

  // Tier (a): App and runtime infrastructure strict allowlist
  if (hostMatchesAllowlist(host, params.policy.appAllowlistHosts)) {
    return {
      decision: 'allow',
      trafficClass: 'app_runtime_infra',
      host,
      reason: 'app-infra-allowlist',
    };
  }

  // Tier (c): Customer-configured hosts (mail servers, custom providers, custom MCP hosts)
  if (hostMatchesAllowlist(host, params.policy.customerHosts)) {
    return {
      decision: 'allow',
      trafficClass: 'customer_configured',
      host,
      reason: 'customer-configured-allowlist',
    };
  }

  return {
    decision: params.policy.mode === 'enforce' ? 'block' : 'would-block',
    trafficClass: 'app_runtime_infra',
    host,
    reason: 'host-not-on-allowlist',
  };
}

export const BANNED_DOMAINS: readonly string[] = outboundAllowlistPolicy.bannedDomains;
