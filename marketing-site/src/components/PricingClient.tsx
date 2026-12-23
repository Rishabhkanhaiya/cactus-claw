import Link from 'next/link';
import { Check, Clock } from 'lucide-react';
import { FaqAccordion, type FaqItem } from '@/components/FaqAccordion';
import { PLANS_CONFIG } from '@/lib/plans';

const PRICING_FAQS: FaqItem[] = [
  {
    q: 'Is billing live yet?',
    a: 'Self-serve checkout is unavailable. Contact us for current pricing or to discuss an upgrade.',
  },
  {
    q: 'How do credits work?',
    a: 'Every task uses credits based on the AI model and workload size. Your account enforces a monthly credit cap so requests stop cleanly at your limit with no surprise overages.',
  },
  {
    q: 'When will top-up packs and Team seat management launch?',
    a: 'Top-up credit packs, shared Team credit pools, seat management, and organization audit logs are coming soon and are not active yet.',
  },
  {
    q: 'How do I start with an invite code?',
    a: 'If you already have an invite code, visit the sign-up page to create your account and verify your email.',
  },
];

const MATRIX = [
  { label: 'Windows desktop app', free: 'Included', pro: 'Included', team: 'Included', custom: 'Included' },
  { label: 'Usage unit', free: 'Starter credits', pro: 'Monthly credits', team: 'Credits (contact us)', custom: 'Custom' },
  { label: 'Hard monthly usage cap', free: 'Fixed starter cap', pro: 'Enforced', team: 'Enforced', custom: 'Custom' },
  { label: 'Top-up credit packs', free: '—', pro: 'Coming soon', team: 'Coming soon', custom: 'Custom' },
  { label: 'Seat management & shared pool', free: '—', pro: '—', team: 'Coming soon', custom: 'On request' },
  { label: 'Organization audit logs', free: '—', pro: '—', team: 'Coming soon', custom: 'On request' },
];

