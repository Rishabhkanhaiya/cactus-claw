import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import { SITE_CONFIG } from '@/lib/siteConfig';

export function Footer() {
  return (
    <footer className="border-t border-[#E7E9E4] bg-white">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <Link href="/">
              <BrandMark />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#5B6168]">
              Autonomous desktop AI workspace with server-side key custody, OS keychain sessions, and zero prompt logging.
            </p>
            <p className="mt-4 text-xs text-[#5B6168]">
              Contact:{' '}
              <a href={`mailto:${SITE_CONFIG.supportEmail}`} className="text-[#14171A] underline decoration-[#E7E9E4] hover:text-[#1E8E4F]">
                {SITE_CONFIG.supportEmail}
              </a>
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#14171A]">Product</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5B6168]">
              <li><Link href="/product" className="hover:text-[#14171A]">Overview</Link></li>
              <li><Link href="/solutions" className="hover:text-[#14171A]">Solutions</Link></li>
              <li><Link href="/demo" className="hover:text-[#14171A]">Demo</Link></li>
              <li><Link href="/pricing" className="hover:text-[#14171A]">Pricing</Link></li>
              <li><Link href="/download" className="hover:text-[#14171A]">Download</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#14171A]">Trust &amp; Resources</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5B6168]">
              <li><Link href="/security" className="hover:text-[#14171A]">Security &amp; Trust</Link></li>
              <li><Link href="/docs" className="hover:text-[#14171A]">Documentation</Link></li>
              <li><Link href="/status" className="hover:text-[#14171A]">System Status</Link></li>
              <li><a href={SITE_CONFIG.portalUrl} className="hover:text-[#14171A]">Customer Portal</a></li>
              <li><a href={SITE_CONFIG.social.github} target="_blank" rel="noreferrer" className="hover:text-[#14171A]">GitHub Repository</a></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#14171A]">Legal &amp; Open Source</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5B6168]">
              <li><Link href="/legal/terms" className="hover:text-[#14171A]">Terms of Service</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-[#14171A]">Privacy Policy</Link></li>
              <li><Link href="/legal/dpa" className="hover:text-[#14171A]">Data Processing Addendum</Link></li>
              <li><Link href="/legal/notice" className="font-medium text-[#1E8E4F] hover:underline">Built on open source (NOTICE)</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#E7E9E4] pt-6 text-xs text-[#5B6168] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {SITE_CONFIG.brandName}. Built on open source — see <Link href="/legal/notice" className="underline hover:text-[#14171A]">NOTICE.md</Link>.</p>
          <p className="font-mono text-[11px]">Zero prompt logging • Signed releases</p>
        </div>
      </div>
    </footer>
  );
}
