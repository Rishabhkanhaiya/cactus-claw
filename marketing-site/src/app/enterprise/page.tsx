import Link from 'next/link';
import { ArrowUpRight, ClipboardList, Files, Monitor } from 'lucide-react';

const rollout = [
  { icon: Monitor, title: 'Choose a pilot team', description: 'Start with a Windows team that regularly prepares workbooks, reports, or presentations. Pick one repeatable workflow and agree on what a successful result looks like.' },
  { icon: Files, title: 'Agree on a review process', description: 'Choose which files the team can use, who reviews each deliverable, and how reviewers check figures and sources before sharing.' },
  { icon: ClipboardList, title: 'Define rollout requirements', description: 'Discuss deployment, onboarding, usage limits, procurement, and support with us before expanding the pilot.' },
];

export const metadata = { title: 'Enterprise | CactusClaw', description: 'Plan a CactusClaw pilot for your organization.' };

export default function EnterprisePage() {
  return (
    <>
      <section className="px-5 pb-12 pt-16 text-center sm:px-8 md:pt-24">
        <h1 className="mx-auto max-w-[17ch] text-balance text-5xl font-medium leading-none tracking-[-0.06em] text-[#101419] md:text-7xl">CactusClaw for your organization</h1>
        <p className="mx-auto mt-6 max-w-[53ch] text-lg leading-relaxed text-[#303942]">Give your Windows teams a consistent way to turn working files into editable deliverables and review the results together.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/contact?topic=custom" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#101419] px-5 text-sm font-semibold text-white hover:bg-[#2b3540]">Discuss your rollout <ArrowUpRight className="size-4" aria-hidden="true" /></Link>
          <Link href="/pricing" className="inline-flex min-h-12 items-center rounded-full border border-[#344353]/35 bg-white px-5 text-sm font-semibold text-[#101419] hover:bg-[#f4f8ff]">Compare plans</Link>
        </div>
      </section>
      <section aria-labelledby="pilot-heading" className="mx-auto max-w-[1320px] px-5 pb-20 pt-6 md:px-8">
        <h2 id="pilot-heading" className="text-3xl font-semibold tracking-tight text-[#101419]">Plan a pilot around real work</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {rollout.map(({ icon: Icon, title, description }) => (
            <article key={title} className="rounded-[24px] border border-white bg-white p-6 shadow-[0_12px_36px_#223b6010]">
              <Icon className="size-6 text-[#24467d]" aria-hidden="true" />
              <h3 className="mt-4 text-xl font-semibold text-[#101419]">{title}</h3>
              <p className="mt-2 leading-relaxed text-[#303942]">{description}</p>
            </article>
          ))}
        </div>
        <p className="mt-8 text-sm text-[#303942]">Evaluating data handling or procurement? <Link href="/legal/privacy" className="font-semibold underline underline-offset-4">Read the privacy policy</Link> or <Link href="/legal/dpa" className="font-semibold underline underline-offset-4">request a DPA</Link>.</p>
      </section>
    </>
  );
}
