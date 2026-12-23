const rawDomain = (process.env.NEXT_PUBLIC_BRAND_DOMAIN || 'cactusclaw.example').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
const rawSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || `https://${rawDomain}`).trim().replace(/\/+$/, '');

export const SITE_CONFIG = {
  brandName: 'CactusClaw',
  domain: rawDomain,
  siteUrl: rawSiteUrl,
  apiBaseUrl: (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, ''),
  docsUrl: '/docs',
  contactUrl: '/contact',
  social: {
    github: 'https://github.com/Rishabhkanhaiya/cactus-claw',
  },
} as const;
