import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/ContactForm';

export const metadata: Metadata = {
  title: 'Data Processing Addendum | CactusClaw',
  description: 'Standard Data Processing Addendum (DPA) for CactusClaw business customers.',
};

export default function DpaPage() {
  return (
    <section className="py-14 md:py-24">
      <div className="mx-auto grid max-w-[1320px] gap-12 px-5 md:px-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <span className="inline-block rounded-full border border-[#d6e2f2] bg-white px-3.5 py-1 text-xs font-semibold text-[#24467d]">
            Legal · Standard DPA
          </span>
          <h1 className="mt-4 text-4xl font-medium leading-[1.08] tracking-[-0.045em] text-[#101419] md:text-5xl">
            Data Processing Addendum
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#303942]">
            We provide a standard Data Processing Addendum (DPA) for business and enterprise customers using CactusClaw. Submit your company details to receive an executable copy for your compliance review.
          </p>
          <div className="mt-6 rounded-2xl border border-white bg-white p-5 shadow-[0_12px_32px_#223b600f]">
            <h2 className="text-sm font-semibold text-[#101419]">Included commitments</h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm text-[#303942]">
              <li>Local-first desktop file handling with TLS-encrypted task transit</li>
              <li>No persistent storage of prompt bodies in our database</li>
              <li>Published subprocessor list &amp; advance change notifications</li>
            </ul>
          </div>
          <div className="mt-6 flex flex-wrap gap-5 text-sm font-medium text-[#46586e]">
            <Link href="/legal/terms" className="hover:text-[#101419] hover:underline">Terms of Service</Link>
            <Link href="/legal/privacy" className="hover:text-[#101419] hover:underline">Privacy Policy</Link>
            <Link href="/legal/subprocessors" className="hover:text-[#101419] hover:underline">Subprocessors</Link>
          </div>
        </div>
        <div className="lg:col-span-7">
          <ContactForm defaultTopic="dpa" />
        </div>
      </div>
    </section>
  );
}
