import Link from 'next/link';
import { ArrowDown, ArrowUpRight, Download } from 'lucide-react';

export function HeroSection() {
  return (
    <section aria-labelledby="hero-heading" className="text-[#101419]">
      <div className="mx-auto max-w-[1320px] px-5 text-center sm:px-8">
        <div className="flex flex-col items-center justify-center pt-10 pb-8 sm:pt-16 sm:pb-10 lg:pt-20 lg:pb-12">
          <p className="inline-flex h-7 items-center justify-center gap-2 rounded-full border border-white bg-white px-5 text-xs font-normal text-[#101419] shadow-2xs sm:px-7">
            <span className="size-2 rounded-full bg-[#2F6FED]" aria-hidden="true" />
            <span><strong className="font-semibold">CactusClaw</strong> for Windows, Mac &amp; Linux</span>
          </p>

          <h1 id="hero-heading" className="mt-3 max-w-[24ch] text-balance text-[clamp(2.5rem,6.4vw,6rem)] font-medium leading-[0.91] tracking-[-0.062em] sm:mt-4">
            The AI workspace <span className="sm:block">for the way you work.</span>
          </h1>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 sm:mt-10 sm:gap-x-5">
            <Link href="/download" className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[#101419] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#101419]">
              Download <Download className="size-4" aria-hidden="true" />
            </Link>
            <a href="/portal#/login" className="inline-flex min-h-12 items-center gap-2 px-3 text-sm font-semibold text-[#101419] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#101419]">
              <span className="underline underline-offset-4">Sign in</span> <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-5 flex max-w-[48rem] flex-col items-center gap-x-4 gap-y-1 border-t border-[#29374638] px-2 pt-4 text-sm leading-relaxed text-[#303942] sm:flex-row sm:pt-3">
            <p>Turn your files and notes into editable spreadsheets, presentations, and reports.</p>
            <a href="#how-it-works" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 font-semibold text-[#141a21] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#141a21]">
              See how it works <ArrowDown className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
