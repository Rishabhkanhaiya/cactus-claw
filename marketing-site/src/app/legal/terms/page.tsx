import { LegalDocView } from '@/components/LegalDocView';

export default function TermsPage() {
  return (
    <LegalDocView
      eyebrow="Legal"
      title="Terms of Service"
      repoRelativePath="docs/legal/TERMS_OF_SERVICE.md"
    />
  );
}
