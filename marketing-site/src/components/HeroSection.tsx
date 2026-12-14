'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { CheckBadge } from '@/components/CheckBadge';
import { ScreenshotFrame } from '@/components/ScreenshotFrame';
import { SITE_CONFIG } from '@/lib/siteConfig';

export function HeroSection() {
  const reduced = useReducedMotion();
  const fadeUp = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.18, delay, ease: 'easeOut' as const },
        };

  return (
    <section className="relative overflow-hidden bg-[#FAFAF8] py-12 sm:py-16 lg:py-20">
      {/* Subtle cactus-green radial mesh glow behind headline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 h-[420px] w-[620px] -translate-x-1/2 rounded-full opacity-45 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(30,142,79,0.14) 0%, rgba(194,89,43,0.05) 55%, rgba(250,250,248,0) 75%)',
        }}
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <motion.span
            {...fadeUp(0)}
            className="inline-block rounded-full bg-[#ECEEE9] px-3 py-1 font-mono text-xs font-medium text-[#5B6168]"
          >
            Desktop AI Workspace
          </motion.span>

          <motion.h1
            {...fadeUp(0.05)}
            className="mt-3 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl lg:leading-[1.08]"
          >
            Run AI on your machine. Stay in control.
          </motion.h1>

          <motion.p
            {...fadeUp(0.1)}
            className="mt-3.5 max-w-lg text-base leading-relaxed text-[#5B6168] sm:text-lg"
          >
            CactusClaw edits your codebase and runs local tasks without exposing API keys or storing prompts.
          </motion.p>

          <motion.div
            {...fadeUp(0.15)}
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <Link
              href="/download"
              className="group relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-lg bg-[#1E8E4F] px-6 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]"
            >
              <span>Download CactusClaw</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
              <span
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0.5 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-white/40 via-white to-white/40 transition-transform duration-200 group-hover:scale-x-100"
              />
            </Link>
            <a
              href={SITE_CONFIG.portalUrl}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-[#E7E9E4] bg-white px-6 text-sm font-semibold text-[#14171A] shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#F2F3EF]"
            >
              Create Free Account
            </a>
          </motion.div>

          <motion.ul
            {...fadeUp(0.2)}
            className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#5B6168]"
          >
            <li className="inline-flex items-center gap-2">
              <CheckBadge /> MIT open-source core
            </li>
            <li className="inline-flex items-center gap-2">
              <CheckBadge /> macOS &amp; Windows
            </li>
            <li className="inline-flex items-center gap-2">
              <CheckBadge /> Signed installers
            </li>
          </motion.ul>
        </div>

        <motion.div {...fadeUp(0.12)} className="lg:col-span-6">
          <ScreenshotFrame title="CactusClaw Desktop" caption="Product screenshot — pending" />
        </motion.div>
      </div>
    </section>
  );
}
