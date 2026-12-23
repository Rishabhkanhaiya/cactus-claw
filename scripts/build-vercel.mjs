import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(cmd, extraEnv = {}) {
  console.log(`[build-vercel] ${cmd}`);
  execSync(cmd, {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
}

const brandDomain = (process.env.NEXT_PUBLIC_BRAND_DOMAIN || 'vibeguard.treliotech.com').trim();
const publicOrigin = `https://${brandDomain}`;

run('npm --prefix server run build');
run('npm --prefix web run build');
run('npm --prefix marketing-site run build', {
  NEXT_PUBLIC_BRAND_DOMAIN: brandDomain,
  NEXT_PUBLIC_PORTAL_URL: process.env.NEXT_PUBLIC_PORTAL_URL || `${publicOrigin}/portal`,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || publicOrigin,
  NEXT_PUBLIC_STATUS_URL: process.env.NEXT_PUBLIC_STATUS_URL || `${publicOrigin}/readyz`,
});

const outDir = path.join(rootDir, 'vercel-public');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// 1. Copy Next.js static marketing site export
fs.cpSync(path.join(rootDir, 'marketing-site', 'out'), outDir, { recursive: true });

// 2. Copy Vite portal static assets + SPA entry cleanly as portal.html (served at /portal via cleanUrls)
const webDist = path.join(rootDir, 'web', 'dist');
const webAssets = path.join(webDist, 'assets');
if (fs.existsSync(webAssets)) {
  fs.cpSync(webAssets, path.join(outDir, 'assets'), { recursive: true });
}
fs.copyFileSync(path.join(webDist, 'index.html'), path.join(outDir, 'portal.html'));

console.log(`[build-vercel] Assembled ${outDir}`);
