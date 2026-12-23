'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Check, Download } from 'lucide-react';
import { PLANS_CONFIG } from '@/lib/plans';

type PlansTab = 'individual' | 'business';

export function HomePlansSection() {
  const [tab, setTab] = useState<PlansTab>('individual');

  const freePlan = PLANS_CONFIG.plans.find((p) => p.id === 'free');
  const proPlan = PLANS_CONFIG.plans.find((p) => p.id === 'pro');
  const teamPlan = PLANS_CONFIG.plans.find((p) => p.id === 'team');
  const customPlan = PLANS_CONFIG.plans.find((p) => p.id === 'custom');

  const individualCards = [freePlan, proPlan, teamPlan].filter(
    (p): p is NonNullable<typeof p> => Boolean(p),
  );

  const businessCards = [
    teamPlan
      ? {
          id: 'team',
          eyebrow: 'For teams',
          name: teamPlan.name,
          subtitle: teamPlan.pricingDisplay,
          tagline: teamPlan.tagline,
          features: teamPlan.features.slice(0, 3),
          ctaLabel: teamPlan.ctaLabel,
          ctaHref: teamPlan.ctaHref,
        }
      : null,
    customPlan
      ? {
          id: 'custom',
          eyebrow: 'Custom builds',
          name: customPlan.name,
          subtitle: customPlan.pricingDisplay,
          tagline: customPlan.tagline,
          features: customPlan.features.slice(0, 3),
          ctaLabel: 'Contact sales',
          ctaHref: customPlan.ctaHref,
        }
      : null,
    {
      id: 'enterprise',
      eyebrow: 'Governance & DPA',
      name: 'Enterprise',
      subtitle: 'Local-first controls',
      tagline: 'Review how CactusClaw handles local files, permissions, and data protection.',
      features: [
        'Workspace files stay on your Windows machine',
        'Data Processing Addendum (DPA) available',
        'Dedicated onboarding & team support',
      ],
      ctaLabel: 'Explore enterprise',
      ctaHref: '/enterprise',
    },
  ].filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <MotionConfig reducedMotion="user">
      <section aria-labelledby="home-plans-heading" className="mx-auto max-w-[1320px] px-5 py-16 md:px-8 md:py-24">
        <div className="text-center">
          <h2
            id="home-plans-heading"
            className="text-4xl font-medium tracking-[-0.05em] text-[#101419] sm:text-5xl"
          >
            Plans
          </h2>

          <div className="mt-6 flex justify-center">
            <div
              role="tablist"
              aria-label="Plan category"
              className="inline-flex items-center gap-1 rounded-full border border-[#879dbe45] bg-white p-1 shadow-[0_4px_16px_#223b600d]"
            >
              {[
                { id: 'individual' as const, label: 'Individual' },
                { id: 'business' as const, label: 'Business' },
              ].map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`relative rounded-full px-5 py-1.5 text-sm font-medium transition-colors ${
                      active ? 'text-white' : 'text-[#243242] hover:text-[#101419]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="home-plans-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-[#101419]"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {tab === 'individual' ? (
            <motion.div
              key="individual"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
              transition={{ duration: 0.25 }}
              className="mt-10 grid gap-5 lg:grid-cols-3"
            >
              {individualCards.map((plan) => {
                const ctaText =
                  plan.id === 'free'
                    ? 'Get started'
                    : plan.id === 'pro'
                      ? plan.ctaLabel
                      : plan.ctaLabel;
                const isPortal = plan.ctaHref.startsWith('/portal');
                const eyebrow =
                  plan.id === 'free'
                    ? 'Starter allowance'
                    : plan.id === 'pro'
                      ? 'For daily work'
                      : 'For teams';

                return (
                  <article
                    key={plan.id}
                    className="flex flex-col justify-between rounded-[22px] border border-white bg-white p-6 shadow-[0_12px_32px_#223b600f] sm:p-7"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#526075]">{eyebrow}</p>
                      <h3 className="mt-1.5 text-2xl font-medium tracking-tight text-[#101419]">
                        {plan.name}
                      </h3>
                      <p className="mt-1 text-sm font-semibold text-[#24467d]">
                        {plan.pricingDisplay}
                      </p>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#303942]">
                        {plan.tagline}
                      </p>

                      <hr className="my-5 border-t border-[#879dbe28]" />

                      <ul className="space-y-2.5 text-sm text-[#303942]">
                        {plan.features.slice(0, 3).map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="mt-0.5 size-4 shrink-0 text-[#138a7c]" aria-hidden="true" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6">
                      {isPortal ? (
                        <a
                          href={plan.ctaHref}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#344353]/35 bg-white px-5 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
                        >
                          {ctaText}
                        </a>
                      ) : (
                        <Link
                          href={plan.ctaHref}
                          className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#344353]/35 bg-white px-5 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
                        >
                          {ctaText}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </motion.div>
          ) : (
            <motion.div
              key="business"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
              transition={{ duration: 0.25 }}
              className="mt-10 grid gap-5 lg:grid-cols-3"
            >
              {businessCards.map((card) => (
                <article
                  key={card.id}
                  className="flex flex-col justify-between rounded-[22px] border border-white bg-white p-6 shadow-[0_12px_32px_#223b600f] sm:p-7"
                >
                  <div>
                    <p className="text-xs font-medium text-[#526075]">{card.eyebrow}</p>
                    <h3 className="mt-1.5 text-2xl font-medium tracking-tight text-[#101419]">
                      {card.name}
                    </h3>
                    <p className="mt-1 text-sm font-semibold text-[#24467d]">{card.subtitle}</p>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#303942]">{card.tagline}</p>

                    <hr className="my-5 border-t border-[#879dbe28]" />

                    <ul className="space-y-2.5 text-sm text-[#303942]">
                      {card.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 size-4 shrink-0 text-[#138a7c]" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6">
                    <Link
                      href={card.ctaHref}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#344353]/35 bg-white/80 px-5 text-sm font-semibold text-[#101419] transition-colors hover:bg-white"
                    >
                      {card.ctaLabel}
                    </Link>
                  </div>
                </article>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/download"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#101419] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540]"
          >
            Download <Download className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href="/pricing"
            className="inline-flex min-h-11 items-center rounded-full border border-[#344353]/35 bg-white px-6 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
          >
            Plans and pricing
          </Link>
        </div>
      </section>
    </MotionConfig>
  );
}
