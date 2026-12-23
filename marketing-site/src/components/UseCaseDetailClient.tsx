'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { UseCaseIcon } from '@/components/UseCaseIcon';
import type { UseCaseItem } from '@/lib/useCasesData';

function WorkspaceSimulation({ item }: { item: UseCaseItem }) {
  const [runKey, setRunKey] = useState(0);
  const [phase, setPhase] = useState<number>(0);

  useEffect(() => {
    setPhase(0);
    const timers = [
      setTimeout(() => setPhase(1), 350),
      setTimeout(() => setPhase(2), 1050),
      setTimeout(() => setPhase(3), 1800),
      setTimeout(() => setPhase(4), 2550),
    ];
    return () => timers.forEach(clearTimeout);
  }, [runKey, item.slug]);

  const { animatedPreview } = item;

  return (
    <motion.div
      key={`${item.slug}-${runKey}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-[28px] border border-white bg-white shadow-[0_24px_64px_#213d651a]"
    >
      {/* Window chrome */}
      <div className="flex items-center justify-between border-b border-[#879dbe30] bg-[#e9f3fe]/85 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-[#9ab4d2]" aria-hidden="true" />
          <span className="size-2.5 rounded-full bg-[#9ab4d2]" aria-hidden="true" />
          <span className="size-2.5 rounded-full bg-[#9ab4d2]" aria-hidden="true" />
          <span className="ml-2 text-xs font-semibold text-[#3a4a5e]">
            CactusClaw Workspace — {item.menuTitle}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setRunKey((k) => k + 1)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#879dbe45] bg-white/75 px-3 py-1 text-xs font-semibold text-[#24467d] transition-colors hover:bg-white"
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          Replay
        </button>
      </div>

      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Left: Input files + prompt + live steps */}
        <div className="flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#46586e] uppercase">
              1. Workspace inputs
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {animatedPreview.files.map((file, idx) => (
                <motion.span
                  key={file}
                  initial={{ opacity: 0, scale: 0.9, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.08 }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#879dbe40] bg-white/80 px-3 py-1 text-xs font-medium text-[#101419] shadow-2xs"
                >
                  <Paperclip className="size-3 text-[#2F6FED]" aria-hidden="true" />
                  {file}
                </motion.span>
              ))}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.2 }}
              className="mt-4 rounded-2xl border border-[#879dbe35] bg-[#f4f9ff] p-4 text-sm leading-relaxed text-[#101419]"
            >
              <span className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F6FED]">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Prompt
              </span>
              <p className="font-medium">&ldquo;{animatedPreview.prompt}&rdquo;</p>
            </motion.div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold tracking-wide text-[#46586e] uppercase">
              2. Preparing draft
            </p>
            {animatedPreview.steps.map((stepText, idx) => {
              const done = phase > idx + 1;
              const active = phase === idx + 1;
              return (
                <motion.div
                  key={stepText}
                  initial={{ opacity: 0.45, x: -4 }}
                  animate={{
                    opacity: done || active ? 1 : 0.45,
                    x: 0,
                  }}
                  transition={{ duration: 0.25 }}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                    done
                      ? 'border-[#2CC5B4]/40 bg-[#e6f8f4]/70 text-[#101419]'
                      : active
                        ? 'border-[#2F6FED]/45 bg-[#eaf2ff]/85 text-[#101419]'
                        : 'border-transparent bg-white/50 text-[#526075]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-[#138a7c]" aria-hidden="true" />
                  ) : (
                    <span
                      className={`size-2.5 shrink-0 rounded-full ${
                        active ? 'animate-pulse bg-[#2F6FED]' : 'bg-[#9ab4d2]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-medium">{stepText}</span>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Right: Animated Output Preview */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#879dbe35] bg-white/85 p-4 shadow-[0_8px_24px_#213d650d] sm:p-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e3e9f3] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-[#2F6FED]" aria-hidden="true" />
                <span className="text-sm font-semibold text-[#101419]">
                  {animatedPreview.outputTitle}
                </span>
              </div>
              <motion.span
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: phase >= 4 ? 1 : 0.4, scale: phase >= 4 ? 1 : 0.95 }}
                transition={{ duration: 0.3 }}
                className="rounded-full bg-[#e6f8f4] px-2.5 py-0.5 text-xs font-semibold text-[#138a7c]"
              >
                {animatedPreview.outputBadge}
              </motion.span>
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-[#e3e9f3]">
              <div className="grid grid-cols-3 bg-[#f5f8fd] px-3.5 py-2 text-xs font-semibold text-[#44506a]">
                <span>{animatedPreview.columns[0]}</span>
                <span>{animatedPreview.columns[1]}</span>
                <span>{animatedPreview.columns[2]}</span>
              </div>
              <div className="divide-y divide-[#e3e9f3] bg-white">
                {animatedPreview.rows.map((row, idx) => (
                  <motion.div
                    key={row.col1}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: phase >= 3 ? 1 : 0.25,
                      y: phase >= 3 ? 0 : 6,
                    }}
                    transition={{ duration: 0.28, delay: phase >= 3 ? idx * 0.09 : 0 }}
                    className={`grid grid-cols-3 items-center px-3.5 py-2.5 text-xs sm:text-sm ${
                      row.highlight && phase >= 4 ? 'bg-[#eaf2ff]/65 font-medium' : ''
                    }`}
                  >
                    <span className="font-medium text-[#101419]">{row.col1}</span>
                    <span className="text-[#303942]">{row.col2}</span>
                    <span
                      className={
                        row.highlight
                          ? 'font-semibold text-[#24467d]'
                          : 'text-[#303942]'
                      }
                    >
                      {row.col3}
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#e3e9f3] pt-3 text-xs text-[#526075]">
            <span>Saved in your local workspace</span>
            <span className="font-semibold text-[#24467d]">Ready for human review</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function UseCaseDetailClient({
  item,
  relatedItems,
}: {
  item: UseCaseItem;
  relatedItems: UseCaseItem[];
}) {
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveStepIdx(0);
    setCopiedIdx(null);
  }, [item.slug]);

  function handleCopyPrompt(text: string, idx: number) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedIdx(idx);
    setTimeout(() => {
      setCopiedIdx((current) => (current === idx ? null : current));
    }, 1800);
  }

  const activeStep = item.workflowSteps[activeStepIdx] ?? item.workflowSteps[0];

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-[1320px] px-5 pb-20 pt-10 md:px-8 md:pb-28 md:pt-14">
        {/* Breadcrumb */}
        <motion.nav
          aria-label="Breadcrumb"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="flex flex-wrap items-center gap-2 text-sm text-[#46586e]"
        >
          <Link
            href="/use-cases"
            className="inline-flex items-center gap-1.5 font-medium text-[#24467d] hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Use cases
          </Link>
          <span aria-hidden="true">/</span>
          <span>{item.categoryLabel}</span>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-[#101419]">{item.menuTitle}</span>
        </motion.nav>

        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 max-w-[920px]"
        >
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white bg-white px-4 py-1.5 text-xs font-semibold text-[#24467d] shadow-2xs">
            <UseCaseIcon name={item.iconName} className="size-4" aria-hidden="true" />
            <span>{item.categoryLabel}</span>
          </div>

          <h1 className="mt-5 text-balance text-4xl font-medium leading-[0.98] tracking-[-0.055em] text-[#101419] sm:text-6xl md:text-7xl">
            {item.title}
          </h1>
          <p className="mt-4 text-xl font-medium tracking-tight text-[#24467d] sm:text-2xl">
            {item.tagline}
          </p>
          <p className="mt-4 max-w-[64ch] text-base leading-relaxed text-[#303942] sm:text-lg">
            {item.heroDescription}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/download"
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#101419] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540]"
            >
              Try this in CactusClaw <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="/docs/your-first-task"
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#344353]/35 bg-white px-6 text-sm font-semibold text-[#101419] transition-colors hover:bg-[#f4f8ff]"
            >
              Quickstart docs
            </Link>
          </div>
        </motion.section>

        {/* Live Animated Workspace Simulation */}
        <section aria-label="Interactive workflow preview" className="mt-12">
          <WorkspaceSimulation item={item} />
        </section>

        {/* Key Stats */}
        <section aria-label="Workflow highlights" className="mt-12 grid gap-4 md:grid-cols-3">
          {item.stats.map((stat, idx) => (
            <motion.article
              key={stat.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.35, delay: idx * 0.08 }}
              whileHover={{ y: -3 }}
              className="rounded-[24px] border border-white bg-white p-6 shadow-[0_12px_32px_#223b600f]"
            >
              <p className="text-xs font-semibold tracking-wide text-[#46586e] uppercase">
                {stat.label}
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-[#101419] sm:text-3xl">
                {stat.value}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#303942]">{stat.detail}</p>
            </motion.article>
          ))}
        </section>

        {/* Interactive Step-by-Step Workflow */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45 }}
          aria-labelledby="workflow-steps-heading"
          className="mt-14 rounded-[28px] border border-white bg-white p-6 shadow-[0_16px_48px_#223b6012] sm:p-9"
        >
          <div className="max-w-[54ch]">
            <h2
              id="workflow-steps-heading"
              className="text-2xl font-semibold tracking-tight text-[#101419] sm:text-4xl"
            >
              How the workflow runs
            </h2>
            <p className="mt-2 text-base text-[#303942]">
              Select a stage to inspect what you provide, what CactusClaw prepares, and the artifact produced.
            </p>
          </div>

          <div className="mt-7 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="flex flex-col gap-2" role="tablist" aria-label="Workflow stages">
              {item.workflowSteps.map((step, idx) => {
                const selected = idx === activeStepIdx;
                return (
                  <button
                    key={step.step}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveStepIdx(idx)}
                    className={`relative flex items-center gap-4 rounded-2xl px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#24467d] ${
                      selected ? 'text-[#101419]' : 'text-[#3a4a5e] hover:bg-white/55'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="active-workflow-step"
                        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                        className="absolute inset-0 rounded-2xl border border-white bg-white/85 shadow-[0_8px_24px_#223b6012]"
                      />
                    )}
                    <span
                      className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-xl text-xs font-bold ${
                        selected
                          ? 'bg-[#101419] text-white'
                          : 'bg-[#d6e9fa] text-[#24467d]'
                      }`}
                    >
                      {step.step}
                    </span>
                    <span className="relative z-10 font-semibold">{step.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-stretch">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStep.step}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24 }}
                  className="flex w-full flex-col justify-between rounded-2xl border border-white bg-white/80 p-6 shadow-[0_10px_28px_#223b6010] sm:p-8"
                >
                  <div>
                    <span className="inline-flex rounded-full bg-[#e3effa] px-3 py-1 text-xs font-semibold text-[#24467d]">
                      Stage {activeStep.step}
                    </span>
                    <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#101419]">
                      {activeStep.title}
                    </h3>
                    <p className="mt-3 text-base leading-relaxed text-[#303942]">
                      {activeStep.description}
                    </p>
                  </div>
                  <div className="mt-6 rounded-xl border border-[#e3e9f3] bg-[#f5f8fd] px-4 py-3 text-sm">
                    <span className="font-semibold text-[#46586e]">Workspace artifact: </span>
                    <span className="font-mono text-xs font-semibold text-[#101419] sm:text-sm">
                      {activeStep.artifact}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.section>

        {/* Deliverables + Review Checklist & Prompts */}
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.4 }}
            aria-labelledby="deliverables-heading"
            className="rounded-[28px] border border-white bg-white p-6 shadow-[0_12px_36px_#223b6010] sm:p-8"
          >
            <h2 id="deliverables-heading" className="text-2xl font-semibold tracking-tight text-[#101419]">
              What CactusClaw prepares
            </h2>
            <div className="mt-6 space-y-4">
              {item.deliverables.map((deliv, idx) => (
                <motion.div
                  key={deliv.title}
                  initial={{ opacity: 0, x: -8 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: idx * 0.08 }}
                  className="rounded-2xl border border-white bg-white/70 p-4"
                >
                  <h3 className="text-base font-semibold text-[#101419]">{deliv.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#303942]">{deliv.description}</p>
                </motion.div>
              ))}
            </div>
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.4, delay: 0.08 }}
            aria-labelledby="review-heading"
            className="flex flex-col justify-between gap-6 rounded-[28px] border border-white bg-white p-6 shadow-[0_12px_36px_#223b6010] sm:p-8"
          >
            <div>
              <div className="flex items-center gap-2 text-[#24467d]">
                <ShieldCheck className="size-5" aria-hidden="true" />
                <h2 id="review-heading" className="text-2xl font-semibold tracking-tight text-[#101419]">
                  Before you share
                </h2>
              </div>
              <ul className="mt-5 space-y-3">
                {item.reviewChecklist.map((check) => (
                  <li key={check} className="flex items-start gap-3 text-sm leading-relaxed text-[#303942]">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#138a7c]" aria-hidden="true" />
                    <span>{check}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#879dbe30] pt-6">
              <p className="text-sm font-semibold text-[#101419]">Example prompts to try</p>
              <div className="mt-3 space-y-2.5">
                {item.examplePrompts.map((prompt, idx) => (
                  <div
                    key={prompt}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-white bg-white/75 p-3.5 text-sm text-[#101419]"
                  >
                    <p className="leading-relaxed">&ldquo;{prompt}&rdquo;</p>
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(prompt, idx)}
                      aria-label="Copy example prompt"
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#879dbe45] bg-white px-2.5 py-1 text-xs font-semibold text-[#24467d] transition-colors hover:bg-[#eaf2ff]"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="size-3.5 text-[#138a7c]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </motion.section>
        </div>

        {/* Related Use Cases */}
        <section aria-labelledby="related-heading" className="mt-16">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="related-heading" className="text-2xl font-semibold tracking-tight text-[#101419] sm:text-3xl">
              Explore related use cases
            </h2>
            <Link
              href="/use-cases"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#24467d] hover:underline"
            >
              See all use cases <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {relatedItems.map((rel, idx) => (
              <motion.article
                key={rel.slug}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                whileHover={{ y: -4 }}
                className="group relative flex flex-col justify-between rounded-[24px] border border-white bg-white p-6 shadow-[0_12px_32px_#223b600f] transition-colors hover:bg-[#f8fbff]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#d6e9fa] text-[#24467d]">
                      <UseCaseIcon name={rel.iconName} className="size-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-[#e3effa] px-2.5 py-0.5 text-xs font-semibold text-[#24467d]">
                      {rel.categoryLabel}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-[#101419]">
                    <Link href={`/use-cases/${rel.slug}`} className="after:absolute after:inset-0">
                      {rel.title}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#303942]">{rel.summary}</p>
                </div>
                <div className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-[#24467d]">
                  <span>View use case</span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </div>
              </motion.article>
            ))}
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
