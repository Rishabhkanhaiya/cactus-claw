#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) return '';
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function arg(name) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : '';
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = arg('version') || pkg.version;
const platform = arg('platform') || 'win32';
const downloadUrl = arg('url');
const releaseNotes = arg('notes') || '';
const adminUrl = (arg('admin-url') || process.env.CACTUS_ADMIN_URL || 'https://cactus-claw-admin.vercel.app').replace(/\/+$/, '');
const adminCookie = arg('cookie') || process.env.CACTUS_ADMIN_COOKIE || '';

const buildHash = sha256File(path.join(root, 'release', 'win-unpacked', 'CactusClaw.exe'));
const asarHash = sha256File(path.join(root, 'release', 'win-unpacked', 'resources', 'app.asar'));
const setupExe = fs.existsSync(path.join(root, 'release'))
  ? fs.readdirSync(path.join(root, 'release')).find((f) => f.endsWith('.exe') && f.includes(version))
  : undefined;
const sha256 = setupExe ? sha256File(path.join(root, 'release', setupExe)) : '';

const payload = {
  version,
  platform,
  buildHash,
  asarHash,
  downloadUrl,
  sha256,
  releaseNotes,
  status: 'active',
};

if (!downloadUrl) {
  console.error('Usage: node scripts/publish-release.mjs --url https://.../CactusClaw-Setup-<version>.exe [--version 2026.12.22] [--notes "..."]');
  console.log('\nComputed manifest from release/:');
  console.log(JSON.stringify(payload, null, 2));
  process.exit(1);
}

if (!adminCookie) {
  console.log('No CACTUS_ADMIN_COOKIE provided; printing ready-to-publish manifest:');
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

const res = await fetch(`${adminUrl}/admin/releases`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Cookie: adminCookie,
  },
  body: JSON.stringify(payload),
});
const body = await res.text();
if (!res.ok) {
  console.error(`Failed (${res.status}): ${body}`);
  process.exit(1);
}
console.log(`Published release ${version} (${platform}) -> ${adminUrl}`);
console.log(body);
