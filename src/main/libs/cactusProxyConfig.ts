import { getActiveClientFingerprintHeaders } from '../security/clientFingerprint';

export interface CactusProxyTarget {
  baseUrl: string;
  headers: Record<string, string>;
}

/**
 * Resolve the server-side AI proxy endpoint and bearer header for a signed-in user.
 * When `CACTUS_SERVER_BASE_URL` is configured, all SaaS model calls route through
 * `api.<domain>/v1/ai` using the user's session token (never direct provider keys).
 */
export function buildCactusAiProxyTarget(
  serverBaseUrl: string,
  accessToken: string | null | undefined,
): CactusProxyTarget | null {
  const trimmedBase = serverBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmedBase || !accessToken || !accessToken.trim()) return null;
  return {
    baseUrl: `${trimmedBase}/v1/ai`,
    headers: {
      ...getActiveClientFingerprintHeaders(),
      authorization: `Bearer ${accessToken.trim()}`,
    },
  };
}
