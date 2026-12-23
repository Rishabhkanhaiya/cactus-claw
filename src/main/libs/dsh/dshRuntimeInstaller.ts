import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { removeTreeNoFollowSync } from '../removeTreeNoFollow';

export interface DshRuntimeDescriptor {
  version: string;
  target: string;
  url: string;
  sha256: string;
  size: number;
}

export interface EnsureDshRuntimeOptions {
  userDataDir: string;
  appRootDir: string;
  existingRuntimeDir?: string;
  targetId?: string;
  onProgress?: (message: string) => void;
}

const REQUIRED_RUNTIME_MARKERS = [
  'lib/bin.js',
  'node_modules/@deepseek-ai/dsh-app-boot/package.json',
  'package-manager/pnpm/package.json',
];

const READY_MARKER_FILENAME = '.dsh-runtime-ready.json';

export function resolveDshTargetId(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): string | null {
  if (platform === 'win32' && arch === 'x64') return 'win-x64';
  if (platform === 'darwin' && arch === 'arm64') return 'mac-arm64';
  if (platform === 'darwin' && arch === 'x64') return 'mac-x64';
  return null;
}

export function resolveUserDshRuntimeDir(userDataDir: string, dshVersion: string): string {
  return path.join(userDataDir, 'runtimes', 'dsh-runtime', dshVersion);
}

export function readDshRuntimeDescriptor(
  packageJsonPath: string,
  targetId: string | null = resolveDshTargetId(),
): DshRuntimeDescriptor | null {
  if (!targetId || !fs.existsSync(packageJsonPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as {
      dsh?: {
        version?: unknown;
        runtimes?: Record<string, { url?: unknown; sha256?: unknown; size?: unknown }>;
      };
    };
    const version = typeof raw.dsh?.version === 'string' ? raw.dsh.version.trim() : '';
    const entry = raw.dsh?.runtimes?.[targetId];
    if (!version || !entry || typeof entry !== 'object') return null;
    const url = typeof entry.url === 'string' ? entry.url.trim() : '';
    const sha256 = typeof entry.sha256 === 'string' ? entry.sha256.trim().toLowerCase() : '';
    const size = typeof entry.size === 'number' && Number.isFinite(entry.size) ? entry.size : 0;
    return { version, target: targetId, url, sha256, size };
  } catch {
    return null;
  }
}

export function isDshRuntimeInstalled(runtimeDir: string, expectedSha256?: string): boolean {
  for (const rel of REQUIRED_RUNTIME_MARKERS) {
    if (!fs.existsSync(path.join(runtimeDir, ...rel.split('/')))) {
      return false;
    }
  }
  if (expectedSha256) {
    const markerPath = path.join(runtimeDir, READY_MARKER_FILENAME);
    if (!fs.existsSync(markerPath)) return false;
    try {
      const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8')) as { sha256?: unknown };
      if (typeof marker.sha256 !== 'string' || marker.sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function resolveTarExecutable(): string {
  if (process.platform === 'win32') {
    const sysRoot = process.env.SystemRoot || 'C:\\Windows';
    const winTar = path.join(sysRoot, 'System32', 'tar.exe');
    if (fs.existsSync(winTar)) return winTar;
  }
  return 'tar';
}

async function extractTarGz(archivePath: string, destDir: string): Promise<void> {
  const tarCmd = resolveTarExecutable();
  await new Promise<void>((resolve, reject) => {
    const child = spawn(tarCmd, ['-xzf', archivePath, '-C', destDir], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-2000);
    });
    child.once('error', (err) => reject(err));
    child.once('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`tar exited with code ${String(code)}: ${stderr}`));
    });
  });
}

let inFlightInstallPromise: Promise<string> | null = null;

/**
 * Ensures the DSH runtime directory exists on disk. If it is not bundled in
 * `existingRuntimeDir`, downloads and extracts the verified `.tar.gz` archive
 * into `<userDataDir>/dsh-runtime/<version>` once and caches it across updates.
 */
export async function ensureDshRuntimeInstalled(options: EnsureDshRuntimeOptions): Promise<string> {
  if (options.existingRuntimeDir && isDshRuntimeInstalled(options.existingRuntimeDir)) {
    return options.existingRuntimeDir;
  }

  const descriptor = readDshRuntimeDescriptor(
    path.join(options.appRootDir, 'package.json'),
    options.targetId ?? resolveDshTargetId(),
  );
  if (!descriptor) {
    throw new Error('DSH runtime is not bundled and no runtime descriptor was found in package.json.');
  }

  const targetDir = resolveUserDshRuntimeDir(options.userDataDir, descriptor.version);
  if (isDshRuntimeInstalled(targetDir, descriptor.sha256 || undefined)) {
    return targetDir;
  }

  if (!descriptor.url) {
    throw new Error(`DSH runtime is not bundled and dsh.runtimes.${descriptor.target}.url is empty.`);
  }

  if (inFlightInstallPromise) {
    return inFlightInstallPromise;
  }

  inFlightInstallPromise = (async () => {
    const baseDir = path.dirname(targetDir);
    fs.mkdirSync(baseDir, { recursive: true, mode: 0o700 });
    const tempArchive = path.join(baseDir, `.download-${descriptor.target}-${Date.now()}.tar.gz.tmp`);
    const stagingDir = path.join(baseDir, `.staging-${descriptor.version}-${Date.now()}`);

    try {
      options.onProgress?.(`Downloading AI engine runtime (${descriptor.version})...`);
      const response = await fetch(descriptor.url);
      if (!response.ok || !response.body) {
        throw new Error(`Failed to download AI engine runtime: HTTP ${response.status} ${response.statusText}`);
      }

      const hash = createHash('sha256');
      const webStream = response.body as unknown as Parameters<typeof Readable.fromWeb>[0];
      const nodeStream = Readable.fromWeb(webStream);
      nodeStream.on('data', (chunk: Buffer) => hash.update(chunk));
      await pipeline(nodeStream, fs.createWriteStream(tempArchive));

      const actualSha256 = hash.digest('hex').toLowerCase();
      if (descriptor.sha256 && actualSha256 !== descriptor.sha256.toLowerCase()) {
        throw new Error(
          `AI engine runtime checksum mismatch: expected ${descriptor.sha256}, got ${actualSha256}`,
        );
      }

      options.onProgress?.('Extracting AI engine runtime...');
      fs.mkdirSync(stagingDir, { recursive: true, mode: 0o700 });
      await extractTarGz(tempArchive, stagingDir);

      if (!isDshRuntimeInstalled(stagingDir)) {
        throw new Error('Extracted AI engine runtime is missing required files.');
      }

      fs.writeFileSync(
        path.join(stagingDir, READY_MARKER_FILENAME),
        `${JSON.stringify({ version: descriptor.version, sha256: actualSha256, installedAt: new Date().toISOString() }, null, 2)}\n`,
        { mode: 0o600 },
      );

      if (fs.existsSync(targetDir)) {
        removeTreeNoFollowSync(targetDir);
      }
      fs.renameSync(stagingDir, targetDir);
      return targetDir;
    } finally {
      try {
        if (fs.existsSync(tempArchive)) fs.rmSync(tempArchive, { force: true });
      } catch {
        // ignore
      }
      try {
        if (fs.existsSync(stagingDir)) removeTreeNoFollowSync(stagingDir);
      } catch {
        // ignore
      }
    }
  })().finally(() => {
    inFlightInstallPromise = null;
  });

  return inFlightInstallPromise;
}
