import fs from 'node:fs';
import path from 'node:path';
import Link from 'next/link';

export function LegalDocView({
  eyebrow,
  title,
  repoRelativePath,
}: {
  eyebrow: string;
  title: string;
  repoRelativePath: string;
}) {
  const fullPath = path.resolve(process.cwd(), '..', repoRelativePath);
  let content = '';
  try {
    content = fs.readFileSync(fullPath, 'utf8');
  } catch {
    content = `${title} — document pending publication.`;
  }

  return (
    <div className="bg-[#FAFAF8] py-16">
      <div className="mx-auto max-w-4xl px-5 sm:px-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#1E8E4F]">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#14171A] sm:text-4xl">
          {title}
        </h1>
        <div className="mt-8 rounded-xl border border-[#E7E9E4] bg-white p-6 shadow-[0_1px_3px_rgba(20,23,26,0.05)] sm:p-8">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#5B6168]">
            {content}
          </pre>
        </div>
        <div className="mt-6 flex flex-wrap gap-4 text-sm text-[#5B6168]">
          <Link href="/legal/terms" className="hover:text-[#14171A]">Terms</Link>
          <Link href="/legal/privacy" className="hover:text-[#14171A]">Privacy</Link>
          <Link href="/legal/dpa" className="hover:text-[#14171A]">DPA</Link>
          <Link href="/legal/notice" className="hover:text-[#14171A]">Open Source Notice</Link>
        </div>
      </div>
    </div>
  );
}
