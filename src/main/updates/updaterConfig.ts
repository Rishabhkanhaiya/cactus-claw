import crypto from 'node:crypto';

import { BRAND } from '../../brand';

export interface UpdateRolloutDecisionInput {
  currentVersion: string;
  targetVersion: string;
  rolloutPercentage: number;
  deviceId: string;
  rollbackToVersion?: string;
}

/**
 * Resolve the update feed URL for the current platform from env or `BRAND.domain`.
 */
export function resolveUpdateFeedUrl(
  platform: 'win32' | 'darwin' | 'linux' = process.platform as 'win32' | 'darwin' | 'linux',
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = (env.CACTUS_UPDATE_FEED_URL || '').trim().replace(/\/+$/, '');
  if (override) return override;
  const sub = platform === 'darwin' ? 'mac' : platform === 'win32' ? 'win' : 'linux';
  return `https://updates.${BRAND.domain}/${sub}`;
}

/**
 * Deterministic 0..99 bucket for staged rollouts based on deviceId.
 */
export function getRolloutBucket(deviceId: string): number {
  const hash = crypto.createHash('sha256').update(deviceId, 'utf8').digest();
  return hash[0]! % 100;
}

export function isDeviceInRollout(deviceId: string, rolloutPercentage: number): boolean {
  if (rolloutPercentage >= 100) return true;
  if (rolloutPercentage <= 0) return false;
  return getRolloutBucket(deviceId) < rolloutPercentage;
}

export function shouldApplyUpdate(input: UpdateRolloutDecisionInput): boolean {
  if (input.rollbackToVersion && input.targetVersion === input.rollbackToVersion) {
    return input.currentVersion !== input.rollbackToVersion;
  }
  if (input.targetVersion === input.currentVersion) return false;
  return isDeviceInRollout(input.deviceId, input.rolloutPercentage);
}
