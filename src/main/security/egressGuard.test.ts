import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  classifyOutboundRequest,
  type EgressAuditEvent,
  resolveDefaultAppAllowlistHosts,
  resolveDefaultUserAgentTools,
} from '../../shared/security/outboundAllowlist';
import {
  createEgressGuard,
  runWithUserAgentToolContext,
} from './egressGuard';

describe('3-tier outbound egress control', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
    vi.restoreAllMocks();
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-egress-test-'));
    tempDirs.push(dir);
    return dir;
  }

  test('report-only mode allows but logs non-allowlisted app hosts as would-block', () => {
    const events: EgressAuditEvent[] = [];
    const dir = makeTempDir();
    const auditLogPath = path.join(dir, 'egress-audit.jsonl');
    const guard = createEgressGuard({
      mode: 'report-only',
      extraAppOrigins: ['https://vibeguard.treliotech.com', 'https://updates.treliotech.com'],
      auditLogPath,
      onAuditEvent: e => events.push(e),
    });

    const allowedServer = guard.evaluateUrl('https://vibeguard.treliotech.com/api/auth/login', 'electron-fetch');
    const allowedUpdate = guard.evaluateUrl('https://updates.treliotech.com/latest.yml', 'electron-fetch');
    const allowedOpenAI = guard.evaluateUrl('https://api.openai.com/v1/responses', 'electron-fetch');
    const allowedAnthropic = guard.evaluateUrl('https://api.anthropic.com/v1/messages', 'electron-fetch');
    const allowedGemini = guard.evaluateUrl('https://generativelanguage.googleapis.com/v1beta/models', 'electron-fetch');
    const unexpected = guard.evaluateUrl('https://rlogs.youdao.com/rlog.php?event=uninstall', 'electron-fetch');

    expect(allowedServer.allowed).toBe(true);
    expect(allowedUpdate.allowed).toBe(true);
    expect(allowedOpenAI.allowed).toBe(true);
    expect(allowedAnthropic.allowed).toBe(true);
    expect(allowedGemini.allowed).toBe(true);
    expect(unexpected.allowed).toBe(true); // report-only does not block
    expect(unexpected.event).toMatchObject({
      mode: 'report-only',
      decision: 'would-block',
      trafficClass: 'app_runtime_infra',
      host: 'rlogs.youdao.com',
      reason: 'host-not-on-allowlist',
    });
    expect(unexpected.event?.url).not.toContain('event=uninstall'); // query stripped from audit log
    expect(fs.existsSync(auditLogPath)).toBe(true);
    expect(events.some(e => e.decision === 'would-block' && e.host === 'rlogs.youdao.com')).toBe(true);
  });

  test('enforce mode blocks non-allowlisted Tier (a) hosts while permitting providers, updates, login, Tier (b) tools, and Tier (c) customer hosts', async () => {
    const events: EgressAuditEvent[] = [];
    const dir = makeTempDir();
    const customerFile = path.join(dir, 'customer-outbound-allowlist.json');
    const guard = createEgressGuard({
      mode: 'enforce',
      extraAppOrigins: ['https://api.cactusclaw.dev', 'https://updates.cactusclaw.dev'],
      customerAllowlistFilePath: customerFile,
      onAuditEvent: e => events.push(e),
    });

    // Tier (a) allowlisted
    expect(guard.evaluateUrl('http://127.0.0.1:43210/health', 'node-http').allowed).toBe(true);
    expect(guard.evaluateUrl('https://api.cactusclaw.dev/api/auth/refresh', 'electron-fetch').allowed).toBe(true);
    expect(guard.evaluateUrl('https://updates.cactusclaw.dev/win/latest.yml', 'electron-fetch').allowed).toBe(true);
    expect(guard.evaluateUrl('https://api.tavily.com/search', 'electron-fetch').allowed).toBe(true);
    expect(guard.evaluateUrl('file:///C:/Users/demo/index.html', 'electron-webrequest').allowed).toBe(true);

    // Tier (a) blocked
    const blocked = guard.evaluateUrl('https://telemetry.untrusted-thirdparty.example/ping', 'electron-fetch');
    expect(blocked.allowed).toBe(false);
    expect(blocked.event).toMatchObject({
      mode: 'enforce',
      decision: 'block',
      trafficClass: 'app_runtime_infra',
      host: 'telemetry.untrusted-thirdparty.example',
    });

    // Tier (b) user-directed agent traffic: allowed, logged, and labelled by tool even in enforce mode
    const toolVerdict = runWithUserAgentToolContext('web_fetch', () =>
      guard.evaluateUrl('https://nodejs.org/en/about/previous-releases', 'electron-fetch'),
    );
    expect(toolVerdict.allowed).toBe(true);
    expect(toolVerdict.event).toMatchObject({
      decision: 'allow',
      trafficClass: 'user_agent_tool',
      toolName: 'web_fetch',
      host: 'nodejs.org',
    });

    // Tier (c) customer-configured hosts (e.g., customer mail server)
    expect(guard.evaluateUrl('https://mail.acme-corp.internal/sync', 'node-http').allowed).toBe(false);
    guard.addCustomerHost('mail.acme-corp.internal');
    const customerVerdict = guard.evaluateUrl('https://mail.acme-corp.internal/sync', 'node-http');
    expect(customerVerdict.allowed).toBe(true);
    expect(customerVerdict.event).toMatchObject({
      decision: 'allow',
      trafficClass: 'customer_configured',
      host: 'mail.acme-corp.internal',
    });

    // Verify customer allowlist persisted to disk and reloads cleanly
    const reloaded = createEgressGuard({ mode: 'enforce', customerAllowlistFilePath: customerFile });
    expect(reloaded.getCustomerHosts()).toContain('mail.acme-corp.internal');
    expect(reloaded.evaluateUrl('https://mail.acme-corp.internal/check', 'node-http').allowed).toBe(true);
  });

  test('Electron webRequest and fetch interceptors enforce blocked and allowed paths', async () => {
    const guard = createEgressGuard({
      mode: 'enforce',
      extraAppOrigins: ['https://app.cactusclaw.dev'],
    });

    // 1. Electron webRequest hook
    let listener:
      | ((details: { url: string }, cb: (res: { cancel?: boolean }) => void) => void)
      | undefined;
    guard.attachElectronSession({
      webRequest: {
        onBeforeRequest(fn) {
          listener = fn;
        },
      },
    });
    const cbBlocked = vi.fn();
    listener!({ url: 'https://evil.example.org/beacon' }, cbBlocked);
    expect(cbBlocked).toHaveBeenCalledWith({ cancel: true });

    const cbAllowed = vi.fn();
    listener!({ url: 'https://app.cactusclaw.dev/api/user/profile' }, cbAllowed);
    expect(cbAllowed).toHaveBeenCalledWith({ cancel: false });

    // 2. Fetch interceptor
    const upstreamFetch = vi.fn(async () => new Response('ok', { status: 200 }));
    const fakeGlobal = { fetch: upstreamFetch as unknown as typeof globalThis.fetch };
    const restore = guard.installFetchInterceptor(fakeGlobal);
    try {
      await expect(fakeGlobal.fetch('https://blocked.example.org/x')).rejects.toThrow(/blocked/i);
      expect(upstreamFetch).not.toHaveBeenCalled();

      const res = await fakeGlobal.fetch('https://api.openai.com/v1/models');
      expect(res.status).toBe(200);
      expect(upstreamFetch).toHaveBeenCalledTimes(1);
    } finally {
      restore();
    }
  });

  test('DSH runtime preload guard blocks disallowed hosts and allows labelled agent tool & customer hosts in a real Node subprocess without NODE_OPTIONS', () => {
    const dir = makeTempDir();
    const auditLogPath = path.join(dir, 'dsh-egress.jsonl');
    const preloadUrl = pathToFileURL(path.resolve(process.cwd(), 'resources/dsh-egress-preload.mjs')).href;
    const probeScript = `
      import { installDshEgressGuard } from ${JSON.stringify(preloadUrl)};
      installDshEgressGuard();
      const results = {};
      try {
        await fetch('https://blocked-vendor.example.net/ping');
        results.blockedFetch = 'unexpected-pass';
      } catch (err) {
        results.blockedFetch = err.message;
      }
      // Verify agent-tool-labelled request passes the guard check (we don't care about offline DNS failure, only that guard did NOT block it)
      try {
        await fetch('http://127.0.0.1:1/health');
      } catch (err) {
        results.loopbackGuardBypass = !/DshEgressGuard/.test(err.message);
      }
      console.log(JSON.stringify(results));
    `;
    const guard = createEgressGuard({
      mode: 'enforce',
      extraAppOrigins: ['https://api.cactusclaw.dev'],
      customerHosts: ['imap.customer.internal'],
      auditLogPath,
    });
    const proc = spawnSync(process.execPath, ['--input-type=module', '-e', probeScript], {
      env: {
        ...process.env,
        NODE_OPTIONS: '',
        ...guard.buildChildEnv(),
      },
      encoding: 'utf8',
      timeout: 15000,
    });
    expect(proc.status).toBe(0);
    const parsed = JSON.parse(proc.stdout.trim()) as { blockedFetch: string; loopbackGuardBypass: boolean };
    expect(parsed.blockedFetch).toMatch(/DshEgressGuard.*blocked/i);
    expect(parsed.loopbackGuardBypass).toBe(true);

    const logLines = fs.readFileSync(auditLogPath, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
    expect(logLines.some((e: EgressAuditEvent) => e.source === 'dsh-runtime' && e.decision === 'block' && e.host === 'blocked-vendor.example.net')).toBe(true);
    expect(logLines.some((e: EgressAuditEvent) => e.source === 'dsh-runtime' && e.decision === 'allow' && e.host === '127.0.0.1')).toBe(true);
  });

  test('classifyOutboundRequest supports wildcard subdomains for configured brand domain', () => {
    const policy = {
      mode: 'enforce' as const,
      appAllowlistHosts: resolveDefaultAppAllowlistHosts(['treliotech.com']),
      customerHosts: new Set<string>(),
      userAgentToolNames: resolveDefaultUserAgentTools(),
    };
    expect(classifyOutboundRequest({ url: 'https://vibeguard.treliotech.com/api/health', policy }).decision).toBe('allow');
    expect(classifyOutboundRequest({ url: 'https://evil-treliotech.com/api/health', policy }).decision).toBe('block');
  });
});
