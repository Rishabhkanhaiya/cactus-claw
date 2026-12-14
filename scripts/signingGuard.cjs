'use strict';

function isReleaseBuild(env = process.env) {
  const raw = String(env.CACTUS_RELEASE_BUILD || '').trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

function assertReleaseSigningEnv(platform, env = process.env) {
  if (!isReleaseBuild(env)) {
    return { enforced: false, ok: true };
  }

  const missing = [];
  if (!String(env.CSC_LINK || '').trim()) {
    missing.push('CSC_LINK');
  }
  if (!String(env.CSC_KEY_PASSWORD || '').trim()) {
    missing.push('CSC_KEY_PASSWORD');
  }

  if (platform === 'darwin') {
    if (!String(env.APPLE_ID || '').trim()) {
      missing.push('APPLE_ID');
    }
    if (!String(env.APPLE_APP_SPECIFIC_PASSWORD || '').trim()) {
      missing.push('APPLE_APP_SPECIFIC_PASSWORD');
    }
    if (!String(env.APPLE_TEAM_ID || '').trim()) {
      missing.push('APPLE_TEAM_ID');
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `[signing] CACTUS_RELEASE_BUILD=1 requires code-signing credentials (${platform}): missing ${missing.join(', ')}`,
    );
  }

  return { enforced: true, ok: true };
}

module.exports = {
  isReleaseBuild,
  assertReleaseSigningEnv,
};
