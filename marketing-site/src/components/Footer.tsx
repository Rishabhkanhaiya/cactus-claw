import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import { SITE_CONFIG } from '@/lib/siteConfig';

export function Footer() {
  return (
    <footer className="w-full border-t border-[#E2E8F0] bg-white/15 pt-16 pb-12">
      <div className="mx-auto max-w-[1320px] px-5 md:px-8">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link
              href="/"
              className="inline-block rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2"
            >
              <BrandMark />
            </Link>
            <p className="mt-4 max-w-[36ch] text-[15px] leading-[1.6] text-[#334155]">
              Desktop AI assistant for spreadsheets, presentations, sourced research, and everyday office tasks — reviewed by you before anything goes anywhere.
            </p>
            <p className="mt-5 text-[14px] text-[#334155]">
              Questions or support:{' '}
              <Link
                href="/contact"
                className="font-semibold text-[#2F6FED] underline decoration-[#CBD5E1] underline-offset-4 hover:text-[#2459C7]"
              >
                Contact us
              </Link>
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#0F1B33]">Product</h3>
            <ul className="mt-4 space-y-3 text-[15px] text-[#334155]">
              <li><Link href="/product" className="hover:text-[#2F6FED]">Product</Link></li>
              <li><Link href="/pricing" className="hover:text-[#2F6FED]">Pricing</Link></li>
              <li><Link href="/download" className="hover:text-[#2F6FED]">Download</Link></li>
              <li><Link href="/enterprise" className="hover:text-[#2F6FED]">Enterprise</Link></li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#0F1B33]">Resources</h3>
            <ul className="mt-4 space-y-3 text-[15px] text-[#334155]">
              <li><Link href="/docs" className="hover:text-[#2F6FED]">Documentation</Link></li>
              <li><Link href="/releases" className="hover:text-[#2F6FED]">Changelog</Link></li>
              <li><Link href="/contact" className="hover:text-[#2F6FED]">Contact &amp; Support</Link></li>
              <li><a href="/portal#/login" className="hover:text-[#2F6FED]">Customer Portal</a></li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#0F1B33]">Legal</h3>
            <ul className="mt-4 space-y-3 text-[15px] text-[#334155]">
              <li><Link href="/legal/terms" className="hover:text-[#2F6FED]">Terms of Service</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-[#2F6FED]">Privacy Policy</Link></li>
              <li><Link href="/legal/acceptable-use" className="hover:text-[#2F6FED]">Acceptable Use Policy</Link></li>
              <li><Link href="/legal/subprocessors" className="hover:text-[#2F6FED]">Subprocessors</Link></li>
              <li><Link href="/legal/dpa" className="hover:text-[#2F6FED]">Data Processing Addendum</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#E2E8F0] pt-8 text-[14px] text-[#526075] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {SITE_CONFIG.brandName}.</p>
          <p>Windows desktop • Human review required</p>
        </div>
      </div>
    </footer>
  );
}
