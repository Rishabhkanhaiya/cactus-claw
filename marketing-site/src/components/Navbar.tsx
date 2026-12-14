'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { SITE_CONFIG } from '@/lib/siteConfig';

const NAV_ITEMS = [
  { href: '/product', label: 'Product' },
  { href: '/solutions', label: 'Solutions' },
  { href: '/demo', label: 'Demo' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/security', label: 'Security' },
  { href: '/docs', label: 'Docs' },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-shadow duration-150 ${
        scrolled
          ? 'border-b border-[#E7E9E4] bg-[#FAFAF8]/95 shadow-[0_2px_10px_rgba(20,23,26,0.05)] backdrop-blur-md'
          : 'border-b border-transparent bg-[#FAFAF8]/85 backdrop-blur-sm'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandMark />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm font-medium transition-colors ${
                  active ? 'text-[#1E8E4F]' : 'text-[#5B6168] hover:text-[#14171A]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-5 md:flex">
          <a
            href={SITE_CONFIG.portalUrl}
            className="text-sm font-medium text-[#5B6168] transition-colors hover:text-[#14171A]"
          >
            Sign in
          </a>
          <Link
            href="/download"
            className="group relative overflow-hidden rounded-lg bg-[#1E8E4F] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]"
          >
            <span>Download</span>
            <span
              aria-hidden="true"
              className="absolute inset-x-2 bottom-0.5 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-white/50 via-white to-white/50 transition-transform duration-200 group-hover:scale-x-100"
            />
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-[#E7E9E4] bg-white p-2 text-[#14171A] md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#E7E9E4] bg-white px-5 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-3">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="py-1 text-sm font-medium text-[#5B6168] hover:text-[#14171A]"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#E7E9E4] pt-3">
              <a
                href={SITE_CONFIG.portalUrl}
                className="text-sm font-medium text-[#5B6168] hover:text-[#14171A]"
              >
                Sign in
              </a>
              <Link
                href="/download"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-[#1E8E4F] px-4 py-2 text-sm font-semibold text-white"
              >
                Download
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
