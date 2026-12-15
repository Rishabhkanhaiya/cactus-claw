import type { OfficeEditorSpec } from './officeEditor';

const joinWithOr = (items: readonly string[]): string =>
  items.length <= 1
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;

export function buildOfficeFileCreationGuidance(): string {
  return [
    '## Creating & Transforming Office Files',
    '',
    '- Single-pass inspection: when reading or transforming an existing `.xlsx`, `.pptx`, `.docx`, or `.csv` file, extract all needed sheets, slides, notes, and styles in one script before building the output.',
    '- Spreadsheets & formulas: use a formula-preserving workbook API (e.g. `exceljs` `cell.value = { formula: "..." }`) rather than `aoa_to_sheet()` (which stores `"=..."` as plain text or drops formula objects). Never append unrequested `Total` or summary rows to cleaned/filtered data sheets.',
    '- Mandatory `.xlsx` recalculation & validation: every saved `.xlsx` workbook is automatically snapshotted, recalculated via headless LibreOffice, and validated for formula errors (`#REF!`, `#DIV/0!`, `#NAME?`, `#VALUE!`, `#N/A`, `#NUM!`, `#NULL!`), circular references, dead/empty ranges, missing/empty cached values, and adjacent hardcoded-number warnings. Resolve any errors within 3 repair rounds (otherwise the original file is restored), and report in your final message the formulas checked, errors found/fixed, warnings, unverified items, and whether rollback occurred.',
    '- Presentations: follow explicit slide-count requirements strictly (do not prepend an unrequested title/cover slide when an exact slide count is requested). With `pptxgenjs`, use valid layouts (`"LAYOUT_16x9"`) and string shape names (`"rect"`, `"line"`).',
    '- Numeric fidelity & verification: preserve exact source figures without rounding or omission, state/apply standard statistical definitions consistently, and inspect the saved output file (row/slide counts, formula cells, and key numbers) before finishing.',
    '- Code-computed & deterministic metrics: calculate every count, sum, average, ranking, or statistic by running code on the actual data (never estimate). Set sort order, tie-breakers, and seeds explicitly so repeated runs match. When a term is ambiguous (`outlier`, `active customer`, `churn`, `duplicate`, `quarter`, `revenue`), choose one standard definition, state the definition + parameters alongside the answer, and ask once before starting if the user is available and alternative definitions materially change the result.',
    '- Verify-before-finishing checklist: turn the request into an explicit checklist (exact output path/filename, file type, counts for slides/rows/columns/sheets/lines, required sections, and source-traced values). Reopen the saved file from disk to verify every item (fixing and re-checking if anything fails), and report in your final message what was verified—or state plainly what could not be verified.',
    '- Tool failure recovery: if a search, fetch, or file tool returns an error or empty result, either retry with a narrower query/approach or state plainly what information could not be retrieved. Never invent URLs, numbers, or facts.',
  ].join('\n');
}

/**
 * The managed AGENTS.md section for the Office editors. Every format follows the same rules
 * (prefer the live editor, answer from the edit reply, no shell checks), so they are written once
 * and each editor adds one line with its tools; a section per format repeated them three times.
 */
export function buildOfficeAgentPrompt(editors: readonly OfficeEditorSpec[]): string {
  const guided = editors.flatMap(editor =>
    editor.agent.guidance ? [{ extension: editor.extension, guidance: editor.agent.guidance }] : []);
  if (guided.length === 0) return '';

  const extensions = joinWithOr(guided.map(({ extension }) => `\`${extension}\``));
  const editTools = joinWithOr(guided.map(({ guidance }) => `\`${guidance.editTool}\``));
  const replyShows = joinWithOr(guided.map(({ guidance }) => guidance.replyShows));
  const fileBasedFor = guided
    .flatMap(({ extension, guidance }) =>
      guidance.fileBasedFor ? [`\`${extension}\`: ${guidance.fileBasedFor}`] : [])
    .join('; ');

  return [
    '## Editing Existing Office Files',
    '',
    `- When the user wants to change an existing ${extensions} and that format's editor tools are available, use them instead of rewriting the file with scripts: edits appear live in LobsterAI's editor, keep the content you did not change, and can be undone.`,
    ...guided.map(({ extension, guidance }) =>
      `- \`${extension}\`: \`${guidance.readTool}\` / \`${guidance.editTool}\` (${guidance.keeps}).${guidance.scope ? ` ${guidance.scope}` : ''}`),
    `- Use file-based tools only for what the editor tools cannot do${fileBasedFor ? ` (${fileBasedFor})` : ''}, when the file is reported as read-only or an edit is refused, or to create a new file.`,
    `- After a successful ${editTools}, answer from its reply (the changed ${replyShows} as they now read, and the save status) and your earlier read, also when the user asks you to verify or check the change: the reply comes from the same open file a read would return, so another read verifies nothing and costs a full extra model request.`,
    '- The editor tools open the file and report whether it saved; do not check the file with shell commands before or after editing.',
    '',
    buildOfficeFileCreationGuidance(),
  ].join('\n');
}
