import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  CACTUS_FINGERPRINT_HEADERS,
  type ClientFingerprint,
  collectClientFingerprint,
  getClientFingerprintHeaders,
} from '../security/clientFingerprint';
import { createEgressGuard } from '../security/egressGuard';
import {
  DOWNLOAD_TOKEN_FILENAME,
  hasReportedInstall,
  INSTALL_REPORTED_FILENAME,
  readOptionalDownloadToken,
  registerDesktopDevice,
} from './deviceRegistration';

describe('desktop device & install registration', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
    vi.restoreAllMocks();
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-device-reg-'));
    tempDirs.push(dir);
    return dir;
  }

  function makeFingerprint(overrides: Partial<ClientFingerprint> = {}): ClientFingerprint {
    return {
      version: '2026.12.16',
      buildHash: 'b'.repeat(64),
      asarHash: 'a'.repeat(64),
      deviceId: '11111111-2222-4333-8444-555555555555',
      os: 'win32',
      osRelease: '10.0.22631',
      arch: 'x64',
      ...overrides,
    };
  }

  test('collectClientFingerprint and headers include OS, OS release, and arch metadata', () => {
    const tmpDir = makeTempDir();
    const fp = collectClientFingerprint({
      version: '2026.12.16',
      isPackaged: false,
      resourcesPath: tmpDir,
      distElectronDir: tmpDir,
      userDataDir: tmpDir,
      os: 'darwin',
      osRelease: '24.1.0',
      arch: 'arm64',
    });

    expect(fp.os).toBe('darwin');
    expect(fp.osRelease).toBe('24.1.0');
    expect(fp.arch).toBe('arm64');

    const headers = getClientFingerprintHeaders(fp);
    expect(headers[CACTUS_FINGERPRINT_HEADERS.os]).toBe('darwin');
    expect(headers[CACTUS_FINGERPRINT_HEADERS.osRelease]).toBe('24.1.0');
    expect(headers[CACTUS_FINGERPRINT_HEADERS.arch]).toBe('arm64');
  });

  test('first launch reports /v1/telemetry/install with optional download token and persists .cactus-install-reported', async () => {
    const userDataDir = makeTempDir();
    const exeDir = makeTempDir();
    const executablePath = path.join(exeDir, 'CactusClaw.exe');
    fs.writeFileSync(path.join(exeDir, DOWNLOAD_TOKEN_FILENAME), 'dl_tok_abc123\n', 'utf8');

    const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        headers: init?.headers as Record<string, string>,
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const fp = makeFingerprint();
    const first = await registerDesktopDevice({
      serverBaseUrl: 'https://api.cactusclaw.dev/',
      fingerprint: fp,
      userDataDir,
      executablePath,
      fetchImpl,
      egressGuard: null,
      log: { warn: vi.fn() },
    });

    expect(first).toEqual({
      installReported: true,
      installSkipped: false,
      deviceRegistered: false,
      blockedByEgress: false,
      errors: [],
    });
    expect(hasReportedInstall(userDataDir)).toBe(true);
    expect(fs.existsSync(path.join(userDataDir, INSTALL_REPORTED_FILENAME))).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.cactusclaw.dev/v1/telemetry/install');
    expect(calls[0].headers['x-cactus-os']).toBe('win32');
    expect(calls[0].headers['x-cactus-os-release']).toBe('10.0.22631');
    expect(calls[0].headers['x-cactus-arch']).toBe('x64');
    expect(calls[0].headers['x-cactus-device-id']).toBe(fp.deviceId);
    expect(calls[0].body).toEqual({
      deviceId: fp.deviceId,
      os: 'win32',
      osVersion: '10.0.22631',
      arch: 'x64',
      appVersion: '2026.12.16',
      downloadToken: 'dl_tok_abc123',
    });

    // Second launch skips /v1/telemetry/install once acknowledged
    const second = await registerDesktopDevice({
      serverBaseUrl: 'https://api.cactusclaw.dev',
      fingerprint: fp,
      userDataDir,
      executablePath,
      fetchImpl,
      egressGuard: null,
      log: { warn: vi.fn() },
    });
    expect(second.installReported).toBe(false);
    expect(second.installSkipped).toBe(true);
    expect(calls).toHaveLength(1);
  });

  test('missing download token does not fail install telemetry and network failure retries next launch', async () => {
    const userDataDir = makeTempDir();
    expect(readOptionalDownloadToken({ userDataDir })).toBeUndefined();

    const warn = vi.fn();
    let shouldFail = true;
    const fetchImpl = vi.fn(async () => {
      if (shouldFail) {
        throw new Error('network unreachable');
      }
      return new Response(JSON.stringify({ ok: true }), { status: 201 });
    });

    const fp = makeFingerprint();
    const failedAttempt = await registerDesktopDevice({
      serverBaseUrl: 'https://api.cactusclaw.dev',
      fingerprint: fp,
      userDataDir,
      fetchImpl,
      egressGuard: null,
      log: { warn },
    });

    expect(failedAttempt.installReported).toBe(false);
    expect(failedAttempt.errors).toEqual(['install:network unreachable']);
    expect(hasReportedInstall(userDataDir)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);

    // Retry next launch once network recovers
    shouldFail = false;
    const retryAttempt = await registerDesktopDevice({
      serverBaseUrl: 'https://api.cactusclaw.dev',
      fingerprint: fp,
      userDataDir,
      fetchImpl,
      egressGuard: null,
      log: { warn },
    });
    expect(retryAttempt.installReported).toBe(true);
    expect(hasReportedInstall(userDataDir)).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test('registers authenticated device idempotently on launch with token or on sign-in exchange', async () => {
    const userDataDir = makeTempDir();
    fs.writeFileSync(path.join(userDataDir, INSTALL_REPORTED_FILENAME), '{}', 'utf8');

    const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        headers: init?.headers as Record<string, string>,
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const fp = makeFingerprint();
    const result = await registerDesktopDevice({
      serverBaseUrl: 'https://api.cactusclaw.dev',
      fingerprint: fp,
      userDataDir,
      accessToken: 'jwt-access-token',
      reportInstall: false,
      fetchImpl,
      egressGuard: null,
      log: { warn: vi.fn() },
    });

    expect(result).toEqual({
      installReported: false,
      installSkipped: true,
      deviceRegistered: true,
      blockedByEgress: false,
      errors: [],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.cactusclaw.dev/api/devices/register');
    expect(calls[0].headers.Authorization).toBe('Bearer jwt-access-token');
    expect(calls[0].headers['x-cactus-os']).toBe('win32');
    expect(calls[0].headers['x-cactus-arch']).toBe('x64');
    expect(calls[0].body).toEqual({
      deviceId: fp.deviceId,
      os: 'win32',
      osVersion: '10.0.22631',
      arch: 'x64',
      appVersion: '2026.12.16',
      buildHash: fp.buildHash,
      asarHash: fp.asarHash,
    });
  });

  test('respects egress allowlist when enforce mode blocks untrusted server origins', async () => {
    const userDataDir = makeTempDir();
    const fetchImpl = vi.fn(async () => new Response('ok', { status: 200 }));
    const blockedGuard = createEgressGuard({
      mode: 'enforce',
      extraAppOrigins: ['https://api.cactusclaw.dev'],
    });

    const blockedResult = await registerDesktopDevice({
      serverBaseUrl: 'https://untrusted.example.com',
      fingerprint: makeFingerprint(),
      userDataDir,
      accessToken: 'jwt-123',
      fetchImpl,
      egressGuard: blockedGuard,
      log: { warn: vi.fn() },
    });

    expect(blockedResult.blockedByEgress).toBe(true);
    expect(blockedResult.installReported).toBe(false);
    expect(blockedResult.deviceRegistered).toBe(false);
    expect(blockedResult.errors).toEqual(['install:blocked-by-egress', 'device:blocked-by-egress']);
    expect(fetchImpl).not.toHaveBeenCalled();

    const allowedResult = await registerDesktopDevice({
      serverBaseUrl: 'https://api.cactusclaw.dev',
      fingerprint: makeFingerprint(),
      userDataDir,
      accessToken: 'jwt-123',
      fetchImpl,
      egressGuard: blockedGuard,
      log: { warn: vi.fn() },
    });

    expect(allowedResult.blockedByEgress).toBe(false);
    expect(allowedResult.installReported).toBe(true);
    expect(allowedResult.deviceRegistered).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
