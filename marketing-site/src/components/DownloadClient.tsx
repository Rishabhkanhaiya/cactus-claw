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
    <div className="mx-auto max-w-7xl px-6 py-16">
      <div className="max-w-3xl">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
          Download
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
          Install CactusClaw for {OS_META[os].label}.
        </h1>
        <p className="mt-4 text-base text-[#B4C0D0]">
          {OS_META[os].note}. Every production installer is signed and verified with a published SHA-256 checksum.
        </p>
      </div>

      {/* OS Switcher + Primary Download */}
      <div className="mt-10 rounded-2xl border border-[#222C3C] bg-[#11161F] p-8">
        <div className="flex flex-wrap gap-2 border-b border-[#222C3C] pb-6">
          {(['win32', 'darwin', 'linux'] as OsKind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setOs(kind)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                os === kind
                  ? 'bg-[#22C55E] text-[#052E16]'
                  : 'border border-[#222C3C] bg-[#18202C] text-[#B4C0D0] hover:text-[#F5F7FA]'
              }`}
            >
              {OS_META[kind].label}
            </button>
          ))}
        </div>

        <div className="mt-6 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F5F7FA]">
              CactusClaw {primaryRelease?.version ?? 'Latest'} — {OS_META[os].label}
            </h2>
            <p className="mt-1 text-sm text-[#8B98AB]">{OS_META[os].ext}</p>
            {primaryRelease?.sha256 ? (
              <p className="mt-3 font-mono text-xs text-[#B4C0D0]">
                SHA-256: <span className="text-[#22C55E]">{primaryRelease.sha256}</span>
              </p>
            ) : (
              <p className="mt-3 font-mono text-xs text-[#F59E0B]">
                SHA-256 checksum appears automatically once release binary is published in Admin → Releases.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            {primaryRelease?.downloadUrl ? (
              <a
                href={primaryRelease.downloadUrl}
                className="inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-5 py-3 text-sm font-semibold text-[#052E16] hover:bg-[#4ADE80]"
              >
                <Download className="h-4 w-4" /> Download Installer
              </a>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-5 py-3 text-sm font-semibold text-[#FCD34D]">
                Installer Upload Coming Soon
              </span>
            )}
            <a
              href={`${SITE_CONFIG.social.github}/releases`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-[#222C3C] px-4 py-3 text-sm font-semibold text-[#F5F7FA] hover:bg-[#18202C]"
            >
              Changelog <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>

      {/* Verification Instructions */}
      <div className="mt-10 rounded-xl border border-[#222C3C] bg-[#11161F] p-6">
        <div className="flex items-center gap-2 font-display text-base font-bold text-[#F5F7FA]">
          <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
          <span>Verify Checksum Before Running</span>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 font-mono text-xs text-[#B4C0D0]">
          <div className="rounded-lg bg-[#090C10] p-4">
            <p className="text-[#8B98AB]">Windows (PowerShell)</p>
            <code className="mt-1 block text-[#F5F7FA]">Get-FileHash .\CactusClaw-Setup.exe -Algorithm SHA256</code>
          </div>
          <div className="rounded-lg bg-[#090C10] p-4">
            <p className="text-[#8B98AB]">macOS / Linux</p>
            <code className="mt-1 block text-[#F5F7FA]">shasum -a 256 CactusClaw-universal.dmg</code>
          </div>
        </div>
      </div>
    </div>
  );
}
