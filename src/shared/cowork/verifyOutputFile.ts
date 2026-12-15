import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import XLSX from 'xlsx';

export interface FileOutputCounts {
  slides?: number;
  sheets?: number;
  rows?: number;
  columns?: number;
  lines?: number;
}

export interface SourceValueBinding {
  label: string;
  sourceValue: string | number;
}

export interface FileOutputChecklist {
  outputPath: string;
  expectedExtension?: string;
  counts?: FileOutputCounts;
  requiredSections?: string[];
  requiredValues?: Array<string | number>;
  sourceBindings?: SourceValueBinding[];
}

export interface ChecklistItemResult {
  name: string;
  status: 'passed' | 'failed' | 'unverified';
  detail: string;
}

export interface VerificationReport {
  ok: boolean;
  outputPath: string;
  fileType: string;
  bytes: number;
  attempts: number;
  items: ChecklistItemResult[];
  summary: string;
}

interface InspectedFile {
  fileType: string;
  bytes: number;
  corrupted: boolean;
  corruptReason?: string;
  textReadable: boolean;
  searchableText: string;
  counts: FileOutputCounts;
}

function normalizeNumberOrText(value: string | number): string[] {
  const raw = String(value).trim();
  const variants = new Set<string>([raw]);
  const num = Number(raw.replace(/,/g, ''));
  if (Number.isFinite(num) && raw !== '') {
    variants.add(String(num));
    variants.add(num.toLocaleString('en-US'));
  }
  return [...variants];
}

function containsValue(haystack: string, needle: string | number): boolean {
  const normalizedHaystack = haystack.toLowerCase();
  return normalizeNumberOrText(needle).some((v) => normalizedHaystack.includes(v.toLowerCase()));
}

