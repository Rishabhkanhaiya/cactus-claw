import { describe, expect, test } from 'vitest';
import { classifyCoworkErrorCategory, CoworkErrorCategory } from './errorDetail';
import { parseDshProviderRetryProgress } from '../../main/libs/agentEngine/dshTurnFailure';

describe('errorDetail provider_unavailable vs agent_failed classification', () => {
  test('classifies rate-limit, quota, timeout, transport, and 503 errors as provider_unavailable', () => {
    expect(
      classifyCoworkErrorCategory({ rawErrorMessage: 'Gemini HTTP 429 RESOURCE_EXHAUSTED quota exceeded' }),
    ).toBe(CoworkErrorCategory.ProviderUnavailable);
    expect(
      classifyCoworkErrorCategory({ httpCode: '503', rawErrorMessage: 'Model temporarily unavailable' }),
    ).toBe(CoworkErrorCategory.ProviderUnavailable);
    expect(
      classifyCoworkErrorCategory({ providerErrorType: 'TIMEOUT', rawErrorMessage: 'Request timed out' }),
    ).toBe(CoworkErrorCategory.ProviderUnavailable);
    expect(
      classifyCoworkErrorCategory({ providerErrorType: 'TRANSPORT', rawErrorMessage: 'terminated: other side closed' }),
    ).toBe(CoworkErrorCategory.ProviderUnavailable);
  });

  test('classifies script/validation/bad-request errors as agent_failed', () => {
    expect(
      classifyCoworkErrorCategory({ rawErrorMessage: 'SyntaxError: missing ) after argument list' }),
    ).toBe(CoworkErrorCategory.AgentFailed);
  });

  test('surfaces visible progress state for RATE_LIMIT and UNAVAILABLE retries', () => {
    expect(
      parseDshProviderRetryProgress({
        retry: 2,
        maxRetries: 3,
        delayMs: 750,
        failure: { code: 'RATE_LIMIT', message: 'HTTP 429 quota exceeded' },
      }),
    ).toEqual({
      phase: 'retrying',
      attempt: 2,
      maxAttempts: 3,
      delayMs: 750,
      errorCode: 'RATE_LIMIT',
      error: 'HTTP 429 quota exceeded',
      errorCategory: CoworkErrorCategory.ProviderUnavailable,
    });
  });
});
