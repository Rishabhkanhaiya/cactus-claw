'use client';

import Link from 'next/link';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="bg-gradient-to-b from-[#FFFFFF] to-[#F5F8FD] py-[96px]">
      <div className="mx-auto max-w-[600px] px-5 text-center">
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">500</p>
        <h1 className="mt-3 text-[34px] font-bold text-[#0F1B33]">Something went wrong</h1>
        <p className="mt-4 text-[16px] leading-[1.6] text-[#44506A]">
          We hit an unexpected error loading this page. Try again or return to the homepage.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-[48px] items-center justify-center rounded-[12px] bg-[#2F6FED] px-6 text-[15px] font-semibold text-[#FFFFFF] hover:bg-[#2459C7]"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#2F6FED] bg-[#FFFFFF] px-6 text-[15px] font-semibold text-[#2F6FED] hover:bg-[#EAF2FF]"
          >
            Back to home
          </Link>
        </div>
      </div>
    </section>
  );
}
