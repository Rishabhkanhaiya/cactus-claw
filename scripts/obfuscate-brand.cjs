'use strict';

const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const BRAND_JS_REL_FILES = [
  'brand.js',
  'main/libs/cactusProxyConfig.js',
];

const BRAND_JS_REL_DIRS = [
  'main/auth',
  'main/security',
  'main/updates',
];

const OBFUSCATOR_OPTIONS = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.75,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.3,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,
  selfDefending: false,
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 1,
  target: 'node',
};

function listBrandTargetFiles(distElectronDir) {
  // Imports outside src can make TypeScript preserve the src directory in its output.
  const nestedOutput = path.join(distElectronDir, 'src');
  const compiledRoot = fs.existsSync(path.join(nestedOutput, 'brand.js')) ? nestedOutput : distElectronDir;
  const targets = [];

  for (const rel of BRAND_JS_REL_FILES) {
    const full = path.join(compiledRoot, rel);
    if (fs.existsSync(full)) {
      targets.push(full);
    }
  }

  for (const relDir of BRAND_JS_REL_DIRS) {
    const fullDir = path.join(compiledRoot, relDir);
    if (!fs.existsSync(fullDir)) continue;
    for (const entry of fs.readdirSync(fullDir)) {
      if (entry.endsWith('.js') && !entry.endsWith('.test.js')) {
        targets.push(path.join(fullDir, entry));
      }
    }
  }

  return targets;
}

function obfuscateCode(source) {
  return JavaScriptObfuscator.obfuscate(source, OBFUSCATOR_OPTIONS).getObfuscatedCode();
}

function obfuscateBrandOutputs(distElectronDir = path.join(__dirname, '..', 'dist-electron')) {
  const files = listBrandTargetFiles(distElectronDir);
  if (files.length === 0) {
    throw new Error(`[obfuscate-brand] No compiled CactusClaw modules found in ${distElectronDir}`);
  }

  for (const filePath of files) {
    const original = fs.readFileSync(filePath, 'utf8');
    const obfuscated = obfuscateCode(original);
    fs.writeFileSync(filePath, obfuscated, 'utf8');
  }

  console.log(`[obfuscate-brand] Obfuscated ${files.length} CactusClaw modules (upstream files untouched).`);
  return files;
}

if (require.main === module) {
  obfuscateBrandOutputs();
}

module.exports = {
  BRAND_JS_REL_FILES,
  BRAND_JS_REL_DIRS,
  OBFUSCATOR_OPTIONS,
  listBrandTargetFiles,
  obfuscateCode,
  obfuscateBrandOutputs,
};
