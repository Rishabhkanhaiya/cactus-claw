import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import * as XLSX from 'xlsx';

export const EXCEL_ERROR_TOKENS = [
  '#REF!',
  '#DIV/0!',
  '#NAME?',
  '#VALUE!',
  '#N/A',
  '#NUM!',
  '#NULL!',
  '#SPILL!',
  '#CALC!',
] as const;

const EXCEL_ERROR_RE = /^#(?:REF!|DIV\/0!|NAME\?|VALUE!|N\/A|NUM!|NULL!|SPILL!|CALC!)$/;
const LIBREOFFICE_CIRCULAR_RE = /^Err:522$/i;
const DEFAULT_MAX_LIST_ITEMS = 25;

export const LIBREOFFICE_INSTALL_HINT =
  'Install LibreOffice (https://www.libreoffice.org/download/ or winget install TheDocumentFoundation.LibreOffice) to enable local formula recalculation and verification.';

export interface WorkbookSnapshot {
  originalPath: string;
  snapshotPath: string | null;
  tempDir: string;
  sha256: string | null;
  existed: boolean;
}

export interface CellIssue {
  sheet: string;
  cell: string;
  formula?: string;
  detail: string;
  errorType?: string;
}

export interface SheetRecalcReport {
  ok: boolean;
  filePath: string;
  formulaCount: number;
  recalcMs: number;
  recalculated: boolean;
  libreOfficeFound: boolean;
  errors: CellIssue[];
  errorsTruncated: boolean;
  deadRefs: CellIssue[];
  deadRefsTruncated: boolean;
  circularRefs: CellIssue[];
  circularRefsTruncated: boolean;
  unverifiedFormulas: CellIssue[];
  unverifiedTruncated: boolean;
  warnings: CellIssue[];
  warningsTruncated: boolean;
  couldNotVerifyReasons: string[];
  fatalError?: string;
}

export interface SheetRepairLoopResult {
  ok: boolean;
  delivered: boolean;
  filePath: string;
  roundsExecuted: number;
  initialErrorsFound: number;
  errorsFixed: number;
  rolledBack: boolean;
  installHint?: string;
  warnings: string[];
  finalReport: SheetRecalcReport;
  summary: string;
}

export interface RecalcLogEntry {
  timestamp: string;
  file: string;
  formulaCount: number;
  recalcMs: number;
  errorsPerRound: number[];
  finalStatus: 'passed' | 'rolled_back' | 'unverified' | 'error';
}

export interface LibreOfficeRunner {
  (args: {
    sofficePath: string;
    inputPath: string;
    outDir: string;
    profileDir: string;
    timeoutMs: number;
  }): Promise<{ exitCode: number; timedOut: boolean; stderr: string }>;
}

export interface SheetRecalcDeps {
  sofficePath?: string | null;
  existsFn?: (p: string) => boolean;
  runLibreOffice?: LibreOfficeRunner;
  auditLogPath?: string;
  maxListItems?: number;
}

function sha256File(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export function isFileLockedError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as NodeJS.ErrnoException).code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

export function createWorkbookSnapshot(filePath: string): WorkbookSnapshot {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-xlsx-snap-'));
  if (!fs.existsSync(filePath)) {
    return { originalPath: filePath, snapshotPath: null, tempDir, sha256: null, existed: false };
  }
  const snapshotPath = path.join(tempDir, path.basename(filePath));
  fs.copyFileSync(filePath, snapshotPath);
  return {
    originalPath: filePath,
    snapshotPath,
    tempDir,
    sha256: sha256File(filePath),
    existed: true,
  };
}

export function restoreWorkbookSnapshot(snapshot: WorkbookSnapshot): void {
  if (!snapshot.existed) {
    if (fs.existsSync(snapshot.originalPath)) fs.rmSync(snapshot.originalPath, { force: true });
    return;
  }
  if (!snapshot.snapshotPath || !fs.existsSync(snapshot.snapshotPath)) {
    throw new Error(`Snapshot file missing for rollback: ${snapshot.originalPath}`);
  }
  const tmpRestore = `${snapshot.originalPath}.rollback.${Date.now()}.tmp`;
  fs.copyFileSync(snapshot.snapshotPath, tmpRestore);
  fs.renameSync(tmpRestore, snapshot.originalPath);
}

export function cleanupWorkbookSnapshot(snapshot: WorkbookSnapshot): void {
  fs.rmSync(snapshot.tempDir, { recursive: true, force: true });
}

