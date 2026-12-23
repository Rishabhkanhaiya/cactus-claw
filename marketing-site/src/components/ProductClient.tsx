'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FolderCheck,
  FolderKanban,
  Layers,
  Plus,
  Presentation,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

type HeroTabId = 'spreadsheets' | 'presentations' | 'research' | 'everyday';

interface HeroTabData {
  id: HeroTabId;
  label: string;
  icon: typeof FileSpreadsheet;
  files: string[];
  prompt: string;
  steps: string[];
  outputName: string;
  outputBadge: string;
  rows: Array<{ col1: string; col2: string; col3: string; highlight?: boolean }>;
  columns: [string, string, string];
  examples: string[];
  checks: string[];
  useCaseSlug: string;
}

const HERO_TABS: HeroTabData[] = [
  {
    id: 'spreadsheets',
    label: 'Spreadsheets',
    icon: FileSpreadsheet,
    files: ['sales_q4.csv', 'expenses_dec.xlsx', 'cost_centers.csv'],
    prompt: 'Combine these exports into a reconciled workbook with regional totals and flag variances over 5%.',
    steps: [
      'Normalized 1,420 ledger rows across 4 regions',
      'Built Regional_Summary with dynamic SUMIFS formulas',
      'Isolated 3 cost-center variances in Exceptions tab',
    ],
    outputName: 'Q4_Close_Reconciled.xlsx',
    outputBadge: '18 formulas verified',
    columns: ['Region', 'Net Revenue', 'Variance'],
    rows: [
      { col1: 'North America', col2: '$482,900', col3: '+2.4% OK' },
      { col1: 'EMEA', col2: '$318,450', col3: '+1.1% OK' },
      { col1: 'APAC', col2: '$204,120', col3: '-6.8% Flagged', highlight: true },
      { col1: 'LATAM', col2: '$119,800', col3: '+0.9% OK' },
    ],
    examples: [
      'Clean this sales export, remove duplicate rows, and summarize revenue by region.',
      'Combine three monthly expense sheets into one workbook with variance formulas.',
      'Build a weighted vendor comparison matrix from these pricing notes.',
    ],
    checks: [
      'Click key total cells to confirm formulas reference the expected ranges.',
      'Compare row counts against your source CSV before sharing.',
    ],
    useCaseSlug: 'spreadsheets-and-reporting',
  },
  {
    id: 'presentations',
    label: 'Presentations',
    icon: Presentation,
    files: ['kpi_q4.xlsx', 'account_notes.md', 'brand_template.pptx'],
    prompt: 'Draft a six-slide quarterly business review from this KPI workbook with speaker notes.',
    steps: [
      'Extracted 6 core KPI series & QoQ deltas',
      'Structured slide sequence with executive takeaways',
      'Added speaker notes & source cell references',
    ],
    outputName: 'Q4_Executive_Review.pptx',
    outputBadge: '6 slides drafted',
    columns: ['Slide', 'Section', 'Key Metric'],
    rows: [
      { col1: '01–02', col2: 'Executive Summary', col3: '+18.4% YoY ARR', highlight: true },
      { col1: '03', col2: 'Regional Mix', col3: 'NA 43% · EMEA 28%' },
      { col1: '04', col2: 'Retention & NRR', col3: '112% Net Retention' },
      { col1: '05–06', col2: 'Q1 Priorities', col3: '4 Action Owners' },
    ],
    examples: [
      'Make a six-slide quarterly review from this KPI workbook.',
      'Turn these executive notes into a clean strategy deck with clear section titles.',
      'Reformat this rough draft presentation into consistent slide layouts.',
    ],
    checks: [
      'Verify every chart number and percentage against your source workbook.',
      'Review speaker notes and slide titles for client tone.',
    ],
    useCaseSlug: 'presentations-and-decks',
  },
  {
    id: 'research',
    label: 'Sourced Research',
    icon: Search,
    files: ['competitor_urls.txt', 'brief_template.md'],
    prompt: 'Compare our three main competitors’ public pricing tiers and summarize key differentiators with links.',
    steps: [
      'Fetched public pricing & docs pages',
      'Extracted tier limits, seat minimums & SSO gates',
      'Attached clickable source URLs to every claim',
    ],
    outputName: 'Competitor_Pricing_Brief.md',
    outputBadge: '12 sources cited',
    columns: ['Vendor', 'Entry Tier', 'Source Status'],
    rows: [
      { col1: 'Vendor A', col2: '$24 / seat / mo', col3: 'Verified · 2 links' },
      { col1: 'Vendor B', col2: '$30 / seat / mo', col3: 'Verified · 3 links' },
      { col1: 'Vendor C', col2: 'Custom Enterprise', col3: 'Updated Dec 2026', highlight: true },
      { col1: 'Summary', col2: '4-table matrix', col3: 'Ready for review' },
    ],
    examples: [
      'Compare our three main competitors’ public pricing tiers, with source links.',
      'Summarize recent state privacy requirements relevant to B2B SaaS, citing official pages.',
      'Create a one-page company briefing from public filings and product pages.',
    ],
    checks: [
      'Open the cited URLs alongside each claim to confirm accuracy and date.',
      'Treat summaries as research drafts rather than legal or financial advice.',
    ],
    useCaseSlug: 'sourced-research-and-briefs',
  },
  {
    id: 'everyday',
    label: 'Everyday Tasks',
    icon: FolderCheck,
    files: ['Downloads_Batch (50)', 'follow_up_template.docx'],
    prompt: 'Sort these 50 client files into folders by client and year, and draft follow-up emails from call notes.',
    steps: [
      'Scanned 50 filenames & document headers',
      'Proposed Client/Year folder tree (dry-run preview)',
      'Prepared 4 tailored follow-up email drafts',
    ],
    outputName: 'Workspace_Organization_Plan',
    outputBadge: 'Awaiting confirmation',
    columns: ['Action', 'Scope', 'Status'],
    rows: [
      { col1: 'Move files', col2: '50 files → 6 folders', col3: 'Preview ready', highlight: true },
      { col1: 'Email drafts', col2: '4 client follow-ups', col3: 'Saved to /Drafts' },
      { col1: 'DOCX export', col2: '2 markdown memos', col3: 'Formatted' },
      { col1: 'Duplicates', col2: '3 identical copies', col3: 'Flagged for review' },
    ],
    examples: [
      'Sort these 50 files into folders by client name and year.',
      'Draft client follow-up emails from this call summary using our template.',
      'Convert these markdown notes into a clean Word document for review.',
    ],
    checks: [
      'Inspect the proposed folder structure or file list before confirming moves.',
      'Read every email draft before copying it into your mail client.',
    ],
    useCaseSlug: 'document-drafting-and-notes',
  },
];

