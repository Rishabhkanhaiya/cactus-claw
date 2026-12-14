import Link from 'next/link';
import { ArrowRight, Cpu, HardDrive, Lock, Terminal, Workflow } from 'lucide-react';
import { AppWindowPreview } from '@/components/AppWindowPreview';

export default function ProductPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      <div className="max-w-3xl">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
          Product Deep-Dive
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
          A desktop runtime built for real execution, not just chat.
        </h1>
        <p className="mt-4 text-lg text-[#B4C0D0]">
          CactusClaw pairs a local, sandboxed workspace agent with a multi-tenant cloud control plane for auth, model routing, and spend enforcement.
        </p>
      </div>

      <div className="mt-12">
        <AppWindowPreview />
      </div>

      <div className="mt-16 grid gap-8 md:grid-cols-2">
        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <Terminal className="h-6 w-6 text-[#22C55E]" />
          <h2 className="mt-4 font-display text-xl font-bold">1. Sandboxed Local Execution</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Agents operate inside explicit project directories with permission gates, isolated browser partitions, and zero Node integration in renderer views.
          </p>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <Lock className="h-6 w-6 text-[#F59E0B]" />
          <h2 className="mt-4 font-display text-xl font-bold">2. OS Keychain + PKCE Login</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Users authenticate in their system browser with PKCE S256 and return via loopback callback. Refresh tokens are encrypted via OS keychain (<code className="font-mono text-xs">safeStorage</code>), never plaintext SQLite.
          </p>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <Workflow className="h-6 w-6 text-[#22C55E]" />
          <h2 className="mt-4 font-display text-xl font-bold">3. Server-Side Model Proxy</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Streams responses over SSE from your backend API while enforcing plan model allow-lists, per-user RPM rate limits, and hard monthly spend caps.
          </p>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <HardDrive className="h-6 w-6 text-[#F59E0B]" />
          <h2 className="mt-4 font-display text-xl font-bold">4. Electron Fuses &amp; Release Integrity</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Packaged builds flip Electron Fuses (<code className="font-mono text-xs">RunAsNode</code> off, <code className="font-mono text-xs">OnlyLoadAppFromAsar</code> on, ASAR integrity enabled) and send build/ASAR hashes on every API call.
          </p>
        </div>
      </div>

      <div className="mt-14 flex flex-wrap gap-4">
        <Link href="/download" className="inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-5 py-3 text-sm font-semibold text-[#052E16]">
          Download CactusClaw <ArrowRight className="h-4 w-4" />
        </Link>
        <Link href="/security" className="inline-flex items-center gap-2 rounded-lg border border-[#222C3C] px-5 py-3 text-sm font-semibold text-[#F5F7FA]">
          <Cpu className="h-4 w-4 text-[#F59E0B]" /> Read Security Architecture
        </Link>
      </div>
    </div>
  );
}
