import Link from 'next/link';
import { ArrowRight, Cpu, HardDrive, Lock, Terminal, Workflow } from 'lucide-react';
import { ScreenshotFrame } from '@/components/ScreenshotFrame';

export default function ProductPage() {
  return (
    <>
      <section className="bg-[#FAFAF8] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
              Product
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl">
              Execute local work. Keep control on your server.
            </h1>
            <p className="mt-4 text-lg text-[#5B6168]">
              CactusClaw pairs a sandboxed desktop runtime with a multi-tenant API control plane.
            </p>
          </div>
          <div className="mt-10">
            <ScreenshotFrame title="CactusClaw Workspace" caption="Product screenshot — pending" />
          </div>
        </div>
      </section>

      <section className="border-t border-[#E7E9E4] bg-white py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <Terminal className="h-5 w-5 text-[#1E8E4F]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">1. Sandboxed Workspace</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Agents run inside explicit project folders with permission prompts and zero Node access in renderers.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <Lock className="h-5 w-5 text-[#C2592B]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">2. OS Keychain + PKCE Login</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Sign in through your browser via PKCE S256; refresh tokens stay encrypted in your OS keychain.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <Workflow className="h-5 w-5 text-[#1E8E4F]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">3. Server-Side Model Proxy</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Stream SSE responses from your backend while enforcing model allow-lists and monthly spend caps.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <HardDrive className="h-5 w-5 text-[#C2592B]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">4. Electron Fuses &amp; Release Hashes</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Packaged builds enable ASAR integrity checks and send build hashes on every API request.
              </p>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap gap-4">
            <Link href="/download" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E8E4F] px-6 text-sm font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#17723F]">
              Download CactusClaw <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/security" className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#E7E9E4] bg-white px-6 text-sm font-semibold text-[#14171A] transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#F2F3EF]">
              <Cpu className="h-4 w-4 text-[#C2592B]" /> Read Security Architecture
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
