import { Minus } from 'lucide-react';
import { CheckBadge } from '@/components/CheckBadge';

const ROWS = [
  {
    feature: 'Local file & shell execution',
    cactus: 'Sandboxed workspace tools',
    manual: 'Manual copy-paste',
    chatbot: 'Browser-only',
  },
  {
    feature: 'API key custody',
    cactus: 'Held on server',
    manual: 'N/A',
    chatbot: 'Often BYO key',
  },
  {
    feature: 'Prompt history',
    cactus: 'Never stored',
    manual: 'Local only',
    chatbot: 'Logged in cloud',
  },
  {
    feature: 'Scheduled tasks',
    cactus: 'Built-in runner',
    manual: 'Custom cron scripts',
    chatbot: 'Single-turn chat',
  },
  {
    feature: 'Spend caps & audit logs',
    cactus: 'Enforced per plan',
    manual: 'None',
    chatbot: 'Limited visibility',
  },
];

export function ComparisonSection() {
  return (
    <section className="border-y border-[#E7E9E4] bg-white py-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#C2592B]">
            Comparison
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#14171A] sm:text-4xl">
            Why teams leave browser chat behind.
          </h2>
        </div>

        <div className="mt-10 overflow-x-auto rounded-xl border border-[#E7E9E4] bg-white shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E9E4] bg-[#F2F3EF] text-xs uppercase tracking-wider text-[#5B6168]">
                <th className="px-5 py-4 font-semibold">Capability</th>
                <th className="px-5 py-4 font-semibold text-[#1E8E4F]">CactusClaw</th>
                <th className="px-5 py-4 font-semibold">Manual work</th>
                <th className="px-5 py-4 font-semibold">Web chatbot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E9E4]">
              {ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-[#FAFAF8]">
                  <td className="px-5 py-4 font-medium text-[#14171A]">{row.feature}</td>
                  <td className="px-5 py-4 text-[#14171A]">
                    <span className="inline-flex items-center gap-2.5">
                      <CheckBadge />
                      {row.cactus}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-[#5B6168]">{row.manual}</td>
                  <td className="px-5 py-4 text-[#5B6168]">
                    <span className="inline-flex items-center gap-2">
                      <Minus className="h-4 w-4 shrink-0 text-[#5B6168]" />
                      {row.chatbot}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
