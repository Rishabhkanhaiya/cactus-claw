import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Internal Design System & Styleguide — CactusClaw',
  robots: { index: false, follow: false },
};

export default function StyleguidePage() {
  return (
    <section className="bg-[#FFFFFF] py-[56px] md:py-[96px]">
      <div className="mx-auto max-w-[1320px] px-5 md:px-8 space-y-12">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">
            Internal Styleguide (noindex)
          </p>
          <h1 className="mt-2 text-[44px] font-bold leading-[52px] tracking-[-0.02em] text-[#0F1B33]">
            CactusClaw Design System
          </h1>
          <p className="mt-3 max-w-[70ch] text-[17px] leading-[28px] text-[#334155]">
            Shared tokens from <code>shared/design-tokens.css</code> used across the marketing site, docs, and customer portal.
          </p>
        </div>

        <div>
          <h2 className="text-[32px] font-bold leading-[40px] text-[#0F1B33]">Typography Scale</h2>
          <div className="mt-6 space-y-4 rounded-[12px] border border-[#E2E8F0] p-6">
            <p className="text-[56px] font-bold leading-[64px] tracking-[-0.025em] text-[#0F1B33]">Display 56 / 64</p>
            <p className="text-[44px] font-bold leading-[52px] tracking-[-0.02em] text-[#0F1B33]">H1 Heading 44 / 52</p>
            <p className="text-[32px] font-bold leading-[40px] tracking-[-0.015em] text-[#0F1B33]">H2 Heading 32 / 40</p>
            <p className="text-[22px] font-semibold leading-[30px] text-[#0F1B33]">H3 Heading 22 / 30</p>
            <p className="text-[17px] leading-[28px] text-[#334155]">Body 17 / 28 — Readable paragraph text with 70ch max measure.</p>
            <p className="text-[14px] leading-[22px] text-[#526075]">Small 14 / 22 — Secondary metadata and captions.</p>
          </div>
        </div>

        <div>
          <h2 className="text-[32px] font-bold leading-[40px] text-[#0F1B33]">Buttons</h2>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button type="button" className="inline-flex h-[44px] items-center rounded-[10px] bg-[#2F6FED] px-5 text-[14px] font-semibold text-[#FFFFFF] hover:bg-[#2459C7]">
              Primary (44px)
            </button>
            <button type="button" className="inline-flex h-[48px] items-center rounded-[10px] bg-[#2F6FED] px-6 text-[15px] font-semibold text-[#FFFFFF] hover:bg-[#2459C7]">
              Hero Primary (48px)
            </button>
            <button type="button" className="inline-flex h-[44px] items-center rounded-[10px] border border-[#CBD5E1] bg-[#FFFFFF] px-4 text-[14px] font-semibold text-[#0F1B33] hover:bg-[#F6F8FC]">
              Secondary
            </button>
            <button type="button" className="inline-flex h-[44px] items-center rounded-[10px] px-4 text-[14px] font-semibold text-[#334155] hover:bg-[#F6F8FC]">
              Ghost
            </button>
            <a href="#top" className="text-[14px] font-semibold text-[#2F6FED] underline underline-offset-4">
              Text link
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
