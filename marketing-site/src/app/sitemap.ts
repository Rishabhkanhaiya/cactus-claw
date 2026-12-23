import type { MetadataRoute } from 'next';
import { DOC_GUIDES } from '@/lib/docsData';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { USE_CASES } from '@/lib/useCasesData';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_CONFIG.siteUrl;
  const staticRoutes = [
    '',
    '/product',
    '/marketplace',
    '/pricing',
    '/use-cases',
    '/enterprise',
    '/docs',
    '/download',
    '/releases',
    '/contact',
    '/legal/terms',
    '/legal/privacy',
    '/legal/acceptable-use',
    '/legal/subprocessors',
    '/legal/dpa',
  ];
  const docRoutes = DOC_GUIDES.map((g) => `/docs/${g.slug}`);
  const useCaseRoutes = USE_CASES.map((u) => `/use-cases/${u.slug}`);
  return [...staticRoutes, ...docRoutes, ...useCaseRoutes].map((route) => ({
    url: `${base}${route}`,
    changeFrequency: 'weekly',
    priority: route === '' ? 1 : 0.7,
  }));
}
