import fs from 'fs';

function parseCsv(path) {
  const lines = fs.readFileSync(path, 'utf-8').split(/\r?\n/).filter(l => l.trim() !== '');
  const headers = lines[0].split(',');
  const skuIdx = headers.indexOf('sku');
  const priceIdx = headers.indexOf('price');
  const map = new Map();
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    map.set(parts[skuIdx], Number(parts[priceIdx]));
  }
  return map;
}

const v1 = parseCsv('inventory_v1.csv');
const v2 = parseCsv('inventory_v2.csv');

const added = [];
const removed = [];
const price_changed = [];

for (const [sku, price2] of v2) {
  if (!v1.has(sku)) {
    added.push(sku);
  } else if (v1.get(sku) !== price2) {
    price_changed.push(sku);
  }
}

for (const sku of v1.keys()) {
  if (!v2.has(sku)) {
    removed.push(sku);
  }
}

const output = { added, removed, price_changed };
fs.writeFileSync('inventory_diff.json', JSON.stringify(output, null, 2));
console.log(output);
