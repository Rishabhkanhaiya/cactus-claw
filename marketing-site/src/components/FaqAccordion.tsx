'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: 'Do you log my prompts or files?',
    a: 'No. The proxy records token counts and cost only.',
  },
  {
    q: 'Which models are included?',
    a: 'Approved models from Gemini, Anthropic, and OpenAI based on your plan.',
  },
  {
    q: 'Can I switch or cancel plans anytime?',
    a: 'Yes, from the Customer Portal. Self-serve Stripe checkout is coming soon.',
  },
  {
    q: 'How do refunds work?',
    a: 'Contact support to review unused periods; approved refunds post directly to your credit ledger.',
  },
  {
    q: 'How does team billing work?',
    a: 'Team plans add per-seat limits, shared spend caps, and audit logs.',
  },
  {
    q: 'Does it work offline?',
    a: 'Local files and skills work offline; model calls require an API connection.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="bg-[#F2F3EF] py-20">
      <div className="mx-auto max-w-4xl px-5 sm:px-6">
        <div className="mb-10">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
            FAQ
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#14171A]">
            Direct answers before you install.
          </h2>
        </div>

        <div className="divide-y divide-[#E7E9E4] rounded-xl border border-[#E7E9E4] bg-white shadow-[0_1px_3px_rgba(20,23,26,0.05)]">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left font-sans text-base font-semibold text-[#14171A] hover:bg-[#FAFAF8] sm:px-6"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-[#5B6168] transition-transform ${
                      isOpen ? 'rotate-180 text-[#1E8E4F]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-sm leading-relaxed text-[#5B6168] sm:px-6">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
