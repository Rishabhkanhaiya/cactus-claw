import Image from 'next/image';
import Link from 'next/link';
import { SITE_CONFIG } from '@/lib/siteConfig';

export function Footer() {
  return (
    <footer className="border-t border-[#222C3C] bg-[#090C10]">
      <div className="mx-auto max-w-7xl px-6 py-14">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <Link href="/" className="flex items-center gap-2.5 font-display text-lg font-bold text-[#F5F7FA]">
              <Image
                src="/brand/logo.png"
                alt="CactusClaw logo"
                width={26}
                height={26}
                className="h-6 w-6 rounded object-contain"
              />
              <span>{SITE_CONFIG.brandName}</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#8B98AB]">
              Autonomous desktop AI workspace with server-side key custody, OS keychain sessions, and zero prompt logging.
            </p>
            <p className="mt-4 text-xs text-[#8B98AB]">
              Contact:{' '}
              <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-[#B4C0D0] underline decoration-[#222C3C] hover:text-[#F5F7FA]">
                {SITE_CONFIG.supportEmail}
              </a>
            </p>
          </div>

          <div className="md:col-span-2">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F5F7FA]">Product</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[#8B98AB]">
              <li><Link href="/product" className="hover:text-[#F5F7FA]">Overview</Link></li>
              <li><Link href="/solutions" className="hover:text-[#F5F7FA]">Solutions</Link></li>
              <li><Link href="/demo" className="hover:text-[#F5F7FA]">Demo</Link></li>
              <li><Link href="/pricing" className="hover:text-[#F5F7FA]">Pricing</Link></li>
              <li><Link href="/download" className="hover:text-[#F5F7FA]">Download</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F5F7FA]">Trust &amp; Resources</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[#8B98AB]">
              <li><Link href="/security" className="hover:text-[#F5F7FA]">Security &amp; Trust</Link></li>
              <li><Link href="/docs" className="hover:text-[#F5F7FA]">Documentation</Link></li>
              <li><Link href="/status" className="hover:text-[#F5F7FA]">System Status</Link></li>
              <li><a href={SITE_CONFIG.portalUrl} className="hover:text-[#F5F7FA]">Customer Portal</a></li>
              <li><a href={SITE_CONFIG.social.github} target="_blank" rel="noreferrer" className="hover:text-[#F5F7FA]">GitHub Repository</a></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F5F7FA]">Legal &amp; Open Source</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-[#8B98AB]">
              <li><Link href="/legal/terms" className="hover:text-[#F5F7FA]">Terms of Service</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-[#F5F7FA]">Privacy Policy</Link></li>
              <li><Link href="/legal/dpa" className="hover:text-[#F5F7FA]">Data Processing Addendum</Link></li>
              <li><Link href="/legal/notice" className="text-[#B4C0D0] hover:text-[#22C55E]">Built on open source (NOTICE)</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#222C3C] pt-6 text-xs text-[#8B98AB] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {SITE_CONFIG.brandName}. Built on open source — see <Link href="/legal/notice" className="underline hover:text-[#F5F7FA]">NOTICE.md</Link>.</p>
          <p className="font-mono text-[11px]">Zero prompt logging • Signed releases</p>
        </div>
      </div>
    </footer>
  );
}
