import { ContactForm } from '@/components/ContactForm';

export default function ContactPage() {
  return (
    <section className="bg-gradient-to-b from-[#FFFFFF] to-[#F5F8FD] py-[56px] md:py-[96px]">
      <div className="mx-auto grid max-w-[1320px] gap-12 px-5 md:px-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2F6FED]">
            Contact &amp; Early Access
          </p>
          <h1 className="mt-3 text-[34px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0F1B33] md:text-[48px]">
            Get in touch with CactusClaw.
          </h1>
          <p className="mt-5 text-[18px] leading-[1.65] text-[#44506A]">
            Request an early-access invite, ask about Pro or Team upgrades, request a Data Processing Addendum, or reach support.
          </p>

          <div className="mt-8 rounded-[12px] border border-[#E3E9F3] bg-[#FFFFFF] p-6">
            <h2 className="text-[16px] font-semibold text-[#0F1B33]">Already have an invite code?</h2>
            <p className="mt-2 text-[14px] leading-[1.6] text-[#44506A]">
              Go directly to account registration to enter your invite code and verify your email.
            </p>
            <a
              href="/portal#/register"
              className="mt-4 inline-flex h-[48px] items-center justify-center rounded-[12px] border border-[#2F6FED] bg-[#FFFFFF] px-5 text-[14px] font-semibold text-[#2F6FED] transition-colors hover:bg-[#EAF2FF]"
            >
              I have an invite code
            </a>
          </div>
        </div>

        <div className="lg:col-span-7">
          <ContactForm />
        </div>
      </div>
    </section>
  );
}