export function detectLibreOfficePath(
  env: NodeJS.ProcessEnv = process.env,
  existsFn: (p: string) => boolean = fs.existsSync,
): string | null {
  const override = env.LIBREOFFICE_PATH?.trim();
  if (override && existsFn(override)) return override;

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
        ]
      : process.platform === 'darwin'
        ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
        : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/snap/bin/libreoffice'];

  for (const c of candidates) {
    if (existsFn(c)) return c;
  }
  return null;
}

export function computeRecalcTimeoutMs(formulaCount: number): number {
  const bounded = Math.max(0, Math.floor(formulaCount));
  return Math.min(300_000, 10_000 + bounded * 15);
}

const defaultLibreOfficeRunner: LibreOfficeRunner = ({
  sofficePath,
  inputPath,
  outDir,
  profileDir,
  timeoutMs,
}) =>
  new Promise((resolve) => {
    const profileUrl = pathToFileURL(profileDir).href;
    const child = spawn(
      sofficePath,
      ['--headless', '--norestore', `-env:UserInstallation=${profileUrl}`, '--convert-to', 'xlsx', '--outdir', outDir, inputPath],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stderr = '';
    let timedOut = false;
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code ?? 1, timedOut, stderr });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ exitCode: 1, timedOut: false, stderr: err.message });
    });
  });

function countFormulasInWorkbook(wb: XLSX.WorkBook): number {
  let count = 0;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    for (const [k, cell] of Object.entries(ws)) {
      if (!k.startsWith('!') && cell && typeof cell === 'object' && (cell as XLSX.CellObject).f) {
        count += 1;
      }
    }
  }
  return count;
}

function truncateIssues(list: CellIssue[], maxItems: number): { items: CellIssue[]; truncated: boolean } {
  if (list.length <= maxItems) return { items: list, truncated: false };
  return { items: list.slice(0, maxItems), truncated: true };
}

function extractSheetRefs(formula: string, currentSheet: string): Array<{ sheet: string; ref: string }> {
  const refs: Array<{ sheet: string; ref: string }> = [];
  const crossSheetRe = /(?:'([^']+)'|([A-Za-z0-9_.\u0080-\uFFFF]+))!\$?([A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)/g;
  for (const m of formula.matchAll(crossSheetRe)) {
    const sheet = (m[1] || m[2] || currentSheet).trim();
    refs.push({ sheet, ref: m[3].replace(/\$/g, '') });
  }
  const sameSheetRe = /(?:^|[^!A-Z0-9_])\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?(?![A-Z0-9_(])/g;
  for (const m of formula.matchAll(sameSheetRe)) {
    const start = `${m[1]}${m[2]}`;
    const full = m[3] ? `${start}:${m[3]}${m[4]}` : start;
    refs.push({ sheet: currentSheet, ref: full });
  }
  return refs;
}

function detectCircularRefs(wb: XLSX.WorkBook): CellIssue[] {
  const graph = new Map<string, string[]>();
  const formulaMap = new Map<string, string>();
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    for (const [addr, rawCell] of Object.entries(ws)) {
      if (addr.startsWith('!')) continue;
      const cell = rawCell as XLSX.CellObject;
      if (!cell?.f) continue;
      const node = `${sheetName}!${addr}`;
      formulaMap.set(node, cell.f);
      const edges = extractSheetRefs(cell.f, sheetName)
        .filter((r) => !r.ref.includes(':'))
        .map((r) => `${r.sheet}!${r.ref}`);
      graph.set(node, edges);
    }
  }

  const state = new Map<string, 1 | 2>();
  const cycles: CellIssue[] = [];
  const dfs = (u: string) => {
    state.set(u, 1);
    for (const v of graph.get(u) ?? []) {
      if (state.get(v) === 1) {
        const [sheet, cell] = u.split('!');
        cycles.push({
          sheet,
          cell,
          formula: formulaMap.get(u),
          detail: `circular reference involving ${v} (cannot verify iterative calculation)`,
          errorType: 'CIRCULAR',
        });
      } else if (!state.has(v) && graph.has(v)) {
        dfs(v);
      }
    }
    state.set(u, 2);
  };
  for (const node of graph.keys()) {
    if (!state.has(node)) dfs(node);
  }
  return cycles;
}

