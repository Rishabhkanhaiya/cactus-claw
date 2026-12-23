'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface FaqItem {
  q: string;
  a: string;
}

const DEFAULT_FAQS: FaqItem[] = [
  {
    q: 'Do my files leave my computer?',
    a: 'Your files stay on your computer. When you run a task, the text needed for that task is sent encrypted through our server to an AI provider to generate the result.',
  },
  {
    q: 'What does CactusClaw store on its servers?',
    a: 'Our servers store your account profile, credit ledger, and usage counts/cost totals needed to enforce usage limits. Prompt bodies are not stored in our database.',
  },
  {
    q: 'Is billing live yet?',
    a: 'No. Self-serve billing is not live yet. Contact us about plan upgrades.',
  },
  {
    q: 'What is your refund policy?',
    a: 'Paid billing is not open yet, so a self-serve refund policy has not been published. We will publish clear refund terms before paid checkout goes live.',
  },
  {
    q: 'Do I still need to review the work?',
    a: 'Yes. CactusClaw prepares drafts — spreadsheets, slide decks, research summaries, and organized folders — on your computer so you can review, edit, and approve every result before sharing it.',
  },
  {
    q: 'Which operating systems are supported right now?',
    a: 'Windows 10 and Windows 11 (x64) are supported. macOS and Linux builds are not available yet.',
  },
  {
    q: 'How do I install CactusClaw?',
    a: 'Open the Download page for the Windows installer and installation instructions.',
  },
];

export function FaqAccordion({
  items = DEFAULT_FAQS,
  heading = 'Common questions about CactusClaw.',
}: {
  items?: FaqItem[];
  heading?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="border-t border-[#E3E9F3] bg-[#F5F8FD] py-[56px] md:py-[96px]">
      <div className="mx-auto max-w-[900px] px-5 md:px-8">
        <div className="mb-10">
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">
            FAQ
          </p>
          <h2 className="mt-3 text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-[#101419] md:text-[36px]">
            {heading}
          </h2>
        </div>

        <div className="divide-y divide-[#E3E9F3] rounded-[12px] border border-[#E3E9F3] bg-white/50 shadow-[0_8px_24px_rgba(15,27,51,0.05)]">
          {items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-[16px] font-semibold text-[#101419] transition-colors hover:bg-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6FED] focus-visible:ring-inset sm:px-8"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-[#2F6FED]' : 'text-[#64748B]'
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-[15px] leading-[1.6] text-[#303942] sm:px-8">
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
