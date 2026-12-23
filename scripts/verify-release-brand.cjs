'use strict';

const forbidden = /(example\.com|youdao\.com|netease\.com|nosdn\.127\.net)/i;

function checkReleaseBrand(env = process.env) {
  const isRelease = env.CACTUS_RELEASE_BUILD === '1' || env.CACTUS_RELEASE_BUILD === 'true';
  const domain = (env.CACTUS_BRAND_DOMAIN || 'cactusclaw.example.com').trim();
  const websiteUrl = (env.CACTUS_WEBSITE_URL || `https://${domain}`).trim();
  const docsUrl = (env.CACTUS_DOCS_URL || `https://docs.${domain}`).trim();
  const values = {
    domain,
    contactEmail: (env.CACTUS_SUPPORT_EMAIL || `support@${domain}`).trim(),
    websiteUrl,
    docsUrl,
    helpUrl: (env.CACTUS_HELP_URL || `${docsUrl}/help`).trim(),
    communityUrl: (env.CACTUS_COMMUNITY_URL || `${websiteUrl}/community`).trim(),
    privacyUrl: (env.CACTUS_PRIVACY_URL || `${websiteUrl}/privacy`).trim(),
    termsUrl: (env.CACTUS_TERMS_URL || `${websiteUrl}/terms`).trim(),
    feedbackUrl: (env.CACTUS_FEEDBACK_URL || `${websiteUrl}/feedback`).trim(),
  };

  const invalid = Object.entries(values).filter(([, v]) => forbidden.test(v));
  if (isRelease && invalid.length > 0) {
    const details = invalid.map(([k, v]) => `${k}=${v}`).join(', ');
    throw new Error(`[ReleaseBrandGuard] Release build blocked: ${details}`);
  }
  if (isRelease) {
    const apiOrigin = (env.CACTUS_SERVER_BASE_URL || '').trim();
    const apiUrl = URL.parse(apiOrigin);
    if (
      !/^https:\/\//i.test(apiOrigin) || !apiUrl || apiUrl.href !== `${apiUrl.origin}/`
      || forbidden.test(apiUrl.hostname)
      || /(^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1?\]$/.test(apiUrl.hostname.replace(/\.$/, ''))
    ) {
      throw new Error('[ReleaseBrandGuard] CACTUS_SERVER_BASE_URL must be an HTTPS origin for the hosted API.');
    }
  }
  return { isRelease, values, invalid };
}

if (require.main === module) {
  try {
    const res = checkReleaseBrand();
    if (!res.isRelease && res.invalid.length > 0) {
      console.warn('[ReleaseBrandGuard] Dev build using placeholder domain; set CACTUS_BRAND_DOMAIN before release.');
    } else {
      console.log(`[ReleaseBrandGuard] Brand domain verified (${res.values.domain}).`);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

module.exports = { checkReleaseBrand };
