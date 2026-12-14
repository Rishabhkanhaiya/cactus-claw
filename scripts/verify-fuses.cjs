'use strict';

const path = require('path');
const { verifyCactusFuses } = require('./fuses.cjs');

async function main() {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node scripts/verify-fuses.cjs <path-to-exe-or-app>');
    process.exit(1);
  }
  const resolved = path.resolve(target);
  const result = await verifyCactusFuses(resolved);
  if (!result.ok) {
    console.error(`[verify-fuses] FAILED for ${resolved}: ${result.mismatches.join('; ')}`);
    process.exit(1);
  }
  console.log(`[verify-fuses] OK for ${resolved}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
