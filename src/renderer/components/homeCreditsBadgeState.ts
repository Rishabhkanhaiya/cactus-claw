import type { EnterpriseAccountContext } from '@shared/enterpriseAccount/types';

import { usesLobsterAIServerQuota } from '../features/enterpriseAccount/modelQuotaGate';
import type { CreditQuotaSnapshot } from '../services/lowCreditPurchaseOffer';
import type { CreditItem, ProfileSummary, UserQuota } from '../store/slices/authSlice';
import type { Model } from '../store/slices/modelSlice';
import type { AccountConnectionState } from './accountConnectionState';

export const HomeCreditsMode = {
  Personal: 'personal',
  Enterprise: 'enterprise',
} as const;

export type HomeCreditsMode = typeof HomeCreditsMode[keyof typeof HomeCreditsMode];

export const HomeCreditsDisplayStatus = {
  Ready: 'ready',
  Loading: 'loading',
  Unavailable: 'unavailable',
} as const;

export type HomeCreditsDisplayStatus =
  typeof HomeCreditsDisplayStatus[keyof typeof HomeCreditsDisplayStatus];

export interface HomeCreditsPersonalViewModel {
  mode: typeof HomeCreditsMode.Personal;
  status: HomeCreditsDisplayStatus;
  remaining: number | null;
  limit: number | null;
  used: number | null;
  usageRatio: number | null;
  compactText: string;
  exactText: string;
  usedText: string | null;
  limitText: string | null;
  planLabel: string | null;
  limitReached: boolean;
  creditItems: CreditItem[];
  hasProfileSummary: boolean;
  needsInitialLoad: boolean;
}

export interface HomeCreditsEnterpriseViewModel {
  mode: typeof HomeCreditsMode.Enterprise;
  status: typeof HomeCreditsDisplayStatus.Ready;
  remaining: number;
  limit: number;
  used: number;
  usageRatio: number;
  compactText: string;
  exactText: string;
  usedText: string;
  limitText: string;
  limitReached: boolean;
  periodEndDate: string | null;
  needsInitialLoad: false;
}

export type HomeCreditsViewModel =
  | HomeCreditsPersonalViewModel
  | HomeCreditsEnterpriseViewModel;

const COMPACT_THRESHOLD = 10_000;

const sanitizeCredits = (value: number): number => (
  Number.isFinite(value) ? Math.max(0, value) : 0
);

const trimTrailingFractionZeros = (formatted: string): string => (
  formatted.replace(/\.0+$/, '').replace(/(\.\d*?[1-9])0+$/, '$1')
);

const formatDecimalFloor = (scaled: number): string => {
  const floored = Math.floor((scaled + Number.EPSILON) * 10) / 10;
  return trimTrailingFractionZeros(floored.toFixed(1));
};

/**
 * Formats credits for the compact header pill. Values above 10,000 collapse to
 * K/M/B (floored to 1 decimal) so the header capsule never jumps in width.
 */
export function formatCompactCredits(rawValue: number): string {
  const value = sanitizeCredits(rawValue);
  if (value > COMPACT_THRESHOLD) {
    if (value >= 1_000_000_000) {
      return `${formatDecimalFloor(value / 1_000_000_000)}B`;
    }
    if (value >= 1_000_000) {
      return `${formatDecimalFloor(value / 1_000_000)}M`;
    }
    return `${formatDecimalFloor(value / 1_000)}K`;
  }
  return formatExactCredits(value);
}

/**
 * Formats exact credit numbers with grouping separators for popovers/tooltips.
 */
export function formatExactCredits(rawValue: number): string {
  const value = sanitizeCredits(rawValue);
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return rounded.toLocaleString('en-US');
  }
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatCreditExpiryDate(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return dateStr.trim() || null;
  return `${match[1]}.${match[2]}.${match[3]}`;
}

interface PersonalCreditsData {
  profileSummary: ProfileSummary | null;
  quota?: UserQuota | null;
  creditQuotaSnapshot: CreditQuotaSnapshot | null;
}

