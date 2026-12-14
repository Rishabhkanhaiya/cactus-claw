import crypto from 'node:crypto';
import { getActiveClientFingerprintHeaders } from '../security/clientFingerprint';

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}

export function createPkcePair(): PkcePair {
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');
  return { codeVerifier, codeChallenge, state };
}

export function buildPkceAuthorizeUrl(
  serverBaseUrl: string,
  redirectUri: string,
  pair: PkcePair,
): string {
  const base = serverBaseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    response_type: 'code',
    code_challenge: pair.codeChallenge,
    code_challenge_method: 'S256',
    redirect_uri: redirectUri,
    state: pair.state,
  });
  return `${base}/portal#/login?${params.toString()}`;
}

export async function exchangePkceCode(
  serverBaseUrl: string,
  input: { code: string; codeVerifier: string; redirectUri: string; deviceName?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ accessToken: string; refreshToken: string }> {
  const base = serverBaseUrl.replace(/\/+$/, '');
  const resp = await fetchImpl(`${base}/v1/auth/pkce/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...getActiveClientFingerprintHeaders(),
    },
    body: JSON.stringify({
      code: input.code,
      codeVerifier: input.codeVerifier,
      redirectUri: input.redirectUri,
      deviceName: input.deviceName ?? 'Desktop',
    }),
  });
  if (!resp.ok) {
    throw new Error(`PKCE token exchange failed with status ${resp.status}`);
  }
  const data = (await resp.json()) as { accessToken?: string; refreshToken?: string };
  if (!data.accessToken || !data.refreshToken) {
    throw new Error('PKCE token response missing tokens');
  }
  return { accessToken: data.accessToken, refreshToken: data.refreshToken };
}
