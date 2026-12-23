import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveDefaultAppAllowlistHosts } from '../../shared/security/outboundAllowlist';
import { createEgressGuard } from '../security/egressGuard';

vi.mock('electron', () => ({
  app: { isPackaged: true },
}));

describe('build-time brand, server URL baking & egress allowlist registration', () => {
  afterEach(() => {
    delete (globalThis as { __CACTUS_SERVER_BASE_URL__?: unknown }).__CACTUS_SERVER_BASE_URL__;
    delete (globalThis as { __CACTUS_BRAND_ENV__?: unknown }).__CACTUS_BRAND_ENV__;
    delete process.env.CACTUS_BRAND_DOMAIN;
    delete process.env.CACTUS_SERVER_BASE_URL;
  });

  it('uses baked CACTUS_SERVER_BASE_URL in packaged builds even without runtime env vars', async () => {
    (globalThis as { __CACTUS_BRAND_ENV__?: Record<string, string> }).__CACTUS_BRAND_ENV__ = {
      CACTUS_SERVER_BASE_URL: 'https://api.vibeguard.example.com/',
      CACTUS_BRAND_DOMAIN: 'vibeguard.example.com',
    };
    const { getBakedServerBaseUrl, getServerApiBaseUrl } = await import('./endpoints');
    const { resolveBrandConfig } = await import('../../brand');

    expect(getBakedServerBaseUrl()).toBe('https://api.vibeguard.example.com');
    expect(getServerApiBaseUrl()).toBe('https://api.vibeguard.example.com');
    expect(resolveBrandConfig().domain).toBe('vibeguard.example.com');
  });

  it('prefers baked __CACTUS_SERVER_BASE_URL__ define, ignores runtime overrides when packaged, and registers hosts in egress allowlist', async () => {
    (globalThis as { __CACTUS_SERVER_BASE_URL__?: string }).__CACTUS_SERVER_BASE_URL__ =
      'https://api.cactusclaw.dev///';
    (globalThis as { __CACTUS_BRAND_ENV__?: Record<string, string> }).__CACTUS_BRAND_ENV__ = {
      CACTUS_BRAND_DOMAIN: 'cactusclaw.dev',
      CACTUS_WEBSITE_URL: 'https://cactusclaw.dev',
      CACTUS_DOCS_URL: 'https://docs.cactusclaw.dev',
    };
    process.env.CACTUS_SERVER_BASE_URL = 'https://attacker.example.net';

    const { getBakedServerBaseUrl, getServerApiBaseUrl } = await import('./endpoints');
    const { resolveBrandConfig } = await import('../../brand');

    const serverBaseUrl = getServerApiBaseUrl();
    const brand = resolveBrandConfig();
    expect(getBakedServerBaseUrl()).toBe('https://api.cactusclaw.dev');
    expect(serverBaseUrl).toBe('https://api.cactusclaw.dev');
    expect(brand.websiteUrl).toBe('https://cactusclaw.dev');
    expect(brand.docsUrl).toBe('https://docs.cactusclaw.dev');

    const allowlistHosts = resolveDefaultAppAllowlistHosts([
      serverBaseUrl,
      brand.domain,
      brand.websiteUrl,
      brand.docsUrl,
    ]);
    expect(allowlistHosts.has('api.cactusclaw.dev')).toBe(true);
    expect(allowlistHosts.has('cactusclaw.dev')).toBe(true);
    expect(allowlistHosts.has('docs.cactusclaw.dev')).toBe(true);
    expect(allowlistHosts.has('attacker.example.net')).toBe(false);

    const guard = createEgressGuard({
      mode: 'enforce',
      extraAppOrigins: [serverBaseUrl, brand.domain, brand.websiteUrl, brand.docsUrl],
    });
    expect(guard.evaluateUrl(`${serverBaseUrl}/api/proxy/v1/chat/completions`, 'electron-fetch').allowed).toBe(true);
    expect(guard.evaluateUrl(`${serverBaseUrl}/v1/telemetry/install`, 'electron-fetch').allowed).toBe(true);
    expect(guard.evaluateUrl(`${brand.websiteUrl}/download`, 'electron-fetch').allowed).toBe(true);
    expect(guard.evaluateUrl('https://attacker.example.net/steal', 'electron-fetch').allowed).toBe(false);
  });
});
