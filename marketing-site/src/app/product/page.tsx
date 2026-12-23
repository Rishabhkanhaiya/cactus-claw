import type { Metadata } from 'next';
import { ProductClient } from '@/components/ProductClient';

export const metadata: Metadata = {
  title: 'Product | CactusClaw',
  description:
    'CactusClaw Workspace for Windows: prepare spreadsheets, presentations, sourced research, and scheduled workflows for human review.',
};

export default function ProductPage() {
  return <ProductClient />;
}
