import fs from 'fs';
import ExcelJS from 'exceljs';

// Read and parse CSV
const csv = fs.readFileSync('messy_sales.csv', 'utf-8');
const lines = csv.trim().split('\n');

// Parse CSV properly handling quoted fields
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

const rows = [];
for (let i = 1; i < lines.length; i++) {
  const fields = parseCSVLine(lines[i]);
  if (fields.length < 5) continue;
  
  let region = fields[2].trim();
  if (region === '') {
    region = 'Unknown';
  }
  
  let amountStr = fields[4];
  amountStr = amountStr.replace(/[$,]/g, '');
  const amount = parseFloat(amountStr);
  
  rows.push({
    invoice_id: fields[0].trim(),
    order_date: fields[1].trim(),
    region: region,
    rep: fields[3].trim(),
    amount: amount
  });
}

// Create workbook
const workbook = new ExcelJS.Workbook();
workbook.creator = 'CactusClaw';
workbook.created = new Date();

// --- Data Sheet ---
const dataSheet = workbook.addWorksheet('Data');
dataSheet.columns = [
  { key: 'invoice_id', header: 'invoice_id', width: 12 },
  { key: 'order_date', header: 'order_date', width: 14 },
  { key: 'region', header: 'region', width: 14 },
  { key: 'rep', header: 'rep', width: 10 },
  { key: 'amount', header: 'amount', width: 14 }
];

dataSheet.addRows(rows.map(r => ({
  invoice_id: r.invoice_id,
  order_date: r.order_date,
  region: r.region,
  rep: r.rep,
  amount: { number: r.amount }
})));

dataSheet.getColumn('amount').numFmt = '#,##0.00';

// --- Summary Sheet ---
const summarySheet = workbook.addWorksheet('Summary');
summarySheet.columns = [
  { key: 'region', header: 'Region', width: 14 },
  { key: 'total_revenue', header: 'Total Revenue', width: 18 },
  { key: 'order_count', header: 'Order Count', width: 14 }
];

summarySheet.getColumn('total_revenue').numFmt = '$#,##0.00';

const regions = [...new Set(rows.map(r => r.region))].sort();

regions.forEach((region, idx) => {
  summarySheet.getRow(idx + 2).getCell(1).value = region;
});

// SUMIF formulas for Total Revenue
regions.forEach((region, idx) => {
  const summaryRow = idx + 2;
  summarySheet.getRow(summaryRow).getCell(2).value = {
    formula: `SUMIF(Data!C:C,"${region}",Data!E:E)`
  };
});

// COUNTIF formulas for Order Count
regions.forEach((region, idx) => {
  const summaryRow = idx + 2;
  summarySheet.getRow(summaryRow).getCell(3).value = {
    formula: `COUNTIF(Data!C:C,"${region}")`
  };
});

// Totals row
const totalRow = regions.length + 2;
summarySheet.getRow(totalRow).getCell(1).value = 'Total';
summarySheet.getRow(totalRow).getCell(2).value = {
  formula: `SUM(B2:B${totalRow - 1})`
};
summarySheet.getRow(totalRow).getCell(3).value = {
  formula: `SUM(C2:C${totalRow - 1})`
};
summarySheet.getRow(totalRow).font = { bold: true };

summarySheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: totalRow, column: 3 } };

// Save
await workbook.xlsx.writeFile('region_summary.xlsx');
console.log(`Created region_summary.xlsx with ${rows.length} data rows and ${regions.length} regions.`);
console.log('Regions:', regions);
