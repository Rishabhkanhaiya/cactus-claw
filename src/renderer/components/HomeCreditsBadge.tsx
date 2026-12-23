import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { EnterpriseMemberRole } from '@shared/enterpriseAccount/constants';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import { selectEnterpriseAccountContext } from '../features/enterpriseAccount/selectors';
import { authService } from '../services/auth';
import { CreditsRefreshReason } from '../services/creditsRefreshScheduler';
import { getPortalBillingUrl } from '../services/endpoints';
import { i18nService } from '../services/i18n';
import type { RootState } from '../store';
import { getAccountConnectionState } from './accountConnectionState';
import { getAccountPlanPresentation } from './accountMenuState';
import {
  formatCreditExpiryDate,
  formatExactCredits,
  HomeCreditsDisplayStatus,
  HomeCreditsMode,
  resolveHomeCreditsViewModel,
} from './homeCreditsBadgeState';

const POPOVER_CLOSE_DELAY_MS = 140;

const CreditsStackIcon: React.FC<{ className?: string }> = ({
  className = 'h-4 w-4 shrink-0',
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="3 3 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <ellipse cx="12" cy="7.75" rx="5.75" ry="2.5" />
    <path d="M6.25 7.75V12.25C6.25 13.63 8.82 14.75 12 14.75C15.18 14.75 17.75 13.63 17.75 12.25V7.75" />
    <path d="M6.25 12.25V16.25C6.25 17.63 8.82 18.75 12 18.75C15.18 18.75 17.75 17.63 17.75 16.25V12.25" />
  </svg>
);

const HomeCreditsBadge: React.FC = () => {
  const isLoggedIn = useSelector((state: RootState) => state.auth.isLoggedIn);
  const isAuthLoading = useSelector((state: RootState) => state.auth.isLoading);
  const ownerAccountKey = useSelector((state: RootState) => state.auth.ownerAccountKey);
  const profileSummary = useSelector((state: RootState) => state.auth.profileSummary);
  const quota = useSelector((state: RootState) => state.auth.quota);
  const creditQuotaSnapshot = useSelector((state: RootState) => state.auth.creditQuotaSnapshot);
  const connectionState = useSelector((state: RootState) => getAccountConnectionState(state.auth));
  const enterpriseContext = useSelector(selectEnterpriseAccountContext);

  const [isRefreshing, setIsRefreshing] = useState(() => authService.isCreditsRefreshing());
  const [popoverOpen, setPopoverOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasPopoverOpenRef = useRef(false);

  useEffect(() => {
    setIsRefreshing(authService.isCreditsRefreshing());
    return authService.subscribeCreditsRefreshing(setIsRefreshing);
  }, []);

  const viewModel = useMemo(
    () => resolveHomeCreditsViewModel({
      isLoggedIn,
      isAuthLoading,
      connectionState,
      profileSummary,
      quota,
      creditQuotaSnapshot,
      enterpriseContext,
      isRefreshing,
    }),
    [
      connectionState,
      creditQuotaSnapshot,
      enterpriseContext,
      isAuthLoading,
      isLoggedIn,
      isRefreshing,
      profileSummary,
      quota,
    ],
  );

  const needsInitialLoadRef = useRef(false);
  needsInitialLoadRef.current = viewModel?.needsInitialLoad ?? false;

  useEffect(() => {
    if (!isLoggedIn || !ownerAccountKey) return undefined;
    return authService.acquireCreditsDisplaySurface({
      needsInitialLoad: needsInitialLoadRef.current,
    });
  }, [enterpriseContext?.enterpriseId, isLoggedIn, ownerAccountKey]);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openPopover = useCallback(() => {
    clearCloseTimer();
    setPopoverOpen(true);
  }, [clearCloseTimer]);

  const closePopoverImmediately = useCallback(() => {
    clearCloseTimer();
    setPopoverOpen(false);
  }, [clearCloseTimer]);

  const schedulePopoverClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setPopoverOpen(false);
    }, POPOVER_CLOSE_DELAY_MS);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    if (popoverOpen && !wasPopoverOpenRef.current) {
      void authService.requestCreditsRefresh(CreditsRefreshReason.Hover);
    }
    wasPopoverOpenRef.current = popoverOpen;
  }, [popoverOpen]);

  useEffect(() => {
    if (!popoverOpen) return undefined;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closePopoverImmediately();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePopoverImmediately();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closePopoverImmediately, popoverOpen]);

  const handleManualRefresh = useCallback(() => {
    void authService.requestCreditsRefresh(CreditsRefreshReason.Manual);
  }, []);

  if (!viewModel) return null;

  const isEn = i18nService.getLanguage() === 'en';
  const personalPlan = viewModel.mode === HomeCreditsMode.Personal
    ? getAccountPlanPresentation(viewModel.creditItems, isEn)
    : null;
  const planLabel = (viewModel.mode === HomeCreditsMode.Personal ? viewModel.planLabel : null)
    ?? personalPlan?.label
    ?? i18nService.t('planFree');
  const planExpiryDate = personalPlan?.expiresAt
    ? formatCreditExpiryDate(personalPlan.expiresAt)
    : null;
  const isEnterpriseSuperAdmin = enterpriseContext?.role === EnterpriseMemberRole.SuperAdmin;
  const limitReachedLabel = i18nService.t('usageLimitReached');

  const pillTitle = viewModel.status === HomeCreditsDisplayStatus.Unavailable
    ? i18nService.t('authCreditsUnavailableRetry')
    : viewModel.limitReached
      ? `${limitReachedLabel} — ${viewModel.exactText} ${i18nService.t('authCreditsUnit')}`
      : `${i18nService.t(
        viewModel.mode === HomeCreditsMode.Enterprise
          ? 'enterpriseAccountQuota'
          : 'authCreditsRemaining',
      )}: ${viewModel.exactText}`;

  const handlePillClick = () => {
    if (viewModel.status === HomeCreditsDisplayStatus.Unavailable) {
      handleManualRefresh();
      openPopover();
      return;
    }
    if (popoverOpen) {
      closePopoverImmediately();
    } else {
      openPopover();
    }
  };

  const progressPercent = viewModel.usageRatio !== null
    ? Math.min(100, Math.max(0, Math.round(viewModel.usageRatio * 100)))
    : null;

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={openPopover}
      onMouseLeave={schedulePopoverClose}
    >
      <button
        type="button"
        onClick={handlePillClick}
        aria-haspopup="dialog"
        aria-expanded={popoverOpen}
        aria-label={pillTitle}
        title={pillTitle}
        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium leading-none shadow-subtle transition-colors tabular-nums ${
          viewModel.limitReached
            ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
            : 'border-border bg-surface text-foreground hover:bg-surface-raised'
        } ${popoverOpen ? 'bg-surface-raised' : ''}`}
      >
        <CreditsStackIcon className="h-4 w-4 shrink-0 text-current opacity-85" />
        {viewModel.status === HomeCreditsDisplayStatus.Loading ? (
          <ArrowPathIcon className="h-3.5 w-3.5 animate-spin text-secondary" aria-hidden="true" />
        ) : (
          <span className="whitespace-nowrap">
            {viewModel.limitReached ? `${viewModel.compactText} · ${limitReachedLabel}` : viewModel.compactText}
          </span>
        )}
      </button>

      {popoverOpen && (
        <div
          role="dialog"
          aria-label={i18nService.t(
            viewModel.mode === HomeCreditsMode.Enterprise
              ? 'enterpriseAccountQuota'
              : 'authCreditsRemaining',
          )}
          className="absolute right-0 top-10 z-50 flex max-h-[calc(100vh-4rem)] w-[17.5rem] flex-col rounded-xl border border-border bg-surface p-3.5 shadow-popover popover-enter"
        >
          {viewModel.mode === HomeCreditsMode.Enterprise && enterpriseContext ? (
            <>
              <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border pb-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">
                    {enterpriseContext.enterpriseName}
                  </div>
                  <span
                    className={`mt-1 inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      isEnterpriseSuperAdmin
                        ? 'bg-primary/10 text-primary'
                        : 'bg-surface-raised text-secondary'
                    }`}
                  >
                    {i18nService.t(
                      isEnterpriseSuperAdmin
                        ? 'enterpriseAccountRoleSuperAdmin'
                        : 'enterpriseAccountRoleMember',
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  title={i18nService.t('homeCreditsRefresh')}
                  aria-label={i18nService.t('homeCreditsRefresh')}
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-secondary transition-colors hover:bg-surface-raised hover:text-foreground"
                >
                  <ArrowPathIcon
                    className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div className="min-h-0 overflow-y-auto overscroll-contain py-3">
                <div className="flex items-center justify-between text-xs text-secondary">
                  <span>{i18nService.t('enterpriseAccountQuota')}</span>
                  {viewModel.periodEndDate && (
                    <span>
                      {i18nService.t('homeCreditsPeriodResetsAt').replace(
                        '{date}',
                        viewModel.periodEndDate,
                      )}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex items-baseline gap-1 tabular-nums">
                  <span className="text-xl font-semibold text-foreground">
                    {viewModel.exactText}
                  </span>
                  <span className="text-xs text-secondary">
                    / {viewModel.limitText} {i18nService.t('authCreditsUnit')}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(viewModel.usageRatio * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-raised"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      viewModel.limitReached ? 'bg-red-500' : 'bg-primary'
                    }`}
                    style={{ width: `${Math.round(viewModel.usageRatio * 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-secondary tabular-nums">
                  <span>
                    {i18nService.t('usageMeterUsedOfLimit')
                      .replace('{used}', viewModel.usedText)
                      .replace('{limit}', viewModel.limitText)}
                  </span>
                  {viewModel.limitReached && (
                    <span className="font-semibold text-red-600 dark:text-red-400">
                      {limitReachedLabel}
                    </span>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {planLabel}
                    </span>
                    {viewModel.limitReached && (
                      <span className="inline-flex shrink-0 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                        {limitReachedLabel}
                      </span>
                    )}
                  </div>
                  {planExpiryDate && (
                    <div className="mt-0.5 text-[11px] text-secondary">
                      {i18nService.t('authPlanExpiresAt').replace('{date}', planExpiryDate)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  title={i18nService.t('homeCreditsRefresh')}
                  aria-label={i18nService.t('homeCreditsRefresh')}
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-secondary transition-colors hover:bg-surface-raised hover:text-foreground"
                >
                  <ArrowPathIcon
                    className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div className="flex min-h-0 flex-col py-3">
                <div className="flex shrink-0 items-center justify-between text-xs text-secondary">
                  <span>{i18nService.t('authCreditsRemaining')}</span>
                </div>

                {viewModel.status === HomeCreditsDisplayStatus.Unavailable ? (
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="mt-1.5 inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start text-xs font-medium text-secondary transition-colors hover:text-foreground"
                  >
                    <span>{i18nService.t('authCreditsUnavailableRetry')}</span>
                  </button>
                ) : (
                  <>
                    {quota?.quotaWindows ? (
                  <div className="mt-2 space-y-3">
                    {[
                      { label: '5-Hour Limit', win: quota.quotaWindows.fiveHour },
                      { label: 'Weekly Limit', win: quota.quotaWindows.weekly },
                    ].map(({ label, win }) => {
                      const usedPct = Math.max(0, Math.min(100, 100 - win.remainingPercent));
                      const exhausted = win.remainingPercent <= 0;
                      const resetLabel = win.resetsAt
                        ? (() => {
                            const diffMs = Math.max(0, new Date(win.resetsAt).getTime() - Date.now());
                            const mins = Math.ceil(diffMs / 60_000);
                            if (mins < 60) return `Resets in ${mins}m`;
                            const hrs = Math.floor(mins / 60);
                            if (hrs < 24) return `Resets in ${hrs}h ${mins % 60}m`;
                            const days = Math.floor(hrs / 24);
                            return `Resets in ${days}d ${hrs % 24}h`;
                          })()
                        : null;
                      return (
                        <div key={label}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground">{label}</span>
                            <span className={`tabular-nums font-medium ${exhausted ? 'text-red-500' : 'text-secondary'}`}>
                              {win.remainingPercent}% left
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-valuenow={usedPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-raised"
                          >
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                exhausted ? 'bg-red-500' : 'bg-primary'
                              }`}
                              style={{ width: `${usedPct}%` }}
                            />
                          </div>
                          {resetLabel && (
                            <div className="mt-1 text-[11px] text-secondary">{resetLabel}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <div className="mt-1 flex shrink-0 items-baseline gap-1 tabular-nums">
                      <span className="text-xl font-semibold text-foreground">
                        {viewModel.exactText}
                      </span>
                      <span className="text-xs text-secondary">
                        {viewModel.limitText !== null
                          ? `/ ${viewModel.limitText} ${i18nService.t('authCreditsUnit')}`
                          : i18nService.t('authCreditsUnit')}
                      </span>
                    </div>

                    {progressPercent !== null && viewModel.usedText !== null && viewModel.limitText !== null && (
                      <div className="mt-2.5">
                        <div
                          role="progressbar"
                          aria-valuenow={progressPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised"
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              viewModel.limitReached ? 'bg-red-500' : 'bg-primary'
                            }`}
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-secondary tabular-nums">
                          <span>
                            {i18nService.t('usageMeterUsedOfLimit')
                              .replace('{used}', viewModel.usedText)
                              .replace('{limit}', viewModel.limitText)}
                          </span>
                          <span>{progressPercent}%</span>
                        </div>
                      </div>
                    )}
                  </>
                )}

                    {viewModel.limitReached && (
                      <div
                        role="status"
                        className="mt-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-xs text-red-600 dark:text-red-400"
                      >
                        <div className="font-semibold">{i18nService.t('usageLimitReachedTitle')}</div>
                        <div className="mt-0.5 text-[11px] opacity-90">
                          {i18nService.t('usageLimitReachedDescription')}
                        </div>
                      </div>
                    )}

                    {(viewModel.mode === HomeCreditsMode.Personal && (viewModel.limitReached || viewModel.exactText === '0' || quota?.subscriptionStatus === 'free' || !quota?.subscriptionStatus)) && (
                      <button
                        type="button"
                        onClick={() => {
                          const url = getPortalBillingUrl();
                          if (window.electron?.shell?.openExternal) {
                            void window.electron.shell.openExternal(url);
                          } else {
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }
                        }}
                        className="mt-2.5 w-full rounded-lg bg-primary px-3 py-1.5 text-center text-xs font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        {viewModel.limitReached ? 'Buy Credits or Upgrade Plan' : 'Upgrade Plan / Buy Credits'}
                      </button>
                    )}
                  </>
                )}

                {viewModel.mode === HomeCreditsMode.Personal && viewModel.creditItems.length > 0 && (
                  <div className="mt-3 flex min-h-0 flex-col border-t border-dashed border-border pt-2.5">
                    <div className="-mr-1.5 max-h-60 min-h-0 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain pr-1.5">
                      {viewModel.creditItems.map((item, index) => {
                        const label = (isEn ? item.labelEn : item.label) || item.label || item.labelEn;
                        const expiry = formatCreditExpiryDate(item.expiresAt);
                        return (
                          <div
                            key={`${item.type}:${label}:${item.expiresAt ?? 'none'}:${index}`}
                            className="flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-foreground/90">{label}</div>
                              {expiry && (
                                <div className="text-[10px] text-secondary">
                                  {i18nService.t('authExpiresAt')} {expiry}
                                </div>
                              )}
                            </div>
                            <span className="shrink-0 font-medium text-foreground tabular-nums">
                              {formatExactCredits(item.creditsRemaining)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default HomeCreditsBadge;
