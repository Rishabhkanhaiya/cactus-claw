import Link from 'next/link';
import { ExternalLink, BookOpen } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function DocsPage() {
  return (
    <div className="bg-[#FAFAF8] py-16">
      <div className="mx-auto max-w-5xl px-5 sm:px-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
          Documentation
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A]">
          CactusClaw Docs &amp; Guides
        </h1>
        <p className="mt-4 text-base text-[#5B6168]">
          Get started with installation, PKCE login, local skills, and security verification.
        </p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#E7E9E4] bg-white p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
            <BookOpen className="h-5 w-5 text-[#1E8E4F]" />
            <h2 className="mt-3 font-display text-lg font-bold text-[#14171A]">Full Documentation Portal</h2>
            <p className="mt-2 text-sm text-[#5B6168]">
              External docs portal configured at <code className="font-mono text-xs text-[#14171A]">{SITE_CONFIG.docsUrl}</code>.
            </p>
            <a
              href={SITE_CONFIG.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E8E4F] px-4 text-sm font-semibold text-white hover:bg-[#17723F]"
            >
              Open Docs Site <ExternalLink className="h-4 w-4" />
            </a>
          </div>

          <div className="rounded-xl border border-[#E7E9E4] bg-white p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
            <h2 className="font-display text-lg font-bold text-[#14171A]">Quick Links</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5B6168]">
              <li><Link href="/download" className="hover:text-[#1E8E4F]">• Installing &amp; verifying SHA-256 checksums</Link></li>
              <li><Link href="/security" className="hover:text-[#1E8E4F]">• Security architecture &amp; zero prompt logging</Link></li>
              <li><Link href="/legal/notice" className="hover:text-[#1E8E4F]">• Open source attributions (NOTICE)</Link></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
