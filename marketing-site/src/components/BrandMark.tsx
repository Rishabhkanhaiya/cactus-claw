import { SITE_CONFIG } from '@/lib/siteConfig';

export function BrandMark() {
  return (
    <span className="inline-flex items-center gap-2 text-black">
      <svg width="25" height="25" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
        <path
          d="M14 24V7a2.5 2.5 0 0 1 5 0v5m-5 7h-2.5A5.5 5.5 0 0 1 6 13.5v-2a2 2 0 0 1 4 0v2a1.5 1.5 0 0 0 1.5 1.5H14"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M14 19h2.5a7.5 7.5 0 0 0 7.5-7.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
      <span className="font-sans text-[17px] font-medium tracking-[-0.025em]">{SITE_CONFIG.brandName}</span>
    </span>
  );
}
