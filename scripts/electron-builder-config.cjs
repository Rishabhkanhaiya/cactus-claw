'use strict';

const path = require('path');

const config = require('../electron-builder.json');
const pkg = require('../package.json');
const { BuildEnv, PackagingEnv } = require('./build-env.cjs');
const { readBuildKeyfrom } = require('./build-keyfrom.cjs');
const { configureMacWebAuthnEntitlements } = require('./mac-webauthn-entitlements.cjs');
const { packagingEnv } = require('./codown-config.cjs');
const { assertReleaseSigningEnv } = require('./signingGuard.cjs');

if (process.env[PackagingEnv.OutputDir]) {
  config.directories = { ...config.directories, output: path.resolve(process.env[PackagingEnv.OutputDir]) };
}

// Opt-in web installer (small NSIS stub that downloads the app package from a
// CDN at install time). Default builds are full offline installers; nothing
// changes unless LOBSTERAI_WEB_INSTALLER=1 is set explicitly.
const WEB_INSTALLER_ENV = BuildEnv.WebInstaller;
const WEB_PKG_BASE_URL_ENV = BuildEnv.WebPkgBaseUrl;
const WEB_PKG_URL_ENV = BuildEnv.WebPkgUrl;

function isWebInstallerEnabled() {
  const value = (process.env[WEB_INSTALLER_ENV] || '').trim().toLowerCase();
  return value === '1' || value === 'true';
}

function isTruthyBuildEnv(name) {
  const value = (process.env[name] || '').trim().toLowerCase();
  return value === '1' || value === 'true';
}

// Name of the .nsis.7z app package that electron-builder produces; fixed as
// <productName>-<version>-x64.nsis.7z.
function expectedPackageFileName() {
  const version = require('../package.json').version;
  return `${config.productName.toLowerCase()}-${version}-x64.nsis.7z`;
}

