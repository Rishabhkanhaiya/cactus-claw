import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, test, vi } from 'vitest';

import {
  CACTUS_FINGERPRINT_HEADERS,
  collectClientFingerprint,
  getClientFingerprintHeaders,
  installApiFingerprintInterceptor,
} from './clientFingerprint';

const require = createRequire(import.meta.url);
const asar = require('@electron/asar');
const { generateBuildFingerprint } = require('../../../scripts/generate-build-fingerprint.cjs');

describe('Client version, build hash, and ASAR fingerprint', () => {
  test('generates build-fingerprint.json, computes ASAR hash, and attaches headers', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-fp-test-'));
    try {
      const distElectronDir = path.join(tmpDir, 'dist-electron');
      const resourcesDir = path.join(tmpDir, 'resources');
      const appSrcDir = path.join(tmpDir, 'app-src');
      const userDataDir = path.join(tmpDir, 'userData');

      fs.mkdirSync(distElectronDir, { recursive: true });
      fs.mkdirSync(resourcesDir, { recursive: true });
      fs.mkdirSync(appSrcDir, { recursive: true });

      fs.writeFileSync(
        path.join(tmpDir, 'package.json'),
        JSON.stringify({ name: 'cactus-claw', version: '2026.12.14' }),
      );
      fs.writeFileSync(path.join(distElectronDir, 'main.js'), 'console.log("hello");');

      const generated = generateBuildFingerprint(tmpDir, distElectronDir);
      expect(generated.version).toBe('2026.12.14');
      expect(generated.buildHash).toMatch(/^[a-f0-9]{64}$/);

      fs.writeFileSync(path.join(appSrcDir, 'package.json'), JSON.stringify({ name: 'test', main: 'index.js' }));
      fs.writeFileSync(path.join(appSrcDir, 'index.js'), 'console.log("asar");');
      await asar.createPackage(appSrcDir, path.join(resourcesDir, 'app.asar'));

      const fp = collectClientFingerprint({
        version: '2026.12.14',
        isPackaged: true,
        resourcesPath: resourcesDir,
        distElectronDir,
        userDataDir,
      });

      expect(fp.version).toBe('2026.12.14');
      expect(fp.buildHash).toBe(generated.buildHash);
      expect(fp.asarHash).toMatch(/^[a-f0-9]{64}$/);
      expect(fp.deviceId).toMatch(/^[0-9a-f-]{36}$/);

      const headers = getClientFingerprintHeaders(fp);
      expect(headers[CACTUS_FINGERPRINT_HEADERS.version]).toBe('2026.12.14');
      expect(headers[CACTUS_FINGERPRINT_HEADERS.buildHash]).toBe(generated.buildHash);
      expect(headers[CACTUS_FINGERPRINT_HEADERS.asarHash]).toBe(fp.asarHash);
      expect(headers[CACTUS_FINGERPRINT_HEADERS.deviceId]).toBe(fp.deviceId);

      let registeredListener: ((details: { requestHeaders: Record<string, string> }, cb: (r: { requestHeaders: Record<string, string> }) => void) => void) | null = null;
      const onBeforeSendHeaders = vi.fn((_filter, listener) => {
        registeredListener = listener;
      });
      installApiFingerprintInterceptor(
        { webRequest: { onBeforeSendHeaders } },
        'https://api.cactusclaw.ai/',
        fp,
      );
      expect(onBeforeSendHeaders).toHaveBeenCalledWith(
        { urls: ['https://api.cactusclaw.ai/*'] },
        expect.any(Function),
      );
      const cb = vi.fn();
      registeredListener!({ requestHeaders: { authorization: 'Bearer tok' } }, cb);
      expect(cb).toHaveBeenCalledWith({
        requestHeaders: {
          authorization: 'Bearer tok',
          ...headers,
        },
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
