import { isIP } from 'node:net';

function stripPortAndZone(rawIp: string): string {
  const first = rawIp.split(',')[0]?.trim() ?? '';
  if (!first) return '';

  // [2001:db8::1]:443 -> 2001:db8::1
  if (first.startsWith('[')) {
    const closeIdx = first.indexOf(']');
    if (closeIdx > 1) {
      const inner = first.slice(1, closeIdx);
      return inner.split('%')[0] ?? '';
    }
  }

  // IPv4 with port: 203.0.113.42:54321
  if (first.includes('.') && first.includes(':') && !first.includes('::')) {
    const lastColon = first.lastIndexOf(':');
    const candidate = first.slice(0, lastColon);
    if (isIP(candidate) === 4) return candidate;
  }

  // Strip IPv6 zone id (e.g., fe80::1%eth0)
  return first.split('%')[0] ?? '';
}

function expandIpv6(ip: string): number[] | null {
  let normalized = ip.toLowerCase();
  // Handle IPv4-embedded suffix (e.g., ::ffff:203.0.113.42)
  const lastColon = normalized.lastIndexOf(':');
  if (normalized.includes('.') && lastColon !== -1) {
    const ipv4Part = normalized.slice(lastColon + 1);
    if (isIP(ipv4Part) !== 4) return null;
    const octets = ipv4Part.split('.').map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    normalized = `${normalized.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const parts = normalized.split('::');
  if (parts.length > 2) return null;

  const left = parts[0] ? parts[0].split(':') : [];
  const right = parts[1] ? parts[1].split(':') : [];

  if (parts.length === 1 && left.length !== 8) return null;
  if (parts.length === 2 && left.length + right.length >= 8) return null;

  const missing = parts.length === 2 ? 8 - (left.length + right.length) : 0;
  const full = [...left, ...Array<string>(missing).fill('0'), ...right];
  if (full.length !== 8) return null;

  const hextets: number[] = [];
  for (const hex of full) {
    if (!/^[0-9a-f]{1,4}$/.test(hex)) return null;
    hextets.push(parseInt(hex, 16));
  }
  return hextets;
}

/**
 * Truncate an IP address for privacy minimization:
 * - IPv4 (including IPv4-mapped IPv6 `::ffff:a.b.c.d`): zero the last octet (/24).
 * - IPv6: zero everything beyond /48 (keep first 3 hextets).
 * Returns `''` for missing or unparseable inputs (never returns a raw IP).
 */
export function truncateIp(rawIp: string | null | undefined): string {
  if (!rawIp) return '';
  const cleaned = stripPortAndZone(rawIp);
  if (!cleaned) return '';

  const version = isIP(cleaned);
  if (version === 4) {
    const octets = cleaned.split('.');
    return `${octets[0]}.${octets[1]}.${octets[2]}.0`;
  }

  if (version === 6) {
    // Check IPv4-mapped IPv6 (::ffff:a.b.c.d)
    const lower = cleaned.toLowerCase();
    if (lower.startsWith('::ffff:')) {
      const maybeV4 = lower.slice('::ffff:'.length);
      if (isIP(maybeV4) === 4) {
        const octets = maybeV4.split('.');
        return `${octets[0]}.${octets[1]}.${octets[2]}.0`;
      }
    }

    const hextets = expandIpv6(cleaned);
    if (!hextets) return '';

    // Check IPv4-mapped in pure hex form (0:0:0:0:0:ffff:xxxx:yyyy)
    if (
      hextets[0] === 0 && hextets[1] === 0 && hextets[2] === 0
      && hextets[3] === 0 && hextets[4] === 0 && hextets[5] === 0xffff
    ) {
      const a = (hextets[6] >> 8) & 0xff;
      const b = hextets[6] & 0xff;
      const c = (hextets[7] >> 8) & 0xff;
      return `${a}.${b}.${c}.0`;
    }

    // Zero beyond /48 (hextets 3..7 = 0)
    const p0 = hextets[0].toString(16);
    const p1 = hextets[1].toString(16);
    const p2 = hextets[2].toString(16);
    if (hextets[0] === 0 && hextets[1] === 0 && hextets[2] === 0) {
      return '::';
    }
    return `${p0}:${p1}:${p2}::`;
  }

  return '';
}

/**
 * Coarsen a User-Agent string into OS + browser/Electron + CactusClaw version,
 * discarding detailed patch levels, hardware identifiers, and fingerprintable entropy.
 */
export function coarsenUserAgent(rawUa: string | null | undefined): string {
  if (!rawUa) return '';
  const ua = rawUa.trim();
  if (!ua) return '';

  let os = 'Unknown';
  if (/Windows NT/i.test(ua) || /\bWindows\b/i.test(ua) || /\bwin32\b/i.test(ua)) {
    os = 'Windows';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    os = 'iOS';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/Macintosh|Mac OS X|\bdarwin\b/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux|X11/i.test(ua)) {
    os = 'Linux';
  }

  const parts: string[] = [os];

  const electronMatch = ua.match(/\bElectron\/(\d+)/i);
  if (electronMatch) {
    parts.push(`Electron ${electronMatch[1]}`);
  } else {
    const edgeMatch = ua.match(/\bEdg\/(\d+)/i);
    const firefoxMatch = ua.match(/\bFirefox\/(\d+)/i);
    const chromeMatch = ua.match(/\bChrome\/(\d+)/i);
    const safariMatch = ua.match(/\bVersion\/(\d+)(?:\.\d+)*\s+Safari\//i);
    const curlMatch = ua.match(/\bcurl\/(\d+)/i);

    if (edgeMatch) {
      parts.push(`Edge ${edgeMatch[1]}`);
    } else if (firefoxMatch) {
      parts.push(`Firefox ${firefoxMatch[1]}`);
    } else if (chromeMatch) {
      parts.push(`Chrome ${chromeMatch[1]}`);
    } else if (safariMatch) {
      parts.push(`Safari ${safariMatch[1]}`);
    } else if (curlMatch) {
      parts.push(`curl ${curlMatch[1]}`);
    } else if (/\bnode\b|\bundici\b/i.test(ua)) {
      parts.push('Node');
    }
  }

  const appMatch = ua.match(/\bCactusClaw\/(\d+(?:\.\d+){0,2})/i);
  if (appMatch) {
    parts.push(`CactusClaw ${appMatch[1]}`);
  }

  return parts.join(' | ').slice(0, 120);
}

/**
 * Scrub Bearer tokens, API keys, JWTs, DB/Redis URLs, email addresses, and
 * Windows/macOS/Linux user home directory paths from error telemetry strings.
 */
export function sanitizeErrorMessage(
  rawMessage: string | null | undefined,
  maxLength = 500,
): string {
  if (!rawMessage) return '';

  let sanitized = rawMessage
    // Authorization headers & tokens
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [REDACTED]')
    // JWTs
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
    // Known provider / webhook / platform keys
    .replace(/\b(?:sk-ant-[A-Za-z0-9_-]{8,}|sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{12,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9_]{8,}|whsec_[A-Za-z0-9_]{8,}|AIza[A-Za-z0-9_-]{12,}|tvly-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}|xox[baprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{16})\b/g, '[REDACTED_KEY]')
    // Connection URLs (postgres, redis, mongodb, mysql, http(s) with embedded credentials)
    .replace(/\b(?:postgres(?:ql)?|rediss?|mongodb(?:\+srv)?|mysql):\/\/[^\s"'`<>]+/gi, '[REDACTED_URL]')
    .replace(/\bhttps?:\/\/[^:\s/@"']+?:[^@\s"']+@[^\s"'`<>]+/gi, '[REDACTED_URL]')
    // Key=value secrets in strings/URLs
    .replace(/\b(api[_-]?key|access[_-]?token|refresh[_-]?token|session[_-]?secret|internal[_-]?api[_-]?secret|password|passwd|secret|token)\s*([:=])\s*([^\s&;,"']+)/gi, '$1$2[REDACTED]')
    // Email addresses
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]')
    // Windows user home paths (C:\Users\<name> or C:/Users/<name>)
    .replace(/[A-Za-z]:(?:\\|\/)Users(?:\\|\/)[^\\/\s"'`:]+/gi, '[USER_HOME]')
    // macOS user home paths (/Users/<name>)
    .replace(/\/Users\/[^/\s"'`:]+/g, '[USER_HOME]')
    // Linux user home paths (/home/<name>)
    .replace(/\/home\/[^/\s"'`:]+/g, '[USER_HOME]');

  sanitized = sanitized.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (sanitized.length > maxLength) {
    return sanitized.slice(0, maxLength);
  }
  return sanitized;
}

/**
 * Strip query parameters and fragments from an HTTP referrer to avoid storing
 * OAuth codes, email tokens, or tracking secrets.
 */
export function sanitizeReferrer(
  rawReferrer: string | null | undefined,
  maxLength = 256,
): string {
  if (!rawReferrer) return '';
  const trimmed = rawReferrer.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.origin}${parsed.pathname}`.slice(0, maxLength);
  } catch {
    return '';
  }
}
