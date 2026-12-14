'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function collectJsFiles(dir, baseDir = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(fullPath, baseDir, out);
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.cjs'))) {
      out.push({
        relPath: path.relative(baseDir, fullPath).replace(/\\/g, '/'),
        fullPath,
      });
    }
  }
  return out;
}

function generateBuildFingerprint(
  projectRoot = path.join(__dirname, '..'),
  distElectronDir = path.join(projectRoot, 'dist-electron'),
) {
  const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  const version = String(pkg.version || '0.0.0');

  const hash = crypto.createHash('sha256');
  hash.update(`version:${version}\n`);

  const files = collectJsFiles(distElectronDir);
  for (const file of files) {
    hash.update(`file:${file.relPath}\n`);
    hash.update(fs.readFileSync(file.fullPath));
    hash.update('\n');
  }

  const fingerprint = {
    version,
    buildHash: hash.digest('hex'),
    generatedAt: new Date().toISOString(),
  };

  fs.mkdirSync(distElectronDir, { recursive: true });
  const outPath = path.join(distElectronDir, 'build-fingerprint.json');
  fs.writeFileSync(outPath, JSON.stringify(fingerprint, null, 2) + '\n', 'utf8');
  return fingerprint;
}

if (require.main === module) {
  const fp = generateBuildFingerprint();
  console.log(`[build-fingerprint] version=${fp.version} buildHash=${fp.buildHash}`);
}

module.exports = {
  generateBuildFingerprint,
};
