import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const asar = require('@electron/asar');
const { FuseState, FuseV1Options } = require('@electron/fuses');
const {
  EXPECTED_FUSES,
  applyCactusFuses,
  computeAsarHeaderSha256,
  verifyCactusFuses,
} = require('../../../scripts/fuses.cjs');

describe('Electron fuses and ASAR integrity', () => {
  test('EXPECTED_FUSES locks down Node/inspect args and enables ASAR integrity', () => {
    expect(EXPECTED_FUSES[FuseV1Options.RunAsNode]).toBe(FuseState.DISABLE);
    expect(EXPECTED_FUSES[FuseV1Options.EnableNodeOptionsEnvironmentVariable]).toBe(FuseState.DISABLE);
    expect(EXPECTED_FUSES[FuseV1Options.EnableNodeCliInspectArguments]).toBe(FuseState.DISABLE);
    expect(EXPECTED_FUSES[FuseV1Options.OnlyLoadAppFromAsar]).toBe(FuseState.ENABLE);
    expect(EXPECTED_FUSES[FuseV1Options.EnableEmbeddedAsarIntegrityValidation]).toBe(FuseState.ENABLE);
  });

  test('applyCactusFuses flips fuses on a copied Electron binary and detects tampered ASAR', async () => {
    const electronDistDir = path.resolve(process.cwd(), 'node_modules/electron/dist');
    const sourceExe = path.join(electronDistDir, 'electron.exe');
    if (process.platform !== 'win32' || !fs.existsSync(sourceExe)) {
      return;
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-fuses-test-'));
    try {
      const appSrcDir = path.join(tmpDir, 'src');
      const resourcesDir = path.join(tmpDir, 'resources');
      fs.mkdirSync(appSrcDir, { recursive: true });
      fs.mkdirSync(resourcesDir, { recursive: true });
      fs.writeFileSync(path.join(appSrcDir, 'package.json'), JSON.stringify({ name: 'test', main: 'index.js' }));
      fs.writeFileSync(path.join(appSrcDir, 'index.js'), 'console.log("ok");\n');

      const asarPath = path.join(resourcesDir, 'app.asar');
      await asar.createPackage(appSrcDir, asarPath);

      const exePath = path.join(tmpDir, 'CactusClaw.exe');
      fs.copyFileSync(sourceExe, exePath);

      const { integrityHash } = await applyCactusFuses({
        electronPlatformName: 'win32',
        appOutDir: tmpDir,
        packager: { appInfo: { productFilename: 'CactusClaw' } },
      });

      const verified = await verifyCactusFuses(exePath);
      expect(verified.ok).toBe(true);
      expect(verified.mismatches).toEqual([]);
      expect(integrityHash).toMatch(/^[a-f0-9]{64}$/);

      // Tampering with app.asar content changes its header hash, invalidating embedded integrity.
      fs.writeFileSync(path.join(appSrcDir, 'index.js'), 'console.log("tampered");\n');
      await asar.createPackage(appSrcDir, asarPath);
      const tamperedHash = computeAsarHeaderSha256(asarPath);
      expect(tamperedHash).not.toBe(integrityHash);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
