import { describe, expect, test } from 'vitest';

import {
  getRolloutBucket,
  isDeviceInRollout,
  resolveUpdateFeedUrl,
  shouldApplyUpdate,
} from './updaterConfig';

describe('Step F updaterConfig', () => {
  test('resolveUpdateFeedUrl uses CACTUS_UPDATE_FEED_URL or updates.<domain>', () => {
    expect(resolveUpdateFeedUrl('win32', { CACTUS_UPDATE_FEED_URL: 'https://updates.cactusclaw.ai/win/' })).toBe(
      'https://updates.cactusclaw.ai/win',
    );
    expect(resolveUpdateFeedUrl('darwin', {})).toMatch(/^https:\/\/updates\..+\/mac$/);
  });

  test('staged rollout bucketing is deterministic and respects 0% / 100%', () => {
    const b1 = getRolloutBucket('device-abc');
    const b2 = getRolloutBucket('device-abc');
    expect(b1).toBe(b2);
    expect(b1).toBeGreaterThanOrEqual(0);
    expect(b1).toBeLessThan(100);

    expect(isDeviceInRollout('device-abc', 0)).toBe(false);
    expect(isDeviceInRollout('device-abc', 100)).toBe(true);
  });

  test('shouldApplyUpdate allows rollback version immediately regardless of rollout', () => {
    expect(
      shouldApplyUpdate({
        currentVersion: '2026.12.20',
        targetVersion: '2026.12.19',
        rolloutPercentage: 0,
        deviceId: 'device-abc',
        rollbackToVersion: '2026.12.19',
      }),
    ).toBe(true);
  });
});
