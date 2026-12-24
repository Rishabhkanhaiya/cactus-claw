import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

import { ConnectorIcon } from '@/components/ConnectorIcon';
import { featuredConnectors } from '@/lib/featuredConnectors';

export function MarketplaceSection() {
  return (
    <section aria-labelledby="marketplace-heading" className="px-5 pb-16 pt-4 sm:px-8 md:pb-20">
      <div className="mx-auto max-w-[1160px] text-center">
        <h2 id="marketplace-heading" className="text-xl font-semibold tracking-tight text-[#101419] sm:text-2xl">Connectors in the CactusClaw Marketplace</h2>
        <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-8">
          {featuredConnectors.slice(0, 8).map(({ id, name }) => (
            <li key={id} className="flex flex-col items-center gap-2.5">
              <span className="grid size-14 place-items-center rounded-[14px] border border-white/90 bg-white/65 shadow-[0_4px_12px_#24467d18]">
                <ConnectorIcon id={id} />
              </span>
              <span className="text-sm font-medium text-[#101419]">{name}</span>
            </li>
          ))}
        </ul>
        <Link href="/marketplace" className="mt-8 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#101419] underline underline-offset-4 transition-colors hover:text-[#24467d] focus-visible:outline-2 focus-visible:outline-offset-4">
          Browse connectors <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
