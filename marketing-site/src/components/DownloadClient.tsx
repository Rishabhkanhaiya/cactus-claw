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

const PLATFORM_CONFIG: Record<
  PlatformTab,
  {
    label: string;
    platformKeys: string[];
    endpoint: string;
    badgeFallback: string;
    buttonLabel: string;
    osRequirement: string;
    installerNote: string;
    extLabel: string;
    steps: string[];
  }
> = {
  windows: {
    label: 'Windows',
    platformKeys: ['win32', 'all'],
    endpoint: 'win32',
    badgeFallback: 'Windows x64',
    buttonLabel: 'Download for x64',
    osRequirement: 'Windows 10 (64-bit) or Windows 11',
    installerNote: 'Windows 10 (64-bit) or later · Installer: .exe (NSIS)',
    extLabel: '.exe',
    steps: [
      'Download the Windows .exe installer above.',
      'Open the file and follow the setup wizard prompts.',
      'Launch CactusClaw and sign in with your account.',
    ],
  },
  macos: {
    label: 'macOS',
    platformKeys: ['darwin', 'mac', 'all'],
    endpoint: 'darwin',
    badgeFallback: 'Apple Silicon & Intel',
    buttonLabel: 'Download for macOS',
    osRequirement: 'macOS 13 Ventura or later (Universal)',
    installerNote: 'macOS 13+ · Installer: .dmg (Universal)',
    extLabel: '.dmg',
    steps: [
      'Download the macOS .dmg disk image above.',
      'Open the image and drag CactusClaw into Applications.',
      'Launch CactusClaw and sign in with your account.',
    ],
  },
  linux: {
    label: 'Linux',
    platformKeys: ['linux', 'all'],
    endpoint: 'linux',
    badgeFallback: 'Linux x64',
    buttonLabel: 'Download for Linux',
    osRequirement: 'Ubuntu 22.04+, Fedora 38+, or Debian 12+ (64-bit)',
    installerNote: '64-bit Linux · Package: .AppImage / .deb',
    extLabel: '.AppImage',
    steps: [
      'Download the Linux package above.',
      'Make the AppImage executable (chmod +x) or install the package.',
      'Launch CactusClaw and sign in with your account.',
    ],
  },
};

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

  const currentCfg = PLATFORM_CONFIG[platform];
  const activeRelease = releases.find((r) => currentCfg.platformKeys.includes(r.platform));
  const releaseDate = activeRelease?.createdAt
    ? new Date(activeRelease.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  const downloadHref = activeRelease?.version
    ? `${SITE_CONFIG.apiBaseUrl}/download/${currentCfg.endpoint}?version=${encodeURIComponent(activeRelease.version)}`
    : `${SITE_CONFIG.apiBaseUrl}/download/${currentCfg.endpoint}`;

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
                <span>CactusClaw Workspace is available for Windows, macOS &amp; Linux</span>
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
            <motion.div
              key={platform}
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
                  {activeRelease?.version ? `v${activeRelease.version}` : currentCfg.badgeFallback}
                </span>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <a
                  href={downloadHref}
                  className="inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-[#101419] px-7 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(16,20,25,0.18)] transition-colors hover:bg-[#2b3540]"
                >
                  <Download className="size-4" aria-hidden="true" />
                  <span>{currentCfg.buttonLabel}</span>
                </a>
              </div>

              <p className="mt-4 text-xs text-[#46586e] sm:text-sm">
                {currentCfg.installerNote}
                {releaseDate ? ` · Released ${releaseDate}` : ''}
              </p>

              <Link
                href="/releases"
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#24467d] underline-offset-4 hover:underline"
              >
                View previous releases <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </motion.div>
          </AnimatePresence>
        </motion.section>

        {/* White Rounded Card */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.12 }}
          className="mt-12 rounded-[28px] border border-white bg-white p-6 shadow-[0_20px_56px_#223b6012] sm:p-10"
        >
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            {/* Left: Setup summary, requirements, docs link */}
            <div className="flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2.5">
                  <h2 className="text-2xl font-semibold tracking-tight text-[#101419]">
                    Setup &amp; Requirements
                  </h2>
                  <span className="rounded-full border border-[#d6e0ee] bg-[#f8fbff] px-2.5 py-0.5 text-xs font-semibold text-[#24467d]">
                    {currentCfg.label}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#303942]">
                  Install CactusClaw locally to prepare spreadsheets, decks, and sourced research with full human review before sharing.
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#303942]">
                  {[
                    currentCfg.osRequirement,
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
                  Install steps ({currentCfg.label})
                </p>
                <ol className="mt-3 space-y-2 text-sm text-[#101419]">
                  {currentCfg.steps.map((step, idx) => (
                    <li key={step}>
                      <span className="font-semibold text-[#24467d]">{idx + 1}.</span> {step}
                    </li>
                  ))}
                </ol>
              </div>

              {platform === 'windows' && (
                <div className="rounded-2xl border border-[#f5c469] bg-[#fffbeb] p-5">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#b45309]" aria-hidden="true" />
                    <div>
                      <h3 className="text-sm font-semibold text-[#101419]">
                        Windows SmartScreen notice
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#44506a] sm:text-sm">
                        If Windows shows &ldquo;Windows protected your PC&rdquo; during early releases, click <strong>More info</strong> and then <strong>Run anyway</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.section>
      </div>
    </MotionConfig>
  );
}
