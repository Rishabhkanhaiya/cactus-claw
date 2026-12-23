import Link from 'next/link';
import { ArrowUpRight, FileCheck2, Gauge, MessageSquareText, ShieldCheck, Workflow } from 'lucide-react';

import { DesktopOverviewSection } from '@/components/DesktopOverviewSection';

import { HeroSection } from '@/components/HeroSection';
import { HomePlansSection } from '@/components/HomePlansSection';
import { MarketplaceSection } from '@/components/MarketplaceSection';

const steps = [
  { icon: MessageSquareText, title: 'Describe the result', text: 'Tell CactusClaw what you need and point it to the files you want it to use.' },
  { icon: Workflow, title: 'Build the first draft', text: 'CactusClaw prepares the workbook, presentation, or document in your Windows workspace.' },
  { icon: FileCheck2, title: 'Review and refine', text: 'Open the output, check the figures or sources, and make any edits before you share it.' },
];

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <MarketplaceSection />
      <DesktopOverviewSection />

      <section id="how-it-works" className="scroll-mt-24 border-y border-[#e4eaf3] bg-[#f4f7fc] py-16 md:py-24" aria-labelledby="how-heading">
        <div className="mx-auto max-w-[1320px] px-5 md:px-8">
          <h2 id="how-heading" className="max-w-[20ch] text-3xl font-semibold leading-[1.05] tracking-[-0.045em] text-[#101419] md:text-5xl">
            From your files to a reviewed draft.
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3 md:gap-10">
            {steps.map(({ icon: Icon, title, text }) => (
              <article key={title} className="border-t border-[#cbd8ec] pt-5">
                <Icon className="size-6 text-[#202c38]" aria-hidden="true" />
                <h3 className="mt-4 text-xl font-semibold tracking-tight text-[#101419]">{title}</h3>
                <p className="mt-2 max-w-[39ch] text-[15px] leading-relaxed text-[#303942]">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="Privacy and pricing" className="mx-auto grid max-w-[1320px] gap-4 px-5 py-14 md:grid-cols-2 md:px-8 md:py-20">
        <article className="rounded-[24px] bg-[#101419]/90 p-7 text-white md:p-10">
          <ShieldCheck className="size-7 text-[#a7c6ff]" aria-hidden="true" />
          <h2 className="mt-5 text-2xl font-semibold tracking-tight">Review what you share</h2>
          <p className="mt-3 max-w-[45ch] text-[15px] leading-relaxed text-[#d4e1f6]">Your workspace is on your computer. See how AI processing, permissions, and account data are handled.</p>
          <Link href="/legal/privacy" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">
            Privacy policy <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </article>
        <article className="rounded-[24px] border border-[#e0e7f1] bg-white p-7 text-[#101419] md:p-10">
          <Gauge className="size-7 text-[#202c38]" aria-hidden="true" />
          <h2 className="mt-5 text-2xl font-semibold tracking-tight">Plans and pricing</h2>
          <p className="mt-3 max-w-[45ch] text-[15px] leading-relaxed text-[#303942]">Compare usage limits and what each plan includes. Contact us for current pricing.</p>
          <Link href="/pricing" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#202c38] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">
            Compare plans <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </article>
      </section>



      <HomePlansSection />
      <section className="border-t border-[#e4eaf3] bg-[#eaf1ff] px-5 py-16 text-center md:py-20">
        <h2 className="mx-auto max-w-[23ch] text-3xl font-semibold leading-tight tracking-[-0.045em] text-[#101419] md:text-5xl">
          Try CactusClaw on your own work.
        </h2>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
          <Link href="/download" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#101419] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#285ac5]">
            Download <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
          <a href="/portal#/login" className="inline-flex min-h-12 items-center rounded-xl border border-[#cad8ee] bg-white px-5 text-sm font-semibold text-[#101419] hover:bg-[#f5f8ff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#285ac5]">
            Sign in
          </a>
        </div>
      </section>
    </>
  );
}
