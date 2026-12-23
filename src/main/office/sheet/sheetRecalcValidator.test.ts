import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';

import {
  computeRecalcTimeoutMs,
  createWorkbookSnapshot,
  detectLibreOfficePath,
  EXCEL_ERROR_TOKENS,
  finalizeWorkspaceXlsx,
  type LibreOfficeRunner,
  recalculateAndValidateWorkbook,
  restoreWorkbookSnapshot,
  runSheetRepairLoop,
  snapshotWorkspaceXlsx,
} from './sheetRecalcValidator';

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-recalc-test-'));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

function sha256(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function writeWorkbook(fileName: string, sheets: Record<string, XLSX.WorkSheet>): string {
  const wb = XLSX.utils.book_new();
  for (const [name, ws] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const filePath = path.join(tmpRoot, fileName);
  XLSX.writeFile(wb, filePath);
  return filePath;
}

function makeSheet(cells: Record<string, XLSX.CellObject>, ref: string): XLSX.WorkSheet {
  return { ...cells, '!ref': ref };
}

/** Simulates LibreOffice recalculating and writing cached values to outDir. */
function makeRecalcRunner(
  transform?: (wb: XLSX.WorkBook) => void,
): LibreOfficeRunner {
  return async ({ inputPath, outDir }) => {
    const wb = XLSX.readFile(inputPath, { cellFormula: true });
    if (transform) {
      transform(wb);
    } else {
      for (const name of wb.SheetNames) {
        const ws = wb.Sheets[name];
        for (const [addr, raw] of Object.entries(ws)) {
          if (addr.startsWith('!')) continue;
          const cell = raw as XLSX.CellObject;
          if (cell.f && (cell.v === undefined || cell.v === null || cell.v === '')) {
            cell.t = 'n';
            cell.v = 100;
          }
        }
      }
    }
    const outFile = path.join(outDir, path.basename(inputPath));
    XLSX.writeFile(wb, outFile);
    return { exitCode: 0, timedOut: false, stderr: '' };
  };
}

describe('sheetRecalcValidator', () => {
  it('validates a clean workbook with formulas after recalculation', async () => {
    const filePath = writeWorkbook('valid.xlsx', {
      Summary: makeSheet(
        {
          A1: { t: 's', v: 'Q1' },
          B1: { t: 'n', v: 120 },
          A2: { t: 's', v: 'Q2' },
          B2: { t: 'n', v: 180 },
          A3: { t: 's', v: 'Total' },
          B3: { t: 'n', f: 'SUM(B1:B2)', v: 0 },
        },
        'A1:B3',
      ),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner((wb) => {
        wb.Sheets.Summary.B3.v = 300;
        wb.Sheets.Summary.B3.t = 'n';
      }),
    });

    expect(report.ok).toBe(true);
    expect(report.formulaCount).toBe(1);
    expect(report.recalculated).toBe(true);
    expect(report.errors).toHaveLength(0);
    expect(report.deadRefs).toHaveLength(0);
    expect(report.unverifiedFormulas).toHaveLength(0);

    // Confirm cached value was persisted to disk
    const reopened = XLSX.readFile(filePath);
    expect(reopened.Sheets.Summary.B3.v).toBe(300);
  });

  it('detects all Excel error types (#REF!, #DIV/0!, #NAME?, #VALUE!, #N/A, #NUM!, #NULL!)', async () => {
    const errorTokens = ['#REF!', '#DIV/0!', '#NAME?', '#VALUE!', '#N/A', '#NUM!', '#NULL!'] as const;
    const cells: Record<string, XLSX.CellObject> = {};
    errorTokens.forEach((err, i) => {
      cells[`A${i + 1}`] = { t: 's', f: `BAD_${i + 1}()`, v: err };
    });
    const filePath = writeWorkbook('errors.xlsx', {
      Errors: makeSheet(cells, `A1:A${errorTokens.length}`),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner((wb) => {
        errorTokens.forEach((err, i) => {
          wb.Sheets.Errors[`A${i + 1}`].v = err;
        });
      }),
    });

    expect(report.ok).toBe(false);
    expect(report.errors).toHaveLength(errorTokens.length);
    for (const token of errorTokens) {
      expect(EXCEL_ERROR_TOKENS).toContain(token);
      expect(report.errors.some((e) => e.errorType === token)).toBe(true);
    }
  });

  it('detects circular references and reports them as unverified', async () => {
    const filePath = writeWorkbook('circular.xlsx', {
      Calc: makeSheet(
        {
          A1: { t: 'n', f: 'A1+1', v: 0 },
        },
        'A1:A1',
      ),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner((wb) => {
        wb.Sheets.Calc.A1.t = 's';
        wb.Sheets.Calc.A1.v = 'Err:522';
      }),
    });

    expect(report.ok).toBe(false);
    expect(report.circularRefs.length).toBeGreaterThanOrEqual(1);
    expect(report.couldNotVerifyReasons.some((r) => /circular/i.test(r))).toBe(true);
  });

  it('reports unsupported functions or missing cached values as could not verify', async () => {
    const filePath = writeWorkbook('unsupported.xlsx', {
      Lookup: makeSheet(
        {
          A1: { t: 's', v: 'Key' },
          B1: { t: 'n', v: 42 },
          C1: { t: 's', f: 'XLOOKUP("Key",A1:A1,B1:B1)', v: '' },
        },
        'A1:C1',
      ),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      // Simulate LibreOffice leaving C1 uncached/empty because it couldn't evaluate
      runLibreOffice: makeRecalcRunner((wb) => {
        wb.Sheets.Lookup.C1.t = 's';
        wb.Sheets.Lookup.C1.v = '';
      }),
    });

    expect(report.ok).toBe(false);
    expect(report.unverifiedFormulas).toHaveLength(1);
    expect(report.unverifiedFormulas[0].detail).toMatch(/could not verify/i);
    expect(report.couldNotVerifyReasons.length).toBeGreaterThan(0);
  });

  it('scales timeout with formula count and handles timeouts cleanly without corrupting the file', async () => {
    expect(computeRecalcTimeoutMs(0)).toBe(10_000);
    expect(computeRecalcTimeoutMs(2000)).toBe(40_000);

    const cells: Record<string, XLSX.CellObject> = {};
    for (let r = 1; r <= 50; r++) {
      cells[`A${r}`] = { t: 'n', v: r };
      cells[`B${r}`] = { t: 'n', f: `A${r}*2`, v: r * 2 };
    }
    const filePath = writeWorkbook('large.xlsx', { Big: makeSheet(cells, 'A1:B50') });
    const beforeHash = sha256(filePath);

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: async () => ({ exitCode: 1, timedOut: true, stderr: 'killed' }),
    });

    expect(report.ok).toBe(false);
    expect(report.fatalError).toMatch(/timed out/i);
    expect(sha256(filePath)).toBe(beforeHash);
  });

  it('handles corrupted input files gracefully', async () => {
    const filePath = path.join(tmpRoot, 'corrupt.xlsx');
    fs.writeFileSync(filePath, Buffer.from('NOT_A_VALID_ZIP_OR_XLSX_FILE'));

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: null,
    });

    expect(report.ok).toBe(false);
    expect(report.fatalError).toBeTruthy();
  });

  it('handles locked files (EBUSY) cleanly', async () => {
    const filePath = writeWorkbook('locked.xlsx', {
      Data: makeSheet({ A1: { t: 'n', v: 10 }, B1: { t: 'n', f: 'A1*3', v: 0 } }, 'A1:B1'),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: async () => {
        const err = new Error('EBUSY: resource busy or locked') as NodeJS.ErrnoException;
        err.code = 'EBUSY';
        throw err;
      },
    });

    expect(report.ok).toBe(false);
    expect(report.fatalError).toMatch(/EBUSY|locked|failed/i);
  });

  it('supports non-ASCII sheet names', async () => {
    const filePath = writeWorkbook('unicode.xlsx', {
      'Finanças_2026': makeSheet(
        {
          A1: { t: 'n', v: 50 },
          B1: { t: 'n', f: 'A1+25', v: 0 },
        },
        'A1:B1',
      ),
      '売上データ': makeSheet(
        {
          A1: { t: 'n', v: 10 },
          B1: { t: 'n', f: "'Finanças_2026'!B1+A1", v: 0 },
        },
        'A1:B1',
      ),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner((wb) => {
        wb.Sheets['Finanças_2026'].B1.v = 75;
        wb.Sheets['売上データ'].B1.v = 85;
      }),
    });

    expect(report.ok).toBe(true);
    expect(report.formulaCount).toBe(2);
  });

  it('repairs errors within 3 rounds and rolls back byte-for-byte when errors remain', async () => {
    const origPath = writeWorkbook('repair_pass.xlsx', {
      Sheet1: makeSheet({ A1: { t: 'n', v: 10 }, B1: { t: 's', f: 'BAD_FN(A1)', v: '#NAME?' } }, 'A1:B1'),
    });
    const logPath = path.join(tmpRoot, 'recalc.jsonl');

    const passRes = await runSheetRepairLoop(
      origPath,
      async () => {
        const wb = XLSX.readFile(origPath, { cellFormula: true });
        wb.Sheets.Sheet1.B1 = { t: 'n', f: 'A1*2', v: 20 };
        XLSX.writeFile(wb, origPath);
      },
      {
        sofficePath: '/usr/bin/soffice',
        runLibreOffice: makeRecalcRunner((wb) => {
          const cell = wb.Sheets.Sheet1.B1;
          if (cell.f?.startsWith('BAD_FN')) cell.v = '#NAME?';
          else cell.v = 20;
        }),
        auditLogPath: logPath,
      },
      3,
    );

    expect(passRes.ok).toBe(true);
    expect(passRes.rolledBack).toBe(false);
    expect(passRes.errorsFixed).toBe(1);
    expect(passRes.roundsExecuted).toBe(2);
    expect(fs.existsSync(logPath)).toBe(true);

    // Now test byte-exact rollback when repair fails after 3 rounds
    const failPath = writeWorkbook('repair_fail.xlsx', {
      Sheet1: makeSheet({ A1: { t: 's', f: '1/0', v: '#DIV/0!' } }, 'A1:A1'),
    });
    const exactOriginalBytes = fs.readFileSync(failPath);

    const failRes = await runSheetRepairLoop(
      failPath,
      async () => {
        // Mutate the file to something broken still
        const wb = XLSX.readFile(failPath, { cellFormula: true });
        wb.Sheets.Sheet1.A1 = { t: 's', f: '2/0', v: '#DIV/0!' };
        XLSX.writeFile(wb, failPath);
      },
      {
        sofficePath: '/usr/bin/soffice',
        runLibreOffice: makeRecalcRunner((wb) => {
          wb.Sheets.Sheet1.A1.v = '#DIV/0!';
        }),
      },
      3,
    );

    expect(failRes.ok).toBe(false);
    expect(failRes.rolledBack).toBe(true);
    expect(failRes.roundsExecuted).toBe(3);
    expect(fs.readFileSync(failPath).equals(exactOriginalBytes)).toBe(true);
  });

  it('flags hardcoded numbers adjacent to formula cells as warnings without failing ok', async () => {
    const filePath = writeWorkbook('warnings.xlsx', {
      Model: makeSheet(
        {
          A1: { t: 'n', v: 10 },
          B1: { t: 'n', f: 'A1*2', v: 20 },
          A2: { t: 'n', v: 20 },
          B2: { t: 'n', v: 40 }, // hardcoded between two formulas
          A3: { t: 'n', v: 30 },
          B3: { t: 'n', f: 'A3*2', v: 60 },
        },
        'A1:B3',
      ),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner(),
    });

    expect(report.ok).toBe(true);
    expect(report.warnings.some((w) => w.cell === 'B2')).toBe(true);
  });

  it('truncates long issue lists and marks them as truncated', async () => {
    const cells: Record<string, XLSX.CellObject> = {};
    for (let r = 1; r <= 10; r++) {
      cells[`A${r}`] = { t: 's', f: '1/0', v: '#DIV/0!' };
    }
    const filePath = writeWorkbook('truncated.xlsx', {
      Errors: makeSheet(cells, 'A1:A10'),
    });

    const report = await recalculateAndValidateWorkbook(filePath, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner((wb) => {
        for (let r = 1; r <= 10; r++) wb.Sheets.Errors[`A${r}`].v = '#DIV/0!';
      }),
      maxListItems: 4,
    });

    expect(report.errors).toHaveLength(4);
    expect(report.errorsTruncated).toBe(true);
  });

  it('detects newly created .xlsx files in workspace finalizer', async () => {
    const wsDir = path.join(tmpRoot, 'workspace');
    fs.mkdirSync(wsDir, { recursive: true });
    const before = snapshotWorkspaceXlsx(wsDir);

    const created = path.join(wsDir, 'sub', 'output.xlsx');
    fs.mkdirSync(path.dirname(created), { recursive: true });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      makeSheet({ A1: { t: 'n', v: 5 }, B1: { t: 'n', f: 'A1+5', v: 10 } }, 'A1:B1'),
      'Sheet1',
    );
    XLSX.writeFile(wb, created);

    const results = await finalizeWorkspaceXlsx(wsDir, before, {
      sofficePath: '/usr/bin/soffice',
      runLibreOffice: makeRecalcRunner(),
    });

    expect(results).toHaveLength(1);
    expect(results[0].ok).toBe(true);
    expect(results[0].filePath).toBe(created);
  });

  it('creates and restores snapshots accurately', () => {
    const filePath = writeWorkbook('snap.xlsx', {
      S1: makeSheet({ A1: { t: 'n', v: 1 } }, 'A1:A1'),
    });
    const origBytes = fs.readFileSync(filePath);
    const snap = createWorkbookSnapshot(filePath);
    fs.writeFileSync(filePath, Buffer.from('corrupted'));
    restoreWorkbookSnapshot(snap);
    expect(fs.readFileSync(filePath).equals(origBytes)).toBe(true);
  });

  it('detects LibreOffice path from env override when present', () => {
    const fakeBin = path.join(tmpRoot, 'soffice');
    fs.writeFileSync(fakeBin, '');
    expect(detectLibreOfficePath({ LIBREOFFICE_PATH: fakeBin })).toBe(fakeBin);
  });

  it('never blocks or rolls back when LibreOffice is missing, still runs structural checks, and returns install hint + audit entry', async () => {
    const validFormulaBook = writeWorkbook('no-lo-valid.xlsx', {
      Summary: makeSheet(
        {
          A1: { t: 'n', v: 10 },
          B1: { t: 'n', v: 20 },
          C1: { t: 'n', f: 'A1+B1', v: 30 },
        },
        'A1:C1',
      ),
    });
    const beforeBytes = fs.readFileSync(validFormulaBook);
    const auditLogPath = path.join(tmpRoot, 'logs', 'sheet-recalc-audit.jsonl');

    const loopRes = await runSheetRepairLoop(
      validFormulaBook,
      null,
      { sofficePath: null, auditLogPath },
      1,
    );
    expect(loopRes.delivered).toBe(true);
    expect(loopRes.rolledBack).toBe(false);
    expect(loopRes.ok).toBe(false); // honest: formulas were not recalculated
    expect(loopRes.installHint).toMatch(/LibreOffice/i);
    expect(loopRes.warnings.some((w) => /not installed/i.test(w) && /LibreOffice/i.test(w))).toBe(true);
    expect(loopRes.finalReport.errors).toHaveLength(0);
    expect(loopRes.finalReport.deadRefs).toHaveLength(0);
    expect(fs.readFileSync(validFormulaBook).equals(beforeBytes)).toBe(true);
    expect(fs.existsSync(auditLogPath)).toBe(true);
    const auditLine = JSON.parse(fs.readFileSync(auditLogPath, 'utf8').trim()) as { finalStatus: string; formulaCount: number };
    expect(auditLine.finalStatus).toBe('unverified');
    expect(auditLine.formulaCount).toBe(1);

    // Structural checks without LibreOffice still catch missing-sheet dead references.
    const brokenRefBook = writeWorkbook('no-lo-deadref.xlsx', {
      Summary: makeSheet(
        {
          A1: { t: 'n', f: 'MissingTab!B2', v: 0 },
        },
        'A1:A1',
      ),
    });
    const deadReport = await recalculateAndValidateWorkbook(brokenRefBook, { sofficePath: null });
    expect(deadReport.libreOfficeFound).toBe(false);
    expect(deadReport.deadRefs).toHaveLength(1);
    expect(deadReport.deadRefs[0].errorType).toBe('DEAD_REF');
  });

  it('runSheetRepairLoop rolls back and logs on LibreOffice timeout and corrupted files', async () => {
    const validBook = writeWorkbook('loop-timeout.xlsx', {
      Sheet1: makeSheet({ A1: { t: 'n', v: 10 }, B1: { t: 'n', f: 'A1*2', v: 20 } }, 'A1:B1'),
    });
    const timeoutLog = path.join(tmpRoot, 'logs', 'timeout-audit.jsonl');
    const timeoutRes = await runSheetRepairLoop(
      validBook,
      null,
      {
        sofficePath: '/usr/bin/soffice',
        runLibreOffice: async () => ({ exitCode: 1, timedOut: true, stderr: 'timeout' }),
        auditLogPath: timeoutLog,
      },
      1,
    );
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutRes.delivered).toBe(false);
    expect(timeoutRes.rolledBack).toBe(true);
    expect(timeoutRes.finalReport.fatalError).toMatch(/timed out/i);
    expect(fs.existsSync(timeoutLog)).toBe(true);

    const corruptPath = path.join(tmpRoot, 'loop-corrupt.xlsx');
    const corruptBytes = Buffer.from('NOT_A_ZIP_FILE');
    fs.writeFileSync(corruptPath, corruptBytes);
    const corruptLog = path.join(tmpRoot, 'logs', 'corrupt-audit.jsonl');
    const corruptRes = await runSheetRepairLoop(
      corruptPath,
      null,
      { sofficePath: null, auditLogPath: corruptLog },
      1,
    );
    expect(corruptRes.ok).toBe(false);
    expect(corruptRes.delivered).toBe(false);
    expect(corruptRes.rolledBack).toBe(true);
    expect(corruptRes.finalReport.fatalError).toMatch(/Corrupted/i);
    expect(fs.readFileSync(corruptPath).equals(corruptBytes)).toBe(true);
    expect(fs.existsSync(corruptLog)).toBe(true);
  });
});
