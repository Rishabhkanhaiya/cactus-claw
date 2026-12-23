import {
  DocumentTextIcon,
  GlobeAltIcon,
  PresentationChartBarIcon,
  TableCellsIcon,
} from '@heroicons/react/24/outline';

import { AgentBrowserMcpServerName } from '../../../shared/browserWebAccess/constants';
import { SHEET_EDITOR, SLIDES_EDITOR, WORD_EDITOR } from '../../../shared/office/editors';

export const BUILT_IN_CONNECTORS = [
  { id: SHEET_EDITOR.agent.serverName, nameKey: 'mcpBuiltInWorkbooks', descriptionKey: 'mcpBuiltInWorkbooksDescription', fileType: 'XLSX', icon: TableCellsIcon },
  { id: WORD_EDITOR.agent.serverName, nameKey: 'mcpBuiltInDocuments', descriptionKey: 'mcpBuiltInDocumentsDescription', fileType: 'DOCX', icon: DocumentTextIcon },
  { id: SLIDES_EDITOR.agent.serverName, nameKey: 'mcpBuiltInPresentations', descriptionKey: 'mcpBuiltInPresentationsDescription', fileType: 'PPTX', icon: PresentationChartBarIcon },
  { id: AgentBrowserMcpServerName, nameKey: 'mcpBuiltInBrowser', descriptionKey: 'mcpBuiltInBrowserDescription', icon: GlobeAltIcon },
] as const;
