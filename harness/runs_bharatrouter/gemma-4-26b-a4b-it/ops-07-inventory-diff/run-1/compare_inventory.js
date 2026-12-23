import fs from 'fs';

function parseCSV(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim().replace('\r', ''));
  
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim().replace('\r', ''));
    const obj = {};
    headers.forEach((header, index) => {
      let val = values[index];
      if (header === 'price') {
        val = parseFloat(val);
      }
      obj[header] = val;
    });
    return obj;
  });
}

const v1 = parseCSV('inventory_v1.csv');
const v2 = parseCSV('inventory_v2.csv');

const v1Map = new Map(v1.map(item => [item.sku, item]));
const v2Map = new Map(v2.map(item => [item.sku, item]));

const added = [];
const removed = [];
const price_changed = [];

// Check for added and price changes
for (const [sku, item2] of v2Map) {
  if (!v1Map.has(sku)) {
    added.push(item2);
  } else {
    const item1 = v1Map.get(sku);
    if (item1.price !== item2.price) {
      price_changed.push({
        sku: sku,
        old_price: item1.price,
        new_price: item2.price
      });
    }
  }
}

// Check for removed
for (const [sku, item1] of v1Map) {
  if (!v2Map.has(sku)) {
    removed.push(item1);
  }
}

const diff = {
  added,
  removed,
  price_changed
};

fs.writeFileSync('inventory_diff.json', JSON.stringify(diff, null, 2));
console.log('Comparison complete. Results written to inventory_diff.json');
