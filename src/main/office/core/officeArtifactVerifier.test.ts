import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crc32 } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  finalizeWorkspaceArtifacts,
  runArtifactRepairLoop,
  snapshotWorkspaceFiles,
  textContainsRequiredValue,
  verifyArtifactFromDisk,
} from './officeArtifactVerifier';

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-artifact-verify-'));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

/** Minimal stored-mode (method 0) ZIP builder compatible with readOfficeZip. */
function buildStoredZip(entries: Record<string, string | Uint8Array>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const [name, raw] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = typeof raw === 'string' ? Buffer.from(raw, 'utf8') : Buffer.from(raw);
    const crc = crc32(dataBuf) >>> 0;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    localParts.push(local, dataBuf);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);

    offset += local.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function makeTestPptx(filePath: string, slides: string[]): void {
  const entries: Record<string, string> = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
  };
  slides.forEach((text, i) => {
    entries[`ppt/slides/slide${i + 1}.xml`] = `<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
  });
  fs.writeFileSync(filePath, buildStoredZip(entries));
}

describe('officeArtifactVerifier', () => {
  it('matches normalized numeric tokens without substring false positives', () => {
    expect(textContainsRequiredValue('Quarter-1 ARR was $84,190.00.', 84190)).toBe(true);
    expect(textContainsRequiredValue('Total revenue: 184190 USD', 84190)).toBe(false);
    expect(textContainsRequiredValue('Count: 173 items', 73)).toBe(false);
    expect(textContainsRequiredValue('Count: 73 items', 73)).toBe(true);
  });

  it('verifies a valid pptx deck with exact slide count, sections, and source values', () => {
    const deckPath = path.join(tmpRoot, 'summary.pptx');
    makeTestPptx(deckPath, [
      'Quarterly Review Executive Summary',
      'Revenue Breakdown: Quarter-1 ARR $84,190 and Retention 94.5%',
      'Next Steps and Action Plan',
    ]);

    const report = verifyArtifactFromDisk({
      expectedPath: deckPath,
      expectedSlideCount: 3,
      requiredSections: ['Executive Summary', 'Next Steps'],
      requiredValues: [
        { label: 'Quarter-1 ARR', value: 84190, location: 2, source: 'metrics.csv' },
        { label: 'Retention', value: '94.5%', location: 2 },
      ],
    });

    expect(report.ok).toBe(true);
    expect(report.actual.slideCount).toBe(3);
    expect(report.failures).toHaveLength(0);
  });

  it('fails when slide count or required source figure is wrong', () => {
    const deckPath = path.join(tmpRoot, 'briefing.pptx');
    makeTestPptx(deckPath, [
      'Cover Slide',
      'Step 1',
      'Step 2',
      'Step 3',
      'Step 4',
      'Summary: $84.2K',
    ]);

    const report = verifyArtifactFromDisk({
      expectedPath: deckPath,
      expectedSlideCount: 5,
      requiredValues: [{ label: 'Exact ARR', value: 84190 }],
    });

    expect(report.ok).toBe(false);
    expect(report.failures.some((f) => f.includes('slide_count'))).toBe(true);
    expect(report.failures.some((f) => f.includes('value:Exact ARR'))).toBe(true);
  });

  it('reports missing and corrupted files cleanly', () => {
    const missing = verifyArtifactFromDisk({ expectedPath: path.join(tmpRoot, 'nope.pptx') });
    expect(missing.ok).toBe(false);
    expect(missing.actual.exists).toBe(false);

    const corruptPath = path.join(tmpRoot, 'corrupt.pptx');
    fs.writeFileSync(corruptPath, 'NOT_A_ZIP');
    const corrupt = verifyArtifactFromDisk({ expectedPath: corruptPath });
    expect(corrupt.ok).toBe(false);
    expect(corrupt.failures[0]).toMatch(/Invalid .pptx ZIP header/i);
  });

  it('verifies CSV row counts and JSON validity', () => {
    const csvPath = path.join(tmpRoot, 'data.csv');
    fs.writeFileSync(csvPath, 'id,amount\n1,100\n2,200\n3,300\n');
    const csvReport = verifyArtifactFromDisk({ expectedPath: csvPath, expectedRowCount: 3 });
    expect(csvReport.ok).toBe(true);
    expect(csvReport.actual.rowCount).toBe(3);

    const jsonPath = path.join(tmpRoot, 'bad.json');
    fs.writeFileSync(jsonPath, '{not valid json');
    const jsonReport = verifyArtifactFromDisk({ expectedPath: jsonPath });
    expect(jsonReport.ok).toBe(false);
  });

  it('repairs failed decks within maxRounds and rolls back if unresolved', async () => {
    const deckPath = path.join(tmpRoot, 'repair.pptx');
    makeTestPptx(deckPath, ['Slide 1', 'Slide 2']);

    const repaired = await runArtifactRepairLoop(
      { expectedPath: deckPath, expectedSlideCount: 3 },
      async () => {
        makeTestPptx(deckPath, ['Slide 1', 'Slide 2', 'Slide 3']);
      },
      3,
    );
    expect(repaired.ok).toBe(true);
    expect(repaired.roundsExecuted).toBe(2);
    expect(repaired.rolledBack).toBe(false);

    const origBytes = fs.readFileSync(deckPath);
    const failed = await runArtifactRepairLoop(
      { expectedPath: deckPath, expectedSlideCount: 5 },
      async () => {
        makeTestPptx(deckPath, ['Broken 1']);
      },
      3,
    );
    expect(failed.ok).toBe(false);
    expect(failed.rolledBack).toBe(true);
    expect(failed.roundsExecuted).toBe(3);
    expect(fs.readFileSync(deckPath).equals(origBytes)).toBe(true);
  });

  it('detects newly created artifacts in workspace finalizer', () => {
    const ws = path.join(tmpRoot, 'ws');
    fs.mkdirSync(ws, { recursive: true });
    const before = snapshotWorkspaceFiles(ws, ['.pptx', '.csv']);

    const created = path.join(ws, 'out.pptx');
    makeTestPptx(created, ['Slide A', 'Slide B']);

    const reports = finalizeWorkspaceArtifacts(ws, before, ['.pptx', '.csv']);
    expect(reports).toHaveLength(1);
    expect(reports[0].ok).toBe(true);
    expect(reports[0].actual.slideCount).toBe(2);
  });
});
