import { ImageIcon } from 'lucide-react';

export function ScreenshotPlaceholder({
  label,
  title = 'CactusClaw Desktop',
  aspectClass = 'aspect-[16/10]',
}: {
  label: string;
  title?: string;
  aspectClass?: string;
}) {
  return (
    <div
      className={`flex ${aspectClass} w-full flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-[#FFFFFF] shadow-[0_8px_24px_rgba(15,27,51,0.05)]`}
      role="img"
      aria-label={`Screenshot placeholder: ${label}`}
    >
      {/* Window Chrome */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-[#F6F8FC] px-3.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#CBD5E1]" />
        </div>
        <span className="text-[12px] font-medium text-[#526075]">{title}</span>
        <span className="rounded bg-[#EAF2FF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[#2F6FED]">
          Placeholder
        </span>
      </div>

      {/* Skeleton Body + Clear Placeholder Label */}
      <div className="relative flex flex-1 flex-col justify-between p-5">
        <div className="grid grid-cols-12 gap-4 opacity-50" aria-hidden="true">
          <div className="col-span-3 space-y-2.5">
            <div className="h-3 w-full rounded bg-[#E2E8F0]" />
            <div className="h-2.5 w-4/5 rounded bg-[#F1F5F9]" />
            <div className="h-2.5 w-3/4 rounded bg-[#F1F5F9]" />
          </div>
          <div className="col-span-9 space-y-2.5">
            <div className="h-3 w-2/3 rounded bg-[#E2E8F0]" />
            <div className="h-2.5 w-full rounded bg-[#F1F5F9]" />
            <div className="h-2.5 w-5/6 rounded bg-[#F1F5F9]" />
            <div className="h-2.5 w-4/6 rounded bg-[#F1F5F9]" />
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#F6F8FC]/90 px-4 py-3 text-center">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#2F6FED]">
            <ImageIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Screenshot coming</span>
          </div>
          <p className="mt-1 max-w-[38ch] text-[13px] leading-[1.4] text-[#334155]">{label}</p>
        </div>
      </div>
    </div>
  );
}
