import { describe, expect, test } from 'vitest';

import { redactLogObject } from '../shared/logger.js';

describe('redactLogObject', () => {
  test('redacts secrets, tokens, prompts, and file contents', () => {
    const input = {
      requestId: 'req-123',
      authorization: 'Bearer abc',
      apiKey: 'sk-test-1234',
      prompt: 'user prompt text',
      fileContent: 'secret document bytes',
      nested: {
        refreshToken: 'rt-999',
        safeField: 'ok',
      },
    };

    expect(redactLogObject(input)).toEqual({
      requestId: 'req-123',
      authorization: '[REDACTED]',
      apiKey: '[REDACTED]',
      prompt: '[REDACTED]',
      fileContent: '[REDACTED]',
      nested: {
        refreshToken: '[REDACTED]',
        safeField: 'ok',
      },
    });
  });
});
