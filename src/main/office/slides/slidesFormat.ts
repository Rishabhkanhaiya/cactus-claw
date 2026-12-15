import { OfficeFileError } from '../../../shared/office/core/officeFile';
import { SLIDES_EDITOR } from '../../../shared/office/editors';
import { SLIDES_PACKAGE_LIMITS, type SlidesPackageInfo } from '../../../shared/office/slides/slidesFile';
import { verifyArtifactFromDisk } from '../core/officeArtifactVerifier';
import { OfficePackageException } from '../core/officeZip';
import type { MainOfficeFormat } from '../officeEditing';
import { inspectSlidesPackage } from './slidesPackage';

export const SLIDES_FORMAT: MainOfficeFormat<SlidesPackageInfo> = {
  spec: SLIDES_EDITOR,
  limits: SLIDES_PACKAGE_LIMITS,
  inspect: inspectSlidesPackage,
  fileLogTag: '[SlidesFiles]',
  agentLogTag: '[SlidesAgent]',
  validateCandidate: async (filePath: string) => {
    const report = verifyArtifactFromDisk({ expectedPath: filePath, expectedType: 'pptx' });
    console.info(`${SLIDES_FORMAT.fileLogTag} ${report.summary}`);
    if (!report.ok) throw new OfficePackageException(OfficeFileError.ValidationFailed, report.summary);
  },
};
