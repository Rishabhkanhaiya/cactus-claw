const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:']);

/**
 * Validate that an external URL uses an explicit safe web scheme (`https:` or `http:`)
 * before passing it to `shell.openExternal`.
 */
export function isAllowedExternalUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 4096) return false;
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol) && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Validate and open an external URL using the provided opener (e.g. `shell.openExternal`).
 */
export async function openExternalSafely(
  rawUrl: unknown,
  opener: (url: string) => Promise<void>,
): Promise<void> {
  if (!isAllowedExternalUrl(rawUrl)) {
    throw new Error('Blocked unsafe external URL scheme');
  }
  await opener(rawUrl.trim());
}