// Returns the complete package download URL baked into the web installer.
// Requires the app-builder-lib patch (patches/app-builder-lib+*.patch) that
// makes an explicit appPackageUrl be used verbatim instead of being treated
// as a directory to which the package file name is appended.
function resolveWebPackageUrl(keyfrom) {
  // Mode 1: exact package URL, for upload-first flows where object storage
  // assigns a random path/name (e.g. NOS). Used verbatim; must be a permanent
  // public link.
  const fullUrl = (process.env[WEB_PKG_URL_ENV] || '').trim().replace(/\/+$/, '');
  if (fullUrl) {
    if (fullUrl.includes('?')) {
      throw new Error(
        `[WebInstaller] ${WEB_PKG_URL_ENV} must be a permanent public URL without query parameters; ` +
          'signed/expiring links cannot be baked into the installer.',
      );
    }
    return fullUrl;
  }

  // Mode 2: pre-agreed CDN directory. The keyfrom marker is baked into the app
  // package (extraResources), so each channel gets its own subdirectory, and
  // the fixed package file name completes the URL.
  const raw = (process.env[WEB_PKG_BASE_URL_ENV] || '').trim().replace(/\/+$/, '');
  if (!raw) {
    throw new Error(
      `[WebInstaller] either ${WEB_PKG_URL_ENV} (exact package URL from object storage) or ` +
        `${WEB_PKG_BASE_URL_ENV} (CDN base directory, e.g. https://cdn.example.com/lobsterai/win) ` +
        `is required when ${WEB_INSTALLER_ENV}=1.`,
    );
  }
  return `${raw}/${keyfrom}/${expectedPackageFileName()}`;
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

function resourceKey(resource) {
  if (typeof resource === 'string') return `string:${resource}`;
  return `${resource?.from || ''}->${resource?.to || ''}`;
}

const isStrictRelease = isTruthyBuildEnv('CACTUS_RELEASE_BUILD');
const includeImChannelsBundle = !isStrictRelease && isTruthyBuildEnv('CACTUS_ENABLE_IM_CHANNELS');

function mergeExtraResources(platformName) {
  const baseResources = asArray(config.extraResources);
  const platformConfig = config[platformName] || {};
  const platformResources = asArray(platformConfig.extraResources);
  const merged = [];
  const seen = new Set();

  for (const resource of [...baseResources, ...platformResources]) {
    if (
      !includeImChannelsBundle
      && typeof resource === 'object'
      && resource !== null
      && String(resource.from || '').includes('lobsterai-channels')
    ) {
      continue;
    }
    const key = resourceKey(resource);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(resource);
  }

  config[platformName] = {
    ...platformConfig,
    extraResources: merged,
  };
}

const keyfrom = readBuildKeyfrom();
const isChannelBuild = isTruthyBuildEnv(BuildEnv.ChannelBuild);
const silentOnDoubleClick = isChannelBuild && isTruthyBuildEnv(BuildEnv.SilentOnDoubleClick);

for (const platformName of ['mac', 'win']) {
  mergeExtraResources(platformName);
}

// Resolve explicit signing options consistently for direct and codown builds.
configureMacWebAuthnEntitlements(config, packagingEnv(path.join(__dirname, '..')));

// Configure standard Authenticode signing (CSC_LINK / CSC_KEY_PASSWORD) with
// RFC 3161 timestamping. Fail release builds if signing credentials are absent.
assertReleaseSigningEnv(process.platform);

const winRuntimeUrl = (pkg.dsh?.runtimes?.['win-x64']?.url || '').trim();
const useOnDemandWinDshRuntime = process.platform === 'win32'
  && Boolean(winRuntimeUrl)
  && process.env.CACTUS_BUNDLE_DSH_RUNTIME !== '1';

if (useOnDemandWinDshRuntime) {
  if (Array.isArray(config.files)) {
    config.files = config.files.filter(
      (entry) => !(entry && typeof entry === 'object' && entry.from === 'vendor/dsh-runtime/current'),
    );
  }
  if (Array.isArray(config.asarUnpack)) {
    config.asarUnpack = config.asarUnpack.filter(
      (entry) => !(typeof entry === 'string' && entry.startsWith('vendor/dsh-runtime/current')),
    );
  }
  console.log(`[OnDemandRuntime] win-x64 dsh-runtime will be downloaded on first launch (${winRuntimeUrl})`);
}

config.win = {
  ...config.win,
  asarUnpack: [
    ...asArray(config.win?.asarUnpack).filter(
      (entry) => !(useOnDemandWinDshRuntime && typeof entry === 'string' && entry.startsWith('vendor/dsh-runtime/current')),
    ),
    ...(useOnDemandWinDshRuntime ? [] : ['vendor/dsh-runtime/current/**']),
  ],
  extraResources: [
    ...asArray(config.win?.extraResources),
    { from: process.execPath, to: 'node-runtime/node.exe' },
    {
      from: process.env.CACTUS_WINDOWS_NODE_LICENSE || path.join(path.dirname(process.execPath), 'LICENSE'),
      to: 'node-runtime/LICENSE',
    },
  ],
  rfc3161TimeStampServer:
    (process.env.WIN_CSC_TIMESTAMP_SERVER || '').trim() || 'http://timestamp.digicert.com',
  timeStampServer:
    (process.env.WIN_CSC_TIMESTAMP_SERVER || '').trim() || 'http://timestamp.digicert.com',
};

delete config.extraResources;

config.dmg = {
  ...(config.dmg || {}),
  artifactName: `CactusClaw-darwin-\${arch}-\${version}-${keyfrom}.\${ext}`,
};

config.linux = {
  ...(config.linux || {}),
  target: ['AppImage', 'deb'],
  category: 'Office',
  icon: 'build/icons/win/icon.ico',
  artifactName: `CactusClaw-linux-\${arch}-\${version}-${keyfrom}.\${ext}`,
  extraResources: [
    ...(config.linux?.extraResources || []),
    { from: 'SKILLs', to: 'SKILLs', filter: ['**/*', '!**/*.map', '!**/*.d.ts'] },
    { from: 'resources/skin-pack', to: 'skin-pack', filter: ['**/*'] },
  ],
};

config.compression = 'normal';

config.nsis = {
  ...(config.nsis || {}),
  differentialPackage: false,
  useZip: true,
  artifactName: `CactusClaw-Setup-\${arch}-\${version}-${keyfrom}${silentOnDoubleClick ? '-silent' : ''}.\${ext}`,
};

const updateFeedUrl = (process.env.CACTUS_UPDATE_FEED_URL || '').trim().replace(/\/+$/, '')
  || `https://updates.${(process.env.CACTUS_BRAND_DOMAIN || 'cactusclaw.example.com').trim()}`;

config.publish = [
  {
    provider: 'generic',
    url: updateFeedUrl,
  },
];

if (isWebInstallerEnabled()) {
  // Build the web installer alongside the full one: both targets share the
  // same intermediate .nsis.7z app package, so the extra cost is one more
  // makensis run. nsisWeb inherits every option from the nsis block.
  config.win = {
    ...config.win,
    target: ['nsis', 'nsis-web'],
  };
  config.nsisWeb = {
    appPackageUrl: resolveWebPackageUrl(keyfrom),
    artifactName: `CactusClaw-WebSetup-\${arch}-\${version}-${keyfrom}${silentOnDoubleClick ? '-silent' : ''}.\${ext}`,
  };
  console.log(`[WebInstaller] nsis-web target enabled, app package url: ${config.nsisWeb.appPackageUrl}`);
}

console.log(`[Keyfrom] configured artifact keyfrom as ${keyfrom}`);
console.log(`[ChannelBuild] silentOnDoubleClick=${silentOnDoubleClick}`);

module.exports = config;
