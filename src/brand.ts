declare const __CACTUS_BRAND_ENV__: Record<string, string | undefined> | undefined;

function readBrandEnv(key: string): string | undefined {
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    const v = process.env[key]!.trim();
    if (v) return v;
  }
  const definedEnv = typeof __CACTUS_BRAND_ENV__ !== 'undefined' ? __CACTUS_BRAND_ENV__ : undefined;
  const globalEnv = (globalThis as { __CACTUS_BRAND_ENV__?: Record<string, string | undefined> }).__CACTUS_BRAND_ENV__;
  const val = definedEnv?.[key] ?? globalEnv?.[key];
  if (typeof val === 'string' && val.trim()) {
    return val.trim();
  }
  return undefined;
}

export interface BrandConfig {
  readonly name: string;
  readonly slug: string;
  readonly appId: string;
  readonly executableName: string;
  readonly protocol: string;
  readonly userDataDirName: string;
  readonly dbFilename: string;
  readonly copyright: string;
  readonly domain: string;
  readonly contactEmail: string;
  readonly websiteUrl: string;
  readonly docsUrl: string;
  readonly helpUrl: string;
  readonly communityUrl: string;
  readonly privacyUrl: string;
  readonly termsUrl: string;
  readonly feedbackUrl: string;
  readonly originName: string;
  readonly originAuthor: string;
  readonly originRepoUrl: string;
  readonly originLicenseUrl: string;
}

export function resolveBrandConfig(): BrandConfig {
  const domain = readBrandEnv('CACTUS_BRAND_DOMAIN') ?? 'vibeguard.treliotech.com';
  const websiteUrl = readBrandEnv('CACTUS_WEBSITE_URL') ?? `https://${domain}`;
  const docsUrl = readBrandEnv('CACTUS_DOCS_URL') ?? `https://docs.${domain}`;

  return {
    name: 'CactusClaw',
    slug: 'cactus-claw',
    appId: 'com.cactusclaw.app',
    executableName: 'CactusClaw',
    protocol: 'cactusclaw',
    userDataDirName: 'CactusClaw',
    dbFilename: 'cactusclaw.sqlite',
    copyright: 'Copyright (c) 2026 CactusClaw. Based on LobsterAI (MIT, NetEase Youdao).',
    domain,
    contactEmail: readBrandEnv('CACTUS_SUPPORT_EMAIL') ?? `support@${domain}`,
    websiteUrl,
    docsUrl,
    helpUrl: readBrandEnv('CACTUS_HELP_URL') ?? `${docsUrl}/help`,
    communityUrl: readBrandEnv('CACTUS_COMMUNITY_URL') ?? `${websiteUrl}/community`,
    privacyUrl: readBrandEnv('CACTUS_PRIVACY_URL') ?? `${websiteUrl}/privacy`,
    termsUrl: readBrandEnv('CACTUS_TERMS_URL') ?? `${websiteUrl}/terms`,
    feedbackUrl: readBrandEnv('CACTUS_FEEDBACK_URL') ?? `${websiteUrl}/feedback`,
    originName: 'LobsterAI',
    originAuthor: 'NetEase Youdao',
    originRepoUrl: 'https://github.com/netease-youdao/LobsterAI',
    originLicenseUrl: 'https://github.com/netease-youdao/LobsterAI/blob/main/LICENSE',
  };
}

/**
 * Validate that no placeholder (`example.com`) or upstream (`youdao.com`, `netease.com`)
 * domains remain in release brand configuration.
 */
export function assertReleaseBrandConfig(brand: BrandConfig = BRAND): void {
  const fields: Array<[keyof BrandConfig, string]> = [
    ['domain', brand.domain],
    ['contactEmail', brand.contactEmail],
    ['websiteUrl', brand.websiteUrl],
    ['docsUrl', brand.docsUrl],
    ['helpUrl', brand.helpUrl],
    ['communityUrl', brand.communityUrl],
    ['privacyUrl', brand.privacyUrl],
    ['termsUrl', brand.termsUrl],
    ['feedbackUrl', brand.feedbackUrl],
  ];
  const forbidden = /(example\.com|youdao\.com|netease\.com|nosdn\.127\.net)/i;
  const bad = fields.filter(([, val]) => forbidden.test(val));
  if (bad.length > 0) {
    const list = bad.map(([k, v]) => `${k}=${v}`).join(', ');
    throw new Error(`[ReleaseBrandGuard] Placeholder or upstream domain forbidden in release build: ${list}`);
  }
}

export const BRAND: BrandConfig = resolveBrandConfig();
