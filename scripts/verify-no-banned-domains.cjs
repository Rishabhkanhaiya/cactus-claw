#!/usr/bin/env node
'use strict';

/**
 * CI check: scan built app artifacts (dist, dist-electron Vite bundles, SKILLs,
 * dsh-bundles/lobsterai-host, vendor/dsh-runtime/current, and packaged app.asar /
 * resources if present) for banned third-party domains.
 *
 * Uses security/outbound-allowlist.json as the single source of truth.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ALLOWLIST_PATH = path.join(ROOT, 'security', 'outbound-allowlist.json');
const policy = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));
const BANNED_DOMAINS = policy.bannedDomains || [];

const TEXT_EXTENSIONS = new Set([
  '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx',
  '.json', '.yml', '.yaml', '.html', '.css',
  '.nsh', '.sh', '.bat', '.cmd', '.md', '.txt',
]);

const SKIP_DIRS = new Set(['.git', 'test', 'tests', '__tests__']);
const EXCLUDED_DIST_ELECTRON_DIRS = new Set([
  'common',
  'main',
  'renderer',
  'scheduledTask',
  'shared',
  'src',
  'security',
]);
const EXCLUDED_DIST_ELECTRON_FILES = new Set(['brand.js']);
const NON_PACKAGED_DOC_FILES = new Set(['readme.md', 'readme.zh.md', 'changelog.md', 'history.md']);
// Upstream third-party static lookup tables (not outbound app endpoints):
// 1. Chrome Lighthouse third-party-web entity DB inside dsh-experimental-inspector
// 2. Static social-brand icon map inside dsh-web-frontend
const UPSTREAM_STATIC_TABLE_EXEMPTIONS = [
  /dsh-experimental-inspector[\\/]+lib[\\/]+devtools[\\/]+entrypoints[\\/]+lighthouse_worker[\\/]+lighthouse_worker\.js$/i,
  /dsh-web-frontend[\\/]+dist[\\/]+assets[\\/]+index-[^\\/]+\.js$/i,
];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const BANNED_PATTERNS = BANNED_DOMAINS.map((domain) => ({
  domain,
  regex: new RegExp(`(^|[^a-z0-9_-])${escapeRegExp(domain)}($|[^a-z0-9_-])`, 'i'),
}));

function isAllowedAttributionLine(line) {
  // Pure MIT open-source attribution URLs hosted on github.com are allowed when no banned host is referenced.
  const withoutGithubAttribution = line.replace(/https?:\/\/github\.com\/netease-youdao\/LobsterAI[^\s'"`<>)]*/gi, '');
  return !BANNED_PATTERNS.some(({ regex }) => regex.test(withoutGithubAttribution));
}

const FAST_PREFILTER = new RegExp(BANNED_DOMAINS.map(escapeRegExp).join('|'), 'i');

function scanBuffer(content, displayPath, findings) {
  if (!FAST_PREFILTER.test(content)) return;
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line || !FAST_PREFILTER.test(line)) continue;
    for (const { domain, regex } of BANNED_PATTERNS) {
      if (regex.test(line)) {
        if (isAllowedAttributionLine(line)) continue;
        const idx = line.search(regex);
        const start = Math.max(0, idx - 60);
        const snippet = line.slice(start, start + 180).trim();
        findings.push({ file: displayPath, line: i + 1, domain, snippet });
        break;
      }
    }
  }
}

function walkDir(dir, baseDisplay, findings, options = {}, visitedDirs = new Set()) {
  if (!fs.existsSync(dir)) return 0;
  let realDir;
  try {
    realDir = fs.realpathSync(dir);
  } catch {
    return 0;
  }
  if (visitedDirs.has(realDir)) return 0;
  visitedDirs.add(realDir);

  let scannedFiles = 0;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    const rel = path.join(baseDisplay, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (options.excludeTopLevelDirs && options.excludeTopLevelDirs.has(entry.name)) continue;
      if (options.skipNodeModules && entry.name === 'node_modules') continue;
      scannedFiles += walkDir(
        full,
        rel,
        findings,
        { ...options, excludeTopLevelDirs: undefined, excludeTopLevelFiles: undefined },
        visitedDirs,
      );
      continue;
    }
    if (!entry.isFile()) continue;
    if (options.excludeTopLevelFiles && options.excludeTopLevelFiles.has(entry.name)) continue;
    if (options.skipNonPackagedDocs && NON_PACKAGED_DOC_FILES.has(entry.name.toLowerCase())) continue;
    if (UPSTREAM_STATIC_TABLE_EXEMPTIONS.some((re) => re.test(rel))) continue;
    if (entry.name.endsWith('.map')) continue;
    if (/\.(test|spec)\.[cm]?[jt]sx?$/i.test(entry.name)) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    const stat = fs.statSync(full);
    if (stat.size > 15 * 1024 * 1024) continue;
    const text = fs.readFileSync(full, 'utf8');
    scanBuffer(text, rel, findings);
    scannedFiles += 1;
  }
  return scannedFiles;
}

