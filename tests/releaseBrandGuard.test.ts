import { createRequire } from 'node:module';

import { describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const { checkReleaseBrand } = require('../scripts/verify-release-brand.cjs');

describe('Release brand guard', () => {
  const release = { CACTUS_RELEASE_BUILD: '1', CACTUS_BRAND_DOMAIN: 'cactusclaw.test' };

  test.each([
    '',
    'https://api.example.com',
    'http://staging.cactusclaw.test',
    'https:staging.cactusclaw.test',
    'https://127.0.0.1:3000',
    'https://cactus.localhost',
    'https://[::1]',
    'https://staging.cactusclaw.test/api',
    'https://staging.cactusclaw.test/?key=fixture',
  ])('rejects unsuitable release API origin %s', CACTUS_SERVER_BASE_URL => {
    expect(() => checkReleaseBrand({ ...release, CACTUS_SERVER_BASE_URL })).toThrow(/CACTUS_SERVER_BASE_URL/);
  });

  test('accepts an explicit HTTPS API origin for the packaged desktop build', () => {
    expect(checkReleaseBrand({
      ...release,
      CACTUS_SERVER_BASE_URL: 'https://staging.cactusclaw.test/',
    }).isRelease).toBe(true);
  });

  test('preserves the developer loopback override', () => {
    expect(checkReleaseBrand({
      CACTUS_SERVER_BASE_URL: 'http://127.0.0.1:3000',
    }).isRelease).toBe(false);
  });
});
