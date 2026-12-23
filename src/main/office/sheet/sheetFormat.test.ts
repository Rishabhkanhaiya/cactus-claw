import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';

import { OfficeFileError } from '../../../shared/office/core/officeFile';
import { OfficeFileStore } from '../core/officeFileStore';
import {
  getDefaultSheetAuditLogPath,
  setDefaultSheetAuditLogPath,
  SHEET_FORMAT,
  validateSheetCandidate,
} from './sheetFormat';
import { inspectSheetPackage } from './sheetPackage';
import { LIBREOFFICE_INSTALL_HINT, type LibreOfficeRunner } from './sheetRecalcValidator';

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-sheet-format-test-'));
  setDefaultSheetAuditLogPath(undefined);
});

afterEach(() => {
  setDefaultSheetAuditLogPath(undefined);
  vi.restoreAllMocks();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

function buildWorkbookBytes(sheets: Record<string, XLSX.WorkSheet>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [name, ws] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return new Uint8Array(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
}

function makeFakeLibreOfficeRunner(): LibreOfficeRunner {
  return async ({ inputPath, outDir }) => {
    const wb = XLSX.readFile(inputPath, { cellFormula: true });
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name];
      for (const [addr, raw] of Object.entries(ws)) {
        if (addr.startsWith('!')) continue;
        const cell = raw as XLSX.CellObject;
        if (cell.f) {
          cell.t = 'n';
          cell.v = 275;
        }
      }
    }
    XLSX.writeFile(wb, path.join(outDir, path.basename(inputPath)));
    return { exitCode: 0, timedOut: false, stderr: '' };
  };
}

describe('sheetFormat validation and OfficeFileStore delivery', () => {
  it('(a) with LibreOffice: recalculates formulas, delivers cleanly with no warnings, and writes default audit log', async () => {
    const userDataDir = path.join(tmpRoot, 'userData');
    SHEET_FORMAT.registerExtraHandlers?.({ allowed: () => true, userDataPath: userDataDir });
    const expectedAuditPath = path.join(userDataDir, 'logs', 'sheet-recalc-audit.jsonl');
    expect(getDefaultSheetAuditLogPath()).toBe(expectedAuditPath);

    const targetPath = path.join(tmpRoot, 'recalc-pass.xlsx');
    fs.writeFileSync(
      targetPath,
      buildWorkbookBytes({ Budget: { A1: { t: 's', v: 'Cost' }, B1: { t: 'n', v: 250 }, '!ref': 'A1:B1' } }),
    );

    const store = new OfficeFileStore(
      {
        extension: '.xlsx',
        maxFileBytes: 10 * 1024 * 1024,
        inspect: inspectSheetPackage,
        logTag: '[SheetFiles]',
        validateCandidate: (candidatePath) =>
          validateSheetCandidate(candidatePath, {
            sofficePath: '/usr/bin/soffice',
            runLibreOffice: makeFakeLibreOfficeRunner(),
          }),
      },
      path.join(tmpRoot, 'drafts'),
    );

    const opened = await store.open(1, targetPath);
    expect(opened.success).toBe(true);
    if (!opened.success) return;

    const updatedBytes = buildWorkbookBytes({
      Budget: {
        A1: { t: 's', v: 'Cost' },
        B1: { t: 'n', v: 250 },
        A2: { t: 's', v: 'WithTax' },
        B2: { t: 'n', f: 'B1*1.1', v: 0 },
        '!ref': 'A1:B2',
      },
    });
    const saved = await store.save(1, {
      sessionId: opened.value.sessionId,
      bytes: updatedBytes,
      baseVersion: opened.value.version,
      revision: 1,
    });

    expect(saved.success).toBe(true);
    if (saved.success) {
      expect(saved.value.warnings).toBeUndefined();
    }
    const reopened = XLSX.readFile(targetPath, { cellFormula: true });
    expect(reopened.Sheets.Budget.B2.v).toBe(275);
    expect(fs.existsSync(expectedAuditPath)).toBe(true);
    const auditRecord = JSON.parse(fs.readFileSync(expectedAuditPath, 'utf8').trim()) as { finalStatus: string };
    expect(auditRecord.finalStatus).toBe('passed');
  });

  it('(b) without LibreOffice: delivers workbook with visible warnings, install hint, warning log, and audit log while keeping structural checks', async () => {
    const userDataDir = path.join(tmpRoot, 'userData-nolo');
    SHEET_FORMAT.registerExtraHandlers?.({ allowed: () => true, userDataPath: userDataDir });
    const expectedAuditPath = path.join(userDataDir, 'logs', 'sheet-recalc-audit.jsonl');

    const targetPath = path.join(tmpRoot, 'budget.xlsx');
    fs.writeFileSync(
      targetPath,
      buildWorkbookBytes({ Budget: { A1: { t: 's', v: 'Cost' }, B1: { t: 'n', v: 250 }, '!ref': 'A1:B1' } }),
    );

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = new OfficeFileStore(
      {
        extension: '.xlsx',
        maxFileBytes: 10 * 1024 * 1024,
        inspect: inspectSheetPackage,
        logTag: '[SheetFiles]',
        validateCandidate: (candidatePath) => validateSheetCandidate(candidatePath, { sofficePath: null }),
      },
      path.join(tmpRoot, 'drafts'),
    );

    const opened = await store.open(1, targetPath);
    expect(opened.success).toBe(true);
    if (!opened.success) return;

    const updatedBytes = buildWorkbookBytes({
      Budget: {
        A1: { t: 's', v: 'Cost' },
        B1: { t: 'n', v: 250 },
        A2: { t: 's', v: 'WithTax' },
        B2: { t: 'n', f: 'B1*1.1', v: 0 },
        '!ref': 'A1:B2',
      },
    });

    const saved = await store.save(1, {
      sessionId: opened.value.sessionId,
      bytes: updatedBytes,
      baseVersion: opened.value.version,
      revision: 1,
    });

    expect(saved.success).toBe(true);
    if (saved.success) {
      expect(saved.value.warnings?.length).toBeGreaterThan(0);
      expect(saved.value.warnings?.join(' ')).toMatch(/LibreOffice is not installed/i);
      expect(saved.value.warnings?.join(' ')).toContain(LIBREOFFICE_INSTALL_HINT);
    }
    expect(warnSpy).toHaveBeenCalled();

    const reopened = XLSX.readFile(targetPath, { cellFormula: true });
    expect(reopened.Sheets.Budget.B2.f).toBe('B1*1.1');
    const auditRecord = JSON.parse(fs.readFileSync(expectedAuditPath, 'utf8').trim()) as { finalStatus: string };
    expect(auditRecord.finalStatus).toBe('unverified');

    // Structural dead-ref check still blocks broken workbooks even without LibreOffice.
    if (!saved.success) return;
    const brokenBytes = buildWorkbookBytes({
      Budget: { A1: { t: 'n', f: 'NoSuchTab!A1', v: 0 }, '!ref': 'A1:A1' },
    });
    const blocked = await store.save(1, {
      sessionId: opened.value.sessionId,
      bytes: brokenBytes,
      baseVersion: saved.value.version,
      revision: 2,
    });
    expect(blocked).toEqual({ success: false, code: OfficeFileError.ValidationFailed });
  });

  it('(c) LibreOffice timeout: rejects candidate with ValidationFailed without overwriting disk file', async () => {
    const targetPath = path.join(tmpRoot, 'timeout.xlsx');
    const initialBytes = buildWorkbookBytes({
      Budget: { A1: { t: 'n', v: 10 }, '!ref': 'A1:A1' },
    });
    fs.writeFileSync(targetPath, initialBytes);
    const auditLogPath = path.join(tmpRoot, 'timeout-audit.jsonl');

    const store = new OfficeFileStore(
      {
        extension: '.xlsx',
        maxFileBytes: 10 * 1024 * 1024,
        inspect: inspectSheetPackage,
        logTag: '[SheetFiles]',
        validateCandidate: (candidatePath) =>
          validateSheetCandidate(candidatePath, {
            sofficePath: '/usr/bin/soffice',
            runLibreOffice: async () => ({ exitCode: 1, timedOut: true, stderr: 'killed' }),
            auditLogPath,
          }),
      },
      path.join(tmpRoot, 'drafts'),
    );

    const opened = await store.open(1, targetPath);
    expect(opened.success).toBe(true);
    if (!opened.success) return;

    const formulaBytes = buildWorkbookBytes({
      Budget: { A1: { t: 'n', v: 10 }, B1: { t: 'n', f: 'A1*5', v: 0 }, '!ref': 'A1:B1' },
    });
    const saved = await store.save(1, {
      sessionId: opened.value.sessionId,
      bytes: formulaBytes,
      baseVersion: opened.value.version,
      revision: 1,
    });

    expect(saved).toEqual({ success: false, code: OfficeFileError.ValidationFailed });
    expect(Buffer.from(fs.readFileSync(targetPath))).toEqual(Buffer.from(initialBytes));
    expect(fs.existsSync(auditLogPath)).toBe(true);
  });

  it('(d) corrupted file: rejects corrupted bytes cleanly without corrupting target and logs validation failure', async () => {
    const corruptDirectPath = path.join(tmpRoot, 'corrupt-direct.xlsx');
    fs.writeFileSync(corruptDirectPath, Buffer.from('CORRUPTED_NOT_XLSX'));
    const directAuditLog = path.join(tmpRoot, 'corrupt-direct-audit.jsonl');
    await expect(
      validateSheetCandidate(corruptDirectPath, { sofficePath: null, auditLogPath: directAuditLog }),
    ).rejects.toMatchObject({ code: OfficeFileError.ValidationFailed });
    expect(fs.existsSync(directAuditLog)).toBe(true);

    const targetPath = path.join(tmpRoot, 'corrupt-target.xlsx');
    const initialBytes = buildWorkbookBytes({
      Budget: { A1: { t: 'n', v: 42 }, '!ref': 'A1:A1' },
    });
    fs.writeFileSync(targetPath, initialBytes);

    const store = new OfficeFileStore(
      {
        extension: '.xlsx',
        maxFileBytes: 10 * 1024 * 1024,
        inspect: inspectSheetPackage,
        logTag: '[SheetFiles]',
        validateCandidate: (candidatePath) =>
          validateSheetCandidate(candidatePath, { sofficePath: null }),
      },
      path.join(tmpRoot, 'drafts'),
    );

    const opened = await store.open(1, targetPath);
    expect(opened.success).toBe(true);
    if (!opened.success) return;

    const saved = await store.save(1, {
      sessionId: opened.value.sessionId,
      bytes: new Uint8Array(Buffer.from('CORRUPTED_NOT_XLSX')),
      baseVersion: opened.value.version,
      revision: 1,
    });

    expect(saved).toEqual({ success: false, code: OfficeFileError.InvalidFile });
    expect(Buffer.from(fs.readFileSync(targetPath))).toEqual(Buffer.from(initialBytes));
  });
});