async function inspectOutputFromDisk(filePath: string): Promise<InspectedFile> {
  const stat = fs.statSync(filePath);
  const bytes = stat.size;
  const ext = path.extname(filePath).toLowerCase() || '(none)';

  if (bytes === 0) {
    return {
      fileType: ext,
      bytes: 0,
      corrupted: true,
      corruptReason: 'file is empty (0 bytes)',
      textReadable: false,
      searchableText: '',
      counts: {},
    };
  }

  try {
    if (ext === '.xlsx') {
      const wb = XLSX.readFile(filePath, { cellFormula: true });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = firstSheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet) : [];
      const ref = firstSheet?.['!ref'];
      const cols = ref ? XLSX.utils.decode_range(ref).e.c + 1 : 0;
      const allText = wb.SheetNames.map((name) =>
        Object.entries(wb.Sheets[name] ?? {})
          .filter(([k]) => !k.startsWith('!'))
          .map(([, cell]) => {
            const c = cell as { v?: unknown; f?: string };
            return `${c.v ?? ''} ${c.f ?? ''}`.trim();
          })
          .join(' '),
      ).join('\n');
      return {
        fileType: ext,
        bytes,
        corrupted: wb.SheetNames.length === 0,
        ...(wb.SheetNames.length === 0 ? { corruptReason: 'workbook has 0 sheets' } : {}),
        textReadable: true,
        searchableText: allText,
        counts: { sheets: wb.SheetNames.length, rows: rows.length, columns: cols },
      };
    }

    if (ext === '.pptx') {
      const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
      const slideFiles = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
        .sort();
      if (slideFiles.length === 0) {
        return {
          fileType: ext,
          bytes,
          corrupted: true,
          corruptReason: 'pptx archive contains 0 slides',
          textReadable: false,
          searchableText: '',
          counts: { slides: 0 },
        };
      }
      let xmlText = '';
      for (const sf of slideFiles) {
        xmlText += (await zip.files[sf].async('string')) + '\n';
      }
      return {
        fileType: ext,
        bytes,
        corrupted: false,
        textReadable: true,
        searchableText: xmlText.replace(/<[^>]+>/g, ' '),
        counts: { slides: slideFiles.length },
      };
    }

    if (ext === '.docx') {
      const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
      const docXml = zip.files['word/document.xml'];
      if (!docXml) {
        return {
          fileType: ext,
          bytes,
          corrupted: true,
          corruptReason: 'docx missing word/document.xml',
          textReadable: false,
          searchableText: '',
          counts: {},
        };
      }
      const xml = await docXml.async('string');
      return {
        fileType: ext,
        bytes,
        corrupted: false,
        textReadable: true,
        searchableText: xml.replace(/<[^>]+>/g, ' '),
        counts: {},
      };
    }

    if (ext === '.json') {
      const text = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(text) as unknown;
      const rows = Array.isArray(parsed) ? parsed.length : undefined;
      const columns =
        Array.isArray(parsed) && parsed.length > 0 && parsed[0] && typeof parsed[0] === 'object'
          ? Object.keys(parsed[0] as Record<string, unknown>).length
          : !Array.isArray(parsed) && parsed && typeof parsed === 'object'
            ? Object.keys(parsed as Record<string, unknown>).length
            : undefined;
      return {
        fileType: ext,
        bytes,
        corrupted: false,
        textReadable: true,
        searchableText: text,
        counts: {
          ...(rows !== undefined ? { rows } : {}),
          ...(columns !== undefined ? { columns } : {}),
          lines: text.split(/\r?\n/).length,
        },
      };
    }

    if (ext === '.csv') {
      const text = fs.readFileSync(filePath, 'utf8');
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      const cols = lines.length > 0 ? lines[0].split(',').length : 0;
      return {
        fileType: ext,
        bytes,
        corrupted: lines.length === 0,
        textReadable: true,
        searchableText: text,
        counts: { rows: Math.max(0, lines.length - 1), columns: cols, lines: lines.length },
      };
    }

    if (['.md', '.txt', '.html', '.htm', '.xml', '.yaml', '.yml', '.ts', '.js', '.cjs', '.mjs'].includes(ext)) {
      const text = fs.readFileSync(filePath, 'utf8');
      return {
        fileType: ext,
        bytes,
        corrupted: text.trim().length === 0,
        ...(text.trim().length === 0 ? { corruptReason: 'text file is blank' } : {}),
        textReadable: true,
        searchableText: text,
        counts: { lines: text.split(/\r?\n/).length },
      };
    }

    return {
      fileType: ext,
      bytes,
      corrupted: false,
      textReadable: false,
      searchableText: '',
      counts: {},
    };
  } catch (err) {
    return {
      fileType: ext,
      bytes,
      corrupted: true,
      corruptReason: err instanceof Error ? err.message : String(err),
      textReadable: false,
      searchableText: '',
      counts: {},
    };
  }
}

export function formatVerificationSummary(report: VerificationReport): string {
  const passed = report.items.filter((i) => i.status === 'passed');
  const failed = report.items.filter((i) => i.status === 'failed');
  const unverified = report.items.filter((i) => i.status === 'unverified');

  const lines = [
    `Verification (${report.ok ? 'PASSED' : 'FAILED'}) for ${report.outputPath} (${report.bytes} bytes, attempts=${report.attempts}):`,
    ...passed.map((i) => `- [VERIFIED] ${i.name}: ${i.detail}`),
    ...failed.map((i) => `- [FAILED] ${i.name}: ${i.detail}`),
    ...unverified.map((i) => `- [UNVERIFIED] ${i.name}: ${i.detail}`),
  ];
  return lines.join('\n');
}

/**
 * Reopen a generated or edited file from disk and validate every item on the
 * user's constraint checklist before finishing.
 */
