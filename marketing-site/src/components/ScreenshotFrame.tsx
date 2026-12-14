import Image from 'next/image';
import { Monitor } from 'lucide-react';

export function ScreenshotFrame({
  src,
  alt = 'CactusClaw desktop application screenshot',
  title = 'CactusClaw Desktop',
  caption = 'Product screenshot — pending',
}: {
  src?: string;
  alt?: string;
  title?: string;
  caption?: string;
}) {
  return (
    <figure className="overflow-hidden rounded-xl border border-[#E7E9E4] bg-white ring-1 ring-white/80 shadow-[0_14px_40px_-12px_rgba(20,23,26,0.12),0_2px_6px_rgba(20,23,26,0.05)] transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-center justify-between border-b border-[#E7E9E4] bg-[#F2F3EF] px-4 py-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D5D8D1]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D5D8D1]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D5D8D1]" />
        </div>
        <span className="font-mono text-[11px] text-[#5B6168]">{title}</span>
        <span className="w-10" aria-hidden="true" />
      </div>

      {src ? (
        <div className="relative aspect-[16/10] w-full bg-[#FAFAF8]">
          <Image src={src} alt={alt} fill className="object-cover" />
        </div>
      ) : (
        <div className="flex min-h-[220px] w-full flex-col items-center justify-center bg-[#FAFAF8] px-6 py-10 text-center sm:min-h-[260px]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E7E9E4] bg-white text-[#5B6168] shadow-xs">
            <Monitor className="h-4 w-4" />
          </div>
          <p className="mt-2.5 font-mono text-xs font-medium text-[#14171A]">{caption}</p>
          <p className="mt-1 max-w-xs text-xs text-[#5B6168]">
            Export a real desktop capture PNG before public launch.
          </p>
        </div>
      )}
    </figure>
  );
}
