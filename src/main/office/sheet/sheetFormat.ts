import path from 'node:path';

import { OfficeFileError } from '../../../shared/office/core/officeFile';
import { SHEET_EDITOR } from '../../../shared/office/editors';
import { SHEET_PACKAGE_LIMITS, type SheetPackageInfo } from '../../../shared/office/sheet/sheetFile';
import { OfficePackageException } from '../core/officeZip';
import type { MainOfficeFormat } from '../officeEditing';
import { inspectSheetPackage } from './sheetPackage';
import { runSheetRepairLoop, type SheetRecalcDeps } from './sheetRecalcValidator';

let defaultSheetAuditLogPath: string | undefined;

export function setDefaultSheetAuditLogPath(logPath: string | undefined): void {
  defaultSheetAuditLogPath = logPath?.trim() || undefined;
}

export function getDefaultSheetAuditLogPath(): string | undefined {
  return defaultSheetAuditLogPath;
}

export async function validateSheetCandidate(
  filePath: string,
  deps?: SheetRecalcDeps,
): Promise<{ warnings?: string[] } | void> {
  const resolvedDeps: SheetRecalcDeps = {
    ...deps,
    auditLogPath: deps?.auditLogPath ?? defaultSheetAuditLogPath,
  };
  const result = await runSheetRepairLoop(filePath, null, resolvedDeps, 1);
  console.info(`${SHEET_FORMAT.fileLogTag} ${result.summary}`);
  if (result.ok) return;
  const { errors, deadRefs, circularRefs, fatalError, couldNotVerifyReasons } = result.finalReport;
  const invalid = Boolean(fatalError || errors.length || deadRefs.length || circularRefs.length);
  if (invalid) {
    throw new OfficePackageException(OfficeFileError.ValidationFailed, result.summary);
  }
  const warnings = couldNotVerifyReasons.length > 0 ? couldNotVerifyReasons : [result.summary];
  console.warn(`${SHEET_FORMAT.fileLogTag} Delivering workbook with unverified-formula warning: ${warnings.join(' | ')}`);
  return { warnings };
}

export const SHEET_FORMAT: MainOfficeFormat<SheetPackageInfo> = {
  spec: SHEET_EDITOR,
  limits: SHEET_PACKAGE_LIMITS,
  inspect: inspectSheetPackage,
  fileLogTag: '[SheetFiles]',
  agentLogTag: '[SheetAgent]',
  registerExtraHandlers: ({ userDataPath }) => {
    setDefaultSheetAuditLogPath(path.join(userDataPath, 'logs', 'sheet-recalc-audit.jsonl'));
  },
  validateCandidate: (filePath: string) => validateSheetCandidate(filePath),
};
