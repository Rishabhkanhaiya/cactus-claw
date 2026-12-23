import fs from 'node:fs';
import path from 'node:path';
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

  test('buildOfficeFileCreationGuidance and office skills do not special-case test fixtures', () => {
    const fixturePattern =
      /messy_sales|qbr_deck|onboarding_sop|quarterly_kpis|expenses_100|kestrel|northstar|53520|53270|53,520|53,270|53\.5K|LAYOUT_169|ShapeType/i;
    const guidance = buildOfficeFileCreationGuidance();
    expect(guidance).not.toMatch(fixturePattern);

    const skillDir = path.resolve(process.cwd(), 'SKILLs');
    for (const skillName of ['pptx-deck', 'excel-workbook', 'web-search']) {
      const skillPath = path.join(skillDir, skillName, 'SKILL.md');
      if (fs.existsSync(skillPath)) {
        const content = fs.readFileSync(skillPath, 'utf8');
        expect(content, `${skillName}/SKILL.md contains harness fixture token`).not.toMatch(fixturePattern);
      }
    }
  });
});
