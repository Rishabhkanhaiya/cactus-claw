import Link from 'next/link';
import { Download } from 'lucide-react';

export default function ReleasesPage() {
  return (
    <section className="bg-gradient-to-b from-[#FFFFFF] to-[#F5F8FD] py-[56px] md:py-[96px]">
      <div className="mx-auto max-w-[900px] px-5 md:px-8">
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">
          Release Notes
        </p>
        <h1 className="mt-3 text-[34px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0F1B33] md:text-[48px]">
          Desktop Release History
        </h1>
        <p className="mt-4 text-[18px] leading-[1.65] text-[#44506A]">
          Updates for the CactusClaw Windows desktop app.
        </p>

        <div className="mt-10 space-y-6">
          <article className="rounded-[12px] border border-[#E3E9F3] bg-[#FFFFFF] p-8 shadow-[0_8px_24px_rgba(15,27,51,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-[20px] font-bold text-[#0F1B33]">Version 2026.12.23 — Early Access</h2>
              <span className="rounded-full bg-[#EAF2FF] px-3 py-1 text-[12px] font-semibold text-[#2F6FED]">
                Windows x64
              </span>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-[1.6] text-[#44506A]">
              <li>Fixed AI engine startup on packaged Windows builds (enabled Electron RunAsNode for DSH and MCP servers).</li>
              <li>Switched default prompts and locale fallbacks to English (en-US) across agent, documents, and UI.</li>
              <li>Direct CDN delivery for in-app auto-updates and website installer downloads.</li>
            </ul>
            <div className="mt-6">
              <Link
                href="/download"
                className="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#2F6FED] px-6 text-[15px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#2459C7]"
              >
                <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Go to Download</span>
              </Link>
            </div>
          </article>

          <article className="rounded-[12px] border border-[#E3E9F3] bg-[#FFFFFF] p-8 shadow-[0_8px_24px_rgba(15,27,51,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-[20px] font-bold text-[#0F1B33]">Version 2026.12.11 — Early Access</h2>
              <span className="rounded-full bg-[#EAF2FF] px-3 py-1 text-[12px] font-semibold text-[#2F6FED]">
                Windows x64
              </span>
            </div>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-[1.6] text-[#44506A]">
              <li>Windows NSIS installer for early-access testers with invite codes.</li>
              <li>Spreadsheets, Presentations, Research, and Everyday file tasks with local review.</li>
              <li>Browser-based sign-in with email/password or Google Sign-In and credit cap enforcement.</li>
            </ul>
            <div className="mt-6">
              <Link
                href="/download"
                className="inline-flex h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#2F6FED] px-6 text-[15px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#2459C7]"
              >
                <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Go to Download</span>
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
