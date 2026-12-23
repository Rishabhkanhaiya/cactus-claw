import { BRAND } from '../../brand';

const EXPERT_CDN_HOSTS = new Set([
  BRAND.domain,
  ...(typeof process !== 'undefined' && process.env?.CACTUS_ASSET_CDN_HOST
    ? [process.env.CACTUS_ASSET_CDN_HOST.trim()]
    : []),
]);

export function isExpertAssetUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && EXPERT_CDN_HOSTS.has(url.hostname)
      && !url.port && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}
