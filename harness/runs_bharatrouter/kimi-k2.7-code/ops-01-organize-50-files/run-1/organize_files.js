const fs = require('fs');
const path = require('path');

const sourceDir = '50_mixed_files';
const destRoot = 'organized_files';

if (!fs.existsSync(destRoot)) {
  fs.mkdirSync(destRoot, { recursive: true });
}

const files = fs.readdirSync(sourceDir);
let count = 0;

for (const file of files) {
  const srcPath = path.join(sourceDir, file);
  const stat = fs.statSync(srcPath);
  if (!stat.isFile()) continue;

  const content = fs.readFileSync(srcPath, 'utf8');
  const match = content.match(/Date:\s*(\d{4})-(\d{2})-\d{2}/);
  if (!match) {
    console.error(`No date found in ${file}`);
    continue;
  }

  const [_, year, month] = match;
  const monthDir = path.join(destRoot, `${year}-${month}`);
  if (!fs.existsSync(monthDir)) {
    fs.mkdirSync(monthDir, { recursive: true });
  }

  const destPath = path.join(monthDir, file);
  fs.copyFileSync(srcPath, destPath);
  count++;
}

console.log(`Organized ${count} files into ${destRoot}/`);
