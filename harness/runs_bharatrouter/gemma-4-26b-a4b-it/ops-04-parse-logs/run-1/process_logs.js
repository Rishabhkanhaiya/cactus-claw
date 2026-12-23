import fs from 'fs';
import path from 'path';

const logsDir = 'app_logs/';
const outputFile = 'incident_summary.json';
const errorCounts = {
  ERR_DB_1: 0,
  ERR_DB_2: 0,
  ERR_DB_3: 0,
  ERR_DB_4: 0
};

// Regex to find the specific error codes in lines containing ERROR
const errorRegex = /ERROR.*(ERR_DB_[1-4])/;

try {
  const files = fs.readdirSync(logsDir).filter(file => file.endsWith('.log'));
  
  for (const file of files) {
    const filePath = path.join(logsDir, file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split(/\r?\n/);

    for (const line of lines) {
      if (line.includes('ERROR')) {
        const match = line.match(errorRegex);
        if (match) {
          const errorCode = match[1];
          errorCounts[errorCode]++;
        }
      }
    }
  }

  fs.writeFileSync(outputFile, JSON.stringify(errorCounts, null, 2));
  console.log(`Summary written to ${outputFile}`);
  console.log('Counts:', errorCounts);

} catch (err) {
  console.error('Error processing logs:', err);
  process.exit(1);
}
