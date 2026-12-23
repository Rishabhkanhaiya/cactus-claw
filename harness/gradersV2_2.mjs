import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { extractNormalizedPptxSlides } from './gradersV2.mjs';
import { gradeTaskV2_1, hasNumericValue } from './gradersV2_1.mjs';

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function resolvePptx(dir, preferredName) {
  const preferred = path.join(dir, preferredName);
  if (fs.existsSync(preferred)) return preferred;
  const alt = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.pptx'));
  return alt ? path.join(dir, alt) : null;
}

/**
 * Extract normalized plain text from every DrawingML table cell (<a:tbl>/<a:tc>)
 * across all PPTX slides, joining split <a:t> runs inside each <a:p> paragraph.
 */
export async function extractPptxTableCellTexts(filePath) {
  const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  const slideFiles = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] || 0);
      return na - nb;
    });

  const cells = [];
  for (const sf of slideFiles) {
    const slideNum = Number(sf.match(/slide(\d+)\.xml/)?.[1] || 0);
    const xml = await zip.files[sf].async('string');
    const tables = xml.match(/<a:tbl\b[\s\S]*?<\/a:tbl>/g) || [];
    for (const tbl of tables) {
      const tableCells = tbl.match(/<a:tc\b[\s\S]*?<\/a:tc>/g) || [];
      for (const tc of tableCells) {
        const paragraphs = tc.match(/<a:p\b[\s\S]*?<\/a:p>/g) || [tc];
        const paraTexts = paragraphs
          .map((p) =>
            [...p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)]
              .map((m) => decodeXmlEntities(m[1]))
              .join('')
              .replace(/\s+/g, ' ')
              .trim()
          )
          .filter(Boolean);
        const text = paraTexts.join(' ').replace(/\s+/g, ' ').trim();
        if (text) cells.push({ slide: slideNum, text });
      }
    }
  }

  return {
    slideCount: slideFiles.length,
    cells,
    cellTexts: cells.map((c) => c.text),
  };
}

/**
 * Grader v2.2: fixes pptx-03-qbr-tables constant from 53520 to 53270 (accepted in
 * a table cell while allowing rounded prose values) and delegates all other tasks to v2.1.
 */
export async function gradeTaskV2_2(taskId, dir, v1Result) {
  if (!fs.existsSync(dir)) return v1Result;

  if (taskId === 'pptx-03-qbr-tables') {
    const out = resolvePptx(dir, 'qbr_deck.pptx');
    if (!out) return { ok: false, reason: 'missing qbr_deck.pptx', hallucinated: false };
    const { slideCount } = await extractNormalizedPptxSlides(out);
    if (slideCount !== 6) {
      return { ok: false, reason: `expected 6 slides, got ${slideCount}`, hallucinated: false };
    }
    const { cellTexts } = await extractPptxTableCellTexts(out);
    if (!cellTexts.some((cellText) => hasNumericValue(cellText, 53270))) {
      return {
        ok: false,
        reason: 'missing exact month-1 MRR value (53270) in a table cell',
        hallucinated: true,
      };
    }
    return { ok: true, reason: 'none', hallucinated: false };
  }

  return gradeTaskV2_1(taskId, dir, v1Result);
}
