const { notarize } = require('@electron/notarize');
const path = require('path');
const { verifyMacWebAuthnEntitlements } = require('./mac-webauthn-entitlements.cjs');
const { assertReleaseSigningEnv, isReleaseBuild } = require('./signingGuard.cjs');

// This afterSign hook owns notarization and stapling. Keep mac.notarize=false
// in electron-builder.json so inherited APPLE_* credentials do not also trigger
// electron-builder's built-in notarizer before this hook runs.

// Load .env when dotenv is available, but do not require it for packaging.
try {
  require('dotenv').config();
} catch (error) {
  if (!error || error.code !== 'MODULE_NOT_FOUND') {
    throw error;
  }
}

exports.default = async function notarizing(context) {
  const { electronPlatformName, appOutDir } = context;

  if (electronPlatformName !== 'darwin') {
    return;
  }

  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(appOutDir, `${appName}.app`);
  // Notarization and codesign --verify do not validate restricted entitlements
  // against a provisioning profile. Catch non-launchable apps before uploading.
  verifyMacWebAuthnEntitlements(appPath);

  // Fail hard on release builds if Apple Developer credentials or CSC_LINK are missing.
  assertReleaseSigningEnv('darwin');

  if (!process.env.APPLE_ID || !process.env.APPLE_APP_SPECIFIC_PASSWORD) {
    if (isReleaseBuild()) {
      throw new Error('APPLE_ID and APPLE_APP_SPECIFIC_PASSWORD are required for release notarization.');
    }
    console.warn('⚠️  Skipping macOS notarization: APPLE_ID or APPLE_APP_SPECIFIC_PASSWORD is not set.');
    return;
  }

  if (!process.env.APPLE_TEAM_ID) {
    if (isReleaseBuild()) {
      throw new Error('APPLE_TEAM_ID is required for release notarization.');
    }
    console.warn('⚠️  Skipping macOS notarization: APPLE_TEAM_ID is not set.');
    return;
  }

  console.log(`🔐 正在公证 ${appName}...`);
  console.log(`   应用路径: ${appPath}`);
  console.log(`   Apple ID: ${process.env.APPLE_ID}`);
  console.log(`   Team ID: ${process.env.APPLE_TEAM_ID}`);

  try {
    await notarize({
      appPath: appPath,
      appleId: process.env.APPLE_ID,
      appleIdPassword: process.env.APPLE_APP_SPECIFIC_PASSWORD,
      teamId: process.env.APPLE_TEAM_ID,
    });

    console.log('✅ 公证成功！');
    console.log('   应用已签名并通过公证，可以分发给用户');
  } catch (error) {
    console.error('❌ 公证失败:', error.message);
    console.error('   请检查 Apple Developer 凭据并重试');
    console.error('   访问 https://appstoreconnect.apple.com/notarization-history 查看详情');
    throw error;
  }
};
