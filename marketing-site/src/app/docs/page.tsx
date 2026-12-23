import { DocsShell } from '@/components/DocsShell';
import { DOC_GUIDES } from '@/lib/docsData';

export default function DocsPage() {
  return <DocsShell activeGuide={DOC_GUIDES[0]} />;
}
