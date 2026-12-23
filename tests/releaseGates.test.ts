import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, describe, expect, test } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { scanBuffer } = require('../scripts/verify-no-banned-domains.cjs') as {
  scanBuffer: (content: string, displayPath: string, findings: Array<{ file: string; line: number; domain: string; snippet: string }>) => void;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { verifyResultsIntegrity } = require('../scripts/verify-results-integrity.cjs') as {
  verifyResultsIntegrity: (runsPath: string, compareRefs?: string[]) => { ok: boolean; count: number; errors: string[] };
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { verifyConsistency } = require('../scripts/verify-dsh-runtime-consistency.cjs') as {
  verifyConsistency: () => { ok: boolean; errors: string[]; dshVersion: string; pnpmVersion: string };
};

describe('release security, license, DSH pin, and results-integrity CI gates', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-gates-'));
    tempDirs.push(dir);
    return dir;
  }

  test('banned-domain scanner flags Youdao/NetEase/Feishu/DingTalk/Weixin/npmmirror URLs and allows MIT github.com attribution', () => {
    const findings: Array<{ file: string; line: number; domain: string; snippet: string }> = [];
    const sample = [
      'const safeOrigin = "https://vibeguard.treliotech.com/api/health";',
      'const attribution = "Based on LobsterAI (https://github.com/netease-youdao/LobsterAI)";',
      'const leak1 = "https://rlogs.youdao.com/rlog.php";',
      'const leak2 = "https://open.feishu.cn/open-apis/auth";',
      'const leak3 = "https://registry.npmmirror.com/";',
      'const leak4 = "https://ilinkai.weixin.qq.com";',
    ].join('\n');

    scanBuffer(sample, 'synthetic-bundle.js', findings);
    expect(findings.map(f => f.domain)).toEqual([
      'youdao.com',
      'feishu.cn',
      'npmmirror.com',
      'weixin.qq.com',
    ]);
  });

  test('results integrity gate fails when run count decreases or required metadata is missing', () => {
    const dir = makeTempDir();
    const shrinkFile = path.join(dir, 'runs.json');
    fs.writeFileSync(
      shrinkFile,
      JSON.stringify([
        {
          taskId: 'synthetic-task-1',
          split: 'dev',
          category: 'Excel',
          modelId: 'model-test',
          graderVersion: 'v2.2',
          date: '2026-12-16',
          gitCommitSha: 'abc123456',
        },
      ]),
      'utf8',
    );
    const shrinkResult = verifyResultsIntegrity(shrinkFile, ['HEAD']);
    expect(shrinkResult.ok).toBe(false);
    expect(shrinkResult.errors.some(e => /Append-only violation/i.test(e))).toBe(true);

    const missingMetaFile = path.join(dir, 'runs-missing.json');
    fs.writeFileSync(missingMetaFile, JSON.stringify([{ taskId: 'synthetic-task-2' }]), 'utf8');
    const missingResult = verifyResultsIntegrity(missingMetaFile, []);
    expect(missingResult.ok).toBe(false);
    expect(missingResult.errors.some(e => /missing required metadata field "gitCommitSha"/i.test(e))).toBe(true);
  });

  test('DSH consistency gate verifies pinned version and matching runtime descriptors', () => {
    const res = verifyConsistency();
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.dshVersion).toBe('0.2.2-rc.5');
    expect(res.pnpmVersion).toBe('11.28.5');
  });

  test('generated license bundle ships CycloneDX 1.5 SBOM, Draft THIRD_PARTY_LICENSES, and LGPL/MPL replaceability notices', () => {
    const manifestPath = path.resolve(process.cwd(), 'resources/licenses/manifest.json');
    const sbomPath = path.resolve(process.cwd(), 'resources/licenses/sbom.json');
    const noticePath = path.resolve(process.cwd(), 'resources/licenses/THIRD_PARTY_LICENSES.txt');
    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(sbomPath)).toBe(true);
    expect(fs.existsSync(noticePath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest.draftNotice).toMatch(/DRAFT/i);
    expect(manifest.counts.shipped).toBeGreaterThan(500);
    expect(manifest.replaceability.lgplSharpLibvips.unpackedSeparateFiles).toBe(true);
    expect(manifest.replaceability.mplLibreOfficeKitWrapper.nativeLibreOfficeBundled).toBe(false);

    const sbom = JSON.parse(fs.readFileSync(sbomPath, 'utf8'));
    expect(sbom.bomFormat).toBe('CycloneDX');
    expect(sbom.specVersion).toBe('1.5');
    expect(Array.isArray(sbom.components)).toBe(true);
  });
});
