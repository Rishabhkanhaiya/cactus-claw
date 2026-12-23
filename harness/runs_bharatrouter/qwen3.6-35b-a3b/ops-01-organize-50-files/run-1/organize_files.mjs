import fs from 'fs';
import path from 'path';

const srcDir = '50_mixed_files';
const dstBase = 'organized_files';

const files = fs.readdirSync(srcDir).filter(f => !f.startsWith('.')).sort();

const mappings = [];

for (const file of files) {
  const filePath = path.join(srcDir, file);
  const content = fs.readFileSync(filePath, 'utf-8');
  const match = content.match(/^Date:\s*(\d{4}-\d{2}-\d{2})/m);
  if (!match) {
    console.error(`ERROR: No date found in ${file}`);
    process.exit(1);
  }
  const dateStr = match[1]; // e.g. "2026-01-03"
  const destDir = path.join(dstBase, dateStr);
  const destFile = path.join(destDir, file);

  // Create directory if it doesn't exist
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  // Copy the file
  fs.copyFileSync(filePath, destFile);
  mappings.push({ src: file, date: dateStr, dest: destFile });
  console.log(`OK: ${file} (${dateStr}) -> ${destFile}`);
}

console.log(`\nTotal: ${mappings.length} files organized.`);

// Verify all 50 files exist in destination
const allDestFiles = mappings.map(m => m.dest);
const missing = allDestFiles.filter(f => !fs.existsSync(f));
if (missing.length > 0) {
  console.error('ERROR: Some destination files are missing:');
  missing.forEach(f => console.error('  ' + f));
  process.exit(1);
}
console.log('All files verified successfully.');
