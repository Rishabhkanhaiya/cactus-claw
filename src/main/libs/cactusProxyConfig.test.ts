import { afterEach, describe, expect, test } from 'vitest';

import { setActiveClientFingerprint } from '../security/clientFingerprint';
import { buildCactusAiProxyTarget } from './cactusProxyConfig';

describe('buildCactusAiProxyTarget', () => {
  afterEach(() => {
    setActiveClientFingerprint(null as unknown as Parameters<typeof setActiveClientFingerprint>[0]);
  });

  test('returns null when serverBaseUrl or accessToken is missing', () => {
    expect(buildCactusAiProxyTarget('', 'jwt')).toBeNull();
    expect(buildCactusAiProxyTarget('https://api.cactusclaw.ai', '')).toBeNull();
    expect(buildCactusAiProxyTarget('https://api.cactusclaw.ai', null)).toBeNull();
  });

  test('returns normalized /v1/ai baseUrl and attaches bearer + client fingerprint headers', () => {
    setActiveClientFingerprint({
      version: '2026.12.11',
      buildHash: 'build-abc',
      asarHash: 'asar-xyz',
      deviceId: 'dev-123',
    });
    expect(buildCactusAiProxyTarget('https://api.cactusclaw.ai/', 'jwt-123')).toEqual({
      baseUrl: 'https://api.cactusclaw.ai/v1/ai',
      headers: {
        authorization: 'Bearer jwt-123',
        'x-cactus-version': '2026.12.11',
        'x-cactus-build-hash': 'build-abc',
        'x-cactus-asar-hash': 'asar-xyz',
        'x-cactus-device-id': 'dev-123',
      },
    });
  });
});
