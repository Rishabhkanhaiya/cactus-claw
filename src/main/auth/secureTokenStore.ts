export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface KeychainCipher {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export interface TokenKeyValueStore {
  get<T>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  delete(key: string): void;
}

export const SECURE_AUTH_TOKENS_KEY = 'auth_tokens_encrypted_v1';
const LEGACY_PLAINTEXT_TOKENS_KEY = 'auth_tokens';

/**
 * Store auth tokens encrypted via OS keychain (`safeStorage`).
 * Never writes plaintext tokens to SQLite.
 */
export function saveSecureAuthTokens(
  store: TokenKeyValueStore,
  cipher: KeychainCipher,
  tokens: AuthTokens,
): void {
  if (!cipher.isEncryptionAvailable()) {
    throw new Error('[SecureTokenStore] OS keychain encryption is unavailable; refusing plaintext token storage');
  }
  const encrypted = cipher.encryptString(JSON.stringify(tokens));
  store.set(SECURE_AUTH_TOKENS_KEY, encrypted.toString('base64'));
  store.delete(LEGACY_PLAINTEXT_TOKENS_KEY);
}

export function getSecureAuthTokens(
  store: TokenKeyValueStore,
  cipher: KeychainCipher,
): AuthTokens | null {
  const encoded = store.get<string>(SECURE_AUTH_TOKENS_KEY);
  if (typeof encoded !== 'string' || !encoded) return null;
  if (!cipher.isEncryptionAvailable()) return null;
  try {
    const raw = cipher.decryptString(Buffer.from(encoded, 'base64'));
    const parsed = JSON.parse(raw) as Partial<AuthTokens>;
    if (typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string') {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
  } catch {
    return null;
  }
  return null;
}

export function clearSecureAuthTokens(store: TokenKeyValueStore): void {
  store.delete(SECURE_AUTH_TOKENS_KEY);
  store.delete(LEGACY_PLAINTEXT_TOKENS_KEY);
}
