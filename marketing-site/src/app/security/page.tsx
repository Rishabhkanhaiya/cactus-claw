import Link from 'next/link';
import { ShieldCheck, KeyRound, EyeOff, FileCheck2, Database } from 'lucide-react';

export default function SecurityPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      <div className="max-w-3xl">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
          Security &amp; Trust
        </p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
          Honest boundaries, enforced server-side.
        </h1>
        <p className="mt-4 text-lg text-[#B4C0D0]">
          Client-side protections raise the cost of tampering; real security boundaries — API keys, billing, quotas, and release verification — live on our backend servers.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <EyeOff className="h-6 w-6 text-[#22C55E]" />
          <h2 className="mt-4 font-display text-xl font-bold">Zero Prompt Logging</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            The AI proxy meters only request timestamps, model ID, input/output token counts, and cost cents in PostgreSQL. Prompt and response bodies are never written to databases or logs.
          </p>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <KeyRound className="h-6 w-6 text-[#F59E0B]" />
          <h2 className="mt-4 font-display text-xl font-bold">Server-Side Key Custody</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Anthropic, OpenAI, and Gemini keys reside strictly on the server. Desktop sessions use short-lived JWTs + rotating refresh tokens stored in your OS keychain (<code className="font-mono text-xs">safeStorage</code>).
          </p>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <FileCheck2 className="h-6 w-6 text-[#22C55E]" />
          <h2 className="mt-4 font-display text-xl font-bold">Signed Installers &amp; Electron Fuses</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Release builds lock Electron Fuses (<code className="font-mono text-xs">RunAsNode</code> disabled, ASAR integrity validation enabled), sign Windows &amp; macOS binaries, and verify build/ASAR hashes server-side.
          </p>
        </div>

        <div className="rounded-xl border border-[#222C3C] bg-[#11161F] p-7">
          <Database className="h-6 w-6 text-[#F59E0B]" />
          <h2 className="mt-4 font-display text-xl font-bold">Data Residency, Export &amp; Deletion</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#B4C0D0]">
            Account records, credit ledgers, and aggregate usage live in managed PostgreSQL and Redis. Users can export their full JSON record or permanently delete their account anytime.
          </p>
        </div>
      </div>

      <div className="mt-12 rounded-xl border border-[#222C3C] bg-[#11161F] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[#22C55E]" />
          <span className="text-sm text-[#B4C0D0]">Need our Privacy Policy or DPA?</span>
        </div>
        <div className="flex gap-3">
          <Link href="/legal/privacy" className="rounded-lg border border-[#222C3C] px-4 py-2 text-sm font-semibold hover:bg-[#18202C]">Privacy Policy</Link>
          <Link href="/legal/dpa" className="rounded-lg border border-[#222C3C] px-4 py-2 text-sm font-semibold hover:bg-[#18202C]">DPA</Link>
        </div>
      </div>
    </div>
  );
}
