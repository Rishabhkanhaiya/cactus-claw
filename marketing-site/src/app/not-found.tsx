import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="bg-gradient-to-b from-[#FFFFFF] to-[#F5F8FD] py-[96px]">
      <div className="mx-auto max-w-[600px] px-5 text-center">
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">404</p>
        <h1 className="mt-3 text-[34px] font-bold text-[#0F1B33]">Page not found</h1>
        <p className="mt-4 text-[16px] leading-[1.6] text-[#44506A]">
          The page you requested does not exist or has moved.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            href="/"
            className="inline-flex h-[48px] items-center justify-center rounded-[12px] bg-[#2F6FED] px-6 text-[15px] font-semibold text-[#FFFFFF] hover:bg-[#2459C7]"
          >
            Back to home
          </Link>
          <Link
            href="/contact"
            className="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#2F6FED] bg-[#FFFFFF] px-6 text-[15px] font-semibold text-[#2F6FED] hover:bg-[#EAF2FF]"
          >
            Contact support
          </Link>
        </div>
      </div>
    </section>
  );
}
