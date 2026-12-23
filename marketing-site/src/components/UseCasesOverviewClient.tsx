'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Sparkles } from 'lucide-react';
import { UseCaseIcon } from '@/components/UseCaseIcon';
import { ROLE_USE_CASES, USE_CASES, WORKFLOW_USE_CASES, type UseCaseCategory } from '@/lib/useCasesData';

type FilterTab = 'all' | UseCaseCategory;

const TABS: Array<{ id: FilterTab; label: string; count: number }> = [
  { id: 'all', label: 'All use cases', count: USE_CASES.length },
  { id: 'workflow', label: 'Workflows & deliverables', count: WORKFLOW_USE_CASES.length },
  { id: 'role', label: 'Teams & roles', count: ROLE_USE_CASES.length },
];

export function UseCasesOverviewClient() {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const filtered =
    activeTab === 'all'
      ? USE_CASES
      : USE_CASES.filter((item) => item.category === activeTab);

  return (
    <MotionConfig reducedMotion="user">
      <section className="mx-auto max-w-[1320px] px-5 py-16 md:px-8 md:py-24">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-[820px] text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-white bg-white px-4 py-1.5 text-xs font-semibold tracking-wide text-[#24467d] shadow-xs">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Built for every team
          </span>
          <h1 className="mt-4 text-balance text-5xl font-medium leading-[0.96] tracking-[-0.06em] text-[#101419] md:text-7xl">
            What will you work on?
          </h1>
          <p className="mx-auto mt-5 max-w-[60ch] text-lg leading-relaxed text-[#303942]">
            Explore dedicated workflows and role playbooks. Every use case shows what to start with, how CactusClaw prepares the draft, and what to verify before sharing.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/download"
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#101419] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540]"
            >
              Download CactusClaw <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/docs/your-first-task"
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#344353]/35 bg-white px-6 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
            >
              Quickstart docs
            </Link>
          </div>
        </motion.div>

        {/* Filter tabs with animated pill */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12 }}
          className="mt-12 flex justify-center"
        >
          <div
            role="tablist"
            aria-label="Filter use cases"
            className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white bg-white p-1.5 shadow-[0_8px_24px_#223b6010]"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#24467d] ${
                    selected ? 'text-white' : 'text-[#243242] hover:text-[#101419]'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="usecase-filter-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-[#101419]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2">
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        selected ? 'bg-white/20 text-white' : 'bg-[#7299b8]/20 text-[#24467d]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Animated grid of dedicated use-case cards */}
        <motion.div
          layout
          className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {filtered.map((item, idx) => (
              <motion.article
                key={item.slug}
                layout
                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: {
                    duration: 0.3,
                    delay: Math.min(idx * 0.03, 0.22),
                    ease: [0.22, 1, 0.36, 1],
                  },
                }}
                exit={{
                  opacity: 0,
                  scale: 0.96,
                  transition: { duration: 0.14, delay: 0 },
                }}
                whileHover={{ y: -4 }}
                className="group relative flex flex-col justify-between rounded-[24px] border border-white bg-white p-6 shadow-[0_12px_36px_#223b6010] transition-shadow hover:shadow-[0_20px_48px_#223b601c]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-11 place-items-center rounded-2xl bg-[#d6e9fa] text-[#24467d] transition-transform duration-200 group-hover:scale-105">
                      <UseCaseIcon name={item.iconName} className="size-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-[#e3effa] px-3 py-1 text-xs font-semibold text-[#24467d]">
                      {item.categoryLabel}
                    </span>
                  </div>

                  <h2 className="mt-5 text-xl font-semibold tracking-tight text-[#101419]">
                    <Link
                      href={`/use-cases/${item.slug}`}
                      className="after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      {item.title}
                    </Link>
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#303942]">
                    {item.summary}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#879dbe28] pt-4 text-sm font-semibold text-[#24467d]">
                  <span>Explore workflow</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45 }}
          className="mt-14 flex flex-col items-center justify-between gap-6 rounded-[28px] border border-white bg-white p-8 shadow-[0_16px_48px_#223b6012] md:flex-row md:p-10"
        >
          <div className="max-w-[54ch]">
            <h2 className="text-2xl font-semibold tracking-tight text-[#101419] md:text-3xl">
              Not sure where to start?
            </h2>
            <p className="mt-2 text-base leading-relaxed text-[#303942]">
              Follow our 5-minute quickstart guide to run your first task on local files and inspect the output in your workspace.
            </p>
          </div>
          <Link
            href="/docs/your-first-task"
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[#101419] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540]"
          >
            Learn to run your first task <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </motion.div>
      </section>
    </MotionConfig>
  );
}
