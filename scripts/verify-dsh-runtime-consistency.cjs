#!/usr/bin/env node
'use strict';

/**
 * Verifies deterministic DSH runtime pinning and catches version/filename/patchHash drift in CI.
 * Fails non-zero on any drift. Pass `--release-notes` to print a markdown block for release notes.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PKG_PATH = path.join(ROOT, 'package.json');
const LOCK_PATH = path.join(ROOT, 'scripts', 'dsh-runtime-lock.json');
const PATCHES_DIR = path.join(ROOT, 'scripts', 'patches', 'dsh');
const BUILD_INFO_PATH = path.join(ROOT, 'vendor', 'dsh-runtime', 'current', 'runtime-build-info.json');

function isExactVersion(ver) {
  return typeof ver === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(ver.trim());
}

function computePatchesDirHash(dir) {
  if (!fs.existsSync(dir)) return null;
  const hash = crypto.createHash('sha256');
  const walk = (d) => {
    const entries = fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(dir, full).replace(/\\/g, '/');
        hash.update(`${rel}\n`);
        hash.update(fs.readFileSync(full));
        hash.update('\n');
      }
    }
  };
  walk(dir);
  return hash.digest('hex');
}

function verifyConsistency() {
  const errors = [];
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
  const dsh = pkg.dsh || {};

  if (!isExactVersion(dsh.version)) {
    errors.push(`package.json dsh.version must be an exact pinned semver, got: ${JSON.stringify(dsh.version)}`);
  }
  if (!isExactVersion(dsh.pnpm)) {
    errors.push(`package.json dsh.pnpm must be an exact pinned semver, got: ${JSON.stringify(dsh.pnpm)}`);
  }
  if (typeof dsh.npm !== 'string' || !dsh.npm.trim()) {
    errors.push('package.json dsh.npm is missing');
  }

  const runtimes = dsh.runtimes || {};
  for (const [target, descriptor] of Object.entries(runtimes)) {
    const expectedFilename = `dsh-runtime-${dsh.version}-${target}.tar.gz`;
    if (descriptor && descriptor.filename && descriptor.filename !== expectedFilename) {
      errors.push(
        `package.json dsh.runtimes.${target}.filename drift: expected "${expectedFilename}", got "${descriptor.filename}"`,
      );
    }
  }

  if (!fs.existsSync(LOCK_PATH)) {
    errors.push(`Missing pinned DSH runtime lockfile: ${path.relative(ROOT, LOCK_PATH)}`);
  } else {
    const lock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
    if (lock.dshVersion !== dsh.version) {
      errors.push(`scripts/dsh-runtime-lock.json dshVersion (${lock.dshVersion}) != package.json (${dsh.version})`);
    }
    if (lock.pnpmVersion !== dsh.pnpm) {
      errors.push(`scripts/dsh-runtime-lock.json pnpmVersion (${lock.pnpmVersion}) != package.json (${dsh.pnpm})`);
    }
    if (lock.npmPackage !== dsh.npm) {
      errors.push(`scripts/dsh-runtime-lock.json npmPackage (${lock.npmPackage}) != package.json (${dsh.npm})`);
    }
    const actualPatchTreeHash = computePatchesDirHash(PATCHES_DIR);
    if (lock.patchesTreeSha256 && actualPatchTreeHash && lock.patchesTreeSha256 !== actualPatchTreeHash) {
      errors.push(
        `scripts/dsh-runtime-lock.json patchesTreeSha256 (${lock.patchesTreeSha256}) != current scripts/patches/dsh (${actualPatchTreeHash})`,
      );
    }
  }

  let buildInfo = null;
  if (fs.existsSync(BUILD_INFO_PATH)) {
    buildInfo = JSON.parse(fs.readFileSync(BUILD_INFO_PATH, 'utf8'));
    if (buildInfo.dshVersion && buildInfo.dshVersion !== dsh.version) {
      errors.push(
        `vendor/dsh-runtime/current/.build-info.json dshVersion (${buildInfo.dshVersion}) != package.json (${dsh.version})`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    dshVersion: dsh.version,
    pnpmVersion: dsh.pnpm,
    npmPackage: dsh.npm,
    patchesTreeSha256: computePatchesDirHash(PATCHES_DIR),
    buildInfo,
  };
}

if (require.main === module) {
  const result = verifyConsistency();
  if (!result.ok) {
    console.error('[DSH-Consistency] FAIL:');
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  if (process.argv.includes('--release-notes')) {
    const bi = result.buildInfo || {};
    const lines = [
      '### Embedded DSH Runtime Provenance',
      `- **Package**: \`${result.npmPackage}@${result.dshVersion}\` (exact pin)`,
      `- **Bundled pnpm**: \`${result.pnpmVersion}\``,
      `- **Target**: \`${bi.target || 'built-per-runner'}\``,
      `- **Patch Hash**: \`${bi.patchHash || result.patchesTreeSha256 || 'n/a'}\``,
      `- **Patches Tree SHA-256**: \`${result.patchesTreeSha256 || 'n/a'}\``,
      `- **Built At**: \`${bi.builtAt || 'n/a'}\``,
    ];
    console.log(lines.join('\n'));
  } else {
    console.log(
      `[DSH-Consistency] PASS: ${result.npmPackage}@${result.dshVersion} (pnpm ${result.pnpmVersion}, patchesTreeSha256=${(result.patchesTreeSha256 || '').slice(0, 12)}...)`,
    );
  }
}

module.exports = { verifyConsistency, computePatchesDirHash };
