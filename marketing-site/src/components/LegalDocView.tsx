import Link from 'next/link';
import { LEGAL_DOCUMENTS } from '@/lib/legalData';

export function LegalDocView({
  eyebrow,
  title,
  repoRelativePath,
}: {
  eyebrow: string;
  title: string;
  repoRelativePath: string;
}) {
  const doc = LEGAL_DOCUMENTS[repoRelativePath];

  return (
    <section className="py-14 md:py-24">
      <div className="mx-auto max-w-[920px] px-5 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#24467d]">
            {eyebrow}
          </p>
          {doc && (
            <span className="rounded-full border border-[#d6e2f2] bg-white px-3.5 py-1 text-xs font-semibold text-[#24467d]">
              Effective {doc.effectiveDate}
            </span>
          )}
        </div>

        <h1 className="mt-4 text-4xl font-medium leading-[1.08] tracking-[-0.045em] text-[#101419] sm:text-5xl">
          {doc?.title ?? title}
        </h1>
        {doc?.summary && (
          <p className="mt-4 max-w-[65ch] text-base leading-relaxed text-[#303942] sm:text-lg">
            {doc.summary}
          </p>
        )}

        <div className="mt-8 space-y-8 rounded-[28px] border border-white bg-white p-6 shadow-[0_20px_56px_#223b6012] sm:p-10">
          {doc?.sections.map((section) => (
            <section key={section.heading} className="space-y-3 border-b border-[#eef2f8] pb-7 last:border-b-0 last:pb-0">
              <h2 className="text-xl font-semibold tracking-tight text-[#101419]">
                {section.heading}
              </h2>
              {section.paragraphs.map((p) => (
                <p key={p} className="text-[15px] leading-[1.7] text-[#303942]">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="list-disc space-y-2 pl-5 text-[15px] leading-[1.65] text-[#303942]">
                  {section.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
              {section.table && (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-[#e3eaf5]">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="bg-[#f5f8fd] text-xs font-semibold uppercase tracking-wide text-[#46586e]">
                      <tr>
                        {section.table.headers.map((h) => (
                          <th key={h} className="px-4 py-3">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e3eaf5] bg-white text-[#101419]">
                      {section.table.rows.map((row) => (
                        <tr key={row[0]}>
                          <td className="px-4 py-3 font-semibold">{row[0]}</td>
                          <td className="px-4 py-3 text-[#303942]">{row[1]}</td>
                          <td className="px-4 py-3 text-[#46586e]">{row[2]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>

        <nav aria-label="Legal documents" className="mt-8 flex flex-wrap gap-6 text-sm font-medium text-[#46586e]">
          <Link href="/legal/terms" className="hover:text-[#101419] hover:underline">Terms of Service</Link>
          <Link href="/legal/privacy" className="hover:text-[#101419] hover:underline">Privacy Policy</Link>
          <Link href="/legal/acceptable-use" className="hover:text-[#101419] hover:underline">Acceptable Use Policy</Link>
          <Link href="/legal/subprocessors" className="hover:text-[#101419] hover:underline">Subprocessors</Link>
          <Link href="/legal/dpa" className="hover:text-[#101419] hover:underline">Data Processing Addendum</Link>
        </nav>
      </div>
    </section>
  );
}
