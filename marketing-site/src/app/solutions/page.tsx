import Link from 'next/link';
import { AppWindowPreview } from '@/components/AppWindowPreview';

const SOLUTIONS = [
  {
    tag: 'Engineering',
    title: 'Code Review & Refactoring Automation',
    before: 'Engineers copy-paste diffs into web chats, lose repository context, and risk pasting proprietary code into unmonitored accounts.',
    after: 'CactusClaw inspects the local repository directly, runs typechecks and test suites, and proposes minimal patches — without logging prompts on our servers.',
  },
  {
    tag: 'Operations',
    title: 'Document & Spreadsheet Workflows',
    before: 'Analysts manually reformat CSV exports, reconcile reports across tools, and repeat the same cleanup steps every week.',
    after: 'Local workspace skills parse, transform, and preview documents inside isolated renderers with deterministic outputs.',
  },
  {
    tag: 'Strategy',
    title: 'Multi-Source Research Agents',
    before: 'Teams open dozens of browser tabs and manually synthesize findings into scattered notes.',
    after: 'Sandboxed browser and web-search tools gather structured findings into local markdown artifacts ready for review.',
  },
  {
    tag: 'Automation',
    title: 'Scheduled Ops & Monitoring Tasks',
    before: 'Recurring checks rely on fragile one-off scripts or manual calendar reminders.',
    after: 'Built-in scheduled task runners execute repeatable local workflows on a schedule with full auditability.',
  },
];

export default function SolutionsPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      <div className="max-w-3xl">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
          Solutions
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
          Practical workflows, before and after.
        </h1>
        <p className="mt-4 text-lg text-[#B4C0D0]">
          How engineering, operations, and research teams replace manual copy-paste loops with controlled desktop automation.
        </p>
      </div>

      <div className="mt-14 space-y-16">
        {SOLUTIONS.map((sol, idx) => {
          const reversed = idx % 2 === 1;
          return (
            <section
              key={sol.title}
              className="grid items-center gap-10 rounded-2xl border border-[#222C3C] bg-[#11161F] p-8 lg:grid-cols-12"
            >
              <div className={`lg:col-span-6 ${reversed ? 'lg:order-2' : ''}`}>
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#22C55E]">
                  {sol.tag}
                </span>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#F5F7FA]">{sol.title}</h2>
                <div className="mt-5 space-y-4 text-sm">
                  <div className="rounded-lg border border-[#222C3C] bg-[#090C10] p-4">
                    <span className="font-mono text-xs font-semibold uppercase text-[#8B98AB]">Before</span>
                    <p className="mt-1 text-[#B4C0D0]">{sol.before}</p>
                  </div>
                  <div className="rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/5 p-4">
                    <span className="font-mono text-xs font-semibold uppercase text-[#22C55E]">After CactusClaw</span>
                    <p className="mt-1 text-[#F5F7FA]">{sol.after}</p>
                  </div>
                </div>
              </div>

              <div className={`lg:col-span-6 ${reversed ? 'lg:order-1' : ''}`}>
                <AppWindowPreview compact />
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-14 flex gap-4">
        <Link href="/demo" className="rounded-lg bg-[#22C55E] px-5 py-3 text-sm font-semibold text-[#052E16]">
          Watch Walkthrough
        </Link>
        <Link href="/pricing" className="rounded-lg border border-[#222C3C] px-5 py-3 text-sm font-semibold text-[#F5F7FA]">
          Compare Plans
        </Link>
      </div>
    </div>
  );
}
