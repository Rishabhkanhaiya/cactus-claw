'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Download, LogOut, Menu, User, X } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { ROLE_USE_CASES, WORKFLOW_USE_CASES } from '@/lib/useCasesData';

const NAV_ITEMS_BEFORE = [{ href: '/product', label: 'Product' }];

const NAV_ITEMS_AFTER = [
  { href: '/pricing', label: 'Pricing' },
  { href: '/enterprise', label: 'Enterprise' },
];

const RESOURCE_LINKS = [
  { href: '/docs', label: 'Documentation', description: 'Installation, first tasks, and workflow guides.' },
  { href: '/releases', label: 'Changelog', description: 'Release notes and desktop updates.' },
];

interface SignedInUser {
  name: string;
  email: string;
}

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hiddenOnScroll, setHiddenOnScroll] = useState(false);
  const [user, setUser] = useState<SignedInUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [mobileUseCasesOpen, setMobileUseCasesOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const useCasesDetailsRef = useRef<HTMLDetailsElement>(null);
  const resourcesDetailsRef = useRef<HTMLDetailsElement>(null);

  function syncMegaMenuState() {
    const ucOpen = Boolean(useCasesDetailsRef.current?.open);
    const resOpen = Boolean(resourcesDetailsRef.current?.open);
    setMegaMenuOpen(ucOpen || resOpen);
  }

  useEffect(() => {
    if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
    if (resourcesDetailsRef.current) resourcesDetailsRef.current.open = false;
    setMegaMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    let lastScroll = Math.max(0, window.scrollY);
    setScrolled(lastScroll > 8);

    const onScroll = () => {
      const scroll = Math.max(0, window.scrollY);
      setScrolled(scroll > 8);

      if (scroll <= 8) {
        setHiddenOnScroll(false);
        lastScroll = scroll;
      } else if (Math.abs(scroll - lastScroll) >= 8) {
        const shouldHide = scroll > 64 && scroll > lastScroll;
        setHiddenOnScroll(shouldHide);
        if (shouldHide) {
          if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
          if (resourcesDetailsRef.current) resourcesDetailsRef.current.open = false;
          setMegaMenuOpen(false);
        }
        lastScroll = scroll;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('cactus_web_token') : null;
    if (!token) return;
    fetch('/v1/account/export', { headers: { authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user?.email) {
          const cleanName = String(d.user.name || d.user.email)
            .replace(/\s*\((Primary|Secondary|Super)?\s*Admin\)\s*/gi, '')
            .trim();
          setUser({ name: cleanName || d.user.email, email: d.user.email });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuBtnRef.current?.focus();
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const firstLink = drawerRef.current?.querySelector<HTMLElement>('a, button');
    firstLink?.focus();
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  function handleSignOut() {
    localStorage.removeItem('cactus_web_token');
    setUser(null);
    setMenuOpen(false);
    setOpen(false);
  }

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b transition-[transform,background-color,border-color,box-shadow] duration-300 ease-out motion-reduce:transition-none ${
        hiddenOnScroll && !open && !megaMenuOpen ? '-translate-y-full' : 'translate-y-0'
      } ${
        megaMenuOpen || scrolled
          ? 'border-[#e4ebf5] bg-white shadow-[0_4px_16px_rgba(15,27,51,0.06)]'
          : 'border-transparent bg-transparent'
      }`}
    >
      <div className="flex h-[64px] w-full items-center justify-between px-4 sm:px-6 xl:px-8">
        <div className="flex h-full items-center gap-5 xl:gap-10">
          <Link
            href="/"
            className="shrink-0 rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2"
          >
            <BrandMark />
          </Link>

          <nav aria-label="Primary navigation" className="hidden h-full items-center gap-2 min-[900px]:flex xl:gap-5">
            {NAV_ITEMS_BEFORE.map((item) => {
              const active = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative rounded-full px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2 ${
                    active
                      ? 'bg-[#7299b8]/20 font-semibold text-[#101419]'
                      : 'text-[#101419] hover:bg-[#7299b8]/20'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <details
              ref={useCasesDetailsRef}
              className="group flex h-full items-center"
              onToggle={(event) => {
                if (event.currentTarget.open && resourcesDetailsRef.current) {
                  resourcesDetailsRef.current.open = false;
                }
                syncMegaMenuState();
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') {
                  if (resourcesDetailsRef.current) resourcesDetailsRef.current.open = false;
                  event.currentTarget.open = true;
                  syncMegaMenuState();
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                syncMegaMenuState();
                event.currentTarget.querySelector('summary')?.focus();
              }}
            >
              <summary
                className={`flex cursor-pointer list-none items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition-colors hover:bg-[#7299b8]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#24467d] group-open:bg-[#7299b8]/20 [&::-webkit-details-marker]:hidden ${
                  pathname?.startsWith('/use-cases') ? 'bg-[#7299b8]/20 font-semibold text-[#101419]' : 'text-[#101419]'
                }`}
              >
                Use cases <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="absolute inset-x-0 top-full border-y border-[#879dbe35] bg-[#e8f3ff]/95 shadow-[0_24px_48px_#213d6522] backdrop-blur-xl">
                <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[220px_1.2fr_1.1fr] gap-8 px-6 py-8 xl:px-8">
                  <div className="flex flex-col justify-between gap-5 pr-2">
                    <p className="text-2xl font-medium leading-[1.15] tracking-tight text-[#101419]">
                      Built for<br />every team
                    </p>
                    <div className="flex flex-col items-start gap-2.5">
                      <Link
                        href="/use-cases"
                        onClick={() => {
                          if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
                          syncMegaMenuState();
                        }}
                        className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#101419] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2b3540] focus-visible:outline-2 focus-visible:outline-[#24467d]"
                      >
                        See overview
                      </Link>
                      <Link
                        href="/docs/your-first-task"
                        onClick={() => {
                          if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
                          syncMegaMenuState();
                        }}
                        className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#344353]/45 bg-white/55 px-5 text-sm font-medium text-[#101419] transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-[#24467d]"
                      >
                        Quickstart docs
                      </Link>
                    </div>
                  </div>

                  <div className="border-l border-[#879dbe40] pl-8">
                    <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-[#46586e]">
                      Workflow use cases
                    </p>
                    <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
                      {WORKFLOW_USE_CASES.map((item) => {
                        const href = `/use-cases/${item.slug}`;
                        const isItemActive = pathname === href;
                        return (
                          <li key={item.slug}>
                            <Link
                              href={href}
                              onClick={() => {
                                if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
                                syncMegaMenuState();
                              }}
                              className={`block rounded-lg px-3 py-2 text-sm leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-[#24467d] ${
                                isItemActive
                                  ? 'bg-[#cfe5fb] font-semibold text-[#101419]'
                                  : 'font-medium text-[#243242] hover:bg-[#cfe5fb]/75 hover:text-[#101419]'
                              }`}
                            >
                              {item.menuTitle}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="border-l border-[#879dbe40] pl-8">
                    <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-[#46586e]">
                      Teams &amp; roles
                    </p>
                    <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
                      {ROLE_USE_CASES.map((item) => {
                        const href = `/use-cases/${item.slug}`;
                        const isItemActive = pathname === href;
                        return (
                          <li key={item.slug}>
                            <Link
                              href={href}
                              onClick={() => {
                                if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
                                syncMegaMenuState();
                              }}
                              className={`block rounded-lg px-3 py-2 text-sm leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-[#24467d] ${
                                isItemActive
                                  ? 'bg-[#cfe5fb] font-semibold text-[#101419]'
                                  : 'font-medium text-[#243242] hover:bg-[#cfe5fb]/75 hover:text-[#101419]'
                              }`}
                            >
                              {item.menuTitle}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            </details>

            {NAV_ITEMS_AFTER.map((item) => {
              const active = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative rounded-full px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2 ${
                    active
                      ? 'bg-[#7299b8]/20 font-semibold text-[#101419]'
                      : 'text-[#101419] hover:bg-[#7299b8]/20'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <details
              ref={resourcesDetailsRef}
              className="group flex h-full items-center"
              onToggle={(event) => {
                if (event.currentTarget.open && useCasesDetailsRef.current) {
                  useCasesDetailsRef.current.open = false;
                }
                syncMegaMenuState();
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') {
                  if (useCasesDetailsRef.current) useCasesDetailsRef.current.open = false;
                  event.currentTarget.open = true;
                  syncMegaMenuState();
                }
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                  syncMegaMenuState();
                }
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                syncMegaMenuState();
                event.currentTarget.querySelector('summary')?.focus();
              }}
            >
              <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-[#101419] transition-colors hover:bg-[#7299b8]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#24467d] group-open:bg-[#7299b8]/20 [&::-webkit-details-marker]:hidden">
                Resources <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="absolute inset-x-0 top-full border-y border-[#879dbe35] bg-[#e8f3ff]/95 shadow-[0_20px_42px_#213d651f] backdrop-blur-xl">
                <div className="grid w-full grid-cols-[0.75fr_1.25fr] gap-12 px-6 py-8 xl:px-8">
                  <p className="max-w-[20ch] text-2xl font-medium leading-snug tracking-tight text-[#101419]">Find a guide or see what’s new.</p>
                  <ul className="grid gap-2 border-l border-[#879dbe55] pl-8">
                    {RESOURCE_LINKS.map(({ href, label, description }) => (
                      <li key={href}>
                        <Link href={href} onClick={(event) => {
                          const details = event.currentTarget.closest('details');
                          if (details) details.open = false;
                          syncMegaMenuState();
                        }} className="group/link flex max-w-xl items-center justify-between gap-4 rounded-xl px-4 py-3 hover:bg-white/65 focus-visible:outline-2 focus-visible:outline-[#24467d]">
                          <span>
                            <span className="block font-semibold text-[#101419]">{label}</span>
                            <span className="block text-sm text-[#101419]">{description}</span>
                          </span>
                          <ArrowUpRight className="size-4 shrink-0 text-[#24467d]" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </details>
          </nav>
        </div>

        <div className="hidden items-center gap-3 min-[900px]:flex">
          {user ? (
            <div className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex h-[44px] items-center gap-2.5 rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-[14px] font-semibold text-[#101419] transition-colors hover:bg-[#F6F8FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EAF2FF] text-[12px] font-bold text-[#2F6FED]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[140px] truncate">{user.name}</span>
                <ChevronDown className="h-4 w-4 text-[#526075]" strokeWidth={1.75} aria-hidden="true" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] p-1.5 shadow-[0_12px_32px_rgba(15,27,51,0.1)]">
                  <a
                    href="/portal"
                    className="flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] font-medium text-[#101419] hover:bg-[#F6F8FC]"
                  >
                    <User className="h-4 w-4 text-[#526075]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Portal</span>
                  </a>
                  <Link
                    href="/download"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[14px] font-medium text-[#101419] hover:bg-[#F6F8FC]"
                  >
                    <Download className="h-4 w-4 text-[#526075]" strokeWidth={1.75} aria-hidden="true" />
                    <span>Download</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-[14px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <a
                href="/portal#/login"
                className="inline-flex h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#344353]/60 bg-transparent px-4 text-[14px] font-medium text-[#101419] transition-colors duration-150 hover:bg-white/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2"
              >
                Sign in <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
              <Link
                href="/download"
                className="inline-flex h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#101419] px-5 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#2b3540] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2"
              >
                Download <Download className="size-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        <button
          ref={menuBtnRef}
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] text-[#101419] transition-colors duration-150 hover:bg-[#F6F8FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-offset-2 min-[900px]:hidden"
        >
          {open ? <X className="h-5 w-5" strokeWidth={1.75} /> : <Menu className="h-5 w-5" strokeWidth={1.75} />}
        </button>
      </div>

      {open && (
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="absolute inset-x-0 top-full z-50 flex h-[calc(100dvh-65px)] flex-col justify-between overflow-y-auto bg-[#e8f3ff] px-5 py-6 min-[900px]:hidden"
        >
          <nav className="flex flex-col gap-2">
            {NAV_ITEMS_BEFORE.map((item) => {
              const active = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-[48px] items-center rounded-[10px] px-4 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#7299b8]/20 font-semibold text-[#101419]'
                      : 'text-[#101419] hover:bg-[#7299b8]/20'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <div>
              <button
                type="button"
                aria-expanded={mobileUseCasesOpen}
                onClick={() => setMobileUseCasesOpen((v) => !v)}
                className={`flex min-h-[48px] w-full items-center justify-between rounded-[10px] px-4 text-sm font-medium transition-colors ${
                  pathname?.startsWith('/use-cases')
                    ? 'bg-[#7299b8]/20 font-semibold text-[#101419]'
                    : 'text-[#101419] hover:bg-[#7299b8]/20'
                }`}
              >
                <span>Use cases</span>
                <ChevronDown
                  className={`size-4 transition-transform ${mobileUseCasesOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {mobileUseCasesOpen && (
                <div className="mt-1 space-y-3 rounded-xl bg-white/45 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/use-cases"
                      onClick={() => setOpen(false)}
                      className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[#101419] px-3 text-sm font-semibold text-white"
                    >
                      <span>See overview</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/docs/your-first-task"
                      onClick={() => setOpen(false)}
                      className="flex min-h-10 items-center justify-center rounded-lg border border-[#344353]/35 bg-white/75 px-3 text-sm font-medium text-[#101419]"
                    >
                      Quickstart docs
                    </Link>
                  </div>
                  <div>
                    <p className="px-2 pb-1 text-xs font-semibold text-[#46586e]">Workflow use cases</p>
                    <div className="grid gap-0.5">
                      {WORKFLOW_USE_CASES.map((item) => (
                        <Link
                          key={item.slug}
                          href={`/use-cases/${item.slug}`}
                          onClick={() => setOpen(false)}
                          className={`rounded-lg px-2.5 py-2 text-sm ${
                            pathname === `/use-cases/${item.slug}`
                              ? 'bg-[#cfe5fb] font-semibold text-[#101419]'
                              : 'text-[#243242] hover:bg-white/65'
                          }`}
                        >
                          {item.menuTitle}
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="px-2 pb-1 text-xs font-semibold text-[#46586e]">Teams &amp; roles</p>
                    <div className="grid gap-0.5">
                      {ROLE_USE_CASES.map((item) => (
                        <Link
                          key={item.slug}
                          href={`/use-cases/${item.slug}`}
                          onClick={() => setOpen(false)}
                          className={`rounded-lg px-2.5 py-2 text-sm ${
                            pathname === `/use-cases/${item.slug}`
                              ? 'bg-[#cfe5fb] font-semibold text-[#101419]'
                              : 'text-[#243242] hover:bg-white/65'
                          }`}
                        >
                          {item.menuTitle}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {NAV_ITEMS_AFTER.map((item) => {
              const active = pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-[48px] items-center rounded-[10px] px-4 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#7299b8]/20 font-semibold text-[#101419]'
                      : 'text-[#101419] hover:bg-[#7299b8]/20'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <p className="px-4 pt-3 text-sm font-semibold text-[#46586e]">Resources</p>
            {RESOURCE_LINKS.map(({ href, label }) => (
              <Link key={href} href={href} onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-4 text-[15px] text-[#101419] hover:bg-white/65 focus-visible:outline-2 focus-visible:outline-[#24467d]">
                {label}
              </Link>
            ))}
          </nav>

          <div className="mt-6 flex flex-col gap-3 border-t border-[#E2E8F0] pt-6">
            {user ? (
              <>
                <a
                  href="/portal"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#344353]/60 bg-transparent px-6 text-sm font-medium text-[#101419] hover:bg-white/45"
                >
                  Portal ({user.name})
                </a>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-6 text-[15px] font-semibold text-[#B91C1C]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <a
                  href="/portal#/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#344353]/60 bg-transparent px-6 text-sm font-medium text-[#101419] hover:bg-white/45"
                >
                  Sign in <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
                <Link
                  href="/download"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#101419] px-6 text-[15px] font-semibold text-white hover:bg-[#2b3540]"
                >
                  Download <Download className="size-4" aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
