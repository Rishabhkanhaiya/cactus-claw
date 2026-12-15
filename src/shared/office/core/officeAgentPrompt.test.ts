import { describe, expect, test } from 'vitest';
import { buildOfficeAgentPrompt, buildOfficeFileCreationGuidance } from './officeAgentPrompt';
import type { OfficeEditorSpec } from './officeEditor';

const SYNTHETIC_SPEC: OfficeEditorSpec = {
  extension: '.xlsx',
  agent: {
    guidance: {
      readTool: 'sheet_read',
      editTool: 'sheet_edit',
      keeps: 'formatting and formulas',
      fileBasedFor: 'creating charts',
    },
  },
} as unknown as OfficeEditorSpec;

describe('officeAgentPrompt', () => {
  test('returns empty string when no guided editors are provided', () => {
    expect(buildOfficeAgentPrompt([])).toBe('');
  });

  test('includes general file creation, single-pass inspection, and verification rules', () => {
    const prompt = buildOfficeAgentPrompt([SYNTHETIC_SPEC]);
    expect(prompt).toContain('## Editing Existing Office Files');
    expect(prompt).toContain('## Creating & Transforming Office Files');
    expect(prompt).toContain('Single-pass inspection');
    expect(prompt).toContain('exceljs');
    expect(prompt).toContain('LAYOUT_16x9');
    expect(prompt).toContain('Numeric fidelity & verification');
    expect(prompt).toContain('Tool failure recovery');
    expect(prompt).toContain('Never invent URLs, numbers, or facts');
  });

  test('buildOfficeFileCreationGuidance does not special-case test fixtures', () => {
    const guidance = buildOfficeFileCreationGuidance();
    expect(guidance).not.toMatch(/messy_sales|qbr_deck|onboarding_sop|53520/);
  });
});
