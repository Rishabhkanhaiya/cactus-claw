import fs from 'node:fs';
import path from 'node:path';

import {
  type ClientFingerprint,
  getClientFingerprintHeaders,
  getRuntimePlatformMetadata,
} from '../security/clientFingerprint';
import { type EgressGuardController, getActiveEgressGuard } from '../security/egressGuard';

export const INSTALL_REPORTED_FILENAME = '.cactus-install-reported';
export const DOWNLOAD_TOKEN_FILENAME = '.cactus-download-token';
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
const MAX_DOWNLOAD_TOKEN_LENGTH = 256;

export type DeviceFetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface RegisterDesktopDeviceOptions {
  readonly serverBaseUrl: string;
  readonly fingerprint: ClientFingerprint | null | undefined;
  readonly userDataDir: string;
  readonly executablePath?: string;
  readonly accessToken?: string | null;
  readonly authenticatedFetch?: DeviceFetch;
  readonly fetchImpl?: DeviceFetch;
  readonly egressGuard?: Pick<EgressGuardController, 'evaluateUrl'> | null;
  readonly reportInstall?: boolean;
  readonly timeoutMs?: number;
  readonly log?: {
    warn: (message: string, error?: unknown) => void;
  };
}

export interface RegisterDesktopDeviceResult {
  readonly installReported: boolean;
  readonly installSkipped: boolean;
  readonly deviceRegistered: boolean;
  readonly blockedByEgress: boolean;
  readonly errors: string[];
}

export function hasReportedInstall(userDataDir: string): boolean {
  try {
    return fs.existsSync(path.join(userDataDir, INSTALL_REPORTED_FILENAME));
  } catch {
    return false;
  }
}

export function markInstallReported(
  userDataDir: string,
  metadata: { deviceId: string; appVersion: string },
): void {
  fs.mkdirSync(userDataDir, { recursive: true });
  const markerPath = path.join(userDataDir, INSTALL_REPORTED_FILENAME);
  fs.writeFileSync(
    markerPath,
    JSON.stringify({
      reportedAt: new Date().toISOString(),
      deviceId: metadata.deviceId,
      appVersion: metadata.appVersion,
    }),
    'utf8',
  );
}

export function readOptionalDownloadToken(options: {
  userDataDir: string;
  executablePath?: string;
}): string | undefined {
  const candidates = [path.join(options.userDataDir, DOWNLOAD_TOKEN_FILENAME)];
  if (options.executablePath?.trim()) {
    candidates.push(path.join(path.dirname(options.executablePath), DOWNLOAD_TOKEN_FILENAME));
  }

  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const token = fs.readFileSync(candidate, 'utf8').trim();
      if (token) {
        return token.slice(0, MAX_DOWNLOAD_TOKEN_LENGTH);
      }
    } catch {
      // Missing or unreadable optional installer token must never block launch.
    }
  }
  return undefined;
}

function isUrlAllowedByEgress(
  url: string,
  explicitGuard?: Pick<EgressGuardController, 'evaluateUrl'> | null,
): boolean {
  const guard = explicitGuard === undefined ? getActiveEgressGuard() : explicitGuard;
  if (!guard) return true;
  return guard.evaluateUrl(url, 'electron-fetch').allowed;
}

/**
 * Reports first-launch install telemetry (/v1/telemetry/install) and idempotently
 * binds/updates the authenticated desktop device record (/api/devices/register).
 * All network and filesystem operations are non-blocking and fail-safe.
 */
export async function registerDesktopDevice(
  options: RegisterDesktopDeviceOptions,
): Promise<RegisterDesktopDeviceResult> {
  const normalizedBaseUrl = options.serverBaseUrl.trim().replace(/\/+$/, '');
  const fp = options.fingerprint;
  if (!normalizedBaseUrl || !fp) {
    return {
      installReported: false,
      installSkipped: true,
      deviceRegistered: false,
      blockedByEgress: false,
      errors: [],
    };
  }

  const platform = getRuntimePlatformMetadata({
    os: fp.os,
    osRelease: fp.osRelease,
    arch: fp.arch,
  });
  const enrichedFp: ClientFingerprint = {
    ...fp,
    os: platform.os,
    osRelease: platform.osRelease,
    arch: platform.arch,
  };
  const fpHeaders = getClientFingerprintHeaders(enrichedFp);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const log = options.log ?? console;
  const errors: string[] = [];

  let installReported = false;
  let installSkipped = false;
  let deviceRegistered = false;
  let blockedByEgress = false;

  if (options.reportInstall === false || hasReportedInstall(options.userDataDir)) {
    installSkipped = true;
  } else {
    const installUrl = `${normalizedBaseUrl}/v1/telemetry/install`;
    if (!isUrlAllowedByEgress(installUrl, options.egressGuard)) {
      blockedByEgress = true;
      errors.push('install:blocked-by-egress');
    } else {
      try {
        const downloadToken = readOptionalDownloadToken({
          userDataDir: options.userDataDir,
          executablePath: options.executablePath,
        });
        const resp = await fetchImpl(installUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...fpHeaders,
          },
          body: JSON.stringify({
            deviceId: enrichedFp.deviceId,
            os: platform.os,
            osVersion: platform.osRelease,
            arch: platform.arch,
            appVersion: enrichedFp.version,
            ...(downloadToken ? { downloadToken } : {}),
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (resp.ok) {
          try {
            markInstallReported(options.userDataDir, {
              deviceId: enrichedFp.deviceId,
              appVersion: enrichedFp.version,
            });
          } catch (fsError) {
            log.warn('[DeviceRegistration] failed to persist .cactus-install-reported flag:', fsError);
          }
          installReported = true;
        } else {
          errors.push(`install:http-${resp.status}`);
          log.warn(`[DeviceRegistration] install telemetry returned HTTP ${resp.status}`);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`install:${msg}`);
        log.warn('[DeviceRegistration] install telemetry failed (will retry next launch):', msg);
      }
    }
  }

  const trimmedToken = options.accessToken?.trim() || '';
  const authFetch = options.authenticatedFetch;
  if (authFetch || trimmedToken) {
    const registerUrl = `${normalizedBaseUrl}/api/devices/register`;
    if (!isUrlAllowedByEgress(registerUrl, options.egressGuard)) {
      blockedByEgress = true;
      errors.push('device:blocked-by-egress');
    } else {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...fpHeaders,
        };
        if (trimmedToken) {
          headers.Authorization = `Bearer ${trimmedToken}`;
        }
        const transport = authFetch ?? fetchImpl;
        const resp = await transport(registerUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            deviceId: enrichedFp.deviceId,
            os: platform.os,
            osVersion: platform.osRelease,
            arch: platform.arch,
            appVersion: enrichedFp.version,
            buildHash: enrichedFp.buildHash,
            asarHash: enrichedFp.asarHash,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (resp.ok) {
          deviceRegistered = true;
        } else {
          errors.push(`device:http-${resp.status}`);
          log.warn(`[DeviceRegistration] device registration returned HTTP ${resp.status}`);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`device:${msg}`);
        log.warn('[DeviceRegistration] device registration failed:', msg);
      }
    }
  }

  return {
    installReported,
    installSkipped,
    deviceRegistered,
    blockedByEgress,
    errors,
  };
}
