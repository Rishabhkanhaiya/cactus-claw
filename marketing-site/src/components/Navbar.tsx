'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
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

  return (
    <header className="sticky top-0 z-40 border-b border-[#222C3C] bg-[#090C10]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#F5F7FA]">
          <Image
            src="/brand/logo.png"
            alt="CactusClaw logo"
            width={28}
            height={28}
            priority
            className="h-7 w-7 rounded-md object-contain"
          />
          <span>{SITE_CONFIG.brandName}</span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm font-medium transition-colors ${
                  active ? 'text-[#22C55E]' : 'text-[#B4C0D0] hover:text-[#F5F7FA]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <a
            href={SITE_CONFIG.portalUrl}
            className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#B4C0D0] transition-colors hover:text-[#F5F7FA]"
          >
            Sign in
          </a>
          <Link
            href="/download"
            className="rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#4ADE80]"
          >
            Download
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-[#222C3C] p-2 text-[#B4C0D0] md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#222C3C] bg-[#11161F] px-6 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-3">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="py-1 text-sm font-medium text-[#B4C0D0] hover:text-[#F5F7FA]"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-3 pt-2 border-t border-[#222C3C]">
              <a
                href={SITE_CONFIG.portalUrl}
                className="flex-1 rounded-lg border border-[#222C3C] py-2 text-center text-sm font-medium text-[#F5F7FA]"
              >
                Sign in
              </a>
              <Link
                href="/download"
                onClick={() => setOpen(false)}
                className="flex-1 rounded-lg bg-[#22C55E] py-2 text-center text-sm font-semibold text-[#052E16]"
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
