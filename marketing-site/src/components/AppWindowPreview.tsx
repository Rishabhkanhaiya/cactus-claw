import Image from 'next/image';
import { Lock, Terminal, CheckCircle2, ShieldCheck } from 'lucide-react';

export function AppWindowPreview({ compact = false }: { compact?: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#222C3C] bg-[#11161F] shadow-2xl shadow-black/60">
      {/* Dark Window Chrome */}
      <div className="flex items-center justify-between border-b border-[#222C3C] bg-[#18202C] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]/80" />
          <span className="ml-2 font-mono text-xs text-[#8B98AB]">CactusClaw Desktop • Workspace</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#22C55E]">
          <Lock className="h-3 w-3" /> Proxy Verified
        </span>
      </div>

      {/* App UI Representation (replace with real GIF/screenshot in public/media/ when ready) */}
      <div className={`grid ${compact ? 'grid-cols-1' : 'md:grid-cols-12'} divide-y md:divide-y-0 md:divide-x divide-[#222C3C]`}>
        {!compact && (
          <div className="md:col-span-4 bg-[#0D1118] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Image src="/brand/logo.png" alt="CactusClaw icon" width={20} height={20} className="h-5 w-5 rounded" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8B98AB]">Active Skills</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 px-3 py-2 text-[#F5F7FA]">
                Workspace Agent
                <span className="block font-mono text-[10px] text-[#22C55E]">sandbox: workspace-write</span>
              </div>
              <div className="rounded-lg border border-[#222C3C] bg-[#11161F] px-3 py-2 text-[#B4C0D0]">
                Scheduled Tasks
                <span className="block font-mono text-[10px] text-[#8B98AB]">local cron runner</span>
              </div>
              <div className="rounded-lg border border-[#222C3C] bg-[#11161F] px-3 py-2 text-[#B4C0D0]">
                Browser &amp; Artifact Preview
                <span className="block font-mono text-[10px] text-[#8B98AB]">isolated partition</span>
              </div>
            </div>
          </div>
        )}

        <div className={`${compact ? 'col-span-1' : 'md:col-span-8'} p-5 space-y-4`}>
          <div className="flex items-start gap-3">
            <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
            <div>
              <p className="font-mono text-xs text-[#F59E0B]">TASK #142 • REPO AUDIT &amp; PATCH</p>
              <p className="mt-1 text-sm text-[#F5F7FA]">
                Inspecting <code className="font-mono text-xs text-[#B4C0D0]">src/api/routes.ts</code>, running unit tests, and staging diff for review.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[#222C3C] bg-[#090C10] p-3.5 font-mono text-xs space-y-1.5 text-[#B4C0D0]">
            <div className="flex items-center gap-2 text-[#22C55E]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>ASAR integrity verified • OS Keychain session active</span>
            </div>
            <div className="text-[#8B98AB]">→ Streaming via api.cactusclaw (model: gemini-2.5-pro)</div>
            <div className="text-[#8B98AB]">→ Prompt bodies: not logged • Usage metered: 1,420 tokens</div>
          </div>

          <div className="flex items-center justify-between pt-1 text-[11px] text-[#8B98AB]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" />
              Context isolation &amp; Electron Fuses enabled
            </span>
            <span className="font-mono">UI preview</span>
          </div>
        </div>
      </div>
    </div>
  );
}
