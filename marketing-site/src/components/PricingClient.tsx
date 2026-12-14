'use client';

import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

const TIERS = [
  {
    name: 'Free / Trial',
    monthly: 0,
    annual: 0,
    desc: 'For trying the workspace and local skills.',
    cta: 'Start Free',
    highlight: false,
  },
  {
    name: 'Pro',
    monthly: 20,
    annual: 16,
    desc: 'For individual builders shipping daily with frontier models.',
    cta: 'Sign Up for Pro',
    highlight: true,
  },
  {
    name: 'Team',
    monthly: 49,
    annual: 39,
    desc: 'Per-seat governance, higher quotas, and team auditability.',
    cta: 'Sign Up for Team',
    highlight: false,
  },
];

const MATRIX = [
  { label: 'Local workspace & skills', free: 'Included', pro: 'Included', team: 'Included' },
  { label: 'Server-side AI proxy (no BYO keys)', free: 'Starter quota', pro: 'Full access', team: 'Priority + higher RPM' },
  { label: 'Model allow-list', free: 'Standard models', pro: 'Frontier models', team: 'All approved models' },
  { label: 'Hard monthly spend cap', free: 'Fixed trial cap', pro: 'Configurable', team: 'Per-seat + org cap' },
  { label: 'Prompt content logging', free: 'Zero logging', pro: 'Zero logging', team: 'Zero logging' },
  { label: 'Admin console & audit logs', free: false, pro: false, team: true },
];

export function PricingClient() {
  const [annual, setAnnual] = useState(false);

  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
            Pricing
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
            Predictable plans with hard spend caps.
          </h1>
          <p className="mt-4 text-base text-[#B4C0D0]">
            All plans route through our server-side proxy. Checkout &amp; self-serve billing are{' '}
            <span className="font-semibold text-[#F59E0B]">Coming soon</span> — sign up to reserve your account.
          </p>
        </div>

        <div className="inline-flex items-center gap-3 rounded-xl border border-[#222C3C] bg-[#11161F] p-1.5">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              !annual ? 'bg-[#22C55E] text-[#052E16]' : 'text-[#B4C0D0] hover:text-[#F5F7FA]'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              annual ? 'bg-[#22C55E] text-[#052E16]' : 'text-[#B4C0D0] hover:text-[#F5F7FA]'
            }`}
          >
            Annual
            <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#090C10]">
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
              className={`flex flex-col rounded-2xl border p-8 ${
                tier.highlight
                  ? 'border-[#22C55E] bg-[#11161F] shadow-xl shadow-[#22C55E]/5'
                  : 'border-[#222C3C] bg-[#11161F]'
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-[#F5F7FA]">{tier.name}</h2>
                {tier.highlight && (
                  <span className="rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#22C55E]">
                    Most Popular
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-[#B4C0D0]">{tier.desc}</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-display text-4xl font-bold text-[#F5F7FA]">${price}</span>
                <span className="text-sm text-[#8B98AB]">
                  {tier.name === 'Team' ? '/seat/mo' : '/mo'}
                  {annual && price > 0 ? ' (billed annually — Coming soon)' : ''}
                </span>
              </div>

              <a
                href={SITE_CONFIG.portalUrl}
                className={`mt-8 block rounded-lg py-3 text-center text-sm font-semibold transition-colors ${
                  tier.highlight
                    ? 'bg-[#22C55E] text-[#052E16] hover:bg-[#4ADE80]'
                    : 'border border-[#222C3C] bg-[#18202C] text-[#F5F7FA] hover:border-[#37465E]'
                }`}
              >
                {tier.cta}
              </a>
            </div>
          );
        })}
      </div>

      {/* Feature Diff Table */}
      <div className="mt-16 overflow-x-auto rounded-xl border border-[#222C3C] bg-[#11161F]">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#222C3C] bg-[#18202C] text-xs uppercase tracking-wider text-[#8B98AB]">
              <th className="px-5 py-4">Feature</th>
              <th className="px-5 py-4">Free / Trial</th>
              <th className="px-5 py-4 text-[#22C55E]">Pro</th>
              <th className="px-5 py-4 text-[#F59E0B]">Team</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222C3C]">
            {MATRIX.map((row) => (
              <tr key={row.label}>
                <td className="px-5 py-4 font-medium text-[#F5F7FA]">{row.label}</td>
                {[row.free, row.pro, row.team].map((val, idx) => (
                  <td key={idx} className="px-5 py-4 text-[#B4C0D0]">
                    {typeof val === 'boolean' ? (
                      val ? <Check className="h-4 w-4 text-[#22C55E]" /> : <Minus className="h-4 w-4 text-[#8B98AB]" />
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
  );
}
