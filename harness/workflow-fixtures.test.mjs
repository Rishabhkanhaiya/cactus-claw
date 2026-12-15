import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { githubFixtureToDigest, notionFixtureToReport } from './workflow-fixtures.mjs';

test('offline Notion response produces a traceable Markdown report and verified PPT', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notion-fixture-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const block = (id, ...parts) => ({ id, type: 'paragraph', paragraph: { rich_text: parts.map((plain_text) => ({ plain_text })) } });
  const response = { has_more: false, results: [block('b-1', 'Revenue ', 'rose & stabilized.'), block('b-2', 'Two follow-ups remain.')] };
  const result = await notionFixtureToReport(response, dir);
  assert.equal(result.verifiedFindings, 2);
  assert.match(await fs.readFile(result.markdown, 'utf8'), /Revenue rose & stabilized\. \(block b-1\)/);
  await assert.rejects(notionFixtureToReport({ ...response, has_more: true }, dir), /complete Notion fixture/);
});

test('offline GitHub issue fixture produces a verified spreadsheet and read-only weekly digest', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'github-fixture-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const issue = (number, updated_at, state = 'open') => ({ number, updated_at, state, title: `Fixture issue ${number}` });
  const result = await githubFixtureToDigest([
    issue(21, '2026-12-07T00:00:00Z'), issue(21, '2026-12-12T12:00:00Z', 'closed'),
    issue(22, '2026-12-09T07:01:00Z'), issue(23, '2026-12-14T00:00:00Z'),
    { ...issue(24, '2026-12-09T00:00:00Z'), pull_request: {} },
  ], '2026-12-07', dir);
  assert.equal(result.verifiedIssues, 2);
  const digest = await fs.readFile(result.digest, 'utf8');
  assert.match(digest, /2 issues updated · 1 closed · 1 open/);
  assert.doesNotMatch(digest, /#23|#24/);
});
