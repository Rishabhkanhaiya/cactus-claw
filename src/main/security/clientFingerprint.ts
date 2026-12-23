import crypto from 'node:crypto';
import fs from 'node:fs';
import nodeOs from 'node:os';
import path from 'node:path';
import asar from '@electron/asar';

export interface ClientFingerprint {
  version: string;
  buildHash: string;
  asarHash: string;
  deviceId: string;
  os?: string;
  osRelease?: string;
  arch?: string;
}

export const CACTUS_FINGERPRINT_HEADERS = {
  version: 'x-cactus-version',
  buildHash: 'x-cactus-build-hash',
  asarHash: 'x-cactus-asar-hash',
  deviceId: 'x-cactus-device-id',
  os: 'x-cactus-os',
  osRelease: 'x-cactus-os-release',
  arch: 'x-cactus-arch',
} as const;

export function getRuntimePlatformMetadata(overrides?: {
  os?: string;
  osRelease?: string;
  arch?: string;
}): { os: string; osRelease: string; arch: string } {
  return {
    os: overrides?.os?.trim() || process.platform,
    osRelease: overrides?.osRelease?.trim() || nodeOs.release(),
    arch: overrides?.arch?.trim() || process.arch,
  };
}

export function computeAsarIntegrityHash(asarPath: string): string {
  const { headerString } = asar.getRawHeader(asarPath);
  return crypto.createHash('sha256').update(headerString).digest('hex');
}

export function readEmbeddedBuildHash(distElectronDir: string): string {
  const fpPath = path.join(distElectronDir, 'build-fingerprint.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(fpPath, 'utf8')) as { buildHash?: string };
    return typeof parsed.buildHash === 'string' && parsed.buildHash ? parsed.buildHash : 'dev-build';
  } catch {
    return 'dev-build';
  }
}

export function getOrCreateDeviceId(userDataDir: string): string {
  const idFile = path.join(userDataDir, '.cactus-device-id');
  try {
    const existing = fs.readFileSync(idFile, 'utf8').trim();
    if (existing) return existing;
  } catch {
    // Generate below
  }
  const generated = crypto.randomUUID();
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(idFile, generated, 'utf8');
  } catch {
    // Non-fatal in read-only test environments
  }
  return generated;
}

export function collectClientFingerprint(options: {
  version: string;
  isPackaged: boolean;
  resourcesPath: string;
  distElectronDir: string;
  userDataDir: string;
  os?: string;
  osRelease?: string;
  arch?: string;
}): ClientFingerprint {
  const buildHash = readEmbeddedBuildHash(options.distElectronDir);
  let asarHash = 'dev-unpackaged';

  if (options.isPackaged) {
    const asarPath = path.join(options.resourcesPath, 'app.asar');
    if (fs.existsSync(asarPath)) {
      asarHash = computeAsarIntegrityHash(asarPath);
    } else {
      asarHash = 'missing-asar';
    }
  }

  const platform = getRuntimePlatformMetadata(options);

  return {
    version: options.version,
    buildHash,
    asarHash,
    deviceId: getOrCreateDeviceId(options.userDataDir),
    os: platform.os,
    osRelease: platform.osRelease,
    arch: platform.arch,
  };
}

export function getClientFingerprintHeaders(fp: ClientFingerprint): Record<string, string> {
  const headers: Record<string, string> = {
    [CACTUS_FINGERPRINT_HEADERS.version]: fp.version,
    [CACTUS_FINGERPRINT_HEADERS.buildHash]: fp.buildHash,
    [CACTUS_FINGERPRINT_HEADERS.asarHash]: fp.asarHash,
    [CACTUS_FINGERPRINT_HEADERS.deviceId]: fp.deviceId,
  };
  if (fp.os) headers[CACTUS_FINGERPRINT_HEADERS.os] = fp.os;
  if (fp.osRelease) headers[CACTUS_FINGERPRINT_HEADERS.osRelease] = fp.osRelease;
  if (fp.arch) headers[CACTUS_FINGERPRINT_HEADERS.arch] = fp.arch;
  return headers;
}

let activeFingerprint: ClientFingerprint | null = null;

export function setActiveClientFingerprint(fp: ClientFingerprint): void {
  activeFingerprint = fp;
}

export function getActiveClientFingerprint(): ClientFingerprint | null {
  return activeFingerprint;
}

export function getActiveClientFingerprintHeaders(): Record<string, string> {
  if (!activeFingerprint) return {};
  return getClientFingerprintHeaders(activeFingerprint);
}

export function installApiFingerprintInterceptor(
  ses: {
    webRequest: {
      onBeforeSendHeaders: (
        filter: { urls: string[] },
        listener: (
          details: { requestHeaders: Record<string, string> },
          callback: (resp: { requestHeaders: Record<string, string> }) => void,
        ) => void,
      ) => void;
    };
  },
  serverBaseUrl: string,
  fp: ClientFingerprint,
): void {
  const normalized = serverBaseUrl.trim().replace(/\/+$/, '');
  if (!normalized) return;

  const fpHeaders = getClientFingerprintHeaders(fp);
  ses.webRequest.onBeforeSendHeaders({ urls: [`${normalized}/*`] }, (details, callback) => {
    callback({
      requestHeaders: {
        ...details.requestHeaders,
        ...fpHeaders,
      },
    });
  });
}
