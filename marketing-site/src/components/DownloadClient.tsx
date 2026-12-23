'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Monitor,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

interface ReleaseItem {
  version: string;
  platform: string;
  downloadUrl: string;
  sha256: string;
  releaseNotes: string;
  createdAt: string;
}

type PlatformTab = 'windows' | 'macos' | 'linux';

const PLATFORM_TABS: Array<{ id: PlatformTab; label: string }> = [
  { id: 'windows', label: 'Windows' },
  { id: 'macos', label: 'macOS' },
  { id: 'linux', label: 'Linux' },
];

export function DownloadClient() {
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [platform, setPlatform] = useState<PlatformTab>('windows');
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    const apiBase = SITE_CONFIG.apiBaseUrl || '';
    fetch(`${apiBase}/v1/public/releases`)
      .then((r) => (r.ok ? r.json() : { releases: [] }))
      .then((d) => setReleases(d.releases || []))
      .catch(() => setReleases([]));
  }, []);

  const winRelease = releases.find((r) => r.platform === 'win32' || r.platform === 'all');
  const releaseDate = winRelease?.createdAt
    ? new Date(winRelease.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  function handleCopySha(hash: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(hash).catch(() => {});
    }
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-[1160px] px-5 pb-24 pt-8 md:px-8 md:pt-12">
        {/* Top Announcement Pill */}
        <AnimatePresence>
          {bannerOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }}
              className="mb-8 flex justify-center"
            >
              <div className="inline-flex items-center gap-2.5 rounded-full border border-white bg-white py-1.5 pl-3.5 pr-2 text-xs font-medium text-[#101419] shadow-[0_6px_20px_#223b6010] sm:text-sm">
                <span className="size-2 rounded-full bg-[#2F6FED]" aria-hidden="true" />
                <span>CactusClaw Desktop is available for Windows 10 &amp; 11</span>
                <Link
                  href="/releases"
                  className="inline-flex items-center gap-1 font-semibold text-[#24467d] hover:underline"
                >
                  Release notes <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => setBannerOpen(false)}
                  aria-label="Dismiss announcement"
                  className="grid size-6 place-items-center rounded-full text-[#526075] transition-colors hover:bg-[#e3effa] hover:text-[#101419]"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Centered Hero + Platform Tabs */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <h1 className="text-balance text-5xl font-medium leading-[0.98] tracking-[-0.055em] text-[#101419] sm:text-6xl md:text-7xl">
            Download CactusClaw
          </h1>

          {/* Antigravity-style underline platform tabs */}
          <div className="mt-8 flex justify-center">
            <div
              role="tablist"
              aria-label="Operating system"
              className="inline-flex items-center gap-6 border-b border-[#879dbe35] px-4"
            >
              {PLATFORM_TABS.map((tab) => {
                const active = platform === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPlatform(tab.id)}
                    className={`relative pb-3 text-sm font-medium transition-colors ${
                      active ? 'font-semibold text-[#101419]' : 'text-[#526075] hover:text-[#101419]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {tab.id === 'windows' && <Monitor className="size-4" aria-hidden="true" />}
                      {tab.label}
                    </span>
                    {active && (
                      <motion.span
                        layoutId="download-platform-underline"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-x-0 -bottom-px h-0.5 bg-[#101419]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Platform Download Block */}
          <AnimatePresence mode="wait">
            {platform === 'windows' ? (
              <motion.div
                key="windows"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
                transition={{ duration: 0.25 }}
                className="mt-8 flex flex-col items-center"
              >
                <div className="inline-flex items-center gap-2.5">
                  <h2 className="text-2xl font-medium tracking-tight text-[#101419] sm:text-3xl">
                    CactusClaw Workspace
                  </h2>
                  <span className="rounded-full border border-[#879dbe45] bg-white px-3 py-0.5 font-mono text-xs font-semibold text-[#24467d]">
                    {winRelease?.version ? `v${winRelease.version}` : 'Windows x64'}
                  </span>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <a
                    href={
                      winRelease?.version
                        ? `${SITE_CONFIG.apiBaseUrl}/download/win32?version=${encodeURIComponent(winRelease.version)}`
                        : `${SITE_CONFIG.apiBaseUrl}/download/win32`
                    }
                    className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-[#101419] px-7 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(16,20,25,0.18)] transition-colors hover:bg-[#2b3540]"
                  >
                    <Download className="size-4" aria-hidden="true" />
                    <span>Download for x64</span>
                  </a>
                </div>

                <p className="mt-4 text-xs text-[#46586e] sm:text-sm">
                  Windows 10 (64-bit) or later · Installer: <code className="font-mono text-[#101419]">.exe</code> (NSIS)
                  {releaseDate ? ` · Released ${releaseDate}` : ''}
                </p>

                <Link
                  href="/releases"
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#24467d] underline-offset-4 hover:underline"
                >
                  View previous releases <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </motion.div>
            ) : (
              <motion.div
                key={platform}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
                transition={{ duration: 0.25 }}
                className="mx-auto mt-8 max-w-[520px] rounded-2xl border border-white bg-white p-6 shadow-[0_12px_32px_#223b600f]"
              >
                <span className="inline-flex rounded-full bg-[#e3effa] px-3 py-1 text-xs font-semibold text-[#24467d]">
                  Coming soon
                </span>
                <h2 className="mt-3 text-xl font-semibold text-[#101419]">
                  {platform === 'macos' ? 'macOS' : 'Linux'} builds are not available yet
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#303942]">
                  CactusClaw currently runs on Windows 10 and Windows 11 (64-bit). Manage your plan or upgrade in billing while {platform === 'macos' ? 'macOS' : 'Linux'} builds are in progress.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <a
                    href="/portal#/billing"
                    className="inline-flex min-h-10 items-center rounded-full bg-[#101419] px-5 text-sm font-semibold text-white hover:bg-[#2b3540]"
                  >
                    Go to billing
                  </a>
                  <button
                    type="button"
                    onClick={() => setPlatform('windows')}
                    className="inline-flex min-h-10 items-center rounded-full border border-[#344353]/35 bg-white px-5 text-sm font-semibold text-[#101419] hover:bg-[#f4f8ff]"
                  >
                    Switch to Windows
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* White Rounded Card (matching Antigravity's secondary card below download hero) */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.12 }}
          className="mt-12 rounded-[28px] border border-white bg-white p-6 shadow-[0_20px_56px_#223b6012] sm:p-10"
        >
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            {/* Left: Setup summary, checksum, docs link */}
            <div className="flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2.5">
                  <h2 className="text-2xl font-semibold tracking-tight text-[#101419]">
                    Setup &amp; Requirements
                  </h2>
                  <span className="rounded-full border border-[#d6e0ee] bg-[#f8fbff] px-2.5 py-0.5 text-xs font-semibold text-[#24467d]">
                    64-bit
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#303942]">
                  Install CactusClaw locally on Windows to prepare spreadsheets, decks, and sourced research with full human review before sharing.
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#303942]">
                  {[
                    'Windows 10 (64-bit) or Windows 11',
                    'At least 8 GB RAM and 3 GB free disk space',
                    'Internet connection and an active CactusClaw account',
                  ].map((req) => (
                    <li key={req} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#138a7c]" aria-hidden="true" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-4 border-t border-[#e6edf7] pt-5 text-sm">
                <Link
                  href="/docs/install-and-sign-in"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#24467d] hover:underline"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  Install &amp; sign-in guide
                </Link>
                <Link
                  href="/releases"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#46586e] hover:text-[#101419]"
                >
                  Release notes <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Right: Install steps, optional SHA-256 & SmartScreen notice */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#e3eaf5] bg-[#f8fbff] p-5">
                <p className="text-xs font-semibold tracking-wider text-[#46586e] uppercase">
                  Install steps
                </p>
                <ol className="mt-3 space-y-2 text-sm text-[#101419]">
                  <li>
                    <span className="font-semibold text-[#24467d]">1.</span> Download the Windows <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">.exe</code> installer above.
                  </li>
                  <li>
                    <span className="font-semibold text-[#24467d]">2.</span> Open the file and follow the setup wizard prompts.
                  </li>
                  <li>
                    <span className="font-semibold text-[#24467d]">3.</span> Launch CactusClaw and sign in with your account.
                  </li>
                </ol>
              </div>

              {winRelease?.sha256 && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#e3eaf5] bg-[#f8fbff] px-4 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#46586e]">
                      <ShieldCheck className="size-3.5 text-[#138a7c]" aria-hidden="true" />
                      SHA-256 Checksum
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-[#101419]">
                      {winRelease.sha256}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopySha(winRelease.sha256)}
                    aria-label="Copy SHA-256 checksum"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#d6e0ee] bg-white px-3 py-1 text-xs font-semibold text-[#24467d] hover:bg-[#eaf2ff]"
                  >
                    {copiedHash ? (
                      <>
                        <Check className="size-3 text-[#138a7c]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-[#f5c469] bg-[#fffbeb] p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#b45309]" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[#101419]">
                      Windows SmartScreen notice
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#44506a] sm:text-sm">
                      Our Windows installer is currently unsigned while we complete code-signing setup. If Windows shows &ldquo;Windows protected your PC&rdquo;, click <strong>More info</strong> and then <strong>Run anyway</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.section>
      </div>
    </MotionConfig>
  );
}
