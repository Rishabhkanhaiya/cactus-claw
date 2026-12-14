'use client';

import { useEffect, useState } from 'react';
import { Download, ShieldCheck, ExternalLink } from 'lucide-react';
import { SITE_CONFIG } from '@/lib/siteConfig';

type OsKind = 'win32' | 'darwin' | 'linux';

interface ReleaseItem {
  version: string;
  platform: string;
  downloadUrl: string;
  sha256: string;
  releaseNotes: string;
  createdAt: string;
}

const OS_META: Record<OsKind, { label: string; ext: string; note: string }> = {
  win32: { label: 'Windows (x64)', ext: '.exe (NSIS Installer)', note: 'Windows 10 / 11 • Authenticode signed' },
  darwin: { label: 'macOS (Universal)', ext: '.dmg (Apple Silicon & Intel)', note: 'macOS 13+ • Signed & notarized' },
  linux: { label: 'Linux (x64)', ext: '.AppImage / .tar.gz', note: 'Ubuntu 22.04+ / Fedora' },
};

function detectOs(): OsKind {
  if (typeof navigator === 'undefined') return 'win32';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac')) return 'darwin';
  if (ua.includes('linux')) return 'linux';
  return 'win32';
}

export function DownloadClient() {
  const [os, setOs] = useState<OsKind>('win32');
  const [releases, setReleases] = useState<ReleaseItem[]>([]);

  useEffect(() => {
    setOs(detectOs());
    if (!SITE_CONFIG.apiBaseUrl) return;
    fetch(`${SITE_CONFIG.apiBaseUrl}/v1/public/releases`)
      .then((r) => (r.ok ? r.json() : { releases: [] }))
      .then((d) => setReleases(d.releases || []))
      .catch(() => setReleases([]));
  }, []);

  const primaryRelease = releases.find((r) => r.platform === os || r.platform === 'all');

  return (
    <>
      <section className="bg-[#FAFAF8] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
              Download
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl">
              Install CactusClaw for {OS_META[os].label}.
            </h1>
            <p className="mt-4 text-base text-[#5B6168]">
              {OS_META[os].note}. Verify every build with its published SHA-256 checksum.
            </p>
          </div>

          <div className="mt-10 rounded-2xl border border-[#E7E9E4] bg-white p-6 shadow-[0_1px_3px_rgba(20,23,26,0.06)] sm:p-8">
            <div className="flex flex-wrap gap-2 border-b border-[#E7E9E4] pb-6">
              {(['win32', 'darwin', 'linux'] as OsKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setOs(kind)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                    os === kind
                      ? 'bg-[#1E8E4F] text-white'
                      : 'border border-[#E7E9E4] bg-[#FAFAF8] text-[#5B6168] hover:text-[#14171A]'
                  }`}
                >
                  {OS_META[kind].label}
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#14171A]">
                  CactusClaw {primaryRelease?.version ?? 'Latest'} — {OS_META[os].label}
                </h2>
                <p className="mt-1 text-sm text-[#5B6168]">{OS_META[os].ext}</p>
                {primaryRelease?.sha256 ? (
                  <p className="mt-3 break-all font-mono text-xs text-[#14171A]">
                    SHA-256: <span className="text-[#1E8E4F]">{primaryRelease.sha256}</span>
                  </p>
                ) : (
                  <p className="mt-3 font-mono text-xs text-[#C2592B]">
                    SHA-256 checksum appears once a release is published in Admin → Releases.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                {primaryRelease?.downloadUrl ? (
                  <a
                    href={primaryRelease.downloadUrl}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E8E4F] px-5 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]"
                  >
                    <Download className="h-4 w-4" /> Download Installer
                  </a>
                ) : (
                  <span className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E7E9E4] bg-[#F2F3EF] px-5 text-sm font-semibold text-[#5B6168]">
                    Installer Upload Coming Soon
                  </span>
                )}
                <a
                  href={`${SITE_CONFIG.social.github}/releases`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E7E9E4] bg-white px-4 text-sm font-semibold text-[#14171A] hover:bg-[#F2F3EF]"
                >
                  Changelog <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-[#E7E9E4] bg-[#F2F3EF] py-14">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="rounded-xl border border-[#E7E9E4] bg-white p-6 shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
            <div className="flex items-center gap-2 text-base font-semibold text-[#14171A]">
              <ShieldCheck className="h-5 w-5 text-[#1E8E4F]" />
              <span>Verify Checksum Before Running</span>
            </div>
            <div className="mt-4 grid gap-4 font-mono text-xs md:grid-cols-2">
              <div className="rounded-lg border border-[#E7E9E4] bg-[#FAFAF8] p-4">
                <p className="text-[#5B6168]">Windows (PowerShell)</p>
                <code className="mt-1 block break-all text-[#14171A]">Get-FileHash .\CactusClaw-Setup.exe -Algorithm SHA256</code>
              </div>
              <div className="rounded-lg border border-[#E7E9E4] bg-[#FAFAF8] p-4">
                <p className="text-[#5B6168]">macOS / Linux</p>
                <code className="mt-1 block break-all text-[#14171A]">shasum -a 256 CactusClaw-universal.dmg</code>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
