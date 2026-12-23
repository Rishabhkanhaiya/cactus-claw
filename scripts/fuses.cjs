'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const asar = require('@electron/asar');
const { FuseState, FuseV1Options, FuseVersion, flipFuses, getCurrentFuseWire } = require('@electron/fuses');

const EXPECTED_FUSES = {
  // CactusClaw spawns DSH, Office/Browser/ComputerUse MCP servers, and skills
  // via process.execPath with ELECTRON_RUN_AS_NODE=1.
  [FuseV1Options.RunAsNode]: FuseState.ENABLE,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: FuseState.DISABLE,
  [FuseV1Options.EnableNodeCliInspectArguments]: FuseState.DISABLE,
  [FuseV1Options.OnlyLoadAppFromAsar]: FuseState.ENABLE,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: FuseState.ENABLE,
};

function computeAsarHeaderSha256(asarPath) {
  const { headerString } = asar.getRawHeader(asarPath);
  return crypto.createHash('sha256').update(headerString).digest('hex');
}

function embedWindowsAsarIntegrity(exePath, asarPath) {
  const ResEdit = require('resedit');
  const hash = computeAsarHeaderSha256(asarPath);
  const payload = JSON.stringify([
    {
      file: 'resources\\app.asar',
      alg: 'SHA256',
      value: hash,
    },
  ]);

  const exeData = fs.readFileSync(exePath);
  const exe = ResEdit.NtExecutable.from(exeData);
  const res = ResEdit.NtExecutableResource.from(exe);

  const payloadBuf = Buffer.from(payload, 'utf8');
  const payloadAb = payloadBuf.buffer.slice(
    payloadBuf.byteOffset,
    payloadBuf.byteOffset + payloadBuf.byteLength,
  );

  // Replace any existing INTEGRITY/ELECTRONASAR entry
  res.entries = res.entries.filter(
    (entry) => !(entry.type === 'INTEGRITY' && entry.id === 'ELECTRONASAR'),
  );
  res.entries.push({
    type: 'INTEGRITY',
    id: 'ELECTRONASAR',
    lang: 1033,
    bin: payloadAb,
  });

  res.outputResource(exe);
  const outBuf = Buffer.from(exe.generate());
  fs.writeFileSync(exePath, outBuf);
  return hash;
}

function resolveElectronBinaryPath(context) {
  const productFilename = context?.packager?.appInfo?.productFilename || 'CactusClaw';
  if (context?.electronPlatformName === 'darwin') {
    return path.join(context.appOutDir, `${productFilename}.app`);
  }
  if (context?.electronPlatformName === 'win32') {
    return path.join(context.appOutDir, `${productFilename}.exe`);
  }
  return path.join(context.appOutDir, productFilename);
}

function resolvePackagedAsarPath(context) {
  const productFilename = context?.packager?.appInfo?.productFilename || 'CactusClaw';
  if (context?.electronPlatformName === 'darwin') {
    return path.join(context.appOutDir, `${productFilename}.app`, 'Contents', 'Resources', 'app.asar');
  }
  return path.join(context.appOutDir, 'resources', 'app.asar');
}

async function applyCactusFuses(context) {
  const binaryPath = resolveElectronBinaryPath(context);
  const asarPath = resolvePackagedAsarPath(context);

  if (!fs.existsSync(binaryPath)) {
    throw new Error(`[fuses] Electron binary not found at ${binaryPath}`);
  }
  if (!fs.existsSync(asarPath)) {
    throw new Error(`[fuses] app.asar not found at ${asarPath}`);
  }

  let integrityHash = computeAsarHeaderSha256(asarPath);
  if (context?.electronPlatformName === 'win32') {
    integrityHash = embedWindowsAsarIntegrity(binaryPath, asarPath);
    console.log(`[fuses] Embedded Windows ASAR integrity resource (sha256=${integrityHash})`);
  }

  await flipFuses(binaryPath, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
  });

  const verified = await verifyCactusFuses(binaryPath);
  if (!verified.ok) {
    throw new Error(`[fuses] Post-flip verification failed: ${verified.mismatches.join('; ')}`);
  }
  console.log(`[fuses] Applied and verified Electron fuses on ${binaryPath}`);
  return { binaryPath, integrityHash };
}

async function verifyCactusFuses(binaryPath) {
  const wire = await getCurrentFuseWire(binaryPath);
  const mismatches = [];
  for (const [optionKey, expectedState] of Object.entries(EXPECTED_FUSES)) {
    const actual = wire[Number(optionKey)];
    if (actual !== expectedState) {
      mismatches.push(`fuse[${optionKey}] expected=${expectedState} actual=${actual}`);
    }
  }
  return {
    ok: mismatches.length === 0,
    mismatches,
    wire,
  };
}

module.exports = {
  EXPECTED_FUSES,
  applyCactusFuses,
  computeAsarHeaderSha256,
  embedWindowsAsarIntegrity,
  resolveElectronBinaryPath,
  resolvePackagedAsarPath,
  verifyCactusFuses,
};
