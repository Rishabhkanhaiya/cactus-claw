import fs from 'fs';
import path from 'path';

const srcDir = '50_mixed_files';
const destBaseDir = 'organized_files';

if (!fs.existsSync(destBaseDir)) {
  fs.mkdirSync(destBaseDir);
}

const files = fs.readdirSync(srcDir);

files.forEach(file => {
  const filePath = path.join(srcDir, file);
  const content = fs.readFileSync(filePath, 'utf-8');
  
  const dateMatch = content.match(/Date: (\d{4}-\d{2}-\d{2})/);
  
  if (dateMatch && dateMatch[1]) {
    const dateStr = dateMatch[1];
    const targetDir = path.join(destBaseDir, dateStr);
    
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    
    const targetPath = path.join(targetDir, file);
    fs.copyFileSync(filePath, targetPath);
    console.log(`Copied ${file} to ${targetPath}`);
  } else {
    console.log(`Could not find date in ${file}`);
  }
});
