import { SITE_CONFIG } from '@/lib/siteConfig';

export function BrandMark({ showWordmark = true }: { showWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="h-7 w-7 shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#1E8E4F" />
        <path
          d="M16 7v18M11 12v4a5 5 0 0 0 5 5M21 10v5a5 5 0 0 1-5 5"
          stroke="#FAFAF8"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-sans text-lg font-bold tracking-tight text-[#14171A]">
          {SITE_CONFIG.brandName}
        </span>
      )}
    </span>
  );
}
