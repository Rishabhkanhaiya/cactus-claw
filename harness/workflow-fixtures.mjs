import fs from 'node:fs/promises';
import path from 'node:path';

import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';

// Offline fixture workflows. These functions consume supplied response objects and do not configure or call MCP.
export async function notionFixtureToReport(response, outputDir) {
  if (!Array.isArray(response.results) || response.has_more) throw new Error('Expected a complete Notion fixture response');
  const findings = response.results.flatMap((block) => {
    if (block.type !== 'paragraph') return [];
    if (block.has_children) throw new Error('Fixture has unread child blocks');
    const text = block.paragraph.rich_text.map((item) => item.plain_text).join('').trim();
    return text ? [{ id: block.id, text }] : [];
  });
  if (!findings.length || findings.some(({ id }) => typeof id !== 'string' || !id) || new Set(findings.map(({ id }) => id)).size !== findings.length) {
    throw new Error('Expected distinct, source-linked findings');
  }
  const markdown = path.join(outputDir, 'notion-report.md');
  await fs.writeFile(markdown, `# Notion fixture report\n\n${findings.map(({ id, text }) => `- ${text} (block ${id})`).join('\n')}\n`);

  const deck = new PptxGenJS();
  deck.layout = 'LAYOUT_WIDE';
  for (const finding of findings) {
    const slide = deck.addSlide();
    slide.addText('Notion fixture finding', { x: 0.5, y: 0.5, w: 12, h: 0.6, fontSize: 24 });
    slide.addText(finding.text, { x: 0.5, y: 1.6, w: 12, h: 3.5, fontSize: 18, valign: 'top' });
    slide.addText(`Source block ${finding.id}`, { x: 0.5, y: 6.7, w: 12, h: 0.4, fontSize: 11 });
  }
  const file = path.join(outputDir, 'notion-report.pptx');
  await deck.writeFile({ fileName: file });
  const output = await JSZip.loadAsync(await fs.readFile(file));
  const slides = Object.keys(output.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  if (slides.length !== findings.length) throw new Error('Slide count does not match source findings');
  const report = await fs.readFile(markdown, 'utf8');
  for (const [index, { id, text }] of findings.entries()) {
    const xml = await output.file(`ppt/slides/slide${index + 1}.xml`).async('string');
    const slideText = [...xml.matchAll(/<a:t>(.*?)<\/a:t>/gs)].map((match) => match[1].replace(/&(amp|lt|gt|quot|apos);/g, (_entity, tag) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[tag])).join(' ');
    if (!slideText.includes(text) || !slideText.includes(id) || !report.includes(`${text} (block ${id})`)) throw new Error(`Finding ${id} missing from a deliverable`);
  }
  return { file, markdown, verifiedFindings: findings.length };
}

export async function githubFixtureToDigest(issues, weekStart, outputDir) {
  const start = Date.parse(`${weekStart}T00:00:00Z`);
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== weekStart) throw new Error('Expected a valid UTC start date');
  const end = start + 7 * 86_400_000;
  const byId = new Map();
  for (const issue of issues) {
    if (issue.pull_request) continue;
    const updated = Date.parse(issue.updated_at);
    if (!Number.isFinite(updated) || !Number.isInteger(issue.number) || !['open', 'closed'].includes(issue.state)) throw new Error('Invalid issue fixture');
    if (updated < start || updated >= end) continue;
    const prior = byId.get(issue.number);
    if (!prior || updated > Date.parse(prior.updated_at)) byId.set(issue.number, issue);
  }
  const rows = [...byId.values()].sort((a, b) => a.number - b.number).map((issue) => [issue.number, issue.title, issue.state, issue.updated_at]);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Issues');
  sheet.addRow(['Issue', 'Title', 'State', 'Updated (UTC)']);
  sheet.addRows(rows);
  const file = path.join(outputDir, 'github-weekly.xlsx');
  await workbook.xlsx.writeFile(file);

  const saved = new ExcelJS.Workbook();
  await saved.xlsx.readFile(file);
  const checkedSheet = saved.getWorksheet('Issues');
  const checked = [];
  checkedSheet.eachRow((row, index) => { if (index > 1) checked.push(row.values.slice(1)); });
  if (JSON.stringify(checked) !== JSON.stringify(rows)) throw new Error('Saved workbook does not match the fixture issue set');
  const closed = checked.filter((row) => row[2] === 'closed').length;
  const digest = path.join(outputDir, 'github-weekly.md');
  await fs.writeFile(digest, `# Weekly GitHub fixture digest\n\n${weekStart} through ${new Date(end).toISOString().slice(0, 10)} UTC (exclusive end)\n\n${checked.length} issues updated · ${closed} closed · ${checked.length - closed} open\n\n${checked.map((row) => `- #${row[0]} ${row[1]} (${row[2]})`).join('\n')}\n`);
  return { file, digest, verifiedIssues: checked.length };
}
