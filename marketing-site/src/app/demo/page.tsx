import Link from 'next/link';
import { ShieldCheck, Terminal, KeyRound } from 'lucide-react';
import { ScreenshotFrame } from '@/components/ScreenshotFrame';

export default function DemoPage() {
  return (
    <>
      <section className="bg-[#FAFAF8] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#C2592B]">
              Product Demo
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl">
              End-to-end walkthrough.
            </h1>
            <p className="mt-4 text-lg text-[#5B6168]">
              Watch a task move from browser sign-in to local execution and server metering.
            </p>
          </div>
        </div>
      </section>

      <section className="border-y border-[#E7E9E4] bg-[#F2F3EF] py-14">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <ScreenshotFrame
            title="CactusClaw Walkthrough (demo.mp4 slot)"
            caption="Product screenshot / recording — pending"
          />
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-6 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <KeyRound className="h-5 w-5 text-[#1E8E4F]" />
              <h2 className="mt-3 font-display text-lg font-semibold text-[#14171A]">1. PKCE Sign-In</h2>
              <p className="mt-2 text-sm text-[#5B6168]">
                Desktop exchanges an S256 PKCE code and saves the refresh token in your OS keychain.
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-6 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <Terminal className="h-5 w-5 text-[#C2592B]" />
              <h2 className="mt-3 font-display text-lg font-semibold text-[#14171A]">2. Local Execution</h2>
              <p className="mt-2 text-sm text-[#5B6168]">
                Code diffs and tests run in your workspace while inference streams through <code className="font-mono text-xs">/v1/ai</code>.
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-6 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <ShieldCheck className="h-5 w-5 text-[#1E8E4F]" />
              <h2 className="mt-3 font-display text-lg font-semibold text-[#14171A]">3. Private Metering</h2>
              <p className="mt-2 text-sm text-[#5B6168]">
                Postgres records token counts and spend caps with zero prompt text saved.
              </p>
            </div>
          </div>

          <div className="mt-10">
            <Link href="/download" className="inline-flex h-11 items-center rounded-lg bg-[#1E8E4F] px-6 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]">
              Download &amp; Try Locally
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
