import Link from 'next/link';
import { ArrowRight, KeyRound, ShieldCheck, Cpu, Layers, Play } from 'lucide-react';
import { AppWindowPreview } from '@/components/AppWindowPreview';
import { ComparisonSection } from '@/components/ComparisonSection';
import { FaqAccordion } from '@/components/FaqAccordion';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function HomePage() {
  return (
    <>
      {/* Asymmetric Split Hero */}
      <section className="relative overflow-hidden border-b border-[#222C3C]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-1 font-mono text-xs font-medium text-[#FCD34D]">
              Desktop AI Workspace • Multi-Tenant SaaS
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl lg:text-[54px] lg:leading-[1.06]">
              Ship real work from your desktop —{' '}
              <span className="text-[#22C55E]">without leaking keys or prompts.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#B4C0D0] sm:text-lg">
              CactusClaw runs autonomous coding, document, and research workflows inside a hardened desktop app backed by your own server-side AI proxy, OS keychain auth, and signed releases.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/download"
                className="inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-5 py-3 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#4ADE80]"
              >
                Download CactusClaw <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={SITE_CONFIG.portalUrl}
                className="inline-flex items-center gap-2 rounded-lg border border-[#222C3C] bg-[#11161F] px-5 py-3 text-sm font-semibold text-[#F5F7FA] transition-colors hover:border-[#37465E]"
              >
                Create Free Account
              </a>
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-[#B4C0D0] hover:text-[#F5F7FA]"
              >
                <Play className="h-4 w-4 text-[#F59E0B]" /> Watch walkthrough
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <AppWindowPreview />
          </div>
        </div>
      </section>

      {/* Varied-Span Bento Feature Grid */}
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
              Architecture
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
              Designed for commercial teams from day one.
            </h2>
          </div>
          <Link href="/product" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#22C55E] hover:text-[#4ADE80]">
            Explore full product <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-12">
          <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7 md:col-span-7">
            <KeyRound className="h-6 w-6 text-[#22C55E]" />
            <h3 className="mt-4 font-display text-xl font-bold text-[#F5F7FA]">
              Server-Side AI Key Custody &amp; Streaming Proxy
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
              Customers never bring or see provider API keys. Every streaming SSE request routes through your authenticated API proxy with per-plan model allow-lists, RPM rate limits, and hard monthly spend caps.
            </p>
          </div>

          <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7 md:col-span-5">
            <ShieldCheck className="h-6 w-6 text-[#F59E0B]" />
            <h3 className="mt-4 font-display text-xl font-bold text-[#F5F7FA]">
              Zero Prompt Logging
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
              Postgres metering records token counts, model ID, and cost cents per request — never prompt or response bodies.
            </p>
          </div>

          <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7 md:col-span-5">
            <Cpu className="h-6 w-6 text-[#F59E0B]" />
            <h3 className="mt-4 font-display text-xl font-bold text-[#F5F7FA]">
              Tamper-Resistant Desktop Binary
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
              Electron Fuses, ASAR integrity hashing, OS keychain token storage, and server-verified build fingerprints.
            </p>
          </div>

          <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7 md:col-span-7">
            <Layers className="h-6 w-6 text-[#22C55E]" />
            <h3 className="mt-4 font-display text-xl font-bold text-[#F5F7FA]">
              Sandboxed Local Skills &amp; Scheduled Tasks
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
              Run local workspace agents, isolated browser previews, and recurring scheduled workflows without exposing raw Node APIs to renderers.
            </p>
          </div>
        </div>
      </section>

      {/* Full-Bleed Demo Band */}
      <section className="border-y border-[#222C3C] bg-[#11161F]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-20 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
              Product Walkthrough
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
              See the desktop-to-server flow end to end.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#B4C0D0]">
              From PKCE browser sign-in and OS keychain storage to streaming AI execution and live usage metering — inspect every step before installing.
            </p>
            <div className="mt-6 flex gap-3">
              <Link href="/demo" className="rounded-lg bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#090C10] hover:bg-[#FBBF24]">
                Open Full Demo
              </Link>
              <Link href="/solutions" className="rounded-lg border border-[#222C3C] px-4 py-2.5 text-sm font-semibold text-[#F5F7FA] hover:bg-[#18202C]">
                View Use Cases
              </Link>
            </div>
          </div>
          <div className="lg:col-span-7">
            <AppWindowPreview compact />
          </div>
        </div>
      </section>

      <ComparisonSection />
      <FaqAccordion />
    </>
  );
}
