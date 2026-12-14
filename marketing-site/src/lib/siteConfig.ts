const rawDomain = (process.env.NEXT_PUBLIC_BRAND_DOMAIN || 'vibeguard.treliotech.com').trim();

export const SITE_CONFIG = {
  brandName: 'CactusClaw',
  domain: rawDomain,
  portalUrl: (process.env.NEXT_PUBLIC_PORTAL_URL || `https://app.${rawDomain}/portal`).trim(),
  apiBaseUrl: (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, ''),
  docsUrl: (process.env.NEXT_PUBLIC_DOCS_URL || `https://docs.${rawDomain}`).trim(),
  statusUrl: (process.env.NEXT_PUBLIC_STATUS_URL || `https://status.${rawDomain}`).trim(),
  supportEmail: `support@${rawDomain}`,
  social: {
    github: 'https://github.com/Rishabhkanhaiya/cactus-claw',
  },
} as const;
