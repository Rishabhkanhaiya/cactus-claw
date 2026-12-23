const fs = require('fs');
const path = require('path');

const sourceDir = '50_mixed_files';
const destRoot = 'organized_files';

const sourceFiles = fs.readdirSync(sourceDir).filter(f => fs.statSync(path.join(sourceDir, f)).isFile()).sort();

let destCount = 0;
const destFiles = [];
for (const dir of fs.readdirSync(destRoot)) {
  const dirPath = path.join(destRoot, dir);
  if (!fs.statSync(dirPath).isDirectory()) continue;
  for (const f of fs.readdirSync(dirPath)) {
    destCount++;
    destFiles.push(f);
  }
}

destFiles.sort();

console.log(`Source files: ${sourceFiles.length}`);
console.log(`Dest files: ${destCount}`);
console.log(`All originals preserved: ${JSON.stringify(sourceFiles) === JSON.stringify(destFiles)}`);