const INITIAL_SCHEDULED_TASKS = [
  { id: 't1', title: 'Reconcile weekly sales exports', schedule: 'Weekly · Mondays 8:00 AM', enabled: true },
  { id: 't2', title: 'Refresh executive KPI deck', schedule: 'Weekly · Fridays 4:00 PM', enabled: true },
  { id: 't3', title: 'Audit vendor invoice variances', schedule: 'Daily · 9:00 AM', enabled: true },
  { id: 't4', title: 'Compile competitor pricing brief', schedule: 'Monthly · 1st of month', enabled: false },
];

type UpdateCategory = 'all' | 'app' | 'connectors' | 'workflows' | 'enterprise';

const UPDATE_FILTERS: Array<{ id: UpdateCategory; label: string }> = [
  { id: 'all', label: 'All updates' },
  { id: 'app', label: 'Desktop App' },
  { id: 'connectors', label: 'Connectors' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'enterprise', label: 'Enterprise' },
];

const PRODUCT_UPDATES: Array<{
  id: string;
  category: Exclude<UpdateCategory, 'all'>;
  badge: string;
  date: string;
  title: string;
  description: string;
  href: string;
}> = [
  {
    id: 'u1',
    category: 'app',
    badge: 'Desktop App',
    date: 'Latest',
    title: 'Parallel task runner & live exception preview',
    description: 'Run spreadsheet reconciliation, slide drafting, and source checks side by side with instant diff inspection.',
    href: '/releases',
  },
  {
    id: 'u2',
    category: 'connectors',
    badge: 'Connectors',
    date: 'Marketplace',
    title: 'Notion, GitHub Issues, Linear & Exa Web Search',
    description: 'Pull live context from your team tools and cited web sources directly into local documents and decks.',
    href: '/marketplace',
  },
  {
    id: 'u3',
    category: 'workflows',
    badge: 'Workflows',
    date: '14 Playbooks',
    title: 'Dedicated role & workflow playbooks',
    description: 'Explore step-by-step templates for Finance, Operations, Sales, Marketing, Legal, PMO, and Founders.',
    href: '/use-cases',
  },
  {
    id: 'u4',
    category: 'enterprise',
    badge: 'Enterprise',
    date: 'Security & Governance',
    title: 'Local-first workspace & human review controls',
    description: 'Keep source files on your Windows machine with transparent data handling, DPA support, and team seat controls.',
    href: '/enterprise',
  },
];