function personalCreditsRemaining(input: PersonalCreditsData): number | null {
  const remaining = input.profileSummary?.totalCreditsRemaining
    ?? input.quota?.creditsRemaining
    ?? input.creditQuotaSnapshot?.creditsRemaining;
  return typeof remaining === 'number' && Number.isFinite(remaining) ? sanitizeCredits(remaining) : null;
}

export function isPersonalChatCreditBlocked(
  auth: PersonalCreditsData & { isLoggedIn: boolean },
  isEnterpriseAccount: boolean,
  model: Model | null | undefined,
): boolean {
  return auth.isLoggedIn
    && !isEnterpriseAccount
    && usesLobsterAIServerQuota(model)
    && model?.limitedFreeActive !== true
    && personalCreditsRemaining(auth) === 0;
}

export function resolveHomeCreditsViewModel(input: PersonalCreditsData & {
  isLoggedIn: boolean;
  isAuthLoading: boolean;
  connectionState: AccountConnectionState | null;
  enterpriseContext: EnterpriseAccountContext | null;
  isRefreshing: boolean;
}): HomeCreditsViewModel | null {
  if (!input.isLoggedIn) return null;

  if (input.enterpriseContext) {
    const remaining = sanitizeCredits(input.enterpriseContext.memberQuota.remaining);
    const limit = sanitizeCredits(input.enterpriseContext.memberQuota.limit);
    const used = sanitizeCredits(input.enterpriseContext.memberQuota.used);
    const usageRatio = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : (remaining <= 0 ? 1 : 0);
    return {
      mode: HomeCreditsMode.Enterprise,
      status: HomeCreditsDisplayStatus.Ready,
      remaining,
      limit,
      used,
      usageRatio,
      compactText: formatCompactCredits(remaining),
      exactText: formatExactCredits(remaining),
      usedText: formatExactCredits(used),
      limitText: formatExactCredits(limit),
      limitReached: remaining <= 0,
      periodEndDate: formatCreditExpiryDate(
        input.enterpriseContext.memberQuota.periodEndExclusive,
      ),
      needsInitialLoad: false,
    };
  }

  const remaining = personalCreditsRemaining(input);

  const quotaLimit = input.quota?.creditsLimit;
  const limit = typeof quotaLimit === 'number' && Number.isFinite(quotaLimit)
    ? sanitizeCredits(quotaLimit)
    : null;

  const quotaUsed = input.quota?.creditsUsed;
  const used = typeof quotaUsed === 'number' && Number.isFinite(quotaUsed)
    ? sanitizeCredits(quotaUsed)
    : limit !== null && remaining !== null
      ? Math.max(0, limit - remaining)
      : null;

  const usageRatio = limit !== null && limit > 0 && used !== null
    ? Math.min(1, Math.max(0, used / limit))
    : remaining !== null && remaining <= 0 && limit !== null
      ? 1
      : null;

  const limitReached = remaining !== null && remaining <= 0;
  const planLabel = input.quota?.planName?.trim() || null;

  let status: HomeCreditsDisplayStatus;
  if (remaining !== null) {
    status = HomeCreditsDisplayStatus.Ready;
  } else if (!input.connectionState && (input.isAuthLoading || input.isRefreshing)) {
    status = HomeCreditsDisplayStatus.Loading;
  } else {
    status = HomeCreditsDisplayStatus.Unavailable;
  }

  return {
    mode: HomeCreditsMode.Personal,
    status,
    remaining,
    limit,
    used,
    usageRatio,
    compactText: remaining !== null ? formatCompactCredits(remaining) : '--',
    exactText: remaining !== null ? formatExactCredits(remaining) : '--',
    usedText: used !== null ? formatExactCredits(used) : null,
    limitText: limit !== null ? formatExactCredits(limit) : null,
    planLabel,
    limitReached,
    creditItems: input.profileSummary?.creditItems ?? [],
    hasProfileSummary: input.profileSummary !== null,
    needsInitialLoad: input.profileSummary === null,
  };
}
