import { describe, expect, test } from 'vitest';

import { buildCactusAiProxyTarget } from './cactusProxyConfig';

describe('buildCactusAiProxyTarget', () => {
  test('returns null when serverBaseUrl or accessToken is missing', () => {
    expect(buildCactusAiProxyTarget('', 'jwt')).toBeNull();
    expect(buildCactusAiProxyTarget('https://api.cactusclaw.ai', '')).toBeNull();
    expect(buildCactusAiProxyTarget('https://api.cactusclaw.ai', null)).toBeNull();
  });

  test('returns normalized /v1/ai baseUrl and bearer header', () => {
    expect(buildCactusAiProxyTarget('https://api.cactusclaw.ai/', 'jwt-123')).toEqual({
      baseUrl: 'https://api.cactusclaw.ai/v1/ai',
      headers: { authorization: 'Bearer jwt-123' },
    });
  });
});
