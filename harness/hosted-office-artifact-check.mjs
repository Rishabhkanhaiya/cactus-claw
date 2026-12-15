import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

import ExcelJS from 'exceljs';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';

const xml = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, trimValues: false });
const presentationXml = new XMLParser({ ignoreAttributes: false, parseTagValue: false });
const rows = [
  ['0007', 'North', 2, 1250, 'Service, A'],
  ['0012', 'South', 3, 650, 'Said "rush"'],
  ['0042', 'North', 1, 2350, 'Line one\nLine two'],
  ['0100', 'Québec', 4, 1000, ''],
  ['0150', 'South', 0, 875, 'Zero units accepted'],
];
const summary = [['North', 3, 4850], ['South', 3, 1950], ['Québec', 4, 4000], ['Total', 10, 10800]];
const sourceHeader = ['order_id', 'region', 'units', 'unit_cents', 'notes'];
const reportHeader = ['Region', 'Units', 'Revenue cents'];
const list = (value) => value === undefined ? [] : Array.isArray(value) ? value : [value];
const element = (node, name) => Object.entries(node ?? {}).find(([key]) => key === name || key.endsWith(`:${name}`))?.[1];
const normalize = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const formulaText = (cell) => String(cell.formula ?? '').replace(/[$'\s]/g, '').toUpperCase();

function textOf(node) {
  if (!node || typeof node !== 'object') return '';
  return Object.entries(node).flatMap(([key, value]) => {
    if (key === 't') return list(value).map((part) => typeof part === 'object' ? part['#text'] ?? '' : String(part));
    return list(value).map(textOf);
  }).join('');
}

async function readXml(zip, part) {
  const entry = zip.file(part);
  assert.ok(entry, `Missing package part ${part}`);
  return xml.parse(await entry.async('string'));
}

async function verifyCsv(bytes) {
  const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const workbook = new ExcelJS.Workbook();
  const sheet = await workbook.csv.read(Readable.from([decoded]), { map: (value) => value });
  assert.equal(sheet.rowCount, rows.length + 1, 'CSV logical data row count');
  assert.equal(sheet.columnCount, sourceHeader.length, 'CSV column count');
  assert.deepEqual(sheet.getRow(1).values.slice(1), sourceHeader);
  for (const [i, row] of rows.entries()) {
    const actual = sourceHeader.map((_, c) => String(sheet.getCell(i + 2, c + 1).value ?? '').replace(/\r\n/g, '\n'));
    assert.deepEqual(actual, row.map(String), `CSV record ${row[0]}`);
  }
}

async function verifyWorkbook(bytes) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const data = workbook.getWorksheet('Data');
  const report = workbook.getWorksheet('Summary');
  assert.ok(data && report, 'Data and Summary worksheets');
  assert.equal(data.rowCount, rows.length + 1, 'Data logical rows');
  assert.deepEqual(data.getRow(1).values.slice(1), [...sourceHeader, 'line_cents']);
  assert.deepEqual(report.getRow(1).values.slice(1), reportHeader);
  for (const [i, row] of rows.entries()) {
    const n = i + 2;
    const actual = row.map((_, c) => data.getCell(n, c + 1).value ?? '');
    actual[4] = String(actual[4]).replace(/\r\n/g, '\n');
    assert.deepEqual(actual, row, `Workbook record ${row[0]}`);
    assert.equal(formulaText(data.getCell(`F${n}`)), `C${n}*D${n}`, 'Line calculation');
    assert.equal(data.getCell(`F${n}`).result, row[2] * row[3], 'Persisted calculated line total');
  }
  for (const [i, [region, units, cents]] of summary.entries()) {
    const n = i + 2;
    assert.equal(report.getCell(`A${n}`).value, region);
    for (const [column, expected, source] of [['B', units, 'C'], ['C', cents, 'F']]) {
      const cell = report.getCell(`${column}${n}`);
      const formula = formulaText(cell);
      if (n === 5) assert.equal(formula, `SUM(${column}2:${column}4)`);
      else {
        const values = `DATA!${source}2:${source}6`;
        assert.ok([`SUMIF(DATA!B2:B6,A${n},${values})`, `SUMIFS(${values},DATA!B2:B6,A${n})`].includes(formula), `Cross-sheet rollup ${column}${n}`);
      }
      assert.equal(cell.result, expected, `Persisted ${region} ${column} rollup`);
    }
  }
  assert.equal(formulaText(report.getCell('C6')), 'C5-SUM(DATA!F2:F6)');
  assert.equal(report.getCell('C6').result, 0, 'Reconciliation residual');
  for (const sheet of workbook.worksheets) {
    sheet.eachRow((row) => row.eachCell((cell) => {
      assert.equal(cell.type === ExcelJS.ValueType.Error || cell.result?.error !== undefined, false, `Cell error at ${sheet.name}!${cell.address}`);
    }));
  }
  const zip = await JSZip.loadAsync(bytes);
  const ranges = [];
  for (const part of Object.keys(zip.files).filter((name) => /^xl\/charts\/chart\d+\.xml$/.test(name))) {
    const chartXml = await zip.file(part).async('string');
    ranges.push(...[...chartXml.matchAll(/<(?:\w+:)?f>([^<]+)<\/(?:\w+:)?f>/g)].map((match) => match[1].replace(/[$']/g, '').toUpperCase()));
  }
  assert.ok(ranges.includes('SUMMARY!A2:A4') && ranges.includes('SUMMARY!C2:C4'), 'Chart links to summary regions and revenue');
}

async function verifyWord(bytes) {
  const body = (await readXml(await JSZip.loadAsync(bytes), 'word/document.xml')).document?.body;
  assert.ok(body, 'Word document body');
  const paragraphs = list(body.p);
  for (const heading of ['Reconciliation Results', 'Operational Notes']) {
    assert.ok(paragraphs.some((paragraph) => normalize(textOf(paragraph)) === heading && paragraph.pPr?.pStyle?.['@_val'] === 'Heading1'), `Styled heading ${heading}`);
  }
  const tableRows = list(list(body.tbl)[0]?.tr).map((row) => list(row.tc).map((cell) => normalize(textOf(cell))));
  assert.deepEqual(tableRows, [reportHeader, ...summary.map((row) => row.map(String))], 'Exact reconciliation table');
  const notes = paragraphs.findIndex((paragraph) => normalize(textOf(paragraph)) === 'Operational Notes');
  assert.ok(notes >= 0 && (paragraphs[notes].pPr?.pageBreakBefore !== undefined ||
    list(paragraphs[notes - 1]?.r).some((run) => list(run.br).some((lineBreak) => lineBreak['@_type'] === 'page'))), 'Explicit page break before Operational Notes');
}

async function verifySlides(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const files = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  assert.equal(files.length, 3, 'Exactly three slides');
  const presentationPart = zip.file('ppt/presentation.xml');
  assert.ok(presentationPart, 'Presentation metadata');
  const ppt = presentationXml.parse(await presentationPart.async('string'));
  const orderedIds = list(element(element(element(ppt, 'presentation'), 'sldIdLst'), 'sldId'));
  assert.equal(orderedIds.length, 3, 'Presentation registers three slides');
  const rels = await readXml(zip, 'ppt/_rels/presentation.xml.rels');
  const lookup = new Map(list(rels.Relationships?.Relationship).map((rel) => [rel['@_Id'], rel['@_Target']]));
  const text = await Promise.all(orderedIds.map(async (id) => {
    const relationshipId = Object.entries(id).find(([key]) => /^@_[^:]+:id$/.test(key))?.[1];
    const target = lookup.get(relationshipId);
    assert.match(target ?? '', /^\/?(?:ppt\/)?slides\/slide\d+\.xml$/);
    return normalize(textOf(await readXml(zip, `ppt/${target.replace(/^\/?(?:ppt\/)?/, '')}`)));
  }));
  assert.match(text[0], /Weekly Fulfillment Review/);
  for (const [region, , cents] of summary) {
    assert.ok(text[1].includes(region) && text[1].includes(String(cents)), `Slide 2 includes ${region} and ${cents} cents`);
  }
  assert.match(text[2], /Verify returns before release/);
}

async function verifyPdf(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: Uint8Array.from(bytes), isEvalSupported: false, stopAtErrors: true });
  try {
    const document = await task.promise;
    assert.equal(document.numPages, 2, 'Exactly two PDF pages');
    const pageText = async (number) => {
      const page = await document.getPage(number);
      const { items } = await page.getTextContent();
      return normalize(items.map((item) => item.str ?? '').join(' '));
    };
    const first = await pageText(1);
    const second = await pageText(2);
    assert.match(first, /Weekly Fulfillment Review/);
    for (const [region, units, cents] of summary) {
      assert.ok(first.includes(`${region} ${units} ${cents}`), `PDF extractable table row ${region}`);
    }
    assert.match(second, /Verify returns before release/);
  } finally {
    await task.destroy();
  }
}

const validators = { '.csv': verifyCsv, '.xlsx': verifyWorkbook, '.docx': verifyWord, '.pptx': verifySlides, '.pdf': verifyPdf };
const [inputDirectory] = process.argv.slice(2);
if (!inputDirectory) throw new Error('Usage: node hosted-office-artifact-check.mjs <hosted-output-directory>');
const directory = path.resolve(inputDirectory);
const results = [];
for (const [extension, validate] of Object.entries(validators)) {
  const file = `qa-fulfillment-final${extension}`;
  try {
    const bytes = await fs.readFile(path.join(directory, file));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    await validate(bytes);
    results.push({ file, sha256, result: 'artifact assertions passed', visualReviewRequired: extension !== '.csv' });
  } catch (error) {
    results.push({ file, result: error.code === 'ENOENT' ? 'missing artifact' : 'artifact assertions failed', error: error.message });
  }
}
console.log(JSON.stringify({ releaseGate: 'separate UI, provider, recovery, visual and billing evidence required', results }, null, 2));
if (results.some(({ result }) => result !== 'artifact assertions passed')) process.exitCode = 1;
