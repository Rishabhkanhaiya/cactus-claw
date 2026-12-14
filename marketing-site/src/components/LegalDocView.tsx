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
    <div className="mx-auto max-w-4xl px-6 py-16">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
        {title}
      </h1>
      <div className="mt-8 rounded-xl border border-[#222C3C] bg-[#11161F] p-6 sm:p-8">
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#B4C0D0]">
          {content}
        </pre>
      </div>
      <div className="mt-6 flex gap-4 text-sm text-[#8B98AB]">
        <Link href="/legal/terms" className="hover:text-[#F5F7FA]">Terms</Link>
        <Link href="/legal/privacy" className="hover:text-[#F5F7FA]">Privacy</Link>
        <Link href="/legal/dpa" className="hover:text-[#F5F7FA]">DPA</Link>
        <Link href="/legal/notice" className="hover:text-[#F5F7FA]">Open Source Notice</Link>
      </div>
    </div>
  );
}
