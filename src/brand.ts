/**
 * Centralized brand configuration for the rebranded commercial product.
 * All user-visible brand strings, app IDs, URLs, and protocol schemes
 * should be imported from this module.
 */
export const BRAND = {
  name: 'Cactus Claw',
  slug: 'cactus-claw',
  appId: 'com.cactusclaw.app',
  executableName: 'CactusClaw',
  protocol: 'cactusclaw',
  userDataDirName: 'Cactus Claw',
  dbFilename: 'cactusclaw.sqlite',
  copyright: 'Copyright (c) 2026 Cactus Claw. Based on LobsterAI (MIT, NetEase Youdao).',
  contactEmail: 'support@cactusclaw.example.com',
  websiteUrl: 'https://cactusclaw.example.com',
  docsUrl: 'https://docs.cactusclaw.example.com',
  helpUrl: 'https://docs.cactusclaw.example.com/help',
  communityUrl: 'https://cactusclaw.example.com/community',
  privacyUrl: 'https://cactusclaw.example.com/privacy',
  termsUrl: 'https://cactusclaw.example.com/terms',
  feedbackUrl: 'https://cactusclaw.example.com/feedback',
  originName: 'LobsterAI',
  originAuthor: 'NetEase Youdao',
  originRepoUrl: 'https://github.com/netease-youdao/LobsterAI',
  originLicenseUrl: 'https://github.com/netease-youdao/LobsterAI/blob/main/LICENSE',
} as const;
