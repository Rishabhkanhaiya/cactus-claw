import type { Metadata } from 'next';
import { DownloadClient } from '@/components/DownloadClient';

export const metadata: Metadata = {
  title: 'Download | CactusClaw',
  description: 'Download CactusClaw for Windows 10 and Windows 11 (64-bit).',
};

export default function DownloadPage() {
  return <DownloadClient />;
}
