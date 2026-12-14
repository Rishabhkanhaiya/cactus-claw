import Link from 'next/link';
import { ScreenshotFrame } from '@/components/ScreenshotFrame';

const SOLUTIONS = [
  {
    tag: 'Engineering',
    title: 'Code Review Automation',
    before: 'Engineers paste diffs into web chats and lose local repository context.',
    after: 'CactusClaw reads the repository directly, runs your test suite, and stages clean patches.',
  },
  {
    tag: 'Operations',
    title: 'Document Workflows',
    before: 'Analysts manually clean CSV exports and repeat the same formatting steps every week.',
    after: 'Local workspace skills transform files and preview outputs inside isolated renderers.',
  },
  {
    tag: 'Strategy',
    title: 'Research Agents',
    before: 'Teams juggle dozens of browser tabs to assemble one briefing note.',
    after: 'Sandboxed browser tools collect findings into structured markdown ready for review.',
  },
  {
    tag: 'Automation',
    title: 'Scheduled Ops Tasks',
    before: 'Recurring checks depend on brittle scripts or manual reminders.',
    after: 'Built-in scheduled runners execute repeatable workflows on your cadence.',
  },
];

export default function SolutionsPage() {
  return (
    <>
      <section className="bg-[#FAFAF8] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#C2592B]">
              Solutions
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl">
              Real workflows, before and after.
            </h1>
            <p className="mt-4 text-lg text-[#5B6168]">
              Replace manual copy-paste loops with controlled desktop automation.
            </p>
          </div>
        </div>
      </section>

      {SOLUTIONS.map((sol, idx) => {
        const reversed = idx % 2 === 1;
        const bgClass = idx % 2 === 0 ? 'bg-white' : 'bg-[#F2F3EF]';
        return (
          <section key={sol.title} className={`border-t border-[#E7E9E4] py-16 ${bgClass}`}>
            <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-12">
              <div className={`lg:col-span-6 ${reversed ? 'lg:order-2' : ''}`}>
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1E8E4F]">
                  {sol.tag}
                </span>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#14171A]">{sol.title}</h2>
                <div className="mt-5 space-y-4 text-sm">
                  <div className="rounded-lg border border-[#E7E9E4] bg-[#FAFAF8] p-4">
                    <span className="font-mono text-xs font-semibold uppercase text-[#5B6168]">Before</span>
                    <p className="mt-1 text-[#5B6168]">{sol.before}</p>
                  </div>
                  <div className="rounded-lg border border-[#1E8E4F]/30 bg-[#1E8E4F]/5 p-4">
                    <span className="font-mono text-xs font-semibold uppercase text-[#1E8E4F]">After CactusClaw</span>
                    <p className="mt-1 text-[#14171A]">{sol.after}</p>
                  </div>
                </div>
              </div>

              <div className={`lg:col-span-6 ${reversed ? 'lg:order-1' : ''}`}>
                <ScreenshotFrame title={sol.title} caption="Product screenshot — pending" />
              </div>
            </div>
          </section>
        );
      })}

      <section className="border-t border-[#E7E9E4] bg-white py-12">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-4 px-5 sm:px-6">
          <Link href="/demo" className="inline-flex h-11 items-center rounded-lg bg-[#1E8E4F] px-6 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]">
            Watch Walkthrough
          </Link>
          <Link href="/pricing" className="inline-flex h-11 items-center rounded-lg border border-[#E7E9E4] bg-white px-6 text-sm font-semibold text-[#14171A] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#F2F3EF]">
            Compare Plans
          </Link>
        </div>
      </section>
    </>
  );
}