export function PricingClient() {
  return (
    <>
      <section className="bg-gradient-to-b from-[#FFFFFF] to-[#F5F8FD] py-[56px] md:py-[96px]">
        <div className="mx-auto max-w-[1320px] px-5 md:px-8">
          <div className="mx-auto max-w-[60ch] text-center">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">
              Pricing
            </p>
            <h1 className="mt-3 text-[34px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0F1B33] md:text-[48px]">
              Plans for individuals and organizations
            </h1>
            <p className="mt-4 text-[18px] leading-[1.65] text-[#44506A]">
              Compare the Windows app plans and usage limits. Contact us for pricing and upgrades while self-serve checkout is unavailable.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PLANS_CONFIG.plans.map((plan) => (
              <article
                key={plan.id}
                className={`flex flex-col rounded-[24px] bg-white p-6 ${
                  plan.highlight
                    ? 'border-2 border-[#2F6FED] shadow-[0_8px_24px_rgba(47,111,237,0.12)]'
                    : 'border border-[#E3E9F3] shadow-[0_8px_24px_rgba(15,27,51,0.05)]'
                }`}
              >
                <div className="flex min-h-[30px] items-center justify-between gap-2">
                  <h2 className="text-[20px] font-bold text-[#0F1B33]">{plan.name}</h2>
                  {plan.highlight && (
                    <span className="rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-[12px] font-semibold text-[#2F6FED]">
                      Popular
                    </span>
                  )}
                </div>

                <p className="mt-3 min-h-[4.8em] text-[15px] leading-[1.6] text-[#44506A]">
                  {plan.tagline}
                </p>

                <div className="mt-2 min-h-[82px]">
                  <p className="text-[18px] font-bold leading-[1.3] text-[#0F1B33]">
                    {plan.pricingDisplay}
                  </p>
                  <p className="mt-1 text-[13px] text-[#64748B]">{plan.billingCycleLabel}</p>
                </div>

                {plan.ctaHref.startsWith('/portal') ? (
                  <a
                    href={plan.ctaHref}
                    className={`mt-5 flex h-[48px] w-full items-center justify-center whitespace-nowrap rounded-full px-5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2 ${
                      plan.highlight
                        ? 'bg-[#101419] text-white hover:bg-[#2b3540]'
                        : 'border border-[#344353]/45 bg-white text-[#101419] hover:bg-[#f4f8ff]'
                    }`}
                  >
                    {plan.id === 'free' ? 'Get started' : plan.ctaLabel}
                  </a>
                ) : (
                  <Link
                    href={plan.ctaHref}
                    className={`mt-5 flex h-[48px] w-full items-center justify-center whitespace-nowrap rounded-full px-5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2 ${
                      plan.highlight
                        ? 'bg-[#101419] text-white hover:bg-[#2b3540]'
                        : 'border border-[#344353]/45 bg-white text-[#101419] hover:bg-[#f4f8ff]'
                    }`}
                  >
                    {plan.id === 'custom' ? 'Contact sales' : plan.ctaLabel}
                  </Link>
                )}

                <hr className="my-6 border-t border-[#E3E9F3]" />

                <ul className="space-y-3 text-[14px] text-[#44506A]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2CC5B4]" strokeWidth={2} aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                  {plan.comingSoonFeatures.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-[#64748B]">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" strokeWidth={1.75} aria-hidden="true" />
                      <span>{feat} (coming soon)</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How Credits Work */}
      <section className="border-t border-[#E3E9F3] bg-[#FFFFFF] py-[56px] md:py-[96px]">
        <div className="mx-auto max-w-[1320px] px-5 md:px-8">
          <div className="max-w-[60ch]">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">
              Usage &amp; Limits
            </p>
            <h2 className="mt-3 text-[26px] font-bold leading-[1.2] text-[#0F1B33] md:text-[36px]">
              How credits work
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-4">
            <div className="rounded-[12px] border border-[#E3E9F3] bg-[#F5F8FD] p-6">
              <h3 className="text-[18px] font-semibold text-[#0F1B33]">What a credit is</h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[#44506A]">
                Credits measure the AI work used to complete your spreadsheets, decks, and research tasks.
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E3E9F3] bg-[#F5F8FD] p-6">
              <h3 className="text-[18px] font-semibold text-[#0F1B33]">When you hit the limit</h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[#44506A]">
                New AI tasks pause cleanly at your plan cap so you never run up unexpected charges.
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E3E9F3] bg-[#F5F8FD] p-6">
              <h3 className="text-[18px] font-semibold text-[#0F1B33]">Top-ups (coming soon)</h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[#44506A]">
                Optional credit top-up packs will be available once self-serve billing opens.
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E3E9F3] bg-[#F5F8FD] p-6">
              <h3 className="text-[18px] font-semibold text-[#0F1B33]">Reset &amp; expiry</h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-[#44506A]">
                Monthly plan allowances reset each billing cycle. Final credit amounts will be confirmed before billing opens.
              </p>
            </div>
          </div>

          <h2 className="mt-16 text-[26px] font-bold leading-[1.2] text-[#0F1B33] md:text-[36px]">
            Plan comparison
          </h2>
          <div className="mt-8 overflow-x-auto rounded-[12px] border border-[#E3E9F3] bg-[#FFFFFF] shadow-[0_8px_24px_rgba(15,27,51,0.05)]">
            <table className="w-full min-w-[680px] border-collapse text-left text-[15px]">
              <thead>
                <tr className="border-b border-[#E3E9F3] bg-[#F5F8FD] text-[13px] font-semibold uppercase tracking-[0.06em] text-[#44506A]">
                  <th className="px-6 py-4">Feature</th>
                  <th className="px-6 py-4">Free Trial</th>
                  <th className="px-6 py-4 text-[#2F6FED]">Pro</th>
                  <th className="px-6 py-4">Team</th>
                  <th className="px-6 py-4">Custom</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E9F3]">
                {MATRIX.map((row) => (
                  <tr key={row.label} className="hover:bg-[#F5F8FD]/60">
                    <td className="px-6 py-4 font-semibold text-[#0F1B33]">{row.label}</td>
                    <td className="px-6 py-4 text-[#44506A]">{row.free}</td>
                    <td className="px-6 py-4 text-[#44506A]">{row.pro}</td>
                    <td className="px-6 py-4 text-[#44506A]">{row.team}</td>
                    <td className="px-6 py-4 text-[#44506A]">{row.custom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <FaqAccordion items={PRICING_FAQS} heading="Pricing and billing questions" />
    </>
  );
}
