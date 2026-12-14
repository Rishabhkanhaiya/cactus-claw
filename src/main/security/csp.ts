import { BRAND } from '../../brand';

export interface CspBuildOptions {
  isDev: boolean;
  devPort: string;
  wordWasm: boolean;
  localFileScheme: string;
  skinScheme: string;
  serverBaseUrl?: string;
}

function tryOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid URL
  }
  return null;
}

/**
 * Build strict Content-Security-Policy directives for renderer windows.
 * Replaces permissive `connect-src *` with explicit self, API domain, and
 * local agent runtime / dev-server loopback endpoints.
 */
export function buildCspDirectives(options: CspBuildOptions): string[] {
  const wordWasmSource = options.wordWasm ? " 'wasm-unsafe-eval'" : '';
  const connectSources = new Set<string>([
    "'self'",
    `https://api.${BRAND.domain}`,
    'http://127.0.0.1:*',
    'ws://127.0.0.1:*',
    'http://localhost:*',
    'ws://localhost:*',
  ]);

  const configuredOrigin = tryOrigin(options.serverBaseUrl);
  if (configuredOrigin) {
    connectSources.add(configuredOrigin);
  }

  return [
    "default-src 'self'",
    options.isDev
      ? `script-src 'self'${wordWasmSource} 'unsafe-inline' http://localhost:${options.devPort} ws://localhost:${options.devPort}`
      : `script-src 'self'${wordWasmSource}`,
    "style-src 'self' 'unsafe-inline' https:",
    `img-src 'self' data: blob: https: http: ${options.localFileScheme}: ${options.skinScheme}:`,
    `connect-src ${[...connectSources].join(' ')}`,
    "font-src 'self' data: blob: https:",
    `media-src 'self' data: blob: file: https: http: ${options.localFileScheme}:`,
    "worker-src 'self' blob:",
    "frame-src 'self' file: http://127.0.0.1:*",
  ];
}
