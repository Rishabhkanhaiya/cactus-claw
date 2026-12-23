import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, FileSpreadsheet, FolderOpen, Plug, Presentation, Search } from 'lucide-react';

const capabilities = [
  { title: 'Spreadsheets', icon: FileSpreadsheet, description: 'Clean source data, summarize figures, and review the result in an editable workbook.', href: '/docs/spreadsheets' },
  { title: 'Presentations', icon: Presentation, description: 'Turn notes and figures into a slide deck you can refine before sharing.', href: '/docs/presentations' },
  { title: 'Sourced research', icon: Search, description: 'Compare information and keep links to the sources in your brief.', href: '/docs/research' },
  { title: 'Files and documents', icon: FolderOpen, description: 'Organize working files and turn rough notes into documents you can edit.', href: '/docs/everyday-tasks' },
  { title: 'Connectors', icon: Plug, description: 'Bring selected tools and sources into your workflow from the desktop Marketplace.', href: '/marketplace' },
];

export function DesktopOverviewSection() {
  return (
    <section aria-labelledby="desktop-overview-heading" className="px-5 pb-14 pt-7 sm:px-8 md:pb-16 md:pt-10">
      <div className="mx-auto max-w-[1320px]">
        <h2 id="desktop-overview-heading" className="mb-6 text-center text-3xl font-medium leading-tight tracking-[-0.05em] text-[#101419] sm:mb-8 sm:text-5xl">
          Explore the CactusClaw workspace
        </h2>
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <article className="flex min-w-0 flex-col overflow-hidden rounded-[26px] border border-white/80 bg-white shadow-[0_16px_48px_#24467d14]">
            <div className="flex flex-1 items-center justify-center bg-[#d7eafb]">
              <Image src="/product/workbook.webp" alt="CactusClaw desktop artwork showing a workbook dashboard and revenue charts"
                width={1120} height={840} sizes="(max-width: 1023px) 95vw, 670px" className="block max-h-[430px] w-full object-contain" />
            </div>
            <div className="border-t border-white/75 p-6 sm:p-7">
              <h3 className="text-2xl font-semibold tracking-tight text-[#101419]">CactusClaw for Windows</h3>
              <p className="mt-2 text-base leading-relaxed text-[#303942]">Work with your files, prepare editable deliverables, and review the results in one desktop app.</p>
              <Link href="/product" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-[#344353]/45 px-4 text-sm font-semibold text-[#101419] hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-offset-4">
                Explore the desktop app <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </article>
          <ul className="flex min-w-0 flex-col justify-center divide-y divide-[#344353]/20 rounded-[26px] border border-white/80 bg-white px-5 py-2 shadow-[0_16px_48px_#24467d14] sm:px-7">
            {capabilities.map(({ title, icon: Icon, description, href }) => (
              <li key={href}>
                <Link href={href} className="group grid grid-cols-[2.5rem_minmax(0,1fr)_1rem] items-start gap-3 rounded-xl py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 sm:gap-4 sm:py-4">
                  <span className="grid size-10 place-items-center rounded-xl bg-[#d6e9fa] text-[#101419]">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-base font-semibold text-[#101419] group-hover:underline group-hover:underline-offset-4 sm:text-lg">{title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-[#303942]">{description}</span>
                  </span>
                  <ArrowRight className="mt-1 size-4 text-[#24467d] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
