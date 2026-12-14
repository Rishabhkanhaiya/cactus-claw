import { Check, Minus } from 'lucide-react';

const ROWS = [
  {
    feature: 'Local file, terminal & repo execution',
    cactus: 'Direct sandboxed workspace tools',
    manual: 'Manual copy-paste across apps',
    chatbot: 'No local filesystem or shell',
  },
  {
    feature: 'API key security',
    cactus: 'Server-side custody only',
    manual: 'N/A',
    chatbot: 'Often requires user BYO keys',
  },
  {
    feature: 'Prompt & response privacy',
    cactus: 'Metered without storing prompts',
    manual: 'Depends on tool',
    chatbot: 'Prompts logged in cloud history',
  },
  {
    feature: 'Scheduled & multi-step workflows',
    cactus: 'Built-in local task runner + skills',
    manual: 'Custom scripts & cron jobs',
    chatbot: 'Single-turn web chat only',
  },
  {
    feature: 'Team spend caps & audit controls',
    cactus: 'Per-plan caps & admin console',
    manual: 'No central governance',
    chatbot: 'Limited per-seat visibility',
  },
];

export function ComparisonSection() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-20">
      <div className="max-w-2xl">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F59E0B]">
          Why teams switch
        </p>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
          Built for real work — not another browser chat box.
        </h2>
      </div>

      <div className="mt-10 overflow-x-auto rounded-xl border border-[#222C3C] bg-[#11161F]">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#222C3C] bg-[#18202C] text-xs uppercase tracking-wider text-[#8B98AB]">
              <th className="px-5 py-4 font-semibold">Capability</th>
              <th className="px-5 py-4 font-semibold text-[#22C55E]">CactusClaw</th>
              <th className="px-5 py-4 font-semibold">Doing it manually</th>
              <th className="px-5 py-4 font-semibold">Generic web chatbot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222C3C]">
            {ROWS.map((row) => (
              <tr key={row.feature} className="hover:bg-[#18202C]/40">
                <td className="px-5 py-4 font-medium text-[#F5F7FA]">{row.feature}</td>
                <td className="px-5 py-4 text-[#F5F7FA]">
                  <span className="inline-flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-[#22C55E]" />
                    {row.cactus}
                  </span>
                </td>
                <td className="px-5 py-4 text-[#8B98AB]">{row.manual}</td>
                <td className="px-5 py-4 text-[#8B98AB]">
                  <span className="inline-flex items-center gap-2">
                    <Minus className="h-4 w-4 shrink-0 text-[#8B98AB]" />
                    {row.chatbot}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
