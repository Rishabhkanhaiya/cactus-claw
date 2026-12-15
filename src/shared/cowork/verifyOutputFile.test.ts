import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import XLSX from 'xlsx';
import { afterEach, describe, expect, test } from 'vitest';
import { verifyOutputFile, verifyWithRetry } from './verifyOutputFile';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-verify-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('verifyOutputFile & verifyWithRetry', () => {
  test('verifies a CSV report, counts, sections, and source-traced numbers from disk', async () => {
    const dir = makeTempDir();
    const outPath = path.join(dir, 'warehouse_audit.csv');
    fs.writeFileSync(
      outPath,
      ['sku,warehouse,qty,unit_cost', 'SKU-901,Austin,42,19.5', 'SKU-902,Denver,18,44.0'].join('\n'),
      'utf8',
    );

    const report = await verifyOutputFile({
      outputPath: outPath,
      expectedExtension: '.csv',
      counts: { rows: 2, columns: 4 },
      requiredSections: ['sku,warehouse'],
      sourceBindings: [{ label: 'austin_qty', sourceValue: 42 }],
    });

    expect(report.ok).toBe(true);
    expect(report.summary).toContain('VERIFIED');
    expect(report.summary).toContain('matched source value 42');
  });

  test('detects missing values/wrong counts and recovers via verifyWithRetry', async () => {
    const dir = makeTempDir();
    const outPath = path.join(dir, 'summary.json');
    fs.writeFileSync(outPath, JSON.stringify([{ region: 'Pacific', total: 100 }]), 'utf8');

    const report = await verifyWithRetry(
      {
        outputPath: outPath,
        expectedExtension: '.json',
        counts: { rows: 2, columns: 2 },
        sourceBindings: [{ label: 'pacific_total', sourceValue: 84210 }],
      },
      async () => {
        fs.writeFileSync(
          outPath,
          JSON.stringify([
            { region: 'Pacific', total: 84210 },
            { region: 'Atlantic', total: 51900 },
          ]),
          'utf8',
        );
      },
      2,
    );

    expect(report.ok).toBe(true);
    expect(report.attempts).toBe(2);
    expect(report.summary).toContain('attempts=2');
  });

  test('catches corrupted archives, missing files, and wrong PPTX/XLSX counts honestly', async () => {
    const dir = makeTempDir();

    const missing = await verifyOutputFile({ outputPath: path.join(dir, 'nonexistent.md') });
    expect(missing.ok).toBe(false);
    expect(missing.summary).toContain('[FAILED] output_exists');

    const corruptZipPath = path.join(dir, 'broken.pptx');
    fs.writeFileSync(corruptZipPath, 'not a zip archive', 'utf8');
    const corrupt = await verifyOutputFile({ outputPath: corruptZipPath, counts: { slides: 4 } });
    expect(corrupt.ok).toBe(false);
    expect(corrupt.summary).toContain('[FAILED] integrity');

    const xlsxPath = path.join(dir, 'fleet.xlsx');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['truck', 'miles'], ['T-1', 1200]]), 'Fleet');
    XLSX.writeFile(wb, xlsxPath);
    const badCounts = await verifyOutputFile({
      outputPath: xlsxPath,
      counts: { sheets: 1, rows: 3 },
    });
    expect(badCounts.ok).toBe(false);
    expect(badCounts.items.find((i) => i.name === 'count_rows')?.detail).toBe('expected 3 rows, got 1');

    const pptxPath = path.join(dir, 'briefing.pptx');
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld><a:t>Overview 9145</a:t></p:sld>');
    zip.file('ppt/slides/slide2.xml', '<p:sld><a:t>Next Steps</a:t></p:sld>');
    fs.writeFileSync(pptxPath, await zip.generateAsync({ type: 'nodebuffer' }));
    const pptxOk = await verifyOutputFile({
      outputPath: pptxPath,
      counts: { slides: 2 },
      sourceBindings: [{ label: 'key_metric', sourceValue: 9145 }],
    });
    expect(pptxOk.ok).toBe(true);
  });

  test('marks binary formats without content parsers as UNVERIFIED rather than claiming verified', async () => {
    const dir = makeTempDir();
    const binPath = path.join(dir, 'render.bin');
    fs.writeFileSync(binPath, Buffer.from([1, 2, 3, 4]));

    const report = await verifyOutputFile({
      outputPath: binPath,
      requiredSections: ['Header'],
    });
    expect(report.ok).toBe(true);
    expect(report.summary).toContain('[UNVERIFIED] section:Header');
  });
});