export async function recalculateAndValidateWorkbook(
  filePath: string,
  deps: SheetRecalcDeps = {},
): Promise<SheetRecalcReport> {
  const maxItems = deps.maxListItems ?? DEFAULT_MAX_LIST_ITEMS;
  const startMs = Date.now();
  const baseFail = (fatalError: string): SheetRecalcReport => ({
    ok: false,
    filePath,
    formulaCount: 0,
    recalcMs: Date.now() - startMs,
    recalculated: false,
    libreOfficeFound: false,
    errors: [],
    errorsTruncated: false,
    deadRefs: [],
    deadRefsTruncated: false,
    circularRefs: [],
    circularRefsTruncated: false,
    unverifiedFormulas: [],
    unverifiedTruncated: false,
    warnings: [],
    warningsTruncated: false,
    couldNotVerifyReasons: [fatalError],
    fatalError,
  });

  if (!fs.existsSync(filePath)) return baseFail(`File not found: ${filePath}`);

  let initialWb: XLSX.WorkBook;
  try {
    fs.accessSync(filePath, fs.constants.R_OK | fs.constants.W_OK);
    const fd = fs.openSync(filePath, 'r+');
    try {
      const magic = Buffer.alloc(4);
      const bytesRead = fs.readSync(fd, magic, 0, 4, 0);
      if (bytesRead < 4 || magic[0] !== 0x50 || magic[1] !== 0x4b || magic[2] !== 0x03 || magic[3] !== 0x04) {
        return baseFail(`Corrupted or unreadable workbook: invalid .xlsx ZIP header`);
      }
    } finally {
      fs.closeSync(fd);
    }
    initialWb = XLSX.readFile(filePath, { cellFormula: true });
  } catch (err) {
    if (isFileLockedError(err)) {
      return baseFail(`File is held open by another process: ${filePath}`);
    }
    return baseFail(`Corrupted or unreadable workbook: ${err instanceof Error ? err.message : String(err)}`);
  }

  const formulaCount = countFormulasInWorkbook(initialWb);
  const sofficePath = deps.sofficePath !== undefined ? deps.sofficePath : detectLibreOfficePath(process.env, deps.existsFn);
  const runner = deps.runLibreOffice ?? defaultLibreOfficeRunner;

  let recalculated = false;
  const couldNotVerifyReasons: string[] = [];

  if (formulaCount > 0) {
    if (!sofficePath) {
      couldNotVerifyReasons.push(
        `LibreOffice is not installed — formulas were not recalculated or verified (structural checks still ran). ${LIBREOFFICE_INSTALL_HINT}`,
      );
      console.warn('[SheetRecalc] LibreOffice not found; saving with structural checks only and unverified-formula warning', {
        filePath,
        formulaCount,
        installHint: LIBREOFFICE_INSTALL_HINT,
      });
    } else {
      const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cactus-lo-'));
      const profileDir = path.join(workDir, 'profile');
      const outDir = path.join(workDir, 'out');
      const tempInput = path.join(workDir, path.basename(filePath));
      fs.mkdirSync(profileDir, { recursive: true });
      fs.mkdirSync(outDir, { recursive: true });
      try {
        fs.copyFileSync(filePath, tempInput);
        const timeoutMs = computeRecalcTimeoutMs(formulaCount);
        const res = await runner({ sofficePath, inputPath: tempInput, outDir, profileDir, timeoutMs });
        if (res.timedOut) {
          return {
            ...baseFail(`LibreOffice recalculation timed out after ${timeoutMs}ms (${formulaCount} formulas)`),
            formulaCount,
            libreOfficeFound: true,
          };
        }
        const converted = path.join(outDir, path.basename(filePath));
        if (res.exitCode !== 0 || !fs.existsSync(converted)) {
          return {
            ...baseFail(`LibreOffice failed (exit ${res.exitCode}): ${res.stderr.slice(0, 200)}`),
            formulaCount,
            libreOfficeFound: true,
          };
        }
        const tmpSwap = `${filePath}.recalc.${Date.now()}.tmp`;
        fs.copyFileSync(converted, tmpSwap);
        fs.renameSync(tmpSwap, filePath);
        recalculated = true;
      } catch (err) {
        if (isFileLockedError(err)) {
          return { ...baseFail(`File locked during recalculation write: ${filePath}`), formulaCount, libreOfficeFound: true };
        }
        return { ...baseFail(`Recalculation failed: ${err instanceof Error ? err.message : String(err)}`), formulaCount, libreOfficeFound: true };
      } finally {
        fs.rmSync(workDir, { recursive: true, force: true });
      }
    }
  } else {
    recalculated = true;
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.readFile(filePath, { cellFormula: true });
  } catch (err) {
    return baseFail(`Post-recalculation read failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  const sheetSet = new Set(wb.SheetNames);
  const errors: CellIssue[] = [];
  const deadRefs: CellIssue[] = [];
  const circularRefs = detectCircularRefs(wb);
  const unverifiedFormulas: CellIssue[] = [];
  const warnings: CellIssue[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;

    for (const [addr, rawCell] of Object.entries(ws)) {
      if (addr.startsWith('!')) continue;
      const cell = rawCell as XLSX.CellObject;
      const strVal = cell.w ?? (cell.v !== undefined && cell.v !== null ? String(cell.v) : '');

      if (cell.t === 'e' || EXCEL_ERROR_RE.test(strVal.trim())) {
        errors.push({
          sheet: sheetName,
          cell: addr,
          formula: cell.f,
          errorType: strVal.trim() || '#ERROR!',
          detail: `formula evaluated to ${strVal.trim() || '#ERROR!'}`,
        });
        continue;
      }

      if (LIBREOFFICE_CIRCULAR_RE.test(strVal.trim())) {
        circularRefs.push({
          sheet: sheetName,
          cell: addr,
          formula: cell.f,
          errorType: 'Err:522',
          detail: 'circular reference (cannot verify iterative calculation)',
        });
        continue;
      }

      if (cell.f) {
        for (const ref of extractSheetRefs(cell.f, sheetName)) {
          if (!sheetSet.has(ref.sheet)) {
            deadRefs.push({
              sheet: sheetName,
              cell: addr,
              formula: cell.f,
              errorType: 'DEAD_REF',
              detail: `references missing sheet "${ref.sheet}"`,
            });
          } else if (ref.ref.includes(':')) {
            const targetWs = wb.Sheets[ref.sheet];
            const range = XLSX.utils.decode_range(ref.ref);
            let hasAnyNonEmpty = false;
            for (let r = range.s.r; r <= range.e.r && !hasAnyNonEmpty; r += 1) {
              for (let c = range.s.c; c <= range.e.c; c += 1) {
                const cObj = targetWs?.[XLSX.utils.encode_cell({ r, c })];
                if (cObj && cObj.v !== undefined && cObj.v !== '') hasAnyNonEmpty = true;
              }
            }
            if (!hasAnyNonEmpty) {
              deadRefs.push({
                sheet: sheetName,
                cell: addr,
                formula: cell.f,
                errorType: 'EMPTY_RANGE',
                detail: `range ${ref.sheet}!${ref.ref} is completely empty`,
              });
            }
          }
        }

        if (!recalculated || cell.v === undefined || cell.v === null || cell.v === '') {
          unverifiedFormulas.push({
            sheet: sheetName,
            cell: addr,
            formula: cell.f,
            detail: !recalculated
              ? 'could not verify (LibreOffice not run)'
              : cell.v === ''
                ? 'could not verify (formula result is empty string)'
                : 'could not verify (cached value missing after recalculation)',
          });
        }
      } else if (cell.t === 'n') {
        const pos = XLSX.utils.decode_cell(addr);
        const neighborOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        let neighborFormulas = 0;
        for (const [dr, dc] of neighborOffsets) {
          if (pos.r + dr < 0 || pos.c + dc < 0) continue;
          const nCell = ws[XLSX.utils.encode_cell({ r: pos.r + dr, c: pos.c + dc })] as XLSX.CellObject | undefined;
          if (nCell?.f) neighborFormulas += 1;
        }
        if (neighborFormulas >= 2) {
          warnings.push({
            sheet: sheetName,
            cell: addr,
            detail: `hardcoded number (${cell.v}) adjacent to formula cells`,
          });
        }
      }
    }
  }

  if (circularRefs.length > 0) {
    couldNotVerifyReasons.push('circular references detected (LibreOffice does not perform Excel-style iterative calculation)');
  }
  if (unverifiedFormulas.length > 0 && couldNotVerifyReasons.length === 0) {
    couldNotVerifyReasons.push(`${unverifiedFormulas.length} formula(s) returned empty/missing cached values and could not be verified`);
  }

  const errT = truncateIssues(errors, maxItems);
  const deadT = truncateIssues(deadRefs, maxItems);
  const circT = truncateIssues(circularRefs, maxItems);
  const unvT = truncateIssues(unverifiedFormulas, maxItems);
  const warnT = truncateIssues(warnings, maxItems);

  const ok = errors.length === 0 && deadRefs.length === 0 && unverifiedFormulas.length === 0 && circularRefs.length === 0;

  return {
    ok,
    filePath,
    formulaCount,
    recalcMs: Date.now() - startMs,
    recalculated,
    libreOfficeFound: Boolean(sofficePath),
    errors: errT.items,
    errorsTruncated: errT.truncated,
    deadRefs: deadT.items,
    deadRefsTruncated: deadT.truncated,
    circularRefs: circT.items,
    circularRefsTruncated: circT.truncated,
    unverifiedFormulas: unvT.items,
    unverifiedTruncated: unvT.truncated,
    warnings: warnT.items,
    warningsTruncated: warnT.truncated,
    couldNotVerifyReasons,
  };
}

export function appendSheetRecalcAuditLog(logPath: string | undefined, entry: RecalcLogEntry): void {
  if (!logPath) return;
  try {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.appendFileSync(logPath, JSON.stringify(entry) + '\n', 'utf8');
  } catch (err) {
    console.warn('[SheetRecalc] Failed to append audit log:', err);
  }
}

export function formatSheetRecalcSummary(res: Omit<SheetRepairLoopResult, 'summary'>): string {
  const r = res.finalReport;
  const parts = [
    `Workbook ${path.basename(res.filePath)}: ${r.formulaCount} formula(s) checked across ${res.roundsExecuted} round(s).`,
    `Errors found initially: ${res.initialErrorsFound}; fixed: ${res.errorsFixed}.`,
    `Warnings (adjacent hardcoded numbers): ${r.warnings.length}${r.warningsTruncated ? ' (truncated)' : ''}.`,
  ];
  if (r.couldNotVerifyReasons.length > 0) {
    parts.push(`Could not verify: ${r.couldNotVerifyReasons.join('; ')}.`);
  }
  if (res.rolledBack) {
    parts.push('ROLLBACK EXECUTED: original workbook bytes were restored because unresolved errors remained.');
  }
  return parts.join(' ');
}

export async function runSheetRepairLoop(
  filePath: string,
  onRepair: ((report: SheetRecalcReport, round: number) => Promise<void>) | null,
  deps: SheetRecalcDeps = {},
  maxRounds = 3,
): Promise<SheetRepairLoopResult> {
  const snapshot = createWorkbookSnapshot(filePath);
  const errorsPerRound: number[] = [];
  let round = 0;
  let report: SheetRecalcReport;

  try {
    while (true) {
      round += 1;
      report = await recalculateAndValidateWorkbook(filePath, deps);
      const errCount = report.errors.length + report.deadRefs.length + (report.fatalError ? 1 : 0);
      errorsPerRound.push(errCount);

      if (errCount === 0 || !onRepair || round >= maxRounds || report.fatalError) {
        break;
      }
      await onRepair(report, round);
    }

    const initialErrorsFound = errorsPerRound[0] ?? 0;
    const finalErrors = errorsPerRound[errorsPerRound.length - 1] ?? 0;
    const shouldRollback = finalErrors > 0;
    if (shouldRollback) {
      restoreWorkbookSnapshot(snapshot);
    }

    const finalStatus: RecalcLogEntry['finalStatus'] = shouldRollback
      ? 'rolled_back'
      : report.couldNotVerifyReasons.length > 0
        ? 'unverified'
        : 'passed';

    appendSheetRecalcAuditLog(deps.auditLogPath, {
      timestamp: new Date().toISOString(),
      file: filePath,
      formulaCount: report.formulaCount,
      recalcMs: report.recalcMs,
      errorsPerRound,
      finalStatus,
    });

    const partial: Omit<SheetRepairLoopResult, 'summary'> = {
      ok: finalStatus === 'passed',
      delivered: !shouldRollback,
      filePath,
      roundsExecuted: round,
      initialErrorsFound,
      errorsFixed: Math.max(0, initialErrorsFound - finalErrors),
      rolledBack: shouldRollback,
      ...(!report.libreOfficeFound && report.formulaCount > 0 ? { installHint: LIBREOFFICE_INSTALL_HINT } : {}),
      warnings: [...report.couldNotVerifyReasons],
      finalReport: report,
    };
    return { ...partial, summary: formatSheetRecalcSummary(partial) };
  } finally {
    cleanupWorkbookSnapshot(snapshot);
  }
}

export function snapshotWorkspaceXlsx(workspaceDir: string): Map<string, number> {
  const map = new Map<string, number>();
  if (!fs.existsSync(workspaceDir)) return map;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.xlsx')) {
        map.set(full, fs.statSync(full).mtimeMs);
      }
    }
  };
  walk(workspaceDir);
  return map;
}

export async function finalizeWorkspaceXlsx(
  workspaceDir: string,
  beforeSnapshot: Map<string, number>,
  deps: SheetRecalcDeps = {},
): Promise<SheetRepairLoopResult[]> {
  const after = snapshotWorkspaceXlsx(workspaceDir);
  const results: SheetRepairLoopResult[] = [];
  for (const [filePath, mtime] of after.entries()) {
    const prev = beforeSnapshot.get(filePath);
    if (prev === undefined || mtime > prev) {
      results.push(await runSheetRepairLoop(filePath, null, deps, 1));
    }
  }
  return results;
}
