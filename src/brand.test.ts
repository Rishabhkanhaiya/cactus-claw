import { describe, expect, test } from 'vitest';

import { assertReleaseBrandConfig, resolveBrandConfig } from './brand';
import { ENABLE_EXPERT_PLAZA_UI, ENABLE_ONLINE_MARKETPLACE } from './shared/featureFlags';

describe('Step A release blockers', () => {
  test('assertReleaseBrandConfig rejects placeholder example.com domain', () => {
    const cfg = resolveBrandConfig();
    expect(() => assertReleaseBrandConfig(cfg)).toThrow(/example\.com/);
  });

  test('assertReleaseBrandConfig passes when a real domain is configured', () => {
    const cfg = {
      ...resolveBrandConfig(),
      domain: 'cactusclaw.ai',
      contactEmail: 'support@cactusclaw.ai',
      websiteUrl: 'https://cactusclaw.ai',
      docsUrl: 'https://docs.cactusclaw.ai',
      helpUrl: 'https://docs.cactusclaw.ai/help',
      communityUrl: 'https://cactusclaw.ai/community',
      privacyUrl: 'https://cactusclaw.ai/privacy',
      termsUrl: 'https://cactusclaw.ai/terms',
      feedbackUrl: 'https://cactusclaw.ai/feedback',
    };
    expect(() => assertReleaseBrandConfig(cfg)).not.toThrow();
  });

  test('Expert Plaza and online marketplace are disabled in release config', () => {
    expect(ENABLE_EXPERT_PLAZA_UI).toBe(false);
    expect(ENABLE_ONLINE_MARKETPLACE).toBe(false);
  });
});
