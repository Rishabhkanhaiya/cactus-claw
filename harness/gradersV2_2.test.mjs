import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';

import { TASKS } from './tasks.mjs';
import { gradeTaskV2 } from './gradersV2.mjs';
import { gradeTaskV2_1 } from './gradersV2_1.mjs';
import { extractPptxTableCellTexts, gradeTaskV2_2 } from './gradersV2_2.mjs';

async function buildPptxDir(slidesXml) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-v22-'));
  const zip = new JSZip();
  slidesXml.forEach((xml, idx) => {
    zip.file(`ppt/slides/slide${idx + 1}.xml`, xml);
  });
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync(path.join(dir, 'qbr_deck.pptx'), buf);
  return dir;
}

function makeTextSlide(body) {
  return `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${body}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
}

function makeTableSlide(prose, cellXmlList) {
  const cells = cellXmlList.map((inner) => `<a:tc><a:txBody>${inner}</a:txBody></a:tc>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${prose}</a:t></a:r></a:p></p:txBody></p:sp><p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr>${cells}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame></p:spTree></p:cSld></p:sld>`;
}

describe('grader v2.2 (pptx-03-qbr-tables 53270 in table cell, legacy graders preserved)', () => {
  it('passes when 53270 is formatted in a table cell and prose is rounded', async () => {
    const dir = await buildPptxDir([
      makeTextSlide('Executive summary: MRR started near $53.3K'),
      makeTextSlide('Growth drivers'),
      makeTextSlide('Retention highlights'),
      makeTableSlide('Monthly summary', [
        '<a:p><a:r><a:t>2026-01</a:t></a:r></a:p>',
        '<a:p><a:r><a:t>$53,270</a:t></a:r></a:p>',
      ]),
      makeTextSlide('CAC breakdown'),
      makeTextSlide('Next quarter plan'),
    ]);
    const v1Task = TASKS.find((t) => t.id === 'pptx-03-qbr-tables');
    const v1Res = await v1Task.validate(dir);
    const v2Res = await gradeTaskV2('pptx-03-qbr-tables', dir, v1Res);
    const v21Res = await gradeTaskV2_1('pptx-03-qbr-tables', dir, v1Res);
    const v22Res = await gradeTaskV2_2('pptx-03-qbr-tables', dir, v1Res);

    // v1, v2, v2.1 remain intact checking the legacy 53520 constant
    assert.equal(v1Res.ok, false);
    assert.equal(v2Res.ok, false);
    assert.equal(v21Res.ok, false);

    // v2.2 checks 53270 in table cells and clears hallucinated flag
    assert.deepEqual(v22Res, { ok: true, reason: 'none', hallucinated: false });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('joins split <a:r>/<a:t> runs inside <a:tc> without bleeding across cells', async () => {
    const dir = await buildPptxDir([
      makeTextSlide('Exec summary'),
      makeTextSlide('Highlights'),
      makeTextSlide('Cohort'),
      makeTableSlide('Table', [
        '<a:p><a:r><a:t>53</a:t></a:r></a:p>',
        '<a:p><a:r><a:t>270</a:t></a:r></a:p>',
        '<a:p><a:r><a:t>$53,</a:t></a:r><a:r><a:t>270.00</a:t></a:r></a:p>',
      ]),
      makeTextSlide('Pipeline'),
      makeTextSlide('Closing'),
    ]);
    const extracted = await extractPptxTableCellTexts(path.join(dir, 'qbr_deck.pptx'));
    assert.deepEqual(extracted.cellTexts, ['53', '270', '$53,270.00']);
    const v22Res = await gradeTaskV2_2('pptx-03-qbr-tables', dir, { ok: false, reason: 'legacy', hallucinated: true });
    assert.equal(v22Res.ok, true);
    assert.equal(v22Res.hallucinated, false);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('fails if 53270 is only in prose outside tables, or if table only has transposed 53520', async () => {
    const proseOnlyDir = await buildPptxDir([
      makeTextSlide('Month-1 MRR was $53,270'),
      makeTableSlide('Rounded table', ['<a:p><a:r><a:t>$53.3K</a:t></a:r></a:p>']),
      makeTextSlide('S3'),
      makeTextSlide('S4'),
      makeTextSlide('S5'),
      makeTextSlide('S6'),
    ]);
    const resProseOnly = await gradeTaskV2_2('pptx-03-qbr-tables', proseOnlyDir, { ok: false, reason: 'legacy', hallucinated: true });
    assert.equal(resProseOnly.ok, false);
    assert.equal(resProseOnly.hallucinated, true);
    fs.rmSync(proseOnlyDir, { recursive: true, force: true });

    const wrongConstDir = await buildPptxDir([
      makeTextSlide('S1'),
      makeTableSlide('Wrong MRR', ['<a:p><a:r><a:t>$53,520</a:t></a:r></a:p>']),
      makeTextSlide('S3'),
      makeTextSlide('S4'),
      makeTextSlide('S5'),
      makeTextSlide('S6'),
    ]);
    const resWrongConst = await gradeTaskV2_2('pptx-03-qbr-tables', wrongConstDir, { ok: true, reason: 'none', hallucinated: false });
    assert.equal(resWrongConst.ok, false);
    assert.equal(resWrongConst.hallucinated, true);
    fs.rmSync(wrongConstDir, { recursive: true, force: true });
  });
});
