import Link from 'next/link';
import { ExternalLink, BookOpen } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
        Documentation
      </p>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA]">
        CactusClaw Docs &amp; Guides
      </h1>
      <p className="mt-4 text-base text-[#B4C0D0]">
        Get started with installation, PKCE login, local skills, and security verification.
      </p>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <BookOpen className="h-5 w-5 text-[#22C55E]" />
          <h2 className="mt-3 font-display text-lg font-bold">Full Documentation Portal</h2>
          <p className="mt-2 text-sm text-[#B4C0D0]">
            External docs portal configured at <code className="font-mono text-xs">{SITE_CONFIG.docsUrl}</code>.
          </p>
          <a
            href={SITE_CONFIG.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#052E16]"
          >
            Open Docs Site <ExternalLink className="h-4 w-4" />
          </a>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <h2 className="font-display text-lg font-bold">Quick Links</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-[#B4C0D0]">
            <li><Link href="/download" className="hover:text-[#22C55E]">• Installing &amp; verifying SHA-256 checksums</Link></li>
            <li><Link href="/security" className="hover:text-[#22C55E]">• Security architecture &amp; zero prompt logging</Link></li>
            <li><Link href="/legal/notice" className="hover:text-[#22C55E]">• Open source attributions (NOTICE)</Link></li>
          </ul>
        </div>
      </div>
    </div>
  );
}
