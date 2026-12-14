const REDACTED_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'secret',
  'session_secret',
  'internal_api_secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'api_key',
  'prompt',
  'prompts',
  'filecontent',
  'file_content',
  'content',
]);

/**
 * Recursively redact sensitive fields (secrets, tokens, prompts, file contents)
 * before emitting structured JSON logs.
 */
export function redactLogObject(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactLogObject(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const normalized = key.toLowerCase();
      if (
        REDACTED_KEYS.has(normalized)
        || normalized.includes('secret')
        || normalized.includes('token')
        || normalized.includes('password')
        || normalized.includes('apikey')
      ) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactLogObject(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function logJson(
  level: 'info' | 'warn' | 'error' | 'debug',
  msg: string,
  meta: Record<string, unknown> = {},
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...(redactLogObject(meta) as Record<string, unknown>),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const FASTIFY_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  'req.headers["x-internal-secret"]',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.apiKey',
  '*.password',
  '*.prompt',
  '*.fileContent',
];
