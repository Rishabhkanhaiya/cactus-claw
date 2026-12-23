import type { Metadata } from 'next';
import { UseCasesOverviewClient } from '@/components/UseCasesOverviewClient';

export const metadata: Metadata = {
  title: 'Use cases | CactusClaw',
  description: 'Explore dedicated CactusClaw workflows and role playbooks for everyday work.',
};

export default function UseCasesPage() {
  return <UseCasesOverviewClient />;
}
