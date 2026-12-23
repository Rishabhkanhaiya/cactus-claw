import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const {
  listBrandTargetFiles,
  obfuscateCode,
  obfuscateBrandOutputs,
} = require('../../../scripts/obfuscate-brand.cjs');

describe('Selective obfuscation for CactusClaw modules', () => {
  test.each(['.', 'src'])('selectively obfuscates modules in the %s compiler output directory', layout => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-obf-test-'));
    try {
      const compiledRoot = path.join(tmpDir, layout);
      fs.mkdirSync(path.join(compiledRoot, 'main', 'auth'), { recursive: true });
      fs.mkdirSync(path.join(compiledRoot, 'main', 'security'), { recursive: true });
      fs.mkdirSync(path.join(compiledRoot, 'main', 'libs'), { recursive: true });

      const upstreamMain = path.join(compiledRoot, 'main', 'main.js');
      const brandJs = path.join(compiledRoot, 'brand.js');
      const authJs = path.join(compiledRoot, 'main', 'auth', 'pkceLogin.js');

      fs.writeFileSync(upstreamMain, 'exports.upstreamMarker = "readable-upstream-code";\n');
      fs.writeFileSync(brandJs, 'exports.secretTag = "cactus-internal-brand-literal";\n');
      fs.writeFileSync(authJs, 'exports.pkce = function(x) { return "pkce:" + x; };\n');

      const targets = listBrandTargetFiles(tmpDir);
      expect(targets).toContain(brandJs);
      expect(targets).toContain(authJs);
      expect(targets).not.toContain(upstreamMain);

      obfuscateBrandOutputs(tmpDir);

      // Upstream file remains completely untouched and readable.
      expect(fs.readFileSync(upstreamMain, 'utf8')).toContain('readable-upstream-code');

      // Obfuscated files hide plain-text literals while preserving runtime behavior.
      const obfBrand = fs.readFileSync(brandJs, 'utf8');
      expect(obfBrand).not.toContain('cactus-internal-brand-literal');
      const mod = { exports: {} as Record<string, unknown> };
      vm.runInNewContext(obfBrand, { exports: mod.exports, module: mod });
      expect(mod.exports.secretTag).toBe('cactus-internal-brand-literal');

      const obfCustom = obfuscateCode('module.exports = (a, b) => a + b;');
      const fnMod = { exports: null as unknown as (a: number, b: number) => number };
      vm.runInNewContext(obfCustom, { module: fnMod, exports: {} });
      expect(fnMod.exports(2, 3)).toBe(5);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
