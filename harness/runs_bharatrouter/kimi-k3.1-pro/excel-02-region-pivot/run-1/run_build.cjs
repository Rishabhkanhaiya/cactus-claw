const fs = require('fs');
const file = 'build_region_summary.cjs';
let source = fs.readFileSync(file, 'utf8');
source = source.replace(
  "const inputPath = path.resolve('messy_sales.csv');",
  "(async () => {\nconst inputPath = path.resolve('messy_sales.csv');"
);
source += "\n})().catch((error) => { console.error(error); process.exitCode = 1; });\n";
fs.writeFileSync(file, source);
require('./build_region_summary.cjs');
