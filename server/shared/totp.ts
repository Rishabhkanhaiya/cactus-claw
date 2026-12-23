import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;

export interface TotpKeyRing {
  primaryKey: string;
  previousKeys?: string[];
}

export type TotpKeyInput = string | TotpKeyRing;

export function buildTotpKeyRing(opts: {
  encryptionKey?: string;
  previousEncryptionKey?: string;
  sessionSecret?: string;
  requireDedicatedKey?: boolean;
}): TotpKeyRing {
  const dedicated = opts.encryptionKey?.trim() || '';
  if (opts.requireDedicatedKey && !dedicated) {
    throw new Error('ADMIN_TOTP_ENCRYPTION_KEY is required in production/staging and cannot fall back to SESSION_SECRET');
  }
  const primary = dedicated || opts.sessionSecret?.trim() || '';
  if (!primary) {
    throw new Error('ADMIN_TOTP_ENCRYPTION_KEY or SESSION_SECRET is required for TOTP encryption');
  }
  const previousKeys: string[] = [];
  if (opts.previousEncryptionKey?.trim() && opts.previousEncryptionKey.trim() !== primary) {
    previousKeys.push(opts.previousEncryptionKey.trim());
  }
  if (!opts.requireDedicatedKey && dedicated && opts.sessionSecret?.trim() && opts.sessionSecret.trim() !== primary) {
    previousKeys.push(opts.sessionSecret.trim());
  }
  return { primaryKey: primary, previousKeys };
}

export function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function decodeBase32(encoded: string): Buffer {
  const cleaned = encoded.toUpperCase().replace(/[\s=-]+/g, '');
  if (!cleaned) {
    throw new Error('Invalid empty base32 secret');
  }

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error(`Invalid base32 character: ${char}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function generateTotpSecret(bytes = 20): string {
  return encodeBase32(crypto.randomBytes(bytes));
}

export function computeTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  periodSeconds = TOTP_PERIOD_SECONDS,
  digits = TOTP_DIGITS,
): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / periodSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

export function verifyTotpCode(
  secretBase32: string,
  code: string,
  options: {
    timestampMs?: number;
    periodSeconds?: number;
    digits?: number;
    window?: number;
  } = {},
): boolean {
  const digits = options.digits ?? TOTP_DIGITS;
  const periodSeconds = options.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const window = options.window ?? 1;
  const timestampMs = options.timestampMs ?? Date.now();

  const normalized = code.replace(/\s+/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) {
    return false;
  }

  const targetBuf = Buffer.from(normalized, 'utf8');
  let matched = false;
  for (let step = -window; step <= window; step += 1) {
    const candidate = computeTotpCode(
      secretBase32,
      timestampMs + step * periodSeconds * 1000,
      periodSeconds,
      digits,
    );
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (candidateBuf.length === targetBuf.length && crypto.timingSafeEqual(candidateBuf, targetBuf)) {
      matched = true;
    }
  }
  return matched;
}

export function buildOtpAuthUri(options: {
  issuer: string;
  accountName: string;
  secret: string;
  digits?: number;
  periodSeconds?: number;
}): string {
  const digits = options.digits ?? TOTP_DIGITS;
  const period = options.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const label = `${encodeURIComponent(options.issuer)}:${encodeURIComponent(options.accountName)}`;
  const params = new URLSearchParams({
    secret: options.secret,
    issuer: options.issuer,
    algorithm: 'SHA1',
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function deriveTotpKey(rawKeyMaterial: string): Buffer {
  if (!rawKeyMaterial || rawKeyMaterial.length < 16) {
    throw new Error('Encryption key material (at least 16 chars) is required for TOTP encryption');
  }
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(rawKeyMaterial, 'utf8'),
      Buffer.from('cactusclaw-totp-salt-v1', 'utf8'),
      Buffer.from('totp-secret-encryption-v1', 'utf8'),
      32,
    ),
  );
}

function normalizeKeyRing(keyInput: TotpKeyInput): TotpKeyRing {
  if (typeof keyInput === 'string') {
    return { primaryKey: keyInput, previousKeys: [] };
  }
  return {
    primaryKey: keyInput.primaryKey,
    previousKeys: keyInput.previousKeys ?? [],
  };
}

export function encryptTotpSecret(secretBase32: string, keyInput: TotpKeyInput): string {
  const { primaryKey } = normalizeKeyRing(keyInput);
  const key = deriveTotpKey(primaryKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${ciphertext.toString('base64url')}`;
}

function decryptWithSingleKey(encrypted: string, rawKeyMaterial: string): string {
  const parts = encrypted.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted TOTP secret format');
  }
  const [, ivB64, tagB64, ctB64] = parts;
  const key = deriveTotpKey(rawKeyMaterial);
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(ctB64, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export function decryptTotpSecretWithRotation(
  encrypted: string,
  keyInput: TotpKeyInput,
): { secret: string; usedPreviousKey: boolean } {
  const ring = normalizeKeyRing(keyInput);
  try {
    return {
      secret: decryptWithSingleKey(encrypted, ring.primaryKey),
      usedPreviousKey: false,
    };
  } catch (primaryErr) {
    for (const prev of ring.previousKeys ?? []) {
      if (!prev) continue;
      try {
        return {
          secret: decryptWithSingleKey(encrypted, prev),
          usedPreviousKey: true,
        };
      } catch {
        // try next fallback key
      }
    }
    throw primaryErr;
  }
}

export function decryptTotpSecret(encrypted: string, keyInput: TotpKeyInput): string {
  return decryptTotpSecretWithRotation(encrypted, keyInput).secret;
}

export function rotateTotpSecretEncryption(
  encrypted: string,
  keyInput: TotpKeyInput,
): { rotated: boolean; secret: string; encryptedSecret: string } {
  const { secret, usedPreviousKey } = decryptTotpSecretWithRotation(encrypted, keyInput);
  if (!usedPreviousKey) {
    return { rotated: false, secret, encryptedSecret: encrypted };
  }
  return {
    rotated: true,
    secret,
    encryptedSecret: encryptTotpSecret(secret, keyInput),
  };
}

export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_CODE_ALPHABET[bytes[j] % BACKUP_CODE_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashBackupCode(code: string): string {
  const normalized = normalizeBackupCode(code);
  if (normalized.length < 6) {
    throw new Error('Invalid backup code');
  }
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}
