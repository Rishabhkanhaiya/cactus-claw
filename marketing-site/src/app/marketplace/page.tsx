import Link from 'next/link';

import { ConnectorIcon } from '@/components/ConnectorIcon';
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
          Explore featured connectors, including verified Google Workspace integrations. Open <strong>Kits · Skills · Connectors</strong> in CactusClaw and select <strong>Marketplace</strong>.
        </p>
      </div>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {featuredConnectors.map(({ id, name, access, description }) => (
          <li key={id} className="rounded-2xl border border-white bg-white p-5 shadow-[0_8px_24px_#223b600d]">
            <span className="grid size-12 place-items-center rounded-xl border border-white/90 bg-white/80">
              <ConnectorIcon id={id} />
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
