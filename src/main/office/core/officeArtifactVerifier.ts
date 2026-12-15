import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import * as XLSX from 'xlsx';

import { SLIDES_PACKAGE_LIMITS } from '../../../shared/office/slides/slidesFile';
import { WORD_PACKAGE_LIMITS } from '../../../shared/office/word/wordFile';
import { readOfficeZip } from './officeZip';

export type ArtifactFileType = 'pptx' | 'docx' | 'xlsx' | 'csv' | 'json' | 'text';

export interface RequiredArtifactValue {
  label: string;
  value: string | number;
  /** Optional slide number (1-based for pptx) or sheet name (for xlsx) where the value must appear. */
  location?: string | number;
  source?: string;
}

export interface ArtifactChecklist {
  expectedPath: string;
  expectedType?: ArtifactFileType;
  expectedSlideCount?: number;
  expectedRowCount?: number;
  expectedSheetNames?: string[];
  requiredSections?: string[];
  requiredValues?: RequiredArtifactValue[];
}

export interface ArtifactCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ArtifactVerificationReport {
  ok: boolean;
  filePath: string;
  detectedType: ArtifactFileType;
  checks: ArtifactCheckItem[];
  failures: string[];
  actual: {
    exists: boolean;
    bytes: number;
    slideCount?: number;
    sheetNames?: string[];
    rowCount?: number;
  };
  summary: string;
}

export interface ArtifactRepairLoopResult {
  ok: boolean;
  filePath: string;
  roundsExecuted: number;
  rolledBack: boolean;
  finalReport: ArtifactVerificationReport;
  summary: string;
}

function inferTypeFromPath(filePath: string): ArtifactFileType {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pptx') return 'pptx';
  if (ext === '.docx') return 'docx';
  if (ext === '.xlsx' || ext === '.xlsm') return 'xlsx';
  if (ext === '.csv') return 'csv';
  if (ext === '.json') return 'json';
  return 'text';
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/** Extracts normalized plain text from an XML part (joins split runs, collapses whitespace). */
export function extractPlainTextFromXml(xml: string): string {
  const withoutTags = xml.replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

/** Normalizes a numeric token string (strips $, commas, trailing zeros, outer parens) for exact value comparison. */
function normalizeNumericToken(raw: string): string | null {
  let s = raw.trim().replace(/[.,;:!?]+$/, '');
  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^[$€£¥₹]/, '').replace(/,/g, '').replace(/%$/, '').trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) return null;
  const num = Number(s) * (negative ? -1 : 1);
  if (!Number.isFinite(num)) return null;
  return String(num);
}

/** Checks whether a required string or numeric value is present in the target text without substring false positives. */
export function textContainsRequiredValue(haystack: string, required: string | number): boolean {
  if (typeof required === 'number' || /^[+-]?\$?[\d,]+(?:\.\d+)?$/.test(String(required).trim())) {
    const targetNorm = normalizeNumericToken(String(required));
    if (targetNorm !== null) {
      const tokens = haystack.match(/\(?[$€£¥₹]?[+-]?\d[\d,]*(?:\.\d+)?%?\)?/g) ?? [];
      for (const tok of tokens) {
        if (normalizeNumericToken(tok) === targetNorm) return true;
      }
      return false;
    }
  }
  const normalizedHaystack = haystack.replace(/\s+/g, ' ').toLowerCase();
  const normalizedNeedle = String(required).replace(/\s+/g, ' ').trim().toLowerCase();
  return normalizedHaystack.includes(normalizedNeedle);
}

function hasZipMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export function verifyArtifactFromDisk(checklist: ArtifactChecklist): ArtifactVerificationReport {
  const filePath = checklist.expectedPath;
  const detectedType = checklist.expectedType ?? inferTypeFromPath(filePath);
  const checks: ArtifactCheckItem[] = [];
  const failures: string[] = [];

  const record = (name: string, passed: boolean, detail: string) => {
    checks.push({ name, passed, detail });
    if (!passed) failures.push(`${name}: ${detail}`);
  };

  if (!fs.existsSync(filePath)) {
    record('file_exists', false, `Expected file not found at ${filePath}`);
    return {
      ok: false,
      filePath,
      detectedType,
      checks,
      failures,
      actual: { exists: false, bytes: 0 },
      summary: `Verification failed: missing file ${path.basename(filePath)}.`,
    };
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size === 0) {
    record('non_empty', false, `File is empty or not a regular file (${stat.size} bytes)`);
    return {
      ok: false,
      filePath,
      detectedType,
      checks,
      failures,
      actual: { exists: true, bytes: stat.size },
      summary: `Verification failed: ${path.basename(filePath)} is empty.`,
    };
  }
  record('file_exists', true, `${stat.size} bytes on disk`);

  const bytes = fs.readFileSync(filePath);
  let fullText = '';
  const slideTexts = new Map<number, string>();
  const sheetTexts = new Map<string, string>();
  let slideCount: number | undefined;
  let sheetNames: string[] | undefined;
  let rowCount: number | undefined;

  try {
    if (detectedType === 'pptx') {
      if (!hasZipMagic(bytes)) throw new Error('Invalid .pptx ZIP header');
      const zip = readOfficeZip(bytes, SLIDES_PACKAGE_LIMITS);
      const slideEntries = zip.names
        .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
        .sort((a, b) => Number(a.match(/(\d+)/)?.[1] ?? 0) - Number(b.match(/(\d+)/)?.[1] ?? 0));
      slideCount = slideEntries.length;
      const allParts: string[] = [];
      for (const entry of slideEntries) {
        const num = Number(entry.match(/(\d+)/)?.[1] ?? 0);
        const xml = zip.xml.get(entry) ?? '';
        const txt = extractPlainTextFromXml(xml);
        slideTexts.set(num, txt);
        allParts.push(txt);
      }
      fullText = allParts.join('\n');
      record('package_valid', slideCount > 0, `${slideCount} slide(s) parsed`);
    } else if (detectedType === 'docx') {
      if (!hasZipMagic(bytes)) throw new Error('Invalid .docx ZIP header');
      const zip = readOfficeZip(bytes, WORD_PACKAGE_LIMITS);
      const docXml = zip.xml.get('word/document.xml');
      if (!docXml) throw new Error('Missing word/document.xml');
      fullText = extractPlainTextFromXml(docXml);
      record('package_valid', true, 'Valid .docx package');
    } else if (detectedType === 'xlsx') {
      if (!hasZipMagic(bytes)) throw new Error('Invalid .xlsx ZIP header');
      const wb = XLSX.read(bytes, { type: 'buffer', cellFormula: true });
      sheetNames = wb.SheetNames;
      const allParts: string[] = [];
      let firstSheetRows = 0;
      for (let i = 0; i < wb.SheetNames.length; i++) {
        const sName = wb.SheetNames[i];
        const ws = wb.Sheets[sName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });
        if (i === 0) firstSheetRows = Math.max(0, rows.length - 1);
        const txt = rows.map((r) => r.map((c) => String(c ?? '')).join(' ')).join('\n');
        sheetTexts.set(sName, txt);
        allParts.push(txt);
      }
      rowCount = firstSheetRows;
      fullText = allParts.join('\n');
      record('package_valid', sheetNames.length > 0, `${sheetNames.length} sheet(s) parsed`);
    } else if (detectedType === 'json') {
      fullText = bytes.toString('utf8');
      const parsed = JSON.parse(fullText);
      if (Array.isArray(parsed)) rowCount = parsed.length;
      record('package_valid', true, 'Valid JSON');
    } else if (detectedType === 'csv') {
      fullText = bytes.toString('utf8');
      const lines = fullText.split(/\r?\n/).filter((l) => l.trim().length > 0);
      rowCount = Math.max(0, lines.length - 1);
      record('package_valid', lines.length > 0, `${rowCount} data row(s)`);
    } else {
      fullText = bytes.toString('utf8');
      rowCount = fullText.split(/\r?\n/).length;
      record('package_valid', fullText.trim().length > 0, 'Readable text file');
    }
  } catch (err) {
    record('package_valid', false, err instanceof Error ? err.message : String(err));
    return {
      ok: false,
      filePath,
      detectedType,
      checks,
      failures,
      actual: { exists: true, bytes: stat.size },
      summary: `Verification failed: ${path.basename(filePath)} could not be opened (${failures[0]}).`,
    };
  }

  if (checklist.expectedSlideCount !== undefined) {
    record(
      'slide_count',
      slideCount === checklist.expectedSlideCount,
      `expected ${checklist.expectedSlideCount} slide(s), got ${slideCount ?? 0}`,
    );
  }

  if (checklist.expectedRowCount !== undefined) {
    record(
      'row_count',
      rowCount === checklist.expectedRowCount,
      `expected ${checklist.expectedRowCount} row(s), got ${rowCount ?? 0}`,
    );
  }

  if (checklist.expectedSheetNames && checklist.expectedSheetNames.length > 0) {
    const actualSet = new Set(sheetNames ?? []);
    const missing = checklist.expectedSheetNames.filter((s) => !actualSet.has(s));
    record(
      'sheet_names',
      missing.length === 0,
      missing.length === 0 ? 'All expected sheets present' : `missing sheet(s): ${missing.join(', ')}`,
    );
  }

  for (const section of checklist.requiredSections ?? []) {
    const found = textContainsRequiredValue(fullText, section);
    record(`section:${section}`, found, found ? 'Found' : `Missing required section "${section}"`);
  }

  for (const req of checklist.requiredValues ?? []) {
    let targetText = fullText;
    if (typeof req.location === 'number' && slideTexts.has(req.location)) {
      targetText = slideTexts.get(req.location) ?? '';
    } else if (typeof req.location === 'string' && sheetTexts.has(req.location)) {
      targetText = sheetTexts.get(req.location) ?? '';
    }
    const found = textContainsRequiredValue(targetText, req.value);
    record(
      `value:${req.label}`,
      found,
      found
        ? `Verified ${req.value}${req.source ? ` (from ${req.source})` : ''}`
        : `Missing required value ${req.value}${req.location !== undefined ? ` at ${req.location}` : ''}`,
    );
  }

  const ok = failures.length === 0;
  const passedCount = checks.filter((c) => c.passed).length;
  const summary = ok
    ? `Verified ${path.basename(filePath)}: ${passedCount}/${checks.length} checks passed.`
    : `Verification failed for ${path.basename(filePath)} (${failures.length} issue(s)): ${failures.join('; ')}`;

  return {
    ok,
    filePath,
    detectedType,
    checks,
    failures,
    actual: { exists: true, bytes: stat.size, slideCount, sheetNames, rowCount },
    summary,
  };
}

