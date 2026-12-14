import Link from 'next/link';
import { ShieldCheck, KeyRound, EyeOff, FileCheck2, Database } from 'lucide-react';

export default function SecurityPage() {
  return (
    <>
      <section className="bg-[#FAFAF8] py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
              Security &amp; Trust
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-[#14171A] sm:text-5xl">
              Honest boundaries, enforced server-side.
            </h1>
            <p className="mt-4 text-lg text-[#5B6168]">
              Client hardening raises tampering cost; API keys and billing stay strictly on the server.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-[#E7E9E4] bg-white py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <EyeOff className="h-5 w-5 text-[#1E8E4F]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">Zero Prompt Logging</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Postgres meters token counts and cost cents only. Prompt and response bodies are never stored.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <KeyRound className="h-5 w-5 text-[#C2592B]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">Server-Side Key Custody</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Provider keys stay on our API servers. Desktop refresh tokens are encrypted in your OS keychain.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <FileCheck2 className="h-5 w-5 text-[#1E8E4F]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">Signed Installers &amp; Fuses</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Release binaries enable Electron Fuses, validate ASAR hashes, and report build fingerprints on every request.
              </p>
            </div>

            <div className="rounded-xl border border-[#E7E9E4] bg-[#FAFAF8] p-7 shadow-[0_1px_3px_rgba(20,23,26,0.05)] transition-transform duration-150 hover:-translate-y-0.5">
              <Database className="h-5 w-5 text-[#C2592B]" />
              <h2 className="mt-4 font-display text-xl font-semibold text-[#14171A]">Export &amp; Deletion Rights</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5B6168]">
                Export your account record as JSON or delete your account permanently from the Customer Portal.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-[#E7E9E4] bg-[#F2F3EF] py-12">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 sm:px-6">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[#1E8E4F]" />
            <span className="text-sm font-medium text-[#14171A]">Review our Privacy Policy or DPA.</span>
          </div>
          <div className="flex gap-3">
            <Link href="/legal/privacy" className="rounded-lg border border-[#E7E9E4] bg-white px-4 py-2 text-sm font-semibold text-[#14171A] hover:bg-[#FAFAF8]">Privacy Policy</Link>
            <Link href="/legal/dpa" className="rounded-lg border border-[#E7E9E4] bg-white px-4 py-2 text-sm font-semibold text-[#14171A] hover:bg-[#FAFAF8]">DPA</Link>
          </div>
        </div>
      </section>
    </>
  );
}
