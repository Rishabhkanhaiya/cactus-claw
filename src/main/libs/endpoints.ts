import { app } from 'electron';

import { BRAND } from '../../brand';
import { HtmlSharePublicRoute } from '../../shared/htmlShare/constants';
import type { SqliteStore } from '../sqliteStore';
import { resolveDevelopmentServerBaseUrl } from './developmentServerBaseUrl';

let cachedTestMode: boolean | null = null;
let loggedDevelopmentServerBaseUrl: string | null = null;

/**
 * Read testMode from store and cache it.
 * Call once at startup and again whenever app_config changes.
 */
export function refreshEndpointsTestMode(store: SqliteStore): void {
  const appConfig = store.get<any>('app_config');
  cachedTestMode = appConfig?.app?.testMode === true;
}

/**
 * Whether the app is in test mode.
 * Uses cached value after init; falls back to !app.isPackaged before init.
 */
export const isTestModeEnabled = (): boolean => {
  return cachedTestMode ?? !app.isPackaged;
};

declare const __CACTUS_SERVER_BASE_URL__: string | undefined;
declare const __CACTUS_BRAND_ENV__: Record<string, string | undefined> | undefined;

export function getBakedServerBaseUrl(): string {
  const definedEnv = typeof __CACTUS_BRAND_ENV__ !== 'undefined' ? __CACTUS_BRAND_ENV__ : undefined;
  const globalEnv = (globalThis as { __CACTUS_BRAND_ENV__?: Record<string, string | undefined> }).__CACTUS_BRAND_ENV__;
  const fromBrandEnv = typeof definedEnv?.CACTUS_SERVER_BASE_URL === 'string'
    ? definedEnv.CACTUS_SERVER_BASE_URL.trim()
    : typeof globalEnv?.CACTUS_SERVER_BASE_URL === 'string'
      ? globalEnv.CACTUS_SERVER_BASE_URL.trim()
      : '';
  const fromDefine = typeof __CACTUS_SERVER_BASE_URL__ === 'string' ? __CACTUS_SERVER_BASE_URL__.trim() : '';
  const raw = fromDefine || fromBrandEnv;
  return raw ? raw.replace(/\/+$/, '') : '';
}

/**
 * Server API base URL — uses build-time baked origin in production builds,
 * with loopback override allowed only in unpackaged development.
 */
export const getServerApiBaseUrl = (): string => {
  const defaultBaseUrl = getBakedServerBaseUrl();
  const serverBaseUrl = resolveDevelopmentServerBaseUrl({
    defaultBaseUrl,
    developmentOverride: process.env.CACTUS_SERVER_BASE_URL || process.env.LOBSTER_SERVER_BASE_URL,
    isDev: process.env.NODE_ENV === 'development',
    isPackaged: app.isPackaged,
  });
  if (serverBaseUrl && serverBaseUrl !== defaultBaseUrl
      && loggedDevelopmentServerBaseUrl !== serverBaseUrl) {
    console.warn(
      `[Endpoints] routing server traffic to configured origin ${serverBaseUrl}`,
    );
    loggedDevelopmentServerBaseUrl = serverBaseUrl;
  }
  return serverBaseUrl;
};

export const getHtmlSharePublicBaseUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}${HtmlSharePublicRoute.Root}` : '';
};

export const getUpdateCheckUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/public/updates/check` : '';
};

export const getManualUpdateCheckUrl = (): string => getUpdateCheckUrl();

export const getFallbackDownloadUrl = (): string => `${BRAND.websiteUrl}/download`;

export const getSkillStoreUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/store/skills/catalog.json` : '';
};

export const getMcpMarketplaceUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/store/mcp/catalog.json` : '';
};

const getPortalBase = (): string => `${BRAND.websiteUrl}/portal#`;

export const getPortalTasksUrl = (): string => `${getPortalBase()}/profile/detail?tab=tasks`;

export const getKitStoreUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/store/kits/catalog.json` : '';
};

export const getExpertStoreUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/store/experts/manifest.json` : '';
};

export const getImageCreationExamplesUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/store/examples/image.json` : '';
};

export const getPptCreationExamplesUrl = (): string => {
  const base = getServerApiBaseUrl();
  return base ? `${base}/v1/store/examples/ppt.json` : '';
};
