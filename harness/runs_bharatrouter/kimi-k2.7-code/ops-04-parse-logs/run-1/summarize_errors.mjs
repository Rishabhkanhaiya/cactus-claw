import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const logsDir = 'app_logs';
const files = readdirSync(logsDir).filter(f => f.endsWith('.log')).sort();

const counts = {
  ERR_DB_1: 0,
  ERR_DB_2: 0,
  ERR_DB_3: 0,
  ERR_DB_4: 0
};

for (const file of files) {
  const content = readFileSync(join(logsDir, file), 'utf-8');
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    if (line.includes('ERROR')) {
      for (const code of Object.keys(counts)) {
        if (line.includes(code)) {
          counts[code]++;
        }
      }
    }
  }
}

const summary = {
  total_files_scanned: files.length,
  error_codes: counts,
  total_errors: Object.values(counts).reduce((a, b) => a + b, 0)
};

writeFileSync('incident_summary.json', JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
