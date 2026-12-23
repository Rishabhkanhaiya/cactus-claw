import crypto from 'node:crypto';

import { describe, expect, test } from 'vitest';

import { AuthAccessPolicy } from '../../shared/auth/constants';
import { evaluateAuthAccessState } from '../libs/authAccessPolicy';
import { buildPkceAuthorizeUrl, createPkcePair, exchangePkceCode } from './pkceLogin';
import {
  clearSecureAuthTokens,
  getSecureAuthTokens,
  type KeychainCipher,
  saveSecureAuthTokens,
  type TokenKeyValueStore,
} from './secureTokenStore';

describe('Step C desktop auth', () => {
  test('a required-login desktop unlocks after saving encrypted credentials and locks after clearing them', () => {
    const map = new Map<string, unknown>([['auth_tokens', { accessToken: 'old', refreshToken: 'old' }]]);
    const store: TokenKeyValueStore = {
      get: <T>(k: string) => map.get(k) as T | undefined,
      set: (k, v) => map.set(k, v),
      delete: (k) => { map.delete(k); },
    };
    const cipher: KeychainCipher = {
      isEncryptionAvailable: () => true,
      encryptString: (txt) => Buffer.from(txt.split('').reverse().join(''), 'utf8'),
      decryptString: (buf) => buf.toString('utf8').split('').reverse().join(''),
    };
    const getAccessState = (credentialCipher = cipher) => evaluateAuthAccessState({
      policy: AuthAccessPolicy.LoginRequired,
      enterpriseLoginHidden: false,
      hasCredentials: getSecureAuthTokens(store, credentialCipher) !== null,
      lastSessionChangeReason: null,
      privacyAgreed: true,
    });

    expect(getAccessState().blocked).toBe(true);
    saveSecureAuthTokens(store, cipher, { accessToken: 'at-123', refreshToken: 'rt-456' });
    expect(map.has('auth_tokens')).toBe(false);
    expect(JSON.stringify([...map.entries()])).not.toContain('at-123');
    expect(getSecureAuthTokens(store, cipher)).toEqual({ accessToken: 'at-123', refreshToken: 'rt-456' });
    expect(getAccessState().blocked).toBe(false);
    expect(getAccessState({ ...cipher, isEncryptionAvailable: () => false }).blocked).toBe(true);

    clearSecureAuthTokens(store);
    expect(getSecureAuthTokens(store, cipher)).toBeNull();
    expect(getAccessState().blocked).toBe(true);
  });

  test('saveSecureAuthTokens refuses plaintext fallback when OS keychain is unavailable', () => {
    const map = new Map<string, unknown>();
    const store: TokenKeyValueStore = {
      get: <T>(k: string) => map.get(k) as T | undefined,
      set: (k, v) => map.set(k, v),
      delete: (k) => { map.delete(k); },
    };
    const unavailableCipher: KeychainCipher = {
      isEncryptionAvailable: () => false,
      encryptString: () => Buffer.alloc(0),
      decryptString: () => '',
    };

    expect(() => saveSecureAuthTokens(store, unavailableCipher, { accessToken: 'a', refreshToken: 'b' })).toThrow(/OS keychain/);
  });

  test('createPkcePair produces valid S256 challenge and exchanges code', async () => {
    const pair = createPkcePair();
    const expected = crypto.createHash('sha256').update(pair.codeVerifier, 'utf8').digest('base64url');
    expect(pair.codeChallenge).toBe(expected);

    const url = buildPkceAuthorizeUrl('https://api.cactusclaw.ai', 'cactusclaw://auth/callback', pair);
    expect(url).toContain('code_challenge_method=S256');
    expect(url).toContain(pair.codeChallenge);

    const tokens = await exchangePkceCode(
      'https://api.cactusclaw.ai',
      { code: 'code-1', codeVerifier: pair.codeVerifier, redirectUri: 'cactusclaw://auth/callback' },
      async () => new Response(JSON.stringify({ accessToken: 'jwt', refreshToken: 'rt' }), { status: 200 }),
    );
    expect(tokens).toEqual({ accessToken: 'jwt', refreshToken: 'rt' });
  });
});
