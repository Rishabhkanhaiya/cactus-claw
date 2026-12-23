/**
 * Shared dangerous-command detection used by Cowork and IM channel auto-approve logic.
 */

import {
  analyzeCommandDanger,
  type CommandDangerAnalysis,
  type CommandDangerLevel,
  CommandDangerReason,
  isDangerousCommand,
  isDeleteCommand,
} from '../../common/commandDanger';

export {
  analyzeCommandDanger,
  type CommandDangerAnalysis,
  CommandDangerReason,
  isDangerousCommand,
  isDeleteCommand,
};

// Disallowed desktop Office GUI launch patterns (prevents agents from popping up
// WPS / Keynote / Pages / Microsoft Office windows during document validation).
const OFFICE_GUI_APP_NAMES =
  'Keynote|Pages|Numbers|WPS\\s*Office|wpsoffice|Microsoft\\s+Word|Microsoft\\s+PowerPoint|Microsoft\\s+Excel|LibreOffice|OpenOffice';
const OFFICE_DOC_EXTENSIONS = 'pptx|pptm|ppt|docx|docm|doc|xlsx|xlsm|xls';
const OSASCRIPT_OFFICE_GUI_RE = new RegExp(
  `\\bosascript\\b[\\s\\S]*\\btell\\s+(?:application|app)\\s+['"]?(${OFFICE_GUI_APP_NAMES})\\b`,
  'i',
);
const MAC_OPEN_OFFICE_GUI_RE = new RegExp(
  `(?:^|[\\n;&|(]\\s*)(?:\\/usr\\/bin\\/)?open\\b[^\\n;|&]*\\s-a\\s+['"]?(?:\\/[^\\s'"]*\\/)?(${OFFICE_GUI_APP_NAMES})(?:\\.app)?['"]?`,
  'i',
);
const MAC_OPEN_OFFICE_FILE_RE = new RegExp(
  `(?:^|[\\n;&|(]\\s*)(?:\\/usr\\/bin\\/)?open\\s+(?![^\\n;|&]*\\bhttps?:\\/\\/)[^\\n;|&]*\\.(${OFFICE_DOC_EXTENSIONS})(?=['"\\s;|&)\\n]|$)`,
  'i',
);
const DIRECT_OFFICE_MACOS_BINARY_RE =
  /(wpsoffice|Keynote|Pages|Numbers|Microsoft\s+Word|Microsoft\s+PowerPoint|Microsoft\s+Excel)\.app\/Contents\/MacOS\//i;
const WIN_START_OFFICE_GUI_RE =
  /(?:^|[\n;&|(]\s*)start\b[^\n;|&]*\b(WINWORD|POWERPNT|EXCEL|wps|et|wpp)(?:\.exe)?\b/i;
const PWSH_INVOKE_ITEM_OFFICE_FILE_RE = new RegExp(
  `(?:^|[\\n;&|(]\\s*|-(?:Command|c)\\s+['"]?\\s*)(Invoke-Item|ii)\\s+(?![^\\n;|&]*\\bhttps?:\\/\\/)[^\\n;|&]*\\.(${OFFICE_DOC_EXTENSIONS})(?=['"\\s;|&)\\n]|$)`,
  'i',
);
const INTERACTIVE_SOFFICE_CMD_RE =
  /(?:^|[\n;&|(]\s*|(?:timeout\s+\d+\s+))(?:\/[^\s]*\/)?(soffice|libreoffice)\b(?!\s+(?:--version|--help|-h)\b)/i;

export type DangerLevel = CommandDangerLevel;

export interface DisallowedOfficeGuiLaunch {
  matched: boolean;
  app?: string;
  reason?: string;
}

/**
 * Detect shell commands that attempt to launch desktop Office GUI applications
 * (WPS, Keynote, Pages, Microsoft Office, or non-headless LibreOffice) which
 * hijack focus and disrupt the user during document generation/validation.
 */
export function detectDisallowedOfficeGuiLaunch(command: string): DisallowedOfficeGuiLaunch {
  if (!command || typeof command !== 'string') {
    return { matched: false };
  }

  const osaMatch = OSASCRIPT_OFFICE_GUI_RE.exec(command);
  if (osaMatch) {
    return {
      matched: true,
      app: osaMatch[1],
      reason: `Do not launch desktop Office app "${osaMatch[1]}" via AppleScript to preview or convert documents. Use headless scripts (e.g. preview_html.js for PPT, code reopen checks or soffice --headless for Word/Excel), or deliver the file link directly if no headless renderer is available.`,
    };
  }

  const openMatch = MAC_OPEN_OFFICE_GUI_RE.exec(command);
  if (openMatch) {
    return {
      matched: true,
      app: openMatch[1],
      reason: `Do not use open -a to launch desktop Office app "${openMatch[1]}". Do not preview or inspect documents via desktop GUI; provide a Markdown link [filename](file:///absolute/path) directly when delivering files.`,
    };
  }

  const openFileMatch = MAC_OPEN_OFFICE_FILE_RE.exec(command);
  if (openFileMatch) {
    return {
      matched: true,
      app: 'open',
      reason: `Do not use open directly on Office document (.${openFileMatch[1]}), which pops up a desktop Office window. Do not preview or inspect documents via desktop GUI; provide a Markdown link [filename](file:///absolute/path) directly.`,
    };
  }

  const directBinMatch = DIRECT_OFFICE_MACOS_BINARY_RE.exec(command);
  if (directBinMatch) {
    return {
      matched: true,
      app: directBinMatch[1],
      reason: `Do not execute desktop Office binary "${directBinMatch[1]}" directly (pops up a desktop window). Use headless CLI verification or deliver the file link directly.`,
    };
  }

  const winStartMatch = WIN_START_OFFICE_GUI_RE.exec(command);
  if (winStartMatch) {
    return {
      matched: true,
      app: winStartMatch[1],
      reason: `Do not launch desktop Office app "${winStartMatch[1]}" to preview or verify documents. Use headless verification or provide the file link directly.`,
    };
  }

  const invokeItemMatch = PWSH_INVOKE_ITEM_OFFICE_FILE_RE.exec(command);
  if (invokeItemMatch) {
    return {
      matched: true,
      app: invokeItemMatch[1],
      reason: `Do not use ${invokeItemMatch[1]} to open Office document (.${invokeItemMatch[2]}), which pops up a desktop Office window. Do not preview or inspect documents via desktop GUI; provide a Markdown link [filename](file:///absolute/path) directly.`,
    };
  }

  const sofficeMatch = INTERACTIVE_SOFFICE_CMD_RE.exec(command);
  if (sofficeMatch && !/--headless\b/i.test(command)) {
    return {
      matched: true,
      app: sofficeMatch[1],
      reason: 'When invoking soffice / libreoffice, --headless is required; desktop GUI mode is not allowed.',
    };
  }

  return { matched: false };
}

/**
 * Returns the danger level and a short reason string for a command.
 * Used to display graded warnings in the permission modal.
 */
export function getCommandDangerLevel(command: string): {
  level: DangerLevel;
  reason: string;
} {
  const { level, reason } = analyzeCommandDanger(command);
  return { level, reason };
}
