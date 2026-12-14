import { describe, expect, test, vi } from 'vitest';

import { buildCspDirectives } from './csp';
import { isAllowedExternalUrl, openExternalSafely } from './externalUrl';
import { sanitizeWebviewPreferences } from './webviewGuard';

describe('Step B security hardening', () => {
  test('buildCspDirectives forbids wildcard connect-src * and includes self, api domain, and loopback', () => {
    const directives = buildCspDirectives({
      isDev: false,
      devPort: '5175',
      wordWasm: false,
      localFileScheme: 'lobster-localfile',
      skinScheme: 'lobster-skin',
      serverBaseUrl: 'https://api.cactusclaw.ai/v1',
    });

    const connectSrc = directives.find((d) => d.startsWith('connect-src '));
    expect(connectSrc).toBeDefined();
    expect(connectSrc).not.toContain('connect-src *');
    expect(connectSrc).toContain("'self'");
    expect(connectSrc).toContain('https://api.cactusclaw.ai');
    expect(connectSrc).toContain('http://127.0.0.1:*');
    expect(connectSrc).toContain('ws://127.0.0.1:*');
  });

  test('isAllowedExternalUrl allows http/https and rejects dangerous schemes', () => {
    expect(isAllowedExternalUrl('https://cactusclaw.ai/docs')).toBe(true);
    expect(isAllowedExternalUrl('http://127.0.0.1:3000/healthz')).toBe(true);

    expect(isAllowedExternalUrl('file:///C:/Windows/System32/calc.exe')).toBe(false);
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedExternalUrl('smb://evil.example/share')).toBe(false);
    expect(isAllowedExternalUrl('ms-msdt:/id PCWDiagnostic')).toBe(false);
    expect(isAllowedExternalUrl('')).toBe(false);
    expect(isAllowedExternalUrl(null)).toBe(false);
  });

  test('openExternalSafely blocks unsafe URLs before calling opener', async () => {
    const opener = vi.fn(async () => {});
    await expect(openExternalSafely('file:///etc/passwd', opener)).rejects.toThrow(/Blocked unsafe external URL/);
    expect(opener).not.toHaveBeenCalled();

    await openExternalSafely('https://cactusclaw.ai', opener);
    expect(opener).toHaveBeenCalledWith('https://cactusclaw.ai');
  });

  test('sanitizeWebviewPreferences strips preload, forces isolation, and blocks file://', () => {
    const prefs: Record<string, unknown> = {
      preload: '/evil.js',
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false,
    };

    expect(sanitizeWebviewPreferences(prefs, 'https://example.org')).toBe(true);
    expect(prefs.preload).toBeUndefined();
    expect(prefs.nodeIntegration).toBe(false);
    expect(prefs.contextIsolation).toBe(true);
    expect(prefs.webSecurity).toBe(true);

    expect(sanitizeWebviewPreferences(prefs, 'file:///etc/passwd')).toBe(false);
  });
});
