import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(cmd) {
  console.log(`[build-vercel-admin] ${cmd}`);
  execSync(cmd, {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  });
}

run('npm --prefix server run build');
run('npm --prefix admin-web run build');

const outDir = path.join(rootDir, 'vercel-admin-public');
fs.rmSync(outDir, { recursive: true, force: true });

const adminOutDir = path.join(outDir, 'admin');
fs.mkdirSync(adminOutDir, { recursive: true });
fs.cpSync(path.join(rootDir, 'admin-web', 'dist'), adminOutDir, { recursive: true });

console.log(`[build-vercel-admin] Assembled ${outDir}`);
