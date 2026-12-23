import fs from 'fs';
import path from 'path';

const template = JSON.parse(fs.readFileSync('form_template.json', 'utf8'));
const csvText = fs.readFileSync('applicants_batch.csv', 'utf8');

const lines = csvText.trim().split(/\r?\n/);
const headers = lines[0].split(',');
const records = lines.slice(1).map(line => {
  const values = line.split(',');
  const rec = {};
  headers.forEach((h, i) => rec[h] = values[i] ?? '');
  return rec;
});

const outDir = 'filled_forms';
fs.mkdirSync(outDir, { recursive: true });

for (const rec of records) {
  const filled = {};
  for (const key of Object.keys(template)) {
    filled[key] = rec[key] ?? '';
  }
  const fileName = `${rec.applicant_id}.json`;
  fs.writeFileSync(path.join(outDir, fileName), JSON.stringify(filled, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${fileName}`);
}
