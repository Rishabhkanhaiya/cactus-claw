import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const FORK_COMMIT = '129c2f0e83e9bdc46fb06c1f61e492a113a9c9d8';
const UPSTREAM_SKILLS = [
  'SKILLs/docx/SKILL.md',
  'SKILLs/pdf/SKILL.md',
  'SKILLs/pptx/SKILL.md',
  'SKILLs/xlsx/SKILL.md',
];

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function ngrams(tokens, n) {
  const set = new Set();
  for (let i = 0; i <= tokens.length - n; i += 1) {
    set.add(tokens.slice(i, i + n).join(' '));
  }
  return set;
}

function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function containment(smallSet, largeSet) {
  if (smallSet.size === 0) return 0;
  let inter = 0;
  for (const x of smallSet) if (largeSet.has(x)) inter += 1;
  return inter / smallSet.size;
}

const promptSource = fs.readFileSync('../src/shared/office/core/officeAgentPrompt.ts', 'utf8');
const match = promptSource.match(/export function buildOfficeFileCreationGuidance\(\): string \{([\s\S]*?)\n\}/);
const guidanceText = match ? match[1] : promptSource;
const guidanceTokens = tokenize(guidanceText);
const guidance3 = ngrams(guidanceTokens, 3);
const guidance5 = ngrams(guidanceTokens, 5);

console.log('Guidance token count:', guidanceTokens.length);
for (const skillPath of UPSTREAM_SKILLS) {
  const upstreamText = execFileSync('git', ['show', `${FORK_COMMIT}:${skillPath}`], {
    cwd: '..',
    encoding: 'utf8',
  });
  const upTokens = tokenize(upstreamText);
  const up3 = ngrams(upTokens, 3);
  const up5 = ngrams(upTokens, 5);

  const overlap5 = [...guidance5].filter((g) => up5.has(g));
  console.log(
    JSON.stringify({
      skillPath,
      upstreamTokens: upTokens.length,
      jaccard3Gram: Number(jaccard(guidance3, up3).toFixed(4)),
      containment3Gram: Number(containment(guidance3, up3).toFixed(4)),
      containment5Gram: Number(containment(guidance5, up5).toFixed(4)),
      shared5Grams: overlap5,
    }),
  );
}