export async function verifyOutputFile(
  checklist: FileOutputChecklist,
  attempts = 1,
): Promise<VerificationReport> {
  const items: ChecklistItemResult[] = [];
  const ext = path.extname(checklist.outputPath).toLowerCase() || '(none)';

  if (!fs.existsSync(checklist.outputPath)) {
    items.push({
      name: 'output_exists',
      status: 'failed',
      detail: `expected file not found at ${checklist.outputPath}`,
    });
    const report: VerificationReport = {
      ok: false,
      outputPath: checklist.outputPath,
      fileType: ext,
      bytes: 0,
      attempts,
      items,
      summary: '',
    };
    report.summary = formatVerificationSummary(report);
    return report;
  }

  items.push({ name: 'output_exists', status: 'passed', detail: `found at ${checklist.outputPath}` });

  if (checklist.expectedExtension) {
    const expected = checklist.expectedExtension.startsWith('.')
      ? checklist.expectedExtension.toLowerCase()
      : `.${checklist.expectedExtension.toLowerCase()}`;
    items.push(
      ext === expected
        ? { name: 'file_type', status: 'passed', detail: `matches ${expected}` }
        : { name: 'file_type', status: 'failed', detail: `expected ${expected}, got ${ext}` },
    );
  }

  const inspected = await inspectOutputFromDisk(checklist.outputPath);
  if (inspected.corrupted) {
    items.push({
      name: 'integrity',
      status: 'failed',
      detail: inspected.corruptReason ?? 'file failed integrity check',
    });
  } else {
    items.push({
      name: 'integrity',
      status: 'passed',
      detail: `opened cleanly (${inspected.bytes} bytes)`,
    });
  }

  if (checklist.counts) {
    for (const [key, expected] of Object.entries(checklist.counts) as Array<[keyof FileOutputCounts, number | undefined]>) {
      if (expected === undefined) continue;
      const actual = inspected.counts[key];
      if (actual === undefined) {
        items.push({
          name: `count_${key}`,
          status: 'unverified',
          detail: `cannot inspect ${key} count for ${inspected.fileType}`,
        });
      } else if (actual === expected) {
        items.push({ name: `count_${key}`, status: 'passed', detail: `${key}=${actual}` });
      } else {
        items.push({ name: `count_${key}`, status: 'failed', detail: `expected ${expected} ${key}, got ${actual}` });
      }
    }
  }

  for (const section of checklist.requiredSections ?? []) {
    if (!inspected.textReadable) {
      items.push({ name: `section:${section}`, status: 'unverified', detail: `format ${inspected.fileType} text not inspectable` });
    } else if (inspected.searchableText.toLowerCase().includes(section.toLowerCase())) {
      items.push({ name: `section:${section}`, status: 'passed', detail: 'present' });
    } else {
      items.push({ name: `section:${section}`, status: 'failed', detail: `missing section "${section}"` });
    }
  }

  for (const val of checklist.requiredValues ?? []) {
    if (!inspected.textReadable) {
      items.push({ name: `value:${val}`, status: 'unverified', detail: `format ${inspected.fileType} text not inspectable` });
    } else if (containsValue(inspected.searchableText, val)) {
      items.push({ name: `value:${val}`, status: 'passed', detail: 'present' });
    } else {
      items.push({ name: `value:${val}`, status: 'failed', detail: `missing required value "${val}"` });
    }
  }

  for (const binding of checklist.sourceBindings ?? []) {
    if (!inspected.textReadable) {
      items.push({
        name: `trace:${binding.label}`,
        status: 'unverified',
        detail: `format ${inspected.fileType} text not inspectable`,
      });
    } else if (containsValue(inspected.searchableText, binding.sourceValue)) {
      items.push({
        name: `trace:${binding.label}`,
        status: 'passed',
        detail: `matched source value ${binding.sourceValue}`,
      });
    } else {
      items.push({
        name: `trace:${binding.label}`,
        status: 'failed',
        detail: `source value ${binding.sourceValue} missing or altered in output`,
      });
    }
  }

  const ok = items.every((i) => i.status !== 'failed');
  const report: VerificationReport = {
    ok,
    outputPath: checklist.outputPath,
    fileType: inspected.fileType,
    bytes: inspected.bytes,
    attempts,
    items,
    summary: '',
  };
  report.summary = formatVerificationSummary(report);
  return report;
}

/**
 * Run verifyOutputFile and, if any checklist item fails, invoke `onFix` and
 * re-verify from disk up to `maxRetries` times.
 */
export async function verifyWithRetry(
  checklist: FileOutputChecklist,
  onFix: (failedReport: VerificationReport, attempt: number) => Promise<void>,
  maxRetries = 2,
): Promise<VerificationReport> {
  let attempt = 1;
  let report = await verifyOutputFile(checklist, attempt);
  while (!report.ok && attempt <= maxRetries) {
    await onFix(report, attempt);
    attempt += 1;
    report = await verifyOutputFile(checklist, attempt);
  }
  return report;
}
