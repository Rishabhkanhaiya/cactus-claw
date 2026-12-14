'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: 'Are my prompts or workspace files logged on your servers?',
    a: 'No. The server-side AI proxy records only token counts, model name, and request cost for billing and quota enforcement. Prompt and response bodies are not stored in our database or logs.',
  },
  {
    q: 'Which AI models are supported?',
    a: 'CactusClaw routes requests through our server proxy to configured frontier models from Google Gemini, Anthropic Claude, and OpenAI according to your active plan allow-list.',
  },
  {
    q: 'Can I change plans or cancel anytime?',
    a: 'Yes. Plan upgrades and downgrades are managed from your Customer Portal. Self-serve Stripe checkout is marked Coming soon until live billing is enabled.',
  },
  {
    q: 'What is your refund policy?',
    a: 'Unused subscription periods or billing errors can be reviewed and refunded server-side through our support team and reflected directly in your credit ledger.',
  },
  {
    q: 'How does team and seat billing work?',
    a: 'Team plans provide per-seat allowances, centralized monthly spend caps, and organization-level visibility from the Operations Console.',
  },
  {
    q: 'Does CactusClaw work offline?',
    a: 'Local workspace browsing, local skills management, and cached sessions remain accessible offline, while cloud model inference requires an authenticated connection to the API proxy.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="mx-auto max-w-4xl px-6 py-20">
      <div className="mb-10">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
          FAQ
        </p>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
          Common questions, direct answers.
        </h2>
      </div>

      <div className="divide-y divide-[#222C3C] rounded-xl border border-[#222C3C] bg-[#11161F]">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-display text-base font-semibold text-[#F5F7FA] hover:bg-[#18202C]/50"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-[#8B98AB] transition-transform ${
                    isOpen ? 'rotate-180 text-[#22C55E]' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 text-sm leading-relaxed text-[#B4C0D0]">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
