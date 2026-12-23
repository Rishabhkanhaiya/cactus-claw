import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UseCaseDetailClient } from '@/components/UseCaseDetailClient';
import { getUseCaseBySlug, USE_CASES } from '@/lib/useCasesData';

export function generateStaticParams() {
  return USE_CASES.map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = getUseCaseBySlug(slug);
  if (!item) {
    return { title: 'Use case | CactusClaw' };
  }
  return {
    title: `${item.title} | Use cases | CactusClaw`,
    description: item.summary,
  };
}

export default async function UseCaseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = getUseCaseBySlug(slug);
  if (!item) notFound();

  const relatedItems = item.relatedSlugs
    .map((relSlug) => getUseCaseBySlug(relSlug))
    .filter((rel): rel is NonNullable<typeof rel> => Boolean(rel));

  return <UseCaseDetailClient item={item} relatedItems={relatedItems} />;
}
