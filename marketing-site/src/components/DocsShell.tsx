'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Info,
  Lightbulb,
  Search,
  X,
} from 'lucide-react';
import { DOC_GROUPS, DOC_GUIDES, type DocGuide, type DocSection } from '@/lib/docsData';

function highlightMatch(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-[#EAF2FF] px-0.5 font-semibold text-[#2F6FED]">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

function CalloutBlock({ callout }: { callout: NonNullable<DocSection['callout']> }) {
  const styles = {
    note: { wrap: 'border-[#C7DBFF] bg-[#EAF2FF]/60', icon: Info, iconColor: 'text-[#2F6FED]' },
    tip: { wrap: 'border-[#99E6DC] bg-[#E6F8F4]/70', icon: Lightbulb, iconColor: 'text-[#0F766E]' },
    warning: { wrap: 'border-[#F59E0B] bg-[#FFFBEB]', icon: AlertTriangle, iconColor: 'text-[#B45309]' },
    check: { wrap: 'border-[#C7DBFF] bg-[#F6F8FC]', icon: CheckCircle2, iconColor: 'text-[#2F6FED]' },
  }[callout.kind];
  const Icon = styles.icon;
  return (
    <div className={`mt-5 flex items-start gap-3 rounded-[10px] border p-4 ${styles.wrap}`}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.iconColor}`} strokeWidth={1.75} aria-hidden="true" />
      <div className="text-[15px] leading-[1.6]">
        <p className="font-semibold text-[#0F1B33]">{callout.title}</p>
        <p className="mt-1 text-[#334155]">{callout.text}</p>
      </div>
    </div>
  );
}

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-5 overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-[#0F1B33] text-[#FFFFFF]">
      <div className="flex items-center justify-between border-b border-[#1E293B] px-4 py-2 text-[12px] text-[#CBD5E1]">
        <span>{label}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12px] font-medium text-[#E2E8F0] hover:bg-[#1E293B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#2CC5B4]" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-[1.6] text-[#F8FAFC]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function DocsShell({ activeGuide }: { activeGuide: DocGuide }) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeHeading, setActiveHeading] = useState(activeGuide.sections[0]?.id ?? '');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const currentIdx = DOC_GUIDES.findIndex((g) => g.slug === activeGuide.slug);
  const prevGuide = currentIdx > 0 ? DOC_GUIDES[currentIdx - 1] : null;
  const nextGuide = currentIdx >= 0 && currentIdx < DOC_GUIDES.length - 1 ? DOC_GUIDES[currentIdx + 1] : null;

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_GUIDES;
    return DOC_GUIDES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.sections.some(
          (s) => s.heading.toLowerCase().includes(q) || s.body.some((p) => p.toLowerCase().includes(q)),
        ),
    );
  }, [query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 10);
    }
  }, [searchOpen]);

  useEffect(() => {
    const ids = activeGuide.sections.map((s) => s.id);
    if (ids.length === 0) return;
    setActiveHeading(ids[0]);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveHeading(entry.target.id);
          }
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0 },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [activeGuide]);

  return (
    <div className="w-full">
      <div className="mx-auto max-w-[1440px] px-5 pt-8 pb-20 md:px-8 md:pt-10">
        {/* Mobile Sidebar Dropdown + Search Trigger */}
        <div className="mb-6 flex flex-col gap-3 lg:hidden">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-[44px] w-full items-center justify-between rounded-[10px] border border-[#CBD5E1] bg-[#F6F8FC] px-3.5 text-[14px] text-[#526075]"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Search docs…</span>
            </span>
            <kbd className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-1.5 py-0.5 text-[11px] font-semibold">
              Ctrl K
            </kbd>
          </button>

          <label htmlFor="mobile-docs-nav" className="sr-only">
            Select documentation guide
          </label>
          <select
            id="mobile-docs-nav"
            value={activeGuide.slug}
            onChange={(e) => router.push(`/docs/${e.target.value}`)}
            className="h-[44px] w-full rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-[14px] font-semibold text-[#0F1B33]"
          >
            {DOC_GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {DOC_GUIDES.filter((g) => g.group === group).map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Three-column layout directly on page background */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_220px]">
          {/* Left Sticky Sidebar (260px) */}
          <aside className="hidden lg:block">
            <div className="sticky top-[96px] max-h-[calc(100vh-120px)] overflow-y-auto pr-3">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex h-[40px] w-full items-center justify-between rounded-[10px] border border-[#E2E8F0] bg-[#F6F8FC] px-3 text-[13px] text-[#526075] transition-colors hover:border-[#CBD5E1] hover:text-[#0F1B33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED]"
              >
                <span className="inline-flex items-center gap-2">
                  <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Search docs…</span>
                </span>
                <kbd className="rounded border border-[#E2E8F0] bg-[#FFFFFF] px-1.5 py-0.5 text-[11px] font-semibold">
                  Ctrl K
                </kbd>
              </button>

              <nav aria-label="Documentation guides" className="mt-6 space-y-6">
                {DOC_GROUPS.map((group) => {
                  const items = DOC_GUIDES.filter((g) => g.group === group);
                  return (
                    <div key={group}>
                      <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#526075]">
                        {group}
                      </p>
                      <ul className="mt-2 space-y-1">
                        {items.map((guide) => {
                          const isActive = guide.slug === activeGuide.slug;
                          return (
                            <li key={guide.slug}>
                              <Link
                                href={`/docs/${guide.slug}`}
                                className={`block rounded-r-[8px] border-l-2 px-3 py-1.5 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] ${
                                  isActive
                                    ? 'border-[#2F6FED] bg-[#EAF2FF] font-semibold text-[#2F6FED]'
                                    : 'border-transparent font-medium text-[#334155] hover:bg-[#F6F8FC] hover:text-[#0F1B33]'
                                }`}
                              >
                                {guide.title}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </nav>
            </div>
          </aside>

          {/* Center Content (720-760px readable measure) */}
          <article className="mx-auto w-full max-w-[740px]">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-[#526075]">
              <Link href="/docs" className="hover:text-[#2F6FED]">Docs</Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeGuide.group}</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-medium text-[#0F1B33]">{activeGuide.title}</span>
            </nav>

            <h1 className="mt-4 text-[34px] font-bold leading-[42px] tracking-[-0.02em] text-[#0F1B33] md:text-[44px] md:leading-[52px]">
              {activeGuide.title}
            </h1>
            <p className="mt-3 text-[18px] leading-[28px] text-[#334155]">{activeGuide.summary}</p>
            <p className="mt-2 text-[14px] text-[#526075]">
              Last verified against app v{activeGuide.checkedVersion}
            </p>

            <hr className="my-8 border-t border-[#E2E8F0]" />

            <div className="space-y-10">
              {activeGuide.sections.map((sec) => (
                <section key={sec.id} id={sec.id} className="scroll-mt-24">
                  <h2 className="text-[24px] font-bold leading-[32px] tracking-[-0.015em] text-[#0F1B33] md:text-[28px] md:leading-[36px]">
                    {sec.heading}
                  </h2>
                  <div className="mt-3 space-y-4 text-[17px] leading-[1.7] text-[#334155]">
                    {sec.body.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>

                  {sec.steps && (
                    <ol className="mt-5 space-y-3">
                      {sec.steps.map((step, i) => (
                        <li key={step} className="flex items-start gap-3 text-[16px] leading-[1.6] text-[#334155]">
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EAF2FF] text-[12px] font-bold text-[#2F6FED]">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}

                  {sec.codeBlock && <CodeBlock label={sec.codeBlock.label} code={sec.codeBlock.code} />}
                  {sec.callout && <CalloutBlock callout={sec.callout} />}
                </section>
              ))}
            </div>

            {/* Footer Prev/Next + Report Link */}
            <div className="mt-14 border-t border-[#E2E8F0] pt-8">
              <div className="grid gap-4 sm:grid-cols-2">
                {prevGuide ? (
                  <Link
                    href={`/docs/${prevGuide.slug}`}
                    className="group flex flex-col rounded-[12px] border border-[#E2E8F0] p-4 transition-colors hover:border-[#2F6FED] hover:bg-[#F6F8FC]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#526075]">
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Previous
                    </span>
                    <span className="mt-1 text-[16px] font-semibold text-[#0F1B33] group-hover:text-[#2F6FED]">
                      {prevGuide.title}
                    </span>
                  </Link>
                ) : (
                  <div />
                )}

                {nextGuide && (
                  <Link
                    href={`/docs/${nextGuide.slug}`}
                    className="group flex flex-col items-end rounded-[12px] border border-[#E2E8F0] p-4 text-right transition-colors hover:border-[#2F6FED] hover:bg-[#F6F8FC]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#526075]">
                      Next
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="mt-1 text-[16px] font-semibold text-[#0F1B33] group-hover:text-[#2F6FED]">
                      {nextGuide.title}
                    </span>
                  </Link>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between text-[14px] text-[#526075]">
                <Link href="/contact?topic=support" className="font-medium text-[#2F6FED] hover:underline">
                  Report a problem with this page →
                </Link>
              </div>
            </div>
          </article>

          {/* Right Sticky "On this page" TOC (220px, desktop only) */}
          <aside className="hidden xl:block">
            <div className="sticky top-[96px]">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#526075]">
                On this page
              </p>
              <ul className="mt-3 space-y-2 border-l border-[#E2E8F0] pl-3.5 text-[13px]">
                {activeGuide.sections.map((sec) => {
                  const isCurrent = activeHeading === sec.id;
                  return (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        className={`block py-0.5 transition-colors ${
                          isCurrent ? 'font-semibold text-[#2F6FED]' : 'text-[#526075] hover:text-[#0F1B33]'
                        }`}
                      >
                        {sec.heading}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      </div>

      {/* Ctrl/Cmd+K Command Search Dialog */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search documentation"
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#0F1B33]/40 px-4 pt-24 backdrop-blur-[2px]"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-[600px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] shadow-[0_20px_50px_rgba(15,27,51,0.2)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center border-b border-[#E2E8F0] px-4">
              <Search className="h-4 w-4 shrink-0 text-[#526075]" strokeWidth={1.75} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedIdx((i) => Math.min(i + 1, Math.max(searchResults.length - 1, 0)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedIdx((i) => Math.max(i - 1, 0));
                  } else if (e.key === 'Enter' && searchResults[selectedIdx]) {
                    e.preventDefault();
                    router.push(`/docs/${searchResults[selectedIdx].slug}`);
                    setSearchOpen(false);
                  }
                }}
                placeholder="Search documentation guides…"
                className="h-12 w-full bg-transparent px-3 text-[15px] text-[#0F1B33] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="rounded p-1 text-[#526075] hover:bg-[#F6F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[360px] overflow-y-auto p-2">
              {searchResults.map((guide, idx) => (
                <button
                  key={guide.slug}
                  type="button"
                  onClick={() => {
                    router.push(`/docs/${guide.slug}`);
                    setSearchOpen(false);
                  }}
                  className={`flex w-full flex-col rounded-[8px] px-3.5 py-2.5 text-left transition-colors ${
                    idx === selectedIdx ? 'bg-[#EAF2FF]' : 'hover:bg-[#F6F8FC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#0F1B33]">
                      {highlightMatch(guide.title, query)}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#526075]">
                      {guide.group}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-[#526075]">
                    {highlightMatch(guide.summary, query)}
                  </p>
                </button>
              ))}
              {searchResults.length === 0 && (
                <p className="px-4 py-8 text-center text-[14px] text-[#526075]">
                  No guides match &ldquo;{query}&rdquo;.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