function scanAsarIfPresent(asarPath, findings) {
  if (!fs.existsSync(asarPath)) return 0;
  let asar;
  try {
    asar = require('@electron/asar');
  } catch {
    return 0;
  }
  let count = 0;
  const files = asar.listPackage(asarPath);
  for (const rawEntry of files) {
    const rel = rawEntry.replace(/^[/\\]+/, '');
    if (rel.endsWith('.map')) continue;
    const ext = path.extname(rel).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    try {
      const stat = asar.statFile(asarPath, rel);
      if (!stat || stat.files || (stat.size && stat.size > 15 * 1024 * 1024)) continue;
      const buf = asar.extractFile(asarPath, rel);
      scanBuffer(buf.toString('utf8'), `${path.relative(ROOT, asarPath)}::${rel}`, findings);
      count += 1;
    } catch {
      // Skip unreadable entries
    }
  }
  return count;
}

function main() {
  const args = process.argv.slice(2);
  const scanTargets = args.length > 0
    ? args.map((p) => path.resolve(ROOT, p))
    : [
        path.join(ROOT, 'dist'),
        path.join(ROOT, 'dist-electron'),
        path.join(ROOT, 'SKILLs'),
        path.join(ROOT, 'dsh-bundles', 'lobsterai-host'),
        path.join(ROOT, 'vendor', 'dsh-runtime', 'current'),
        path.join(ROOT, 'scripts', 'nsis-uninstall-analytics.nsh'),
      ];

  const findings = [];
  let scannedFiles = 0;

  for (const target of scanTargets) {
    if (!fs.existsSync(target)) continue;
    const stat = fs.statSync(target);
    const rel = path.relative(ROOT, target);
    if (stat.isFile()) {
      if (target.endsWith('.asar')) {
        scannedFiles += scanAsarIfPresent(target, findings);
      } else {
        scanBuffer(fs.readFileSync(target, 'utf8'), rel, findings);
        scannedFiles += 1;
      }
      continue;
    }
    const isDistElectron = path.resolve(target) === path.join(ROOT, 'dist-electron');
    const isSkills = path.resolve(target) === path.join(ROOT, 'SKILLs');
    const isDshRuntime = path.resolve(target) === path.join(ROOT, 'vendor', 'dsh-runtime', 'current');
    scannedFiles += walkDir(target, rel, findings, {
      excludeTopLevelDirs: isDistElectron ? EXCLUDED_DIST_ELECTRON_DIRS : undefined,
      excludeTopLevelFiles: isDistElectron ? EXCLUDED_DIST_ELECTRON_FILES : undefined,
      skipNodeModules: isSkills,
      skipNonPackagedDocs: isDshRuntime,
    });
  }

  // Also scan any packaged app.asar under release/ if present
  const releaseDir = path.join(ROOT, 'release');
  if (args.length === 0 && fs.existsSync(releaseDir)) {
    const stack = [releaseDir];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name === 'app.asar') {
          scannedFiles += scanAsarIfPresent(full, findings);
        }
      }
    }
  }

  if (findings.length > 0) {
    console.error(`[BannedDomainScan] FAIL: found ${findings.length} banned domain reference(s) across ${scannedFiles} file(s):`);
    for (const f of findings.slice(0, 50)) {
      console.error(`  - ${f.file}:${f.line} [${f.domain}] ${f.snippet}`);
    }
    if (findings.length > 50) {
      console.error(`  ... and ${findings.length - 50} more`);
    }
    process.exit(1);
  }

  console.log(`[BannedDomainScan] PASS: 0 banned domains found across ${scannedFiles} scanned artifact file(s).`);
}

if (require.main === module) {
  main();
}

module.exports = { scanBuffer, BANNED_DOMAINS };
