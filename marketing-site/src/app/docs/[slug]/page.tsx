import { notFound } from 'next/navigation';
import { DocsShell } from '@/components/DocsShell';
import { DOC_GUIDES } from '@/lib/docsData';

export function generateStaticParams() {
  return DOC_GUIDES.map((g) => ({ slug: g.slug }));
}

export default async function DocGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = DOC_GUIDES.find((g) => g.slug === slug);
  if (!guide) notFound();
  return <DocsShell activeGuide={guide} />;
}
