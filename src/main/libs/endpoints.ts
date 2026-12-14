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

/**
 * Server API base URL — switches based on testMode.
 * Used for auth exchange/refresh, models, proxy, etc.
 */
export const getServerApiBaseUrl = (): string => {
  const defaultBaseUrl = '';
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

export const getUpdateCheckUrl = (): string => '';

export const getManualUpdateCheckUrl = (): string => '';

export const getFallbackDownloadUrl = (): string => `${BRAND.websiteUrl}/download`;

export const getSkillStoreUrl = (): string => '';

export const getMcpMarketplaceUrl = (): string => '';

const getPortalBase = (): string => `${BRAND.websiteUrl}/portal#`;

export const getPortalTasksUrl = (): string => `${getPortalBase()}/profile/detail?tab=tasks`;

export const getKitStoreUrl = (): string => '';

export const getExpertStoreUrl = (): string => '';

export const getImageCreationExamplesUrl = (): string => '';

export const getPptCreationExamplesUrl = (): string => '';
