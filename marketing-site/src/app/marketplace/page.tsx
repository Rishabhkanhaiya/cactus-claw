import Image from 'next/image';
import Link from 'next/link';

import { featuredConnectors } from '@/lib/featuredConnectors';

export const metadata = {
  title: 'Connector Marketplace | CactusClaw',
  description: 'Explore featured connectors and learn where to connect them in CactusClaw for Windows.',
};

export default function MarketplacePage() {
  return (
    <section className="mx-auto max-w-[1160px] px-5 py-14 sm:px-8 md:py-20">
      <div className="mx-auto max-w-[620px] text-center">
        <h1 className="text-balance text-4xl font-medium tracking-[-0.05em] text-[#101419] md:text-6xl">CactusClaw Marketplace</h1>
        <p className="mt-4 text-base leading-relaxed text-[#303942] sm:text-lg">
          Explore featured connectors. To browse the full catalog, open <strong>Kits · Skills · Connectors</strong> in the Windows app and select <strong>Marketplace</strong>.
        </p>
      </div>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {featuredConnectors.map(({ id, name, access, description }) => (
          <li key={id} className="rounded-2xl border border-white bg-white p-5 shadow-[0_8px_24px_#223b600d]">
            <span className="grid size-12 place-items-center rounded-xl border border-white/90 bg-white/80">
              {id === 'github-issues' ? (
                <span className="grid size-7 place-items-center rounded-[7px] bg-[#181c24] text-white">
                  <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden="true">
                    <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.65 3.01 8.59 7.19 9.98.53.1.72-.23.72-.51 0-.25-.01-.92-.01-1.8-2.92.63-3.54-1.41-3.54-1.41-.48-1.22-1.17-1.54-1.17-1.54-.96-.65.07-.64.07-.64 1.06.07 1.62 1.09 1.62 1.09.94 1.61 2.47 1.15 3.07.88.09-.68.37-1.15.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.51.1 2.78.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.72.97.72 1.96 0 1.41-.01 2.55-.01 2.9 0 .28.19.61.73.51A10.5 10.5 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z" />
                  </svg>
                </span>
              ) : (
                <Image src={`/marketplace-icons/${id}.png`} alt="" width={28} height={28} className="size-7 object-contain" />
              )}
            </span>
            <h2 className="mt-3 text-lg font-semibold text-[#101419]">{name}</h2>
            <p className="mt-1 text-sm font-medium text-[#24467d]">{access}</p>
            <p className="mt-2 text-sm leading-relaxed text-[#303942]">{description}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8 text-center">
        <Link href="/download" className="inline-flex min-h-12 items-center rounded-full bg-[#101419] px-5 text-sm font-semibold text-white hover:bg-[#2b3540] focus-visible:outline-2 focus-visible:outline-offset-4">
          Download CactusClaw
        </Link>
      </div>
    </section>
  );
}
