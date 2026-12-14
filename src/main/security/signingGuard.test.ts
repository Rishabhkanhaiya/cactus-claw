import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const { assertReleaseSigningEnv, isReleaseBuild } = require('../../../scripts/signingGuard.cjs');

describe('Release code signing guard', () => {
  test('skips enforcement when CACTUS_RELEASE_BUILD is not set', () => {
    expect(isReleaseBuild({})).toBe(false);
    expect(assertReleaseSigningEnv('win32', {})).toEqual({ enforced: false, ok: true });
    expect(assertReleaseSigningEnv('darwin', {})).toEqual({ enforced: false, ok: true });
  });

  test('fails Windows release build when CSC_LINK or CSC_KEY_PASSWORD is missing', () => {
    expect(() => assertReleaseSigningEnv('win32', { CACTUS_RELEASE_BUILD: '1' })).toThrow(
      /CSC_LINK.*CSC_KEY_PASSWORD/,
    );
    expect(
      assertReleaseSigningEnv('win32', {
        CACTUS_RELEASE_BUILD: '1',
        CSC_LINK: 'base64-pfx',
        CSC_KEY_PASSWORD: 'secret',
      }),
    ).toEqual({ enforced: true, ok: true });
  });

  test('fails macOS release build when Apple notarization credentials are missing', () => {
    expect(() =>
      assertReleaseSigningEnv('darwin', {
        CACTUS_RELEASE_BUILD: '1',
        CSC_LINK: 'base64-p12',
        CSC_KEY_PASSWORD: 'secret',
      }),
    ).toThrow(/APPLE_ID.*APPLE_APP_SPECIFIC_PASSWORD.*APPLE_TEAM_ID/);

    expect(
      assertReleaseSigningEnv('darwin', {
        CACTUS_RELEASE_BUILD: '1',
        CSC_LINK: 'base64-p12',
        CSC_KEY_PASSWORD: 'secret',
        APPLE_ID: 'dev@cactusclaw.example',
        APPLE_APP_SPECIFIC_PASSWORD: 'app-pw',
        APPLE_TEAM_ID: 'TEAM123456',
      }),
    ).toEqual({ enforced: true, ok: true });
  });
});
