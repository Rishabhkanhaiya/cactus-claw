#!/usr/bin/env node
'use strict';

/**
 * Generates:
 *   1. resources/licenses/sbom.json              (CycloneDX 1.5 JSON SBOM: desktop app + DSH runtime + skills + server + web)
 *   2. resources/licenses/THIRD_PARTY_LICENSES.txt (Shipped plain-text notices + LGPL/MPL replaceability draft notices)
 *   3. resources/licenses/manifest.json          (Compact metadata for the in-app About -> Open Source Licenses viewer)
 *   4. THIRD_PARTY_LICENSES.md                   (Root Markdown inventory, Draft for legal review)
 *   5. NOTICE.md                                 (Root NOTICE file, Draft for legal review)
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'resources', 'licenses');

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function normalizeLicenseField(pkg) {
  if (!pkg) return 'UNKNOWN';
  if (typeof pkg.license === 'string' && pkg.license.trim()) return pkg.license.trim();
  if (pkg.license && typeof pkg.license === 'object' && typeof pkg.license.type === 'string') {
    return pkg.license.type.trim();
  }
  if (Array.isArray(pkg.licenses) && pkg.licenses.length > 0) {
    return pkg.licenses.map((l) => (typeof l === 'string' ? l : l?.type || 'UNKNOWN')).join(' OR ');
  }
  return 'UNKNOWN';
}

function collectLockfilePackages(lockPath, sourceScope) {
  const lock = readJsonSafe(lockPath);
  if (!lock || !lock.packages || typeof lock.packages !== 'object') return [];
  const items = [];
  for (const [pkgPath, meta] of Object.entries(lock.packages)) {
    if (!pkgPath) continue; // root entry
    const cleanName = meta.name || pkgPath.replace(/^.*node_modules\//, '');
    if (!cleanName) continue;
    items.push({
      name: cleanName,
      version: meta.version || '0.0.0',
      license: normalizeLicenseField(meta),
      scope: meta.dev ? `${sourceScope}:dev` : `${sourceScope}:prod`,
      source: sourceScope,
      purl: `pkg:npm/${cleanName.replace('@', '%40')}@${meta.version || '0.0.0'}`,
      resolved: meta.resolved || undefined,
      integrity: meta.integrity || undefined,
    });
  }
  return items;
}

function collectNodeModulesDir(nodeModulesDir, sourceScope) {
  const items = [];
  if (!fs.existsSync(nodeModulesDir)) return items;

  const visit = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === '.bin' || entry.name === '.cache') continue;
      const full = path.join(dir, entry.name);
      if (entry.name.startsWith('@')) {
        visit(full);
        continue;
      }
      const pkg = readJsonSafe(path.join(full, 'package.json'));
      if (pkg && pkg.name) {
        let licenseFile = null;
        for (const candidate of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'NOTICE']) {
          if (fs.existsSync(path.join(full, candidate))) {
            licenseFile = candidate;
            break;
          }
        }
        items.push({
          name: pkg.name,
          version: pkg.version || '0.0.0',
          license: normalizeLicenseField(pkg),
          scope: `${sourceScope}:runtime`,
          source: sourceScope,
          purl: `pkg:npm/${pkg.name.replace('@', '%40')}@${pkg.version || '0.0.0'}`,
          licenseFile,
        });
      }
      const nested = path.join(full, 'node_modules');
      if (fs.existsSync(nested)) visit(nested);
    }
  };

  visit(nodeModulesDir);
  return items;
}

function inspectSpecialRuntimePackages() {
  const dshRoot = path.join(ROOT, 'vendor', 'dsh-runtime', 'current', 'node_modules');
  const sharpWinDir = path.join(dshRoot, '@img', 'sharp-win32-x64');
  const sharpLibvipsDir = path.join(dshRoot, '@img', 'sharp-libvips-win32-x64');
  const sharpFiles = [];
  for (const dir of [sharpWinDir, sharpLibvipsDir]) {
    if (!fs.existsSync(dir)) continue;
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) walk(f);
        else if (/\.(dll|node|dylib|so|LICENSE|NOTICE)/i.test(e.name) || /^LICENSE/i.test(e.name)) {
          sharpFiles.push({
            path: path.relative(ROOT, f).replace(/\\/g, '/'),
            bytes: fs.statSync(f).size,
          });
        }
      }
    };
    walk(dir);
  }

  const loDir = path.join(dshRoot, '@deepseek-ai', 'libreoffice-kit');
  const loFiles = [];
  if (fs.existsSync(loDir)) {
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) {
          if (e.name !== 'node_modules') walk(f);
        } else {
          loFiles.push({
            path: path.relative(ROOT, f).replace(/\\/g, '/'),
            bytes: fs.statSync(f).size,
          });
        }
      }
    };
    walk(loDir);
  }

  return { sharpFiles, loFiles };
}

function summarizeByLicense(components) {
  const counts = new Map();
  for (const c of components) {
    counts.set(c.license, (counts.get(c.license) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function buildReplaceabilitySection(special) {
  const sharpLines = special.sharpFiles.length > 0
    ? special.sharpFiles.map((f) => `  - ${f.path} (${f.bytes} bytes)`).join('\n')
    : '  - (Resolved per target platform under resources/app.asar.unpacked/dsh-runtime/node_modules/@img/)';
  const loLines = special.loFiles.length > 0
    ? special.loFiles.slice(0, 15).map((f) => `  - ${f.path} (${f.bytes} bytes)`).join('\n')
    : '  - (Resolved under dsh-runtime/node_modules/@deepseek-ai/libreoffice-kit/)';

  return `===============================================================================
DRAFT NOTICE — FOR LEGAL REVIEW ONLY (DO NOT TREAT AS FINAL LEGAL ADVICE)
===============================================================================

1. LGPL-3.0-or-later Replaceability Notice: sharp / libvips
-------------------------------------------------------------------------------
CactusClaw bundles the @img/sharp native binding and libvips shared libraries
inside the embedded DeepSeek Harness (DSH) runtime for image processing.
libvips is licensed under the GNU Lesser General Public License v3.0 or later
(LGPL-3.0-or-later).

- Separate, replaceable shared libraries on disk:
  In packaged builds, electron-builder unpacks \`dsh-runtime/node_modules/@img/**\`
  to \`resources/app.asar.unpacked/dsh-runtime/node_modules/@img/\` as separate
  shared library files (not statically linked into the Electron binary).
- Observed files in the current workspace runtime:
${sharpLines}
- Replacement instructions (Draft):
  Users may replace the unpacked libvips dynamic library (\`libvips-42.dll\` /
  \`libvips-cpp-*.dll\` on Windows, \`.dylib\` on macOS, \`.so\` on Linux) with a
  binary-compatible build of libvips inside \`resources/app.asar.unpacked/dsh-runtime/node_modules/@img/\`.
  Note for counsel: Electron ASAR integrity validation (\`EnableEmbeddedAsarIntegrityValidation\`)
  covers the \`app.asar\` archive header, while unpacked files in \`app.asar.unpacked/\`
  remain standalone files on disk (Windows Authenticode / macOS code-signing seal
  verification should be reviewed by counsel with respect to LGPLv3 Section 4(d)).
- Upstream source code:
  - libvips: https://github.com/libvips/libvips
  - sharp:   https://github.com/lovell/sharp

2. MPL-2.0 Notice: @deepseek-ai/libreoffice-kit Wrapper
-------------------------------------------------------------------------------
The embedded DSH runtime includes the \`@deepseek-ai/libreoffice-kit\` JavaScript
wrapper package (MPL-2.0, with \`frame-forwarding\` under MIT). Native LibreOffice
binaries are pruned during \`scripts/build-dsh-runtime.cjs\` and are NOT bundled
in CactusClaw installers.

- Files remain separate JS/notice files under \`dsh-runtime/node_modules/@deepseek-ai/libreoffice-kit/\`:
${loLines}
- MPL-2.0 source availability:
  Any modifications to MPL-2.0-covered files in \`@deepseek-ai/libreoffice-kit\`
  (currently zero modifications — upstream unmodified npm package) must be made
  available under MPL-2.0. Upstream repository:
  https://github.com/deepseek-ai/deepseek-harness
- Original \`LICENSE\` and \`NOTICE\` files are preserved in packaged builds.
`;
}

function generateLicenseBundle() {
  const rootPkg = readJsonSafe(path.join(ROOT, 'package.json')) || { name: 'cactus-claw', version: '0.0.0' };
  const appComponents = collectLockfilePackages(path.join(ROOT, 'package-lock.json'), 'desktop-app');
  const dshComponents = collectNodeModulesDir(
    path.join(ROOT, 'vendor', 'dsh-runtime', 'current', 'node_modules'),
    'dsh-runtime',
  );
  const emailSkillComponents = collectNodeModulesDir(
    path.join(ROOT, 'SKILLs', 'imap-smtp-email', 'node_modules'),
    'skill-imap-smtp',
  );
  const serverComponents = collectLockfilePackages(path.join(ROOT, 'server', 'package-lock.json'), 'server');
  const webComponents = collectLockfilePackages(path.join(ROOT, 'web', 'package-lock.json'), 'web');

  const allComponents = [
    ...appComponents,
    ...dshComponents,
    ...emailSkillComponents,
    ...serverComponents,
    ...webComponents,
  ].sort((a, b) => a.source.localeCompare(b.source) || a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

  const shippedComponents = [
    ...appComponents.filter((c) => c.scope.endsWith(':prod')),
    ...dshComponents,
    ...emailSkillComponents,
  ];

  const special = inspectSpecialRuntimePackages();
  const licenseSummaryAll = summarizeByLicense(allComponents);
  const licenseSummaryShipped = summarizeByLicense(shippedComponents);
  const dshBuildInfo = readJsonSafe(path.join(ROOT, 'vendor', 'dsh-runtime', 'current', 'runtime-build-info.json'));

  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      draftNotice: 'DRAFT — FOR LEGAL REVIEW',
      component: {
        type: 'application',
        name: rootPkg.name || 'cactus-claw',
        version: rootPkg.version || '0.0.0',
        licenses: [{ license: { id: rootPkg.license || 'MIT' } }],
      },
      properties: [
        { name: 'cactus:dshVersion', value: String(rootPkg.dsh?.version || 'unknown') },
        { name: 'cactus:dshRuntimeTarget', value: String(dshBuildInfo?.target || 'unbuilt') },
        { name: 'cactus:totalComponents', value: String(allComponents.length) },
        { name: 'cactus:shippedComponents', value: String(shippedComponents.length) },
      ],
    },
    components: allComponents.map((c) => ({
      type: 'library',
      name: c.name,
      version: c.version,
      purl: c.purl,
      scope: c.scope.endsWith(':dev') ? 'optional' : 'required',
      licenses: [{ expression: c.license }],
      properties: [
        { name: 'cactus:source', value: c.source },
        { name: 'cactus:scope', value: c.scope },
      ],
    })),
  };

  const replaceabilityText = buildReplaceabilitySection(special);

  const shippedNoticeText = [
    'CACTUSCLAW — THIRD-PARTY OPEN SOURCE LICENSES & NOTICES',
    'STATUS: DRAFT — FOR LEGAL REVIEW',
    `App Version: ${rootPkg.version}`,
    `Embedded DSH Runtime Version: ${rootPkg.dsh?.version || 'unknown'}`,
    `Total Shipped Runtime/App Components: ${shippedComponents.length} (Full Repo incl. dev/server/web: ${allComponents.length})`,
    '',
    '===============================================================================',
    'UPSTREAM ATTRIBUTION',
    '===============================================================================',
    '1. LobsterAI (MIT License)',
    '   Copyright (c) NetEase Youdao, Inc. and LobsterAI contributors',
    '   https://github.com/netease-youdao/LobsterAI',
    '',
    '2. DeepSeek Harness (@deepseek-ai/dsh, MIT License)',
    '   Copyright (c) DeepSeek AI',
    '   https://github.com/deepseek-ai/deepseek-harness',
    '',
    replaceabilityText,
    '===============================================================================',
    'LICENSE SUMMARY (SHIPPED DESKTOP APP + DSH RUNTIME + BUNDLED SKILLS)',
    '===============================================================================',
    ...licenseSummaryShipped.map(([lic, cnt]) => `  ${lic}: ${cnt}`),
    '',
    '===============================================================================',
    'SHIPPED COMPONENT INVENTORY',
    '===============================================================================',
    ...shippedComponents.map((c) => `${c.name}@${c.version} | ${c.license} | ${c.scope}`),
    '',
  ].join('\n');

  const mdLines = [
    '# Third-Party Licenses (Draft — For Legal Review)',
    '',
    '> **Draft Notice**: Generated automatically from `package-lock.json`, `vendor/dsh-runtime/current/node_modules`, `SKILLs/imap-smtp-email`, `server/package-lock.json`, and `web/package-lock.json`. Intended for counsel review prior to commercial distribution.',
    '',
    `- **App version**: \`${rootPkg.version}\``,
    `- **DSH runtime version**: \`${rootPkg.dsh?.version || 'unknown'}\``,
    `- **Shipped desktop components (app prod + DSH runtime + bundled skills)**: **${shippedComponents.length}**`,
    `- **Total repository components (including dev, server, web)**: **${allComponents.length}**`,
    `- **Machine-readable SBOM**: \`resources/licenses/sbom.json\` (CycloneDX 1.5)`,
    '',
    '## LGPL & MPL Replaceability Notices (Draft)',
    '',
    '```text',
    replaceabilityText.trim(),
    '```',
    '',
    '## License Summary (Shipped Desktop App + DSH Runtime)',
    '',
    '| License | Shipped Count |',
    '|---|---:|',
    ...licenseSummaryShipped.map(([lic, cnt]) => `| ${lic} | ${cnt} |`),
    '',
    '## License Summary (Whole Repository: App + Runtime + Server + Web + Dev)',
    '',
    '| License | Total Count |',
    '|---|---:|',
    ...licenseSummaryAll.map(([lic, cnt]) => `| ${lic} | ${cnt} |`),
    '',
    '## All Resolved Components',
    '',
    '| Package | Version | License | Scope |',
    '|---|---|---|---|',
    ...allComponents.map((c) => `| ${c.name} | ${c.version} | ${c.license.replace(/\|/g, '/')} | ${c.scope} |`),
    '',
  ];

  const noticeMd = [
    '# NOTICE (Draft — For Legal Review)',
    '',
    'CactusClaw is a commercial desktop AI assistant derived from open-source software.',
    '',
    '## Upstream Foundations',
    '- **LobsterAI** — MIT License, Copyright (c) NetEase Youdao, Inc. and contributors (`https://github.com/netease-youdao/LobsterAI`).',
    '- **DeepSeek Harness (`@deepseek-ai/dsh`)** — MIT License, Copyright (c) DeepSeek AI (`https://github.com/deepseek-ai/deepseek-harness`).',
    '',
    '## LGPL-3.0-or-later & MPL-2.0 Component Notices (Draft)',
    '- **`@img/sharp` / `libvips` (LGPL-3.0-or-later)**: Bundled as separate unpacked dynamic libraries under `resources/app.asar.unpacked/dsh-runtime/node_modules/@img/` so users may replace the shared libraries independently. See `THIRD_PARTY_LICENSES.md` and `resources/licenses/THIRD_PARTY_LICENSES.txt` for exact files and upstream source URLs.',
    '- **`@deepseek-ai/libreoffice-kit` (MPL-2.0 wrapper; `frame-forwarding` under MIT)**: Native LibreOffice binaries are pruned and not distributed. Wrapper source files and original `NOTICE`/`LICENSE` files are preserved unmodified in `dsh-runtime/node_modules/@deepseek-ai/libreoffice-kit/`.',
    '',
    '## Full Inventory & SBOM',
    '- Full third-party license text and component table: `THIRD_PARTY_LICENSES.md` and packaged `resources/licenses/THIRD_PARTY_LICENSES.txt`.',
    '- CycloneDX 1.5 SBOM: `resources/licenses/sbom.json`.',
    '',
  ].join('\n');

  const manifest = {
    draftNotice: 'DRAFT — FOR LEGAL REVIEW',
    generatedAt: sbom.metadata.timestamp,
    appVersion: rootPkg.version,
    dshVersion: rootPkg.dsh?.version || 'unknown',
    counts: {
      shipped: shippedComponents.length,
      total: allComponents.length,
      desktopAppProd: appComponents.filter((c) => c.scope.endsWith(':prod')).length,
      dshRuntime: dshComponents.length,
      bundledSkills: emailSkillComponents.length,
      server: serverComponents.length,
      web: webComponents.length,
    },
    licenseSummaryShipped: Object.fromEntries(licenseSummaryShipped),
    replaceability: {
      lgplSharpLibvips: {
        license: 'LGPL-3.0-or-later',
        unpackedSeparateFiles: true,
        unpackedLocation: 'resources/app.asar.unpacked/dsh-runtime/node_modules/@img/',
        observedFiles: special.sharpFiles,
      },
      mplLibreOfficeKitWrapper: {
        license: 'MPL-2.0 (wrapper) + MIT (frame-forwarding)',
        nativeLibreOfficeBundled: false,
        separateFiles: true,
        location: 'dsh-runtime/node_modules/@deepseek-ai/libreoffice-kit/',
        observedFileCount: special.loFiles.length,
      },
    },
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'sbom.json'), `${JSON.stringify(sbom, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'THIRD_PARTY_LICENSES.txt'), shippedNoticeText, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'THIRD_PARTY_LICENSES.md'), mdLines.join('\n'), 'utf8');
  fs.writeFileSync(path.join(ROOT, 'NOTICE.md'), noticeMd, 'utf8');

  return manifest;
}

if (require.main === module) {
  const manifest = generateLicenseBundle();
  console.log(
    `[LicenseBundle] Generated SBOM & THIRD_PARTY_LICENSES (shipped=${manifest.counts.shipped}, dshRuntime=${manifest.counts.dshRuntime}, total=${manifest.counts.total})`,
  );
}

module.exports = { generateLicenseBundle };