export async function runArtifactRepairLoop(
  checklist: ArtifactChecklist,
  onRepair: ((report: ArtifactVerificationReport, round: number) => Promise<void>) | null,
  maxRounds = 3,
): Promise<ArtifactRepairLoopResult> {
  const filePath = checklist.expectedPath;
  const snapDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-artifact-snap-'));
  const existed = fs.existsSync(filePath);
  const snapPath = existed ? path.join(snapDir, path.basename(filePath)) : null;
  if (existed && snapPath) {
    fs.copyFileSync(filePath, snapPath);
  }

  let round = 0;
  let report: ArtifactVerificationReport;
  let rolledBack = false;

  try {
    while (true) {
      round += 1;
      report = verifyArtifactFromDisk(checklist);
      if (report.ok || !onRepair || round >= maxRounds) {
        break;
      }
      await onRepair(report, round);
    }

    if (!report.ok && existed && snapPath && fs.existsSync(snapPath)) {
      fs.copyFileSync(snapPath, filePath);
      rolledBack = true;
    }

    return {
      ok: report.ok,
      filePath,
      roundsExecuted: round,
      rolledBack,
      finalReport: report,
      summary: rolledBack ? `${report.summary} Original file restored.` : report.summary,
    };
  } finally {
    fs.rmSync(snapDir, { recursive: true, force: true });
  }
}

export function snapshotWorkspaceFiles(workspaceDir: string, extensions: string[]): Map<string, number> {
  const extSet = new Set(extensions.map((e) => e.toLowerCase()));
  const map = new Map<string, number>();
  if (!fs.existsSync(workspaceDir)) return map;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && extSet.has(path.extname(entry.name).toLowerCase())) {
        map.set(full, fs.statSync(full).mtimeMs);
      }
    }
  };
  walk(workspaceDir);
  return map;
}

export function finalizeWorkspaceArtifacts(
  workspaceDir: string,
  beforeSnapshot: Map<string, number>,
  extensions: string[],
  checklistsByPath: Map<string, ArtifactChecklist> = new Map(),
): ArtifactVerificationReport[] {
  const after = snapshotWorkspaceFiles(workspaceDir, extensions);
  const reports: ArtifactVerificationReport[] = [];
  for (const [filePath, mtime] of after.entries()) {
    const prev = beforeSnapshot.get(filePath);
    if (prev === undefined || mtime > prev) {
      const checklist = checklistsByPath.get(filePath) ?? { expectedPath: filePath };
      reports.push(verifyArtifactFromDisk(checklist));
    }
  }
  return reports;
}
