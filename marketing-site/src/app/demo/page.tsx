import Link from 'next/link';
import { Video, ShieldCheck, Terminal, KeyRound } from 'lucide-react';
import { AppWindowPreview } from '@/components/AppWindowPreview';

export default function DemoPage() {
  return (
    <div className="py-16">
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
            Product Demo
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
            End-to-end walkthrough.
          </h1>
          <p className="mt-4 text-lg text-[#B4C0D0]">
            See how CactusClaw signs in via PKCE, executes a real workspace task locally, and streams inference through the server-side proxy.
          </p>
        </div>
      </div>

      {/* Full-width Demo Container */}
      <div className="mt-10 border-y border-[#222C3C] bg-[#11161F]">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="rounded-xl border border-[#222C3C] bg-[#090C10] p-6">
            <div className="mb-4 flex items-center justify-between text-xs text-[#8B98AB]">
              <span className="inline-flex items-center gap-2 font-mono">
                <Video className="h-4 w-4 text-[#F59E0B]" />
                Screen recording slot — drop <code className="text-[#F5F7FA]">public/media/demo.mp4</code> here when recorded
              </span>
              <span className="font-mono text-[#22C55E]">Live UI Chrome Preview</span>
            </div>
            <AppWindowPreview />
          </div>
        </div>
      </div>

      <div className="mx-auto mt-14 grid max-w-7xl gap-6 px-6 md:grid-cols-3">
        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-6">
          <KeyRound className="h-5 w-5 text-[#22C55E]" />
          <h2 className="mt-3 font-display text-lg font-bold">Step 1: PKCE Browser Sign-In</h2>
          <p className="mt-2 text-sm text-[#B4C0D0]">
            Desktop opens your system browser, exchanges an S256 PKCE code, and stores the refresh token in the OS keychain.
          </p>
        </div>
        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-6">
          <Terminal className="h-5 w-5 text-[#F59E0B]" />
          <h2 className="mt-3 font-display text-lg font-bold">Step 2: Local Skill Execution</h2>
          <p className="mt-2 text-sm text-[#B4C0D0]">
            Files, diffs, and tests run locally in your workspace while model calls stream through <code className="font-mono text-xs">/v1/ai</code>.
          </p>
        </div>
        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-6">
          <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
          <h2 className="mt-3 font-display text-lg font-bold">Step 3: Metered Without Prompt Logs</h2>
          <p className="mt-2 text-sm text-[#B4C0D0]">
            Token counts and spend caps update in Postgres in real time with zero prompt or response content persisted.
          </p>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-7xl px-6">
        <Link href="/download" className="inline-flex rounded-lg bg-[#22C55E] px-5 py-3 text-sm font-semibold text-[#052E16]">
          Download &amp; Try Locally
        </Link>
      </div>
    </div>
  );
}
