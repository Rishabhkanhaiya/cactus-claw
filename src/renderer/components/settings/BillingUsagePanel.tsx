import React from 'react';

import type { DesktopBillingSummary } from '../../services/billing';

interface BillingUsagePanelProps {
  summary: DesktopBillingSummary | null;
  onUpgrade?: (planId: 'pro' | 'team') => void;
}

export const BillingUsagePanel: React.FC<BillingUsagePanelProps> = ({ summary, onUpgrade }) => {
  if (!summary) {
    return (
      <div className="rounded-xl border border-border bg-surface-raised/50 p-4 text-xs text-secondary">
        Sign in to your CactusClaw account to view plan usage, credits, and invoices.
      </div>
    );
  }

  const balanceUsd = (summary.creditBalanceMicros / 1_000_000).toFixed(2);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-raised/50 p-4 text-xs">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-foreground">Plan: {summary.planId.toUpperCase()}</p>
          <p className="text-secondary">Status: {summary.subscriptionStatus}</p>
        </div>
        <p className="font-semibold text-foreground">Balance: ${balanceUsd}</p>
      </div>
      {onUpgrade && summary.planId === 'free' && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onUpgrade('pro')}
            className="rounded-lg bg-primary px-3 py-1.5 font-medium text-white"
          >
            Upgrade to Pro
          </button>
          <button
            type="button"
            onClick={() => onUpgrade('team')}
            className="rounded-lg border border-border px-3 py-1.5 font-medium text-foreground"
          >
            Upgrade to Team
          </button>
        </div>
      )}
    </div>
  );
};
