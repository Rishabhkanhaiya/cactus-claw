import type { load as loadHtml } from 'cheerio' with { "resolution-mode": "import" };

export function scanReferencesForFile(
  filePath: string,
  content: string,
  load: typeof loadHtml,
): string[];

export function scanEmbeddedReferences(
  filePath: string,
  content: string,
  load: typeof loadHtml,
): {
  documentReferences: string[];
  fileReferences: string[];
  baseHref?: string;
};
