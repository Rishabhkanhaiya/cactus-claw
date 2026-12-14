import { Check } from 'lucide-react';

export function CheckBadge() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1E8E4F]/10 text-[#1E8E4F] ring-1 ring-[#1E8E4F]/25"
    >
      <Check className="h-3 w-3 stroke-[2.5]" />
    </span>
  );
}
