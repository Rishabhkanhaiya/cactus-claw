const fs = require('fs');
const path = require('path');

const sourceDir = path.join(__dirname, '50_mixed_files');
const destBase = path.join(__dirname, 'organized_files');

// Ensure destination base exists
if (!fs.existsSync(destBase)) fs.mkdirSync(destBase);

const files = fs.readdirSync(sourceDir);
files.forEach(file => {
  const filePath = path.join(sourceDir, file);
  if (fs.statSync(filePath).isFile()) {
    const content = fs.readFileSync(filePath, 'utf8');
    const dateLine = content.split('\n').find(line => line.startsWith('Date:'));
    if (!dateLine) {
      console.warn(`No date found in ${file}`);
      return;
    }
    const dateMatch = dateLine.match(/Date:\s*(\d{4})-(\d{2})-(\d{2})/);
    if (!dateMatch) {
      console.warn(`Invalid date format in ${file}`);
      return;
    }
    const year = dateMatch[1];
    const month = dateMatch[2];
    const destDir = path.join(destBase, `${year}-${month}`);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    const destPath = path.join(destDir, file);
    // copy file
    fs.copyFileSync(filePath, destPath);
    console.log(`Copied ${file} to ${destPath}`);
  }
});