export function ProductClient() {
  const [bannerOpen, setBannerOpen] = useState(true);
  const [heroTab, setHeroTab] = useState<HeroTabId>('spreadsheets');
  const [scheduledTasks, setScheduledTasks] = useState(INITIAL_SCHEDULED_TASKS);
  const [updateFilter, setUpdateFilter] = useState<UpdateCategory>('all');
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);
  const [parallelPulse, setParallelPulse] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setParallelPulse((p) => (p + 1) % 3);
    }, 1800);
    return () => clearInterval(interval);
  }, []);

  const activeTabData = HERO_TABS.find((t) => t.id === heroTab) ?? HERO_TABS[0];
  const filteredUpdates =
    updateFilter === 'all'
      ? PRODUCT_UPDATES
      : PRODUCT_UPDATES.filter((u) => u.category === updateFilter);

  function toggleTask(id: string) {
    setScheduledTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t)),
    );
  }

  function handleCopy(text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedPrompt(text);
    setTimeout(() => {
      setCopiedPrompt((cur) => (cur === text ? null : cur));
    }, 1800);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="pb-24">
        {/* 1. Centered Hero + Announcement Pill + Dark Workspace Showcase */}
        <section className="mx-auto max-w-[1320px] px-5 pt-8 md:px-8 md:pt-12">
          <AnimatePresence>
            {bannerOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }}
                className="mb-8 flex justify-center"
              >
                <div className="inline-flex items-center gap-2.5 rounded-full border border-white bg-white py-1.5 pl-3.5 pr-2 text-xs font-medium text-[#101419] shadow-[0_6px_20px_#223b6010] sm:text-sm">
                  <span className="size-2 rounded-full bg-[#2F6FED]" aria-hidden="true" />
                  <span>CactusClaw Desktop now includes Connectors &amp; Scheduled Tasks</span>
                  <Link
                    href="/releases"
                    className="inline-flex items-center gap-1 font-semibold text-[#24467d] hover:underline"
                  >
                    Read notes <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setBannerOpen(false)}
                    aria-label="Dismiss announcement"
                    className="grid size-6 place-items-center rounded-full text-[#526075] transition-colors hover:bg-[#e3effa] hover:text-[#101419]"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-[780px] text-center"
          >
            <h1 className="text-balance text-5xl font-medium leading-[0.98] tracking-[-0.055em] text-[#101419] sm:text-6xl md:text-7xl">
              CactusClaw Workspace
            </h1>
            <p className="mx-auto mt-5 max-w-[58ch] text-base leading-relaxed text-[#303942] sm:text-lg">
              Your workspace for AI-assisted office workflows. Launch, monitor, and review drafts across spreadsheets, presentations, and sourced research from your Windows desktop.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/download"
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#101419] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540]"
              >
                Download <Download className="size-4" aria-hidden="true" />
              </Link>
              <Link
                href="/use-cases"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#344353]/35 bg-white px-6 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
              >
                Explore use cases <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>

          {/* Dark Antigravity-style App Window Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-12 overflow-hidden rounded-[28px] border border-[#24324a] bg-[#0c1324] text-white shadow-[0_32px_80px_rgba(12,19,36,0.28)]"
          >
            {/* Window Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-white/25" aria-hidden="true" />
                <span className="size-2.5 rounded-full bg-white/25" aria-hidden="true" />
                <span className="size-2.5 rounded-full bg-white/25" aria-hidden="true" />
                <span className="ml-2 text-xs font-medium text-white/70">
                  CactusClaw Windows Workspace
                </span>
              </div>

              <div
                role="tablist"
                aria-label="Workspace capability tabs"
                className="flex flex-wrap items-center gap-1 rounded-full bg-white/[0.06] p-1"
              >
                {HERO_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = tab.id === heroTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setHeroTab(tab.id)}
                      className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active ? 'text-[#0c1324]' : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="product-hero-tab"
                          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          className="absolute inset-0 rounded-full bg-white"
                        />
                      )}
                      <Icon className="relative z-10 size-3.5" aria-hidden="true" />
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Dark App Body */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTabData.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[0.95fr_1.05fr]"
              >
                {/* Left: Files, Prompt & Execution Steps */}
                <div className="flex flex-col justify-between gap-5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[#93c5fd] uppercase">
                      Attached workspace files
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {activeTabData.files.map((f) => (
                        <span
                          key={f}
                          className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/90"
                        >
                          {f}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/15 bg-white/[0.05] p-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#93c5fd]">
                        <Sparkles className="size-3.5" aria-hidden="true" />
                        Task prompt
                      </span>
                      <p className="mt-1.5 text-sm leading-relaxed text-white/95">
                        &ldquo;{activeTabData.prompt}&rdquo;
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold tracking-wider text-white/60 uppercase">
                      Draft preparation
                    </p>
                    {activeTabData.steps.map((step, idx) => (
                      <motion.div
                        key={step}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.25, delay: idx * 0.08 }}
                        className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs text-white/90 sm:text-sm"
                      >
                        <CheckCircle2 className="size-4 shrink-0 text-[#2CC5B4]" aria-hidden="true" />
                        <span>{step}</span>
                      </motion.div>
                    ))}
                  </div>
                </div>

                {/* Right: Output Artifact Preview */}
                <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-[#111b33] p-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <span className="font-mono text-xs font-semibold text-white sm:text-sm">
                        {activeTabData.outputName}
                      </span>
                      <span className="rounded-full bg-[#2CC5B4]/20 px-2.5 py-0.5 text-xs font-semibold text-[#5eead4]">
                        {activeTabData.outputBadge}
                      </span>
                    </div>

                    <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
                      <div className="grid grid-cols-3 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white/70">
                        <span>{activeTabData.columns[0]}</span>
                        <span>{activeTabData.columns[1]}</span>
                        <span>{activeTabData.columns[2]}</span>
                      </div>
                      <div className="divide-y divide-white/10">
                        {activeTabData.rows.map((row) => (
                          <div
                            key={row.col1}
                            className={`grid grid-cols-3 items-center px-3.5 py-2.5 text-xs sm:text-sm ${
                              row.highlight ? 'bg-[#2F6FED]/20 font-medium' : ''
                            }`}
                          >
                            <span className="font-medium text-white">{row.col1}</span>
                            <span className="text-white/80">{row.col2}</span>
                            <span className={row.highlight ? 'font-semibold text-[#93c5fd]' : 'text-white/75'}>
                              {row.col3}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5 text-xs text-white/70">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="size-4 text-[#93c5fd]" aria-hidden="true" />
                      Human review required before sharing
                    </span>
                    <Link
                      href={`/use-cases/${activeTabData.useCaseSlug}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#93c5fd] hover:underline"
                    >
                      Open full workflow <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </section>

        {/* 2. Two-Column Antigravity-Style Feature Cards (Parallel Tasks & Scheduled Tasks) */}
        <section className="mx-auto mt-16 max-w-[1320px] px-5 md:mt-20 md:px-8">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left Card: Parallel Workflow Tasks */}
            <motion.article
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.4 }}
              className="flex flex-col justify-between rounded-[28px] border border-white bg-white p-6 shadow-[0_20px_50px_#223b6012] sm:p-8"
            >
              <div className="rounded-[22px] bg-gradient-to-br from-[#dbeafe] via-[#ede9fe] to-[#fce7f3] p-5 sm:p-6">
                <div className="rounded-2xl border border-white/90 bg-white/95 p-4 shadow-[0_10px_28px_rgba(15,27,51,0.06)]">
                  <div className="rounded-xl border border-[#e3e9f3] bg-[#f8fafd] px-3.5 py-2.5 text-xs font-medium text-[#101419]">
                    Reconcile Q4 sales CSVs and prepare the executive deck in parallel.
                  </div>
                  <p className="mt-3 text-[11px] font-semibold text-[#526075]">
                    Running 3 workspace tasks
                  </p>
                  <div className="mt-2 space-y-2">
                    {[
                      { name: 'Spreadsheet Reconciler', detail: 'Normalized 1,420 ledger rows' },
                      { name: 'Presentation Drafter', detail: 'Structuring 6 KPI slides' },
                      { name: 'Formula & Variance Check', detail: 'Verifying regional totals' },
                    ].map((worker, idx) => {
                      const active = parallelPulse === idx;
                      return (
                        <div
                          key={worker.name}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                            active
                              ? 'border-[#2F6FED]/35 bg-[#eef4ff]'
                              : 'border-[#e8eef7] bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`size-2 rounded-full ${
                                active ? 'animate-pulse bg-[#2F6FED]' : 'bg-[#2CC5B4]'
                              }`}
                              aria-hidden="true"
                            />
                            <div>
                              <p className="font-semibold text-[#101419]">{worker.name}</p>
                              <p className="text-[11px] text-[#526075]">{worker.detail}</p>
                            </div>
                          </div>
                          <span className="text-[11px] font-medium text-[#24467d]">
                            {active ? 'Working…' : 'Ready'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-[#101419]">
                  Parallel workflow tasks
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#303942] sm:text-base">
                  Run multi-file spreadsheet builds, presentation drafts, and citation checks concurrently while keeping your main workspace focused.
                </p>
              </div>
            </motion.article>

            {/* Right Card: Scheduled Recurring Tasks */}
            <motion.article
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="flex flex-col justify-between rounded-[28px] border border-white bg-white p-6 shadow-[0_20px_50px_#223b6012] sm:p-8"
            >
              <div className="rounded-[22px] bg-gradient-to-br from-[#e0f2fe] via-[#e0e7ff] to-[#dcfce7] p-5 sm:p-6">
                <div className="rounded-2xl border border-white/90 bg-white/95 p-4 shadow-[0_10px_28px_rgba(15,27,51,0.06)]">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#101419]">Scheduled Tasks</span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#d6e0ee] bg-[#f8fafd] px-2.5 py-1 text-[11px] font-semibold text-[#101419]">
                      <Plus className="size-3" aria-hidden="true" /> New
                    </span>
                  </div>

                  <div className="mt-3 divide-y divide-[#eef2f8]">
                    {scheduledTasks.map((task) => (
                      <div key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <p className="text-xs font-semibold text-[#101419]">{task.title}</p>
                          <p className="text-[11px] text-[#526075]">{task.schedule}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={task.enabled}
                          aria-label={`Toggle ${task.title}`}
                          onClick={() => toggleTask(task.id)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            task.enabled ? 'bg-[#3b66f5]' : 'bg-[#cbd5e1]'
                          }`}
                        >
                          <span
                            className={`inline-block size-3.5 rounded-full bg-white shadow-xs transition-transform ${
                              task.enabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <h2 className="text-2xl font-semibold tracking-tight text-[#101419]">
                  Scheduled recurring tasks
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#303942] sm:text-base">
                  Set one-time or recurring schedules to prepare weekly reports, variance audits, and competitor briefings automatically for your review.
                </p>
              </div>
            </motion.article>
          </div>
        </section>

        {/* 3. Interactive Core Workflows Detail (Examples & Human Review Checklist) */}
        <section className="mx-auto mt-16 max-w-[1320px] px-5 md:mt-20 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.4 }}
            className="rounded-[28px] border border-white bg-white p-6 shadow-[0_16px_48px_#223b6012] sm:p-9"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#24467d] uppercase">
                  Built for real office deliverables
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#101419] sm:text-4xl">
                  {activeTabData.label} — examples &amp; verification
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-full border border-white/80 bg-white/65 p-1">
                {HERO_TABS.map((tab) => {
                  const active = tab.id === heroTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHeroTab(tab.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        active ? 'bg-[#101419] text-white' : 'text-[#243242] hover:bg-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-7 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-white bg-white/80 p-5 sm:p-6">
                <h3 className="text-sm font-semibold text-[#101419]">Example requests</h3>
                <div className="mt-3.5 space-y-2.5">
                  {activeTabData.examples.map((ex) => (
                    <div
                      key={ex}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[#e6edf7] bg-[#f8fbff] p-3.5 text-sm text-[#101419]"
                    >
                      <span>&ldquo;{ex}&rdquo;</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(ex)}
                        aria-label="Copy example request"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#d6e2f2] bg-white px-2.5 py-1 text-xs font-semibold text-[#24467d] hover:bg-[#eaf2ff]"
                      >
                        {copiedPrompt === ex ? (
                          <>
                            <Check className="size-3 text-[#138a7c]" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" aria-hidden="true" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-white bg-white/80 p-5 sm:p-6">
                <div>
                  <div className="flex items-center gap-2 text-[#24467d]">
                    <ShieldCheck className="size-5" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[#101419]">
                      What to check before you use the result
                    </h3>
                  </div>
                  <ul className="mt-4 space-y-3">
                    {activeTabData.checks.map((c) => (
                      <li key={c} className="flex items-start gap-2.5 text-sm leading-relaxed text-[#303942]">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#138a7c]" aria-hidden="true" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e6edf7] pt-4 text-sm">
                  <span className="text-[#46586e]">
                    <strong className="text-[#101419]">Human review required:</strong> inspect every draft locally.
                  </span>
                  <Link
                    href={`/use-cases/${activeTabData.useCaseSlug}`}
                    className="inline-flex items-center gap-1 font-semibold text-[#24467d] hover:underline"
                  >
                    See dedicated guide <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* 4. 3-Column Platform Capabilities with View Docs */}
        <section className="mx-auto mt-16 max-w-[1320px] px-5 md:mt-20 md:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                icon: FolderKanban,
                title: 'Local Workspace',
                desc: 'Your files stay on your Windows machine. Open prepared spreadsheets, decks, and docs directly in your existing apps.',
                href: '/docs/getting-started',
                linkLabel: 'View docs',
              },
              {
                icon: Layers,
                title: 'Marketplace Connectors',
                desc: 'Connect Notion, GitHub Issues, Linear, Exa Web Search, and documentation indexes directly into your tasks.',
                href: '/marketplace',
                linkLabel: 'Browse connectors',
              },
              {
                icon: CalendarClock,
                title: 'Scheduled Automations',
                desc: 'Run recurring weekly summaries, monthly close prep, and daily monitoring checks with transparent output logs.',
                href: '/use-cases/scheduled-reports-and-monitoring',
                linkLabel: 'View workflow',
              },
            ].map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <motion.div
                  key={cap.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.35, delay: idx * 0.08 }}
                  className="flex flex-col justify-between"
                >
                  <div>
                    <Icon className="size-7 text-[#101419]" strokeWidth={1.6} aria-hidden="true" />
                    <h3 className="mt-4 text-xl font-semibold tracking-tight text-[#101419]">
                      {cap.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#303942] sm:text-base">
                      {cap.desc}
                    </p>
                  </div>
                  <Link
                    href={cap.href}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#101419] hover:text-[#24467d]"
                  >
                    {cap.linkLabel} <ChevronRight className="size-4" aria-hidden="true" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* 5. Stay in sync with CactusClaw (Filterable Updates Card) */}
        <section className="mx-auto mt-16 max-w-[1320px] px-5 md:mt-20 md:px-8">
          <div className="rounded-[28px] border border-white bg-white p-6 shadow-[0_20px_56px_#223b6012] sm:p-10">
            <div className="mx-auto max-w-[640px] text-center">
              <h2 className="text-3xl font-semibold tracking-tight text-[#101419] sm:text-4xl">
                Stay in sync with CactusClaw
              </h2>
              <p className="mt-2 text-sm text-[#46586e] sm:text-base">
                Get the latest product updates, releases, and capability drops.
              </p>

              <div
                role="tablist"
                aria-label="Filter product updates"
                className="mt-6 flex flex-wrap items-center justify-center gap-2"
              >
                {UPDATE_FILTERS.map((f) => {
                  const active = updateFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setUpdateFilter(f.id)}
                      className={`relative rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                        active
                          ? 'border-[#101419] text-white'
                          : 'border-[#d6e0ee] bg-white text-[#243242] hover:bg-[#f4f8ff]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="product-update-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          className="absolute inset-0 rounded-full bg-[#101419]"
                        />
                      )}
                      <span className="relative z-10">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {filteredUpdates.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }}
                    transition={{ duration: 0.24 }}
                  >
                    <Link
                      href={item.href}
                      className="group flex h-full flex-col justify-between rounded-2xl border border-[#e3eaf5] bg-[#f8fbff] p-5 transition-colors hover:border-[#bfd3ee] hover:bg-white"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="rounded-full bg-[#e3effa] px-2.5 py-0.5 font-semibold text-[#24467d]">
                            {item.badge}
                          </span>
                          <span className="text-[#526075]">{item.date}</span>
                        </div>
                        <h3 className="mt-3 text-base font-semibold text-[#101419] group-hover:text-[#24467d]">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#303942]">
                          {item.description}
                        </p>
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#24467d]">
                        Learn more <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* 6. Centered Bottom Download CTA (matching Antigravity's Download section) */}
        <section className="mx-auto mt-20 max-w-[920px] px-5 text-center md:mt-24 md:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.4 }}
          >
            <h2 className="text-4xl font-medium tracking-[-0.05em] text-[#101419] sm:text-5xl">
              Download CactusClaw
            </h2>
            <p className="mx-auto mt-3 max-w-[48ch] text-sm text-[#303942] sm:text-base">
              Built for Windows 10 and Windows 11. Start preparing spreadsheets, decks, and sourced research in minutes.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/download"
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#101419] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540]"
              >
                Download for Windows <Download className="size-4" aria-hidden="true" />
              </Link>
              <a
                href="/portal#/billing"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#344353]/35 bg-white px-6 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
              >
                Upgrade in billing
              </a>
            </div>
          </motion.div>
        </section>
      </div>
    </MotionConfig>
  );
}
