import { OfficeFileError } from '../../../shared/office/core/officeFile';
import { SHEET_EDITOR } from '../../../shared/office/editors';
import { SHEET_PACKAGE_LIMITS, type SheetPackageInfo } from '../../../shared/office/sheet/sheetFile';
import { OfficePackageException } from '../core/officeZip';
import type { MainOfficeFormat } from '../officeEditing';
import { inspectSheetPackage } from './sheetPackage';
import { runSheetRepairLoop } from './sheetRecalcValidator';

export const SHEET_FORMAT: MainOfficeFormat<SheetPackageInfo> = {
  spec: SHEET_EDITOR,
  limits: SHEET_PACKAGE_LIMITS,
  inspect: inspectSheetPackage,
  fileLogTag: '[SheetFiles]',
  agentLogTag: '[SheetAgent]',
  validateCandidate: async (filePath: string) => {
    const result = await runSheetRepairLoop(filePath, null, undefined, 1);
    console.info(`${SHEET_FORMAT.fileLogTag} ${result.summary}`);
    if (result.ok) return;
    const { errors, deadRefs, circularRefs, fatalError } = result.finalReport;
    const invalid = Boolean(fatalError || errors.length || deadRefs.length || circularRefs.length);
    throw new OfficePackageException(invalid ? OfficeFileError.ValidationFailed : OfficeFileError.UnverifiedFormulas, result.summary);
  },
};
