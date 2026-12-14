import Link from 'next/link';
import { ArrowRight, KeyRound, ShieldCheck, Cpu, Layers } from 'lucide-react';
import { ComparisonSection } from '@/components/ComparisonSection';
import { FaqAccordion } from '@/components/FaqAccordion';
import { HeroSection } from '@/components/HeroSection';
import { ScreenshotFrame } from '@/components/ScreenshotFrame';

export default function HomePage() {
  return (
    <>
      <HeroSection />

      {/* Architecture Bento (#FFFFFF) */}
      <section className="border-t border-[#E7E9E4] bg-white py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
                Architecture
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#14171A] sm:text-4xl">
                Built to keep secrets off your laptop.
              </h2>
            </div>
            <Link href="/product" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E8E4F] hover:underline">
              Explore product <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-12">
            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5 md:col-span-7">
              <KeyRound className="h-5 w-5 text-[#1E8E4F]" />
              <h3 className="mt-4 text-lg font-semibold text-[#14171A]">
                Server-Side Model Proxy
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Stream frontier models through your account quota with hard monthly spend caps.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-white p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5 md:col-span-5">
              <ShieldCheck className="h-5 w-5 text-[#C2592B]" />
              <h3 className="mt-4 text-lg font-semibold text-[#14171A]">
                Zero Prompt Storage
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                We meter token counts and cost only, never prompt or response text.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-white p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5 md:col-span-5">
              <Cpu className="h-5 w-5 text-[#C2592B]" />
              <h3 className="mt-4 text-lg font-semibold text-[#14171A]">
                Tamper-Checked Binaries
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Electron Fuses and ASAR hashes verify every release before the API responds.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5 md:col-span-7">
              <Layers className="h-5 w-5 text-[#1E8E4F]" />
              <h3 className="mt-4 text-lg font-semibold text-[#14171A]">
                Sandboxed Local Skills
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Run file edits and scheduled jobs inside explicit folder permissions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Walkthrough Band (#F2F3EF) */}
      <section className="border-t border-[#E7E9E4] bg-[#F2F3EF] py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#C2592B]">
              Walkthrough
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#14171A]">
              From browser sign-in to local execution.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5B6168]">
              Sign in once via your OS keychain, then run tasks directly inside your project.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/demo" className="inline-flex h-10 items-center rounded-lg bg-[#1E8E4F] px-4 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]">
                Open Full Demo
              </Link>
              <Link href="/solutions" className="inline-flex h-10 items-center rounded-lg border border-[#E7E9E4] bg-white px-4 text-sm font-semibold text-[#14171A] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#FAFAF8]">
                View Use Cases
              </Link>
            </div>
          </div>
          <div className="lg:col-span-7">
            <ScreenshotFrame title="Walkthrough Recording" caption="Product screenshot — pending" />
          </div>
        </div>
      </section>

      <ComparisonSection />
      <FaqAccordion />
    </>
  );
}
