'use client';

import { useState } from 'react';
import { Minus } from 'lucide-react';
import { CheckBadge } from '@/components/CheckBadge';
import { SITE_CONFIG } from '@/lib/siteConfig';

const TIERS = [
  {
    name: 'Free / Trial',
    monthly: 0,
    annual: 0,
    desc: 'Try the workspace and local skills.',
    cta: 'Start Free',
    highlight: false,
  },
  {
    name: 'Pro',
    monthly: 20,
    annual: 16,
    desc: 'For builders shipping daily with frontier models.',
    cta: 'Sign Up for Pro',
    highlight: true,
  },
  {
    name: 'Team',
    monthly: 49,
    annual: 39,
    desc: 'Per-seat governance, higher quotas, and audit logs.',
    cta: 'Sign Up for Team',
    highlight: false,
  },
];

const MATRIX = [
  { label: 'Local workspace & skills', free: 'Included', pro: 'Included', team: 'Included' },
  { label: 'Server-side AI proxy', free: 'Starter quota', pro: 'Full access', team: 'Priority + higher RPM' },
  { label: 'Model allow-list', free: 'Standard models', pro: 'Frontier models', team: 'All approved models' },
  { label: 'Hard monthly spend cap', free: 'Fixed trial cap', pro: 'Configurable', team: 'Per-seat + org cap' },
  { label: 'Prompt content logging', free: 'Zero logging', pro: 'Zero logging', team: 'Zero logging' },
  { label: 'Admin console & audit logs', free: false, pro: false, team: true },
];

export function PricingClient() {
  const [annual, setAnnual] = useState(false);

  return (
    <>
      <section className="bg-[#FAFAF8] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
                Pricing
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl">
                Predictable plans with hard spend caps.
              </h1>
              <p className="mt-4 text-base text-[#5B6168]">
                Self-serve checkout is{' '}
                <span className="font-semibold text-[#C2592B]">Coming soon</span> — sign up to reserve your account.
              </p>
            </div>

            <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-[#E7E9E4] bg-white p-1.5 shadow-xs">
              <button
                type="button"
                onClick={() => setAnnual(false)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  !annual ? 'bg-[#1E8E4F] text-white' : 'text-[#5B6168] hover:text-[#14171A]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnual(true)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  annual ? 'bg-[#1E8E4F] text-white' : 'text-[#5B6168] hover:text-[#14171A]'
                }`}
              >
                Annual
                <span className="rounded-full bg-[#C2592B] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                  SAVE 20%
                </span>
              </button>
            </div>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {TIERS.map((tier) => {
              const price = annual ? tier.annual : tier.monthly;
              return (
                <div
                  key={tier.name}
                  className={`flex flex-col rounded-2xl border bg-white p-8 shadow-[0_1px_3px_rgba(20,23,26,0.06)] transition-transform duration-150 hover:-translate-y-0.5 ${
                    tier.highlight ? 'border-[#1E8E4F] ring-1 ring-[#1E8E4F]/20' : 'border-[#E7E9E4]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold text-[#14171A]">{tier.name}</h2>
                    {tier.highlight && (
                      <span className="rounded-full bg-[#1E8E4F]/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1E8E4F]">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[#5B6168]">{tier.desc}</p>
                  <div className="mt-6 flex items-baseline gap-1">
                    <span className="font-display text-4xl font-bold text-[#14171A]">${price}</span>
                    <span className="text-sm text-[#5B6168]">
                      {tier.name === 'Team' ? '/seat/mo' : '/mo'}
                      {annual && price > 0 ? ' (billed annually — Coming soon)' : ''}
                    </span>
                  </div>

                  <a
                    href={SITE_CONFIG.portalUrl}
                    className={`mt-8 flex h-11 items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                      tier.highlight
                        ? 'bg-[#1E8E4F] text-white hover:bg-[#17723F]'
                        : 'border border-[#E7E9E4] bg-[#FAFAF8] text-[#14171A] hover:bg-[#F2F3EF]'
                    }`}
                  >
                    {tier.cta}
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-t border-[#E7E9E4] bg-white py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <h2 className="font-display text-2xl font-bold text-[#14171A]">Feature comparison</h2>
          <div className="mt-6 overflow-x-auto rounded-xl border border-[#E7E9E4] bg-white shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E7E9E4] bg-[#F2F3EF] text-xs uppercase tracking-wider text-[#5B6168]">
                  <th className="px-5 py-4">Feature</th>
                  <th className="px-5 py-4">Free / Trial</th>
                  <th className="px-5 py-4 text-[#1E8E4F]">Pro</th>
                  <th className="px-5 py-4 text-[#C2592B]">Team</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9E4]">
                {MATRIX.map((row) => (
                  <tr key={row.label} className="hover:bg-[#FAFAF8]">
                    <td className="px-5 py-4 font-medium text-[#14171A]">{row.label}</td>
                    {[row.free, row.pro, row.team].map((val, idx) => (
                      <td key={idx} className="px-5 py-4 text-[#5B6168]">
                        {typeof val === 'boolean' ? (
                          val ? <CheckBadge /> : <Minus className="h-4 w-4 text-[#5B6168]" />
                        ) : (
                          val
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
