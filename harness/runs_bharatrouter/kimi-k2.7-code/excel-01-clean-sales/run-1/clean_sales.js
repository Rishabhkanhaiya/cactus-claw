import fs from 'fs';
import ExcelJS from 'exceljs';

const csvText = fs.readFileSync('messy_sales.csv', 'utf-8');

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        row.push(cell);
        cell = '';
      } else if (char === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (char === '\r') {
        if (next !== '\n') {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = '';
        }
      } else {
        cell += char;
      }
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

const parsed = parseCSV(csvText);
const dataRows = parsed.slice(1).filter(r => r.some(c => c.trim() !== ''));

function normalizeDate(value) {
  const v = String(value).trim();
  let y, m, d;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    [y, m, d] = v.split('-');
  } else if (/^\d{4}\.\d{2}\.\d{2}$/.test(v)) {
    [y, m, d] = v.split('.');
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) {
    [m, d, y] = v.split('/');
  } else {
    throw new Error(`Unrecognized date format: ${v}`);
  }
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
}

function parseAmount(value) {
  const v = String(value).trim().replace(/[$,]/g, '');
  const n = parseFloat(v);
  if (Number.isNaN(n)) throw new Error(`Invalid amount: ${value}`);
  return n;
}

const seen = new Set();
const cleanedRows = [];

for (const cells of dataRows) {
  const invoice_id = cells[0]?.trim() ?? '';
  if (seen.has(invoice_id)) continue;
  seen.add(invoice_id);

  const order_date = normalizeDate(cells[1] ?? '');
  const region = (cells[2]?.trim() ?? '') || 'Unknown';
  const rep = cells[3]?.trim() ?? '';
  const amount = parseAmount(cells[4] ?? '');

  cleanedRows.push({ invoice_id, order_date, region, rep, amount });
}

const workbook = new ExcelJS.Workbook();
const sheet = workbook.addWorksheet('Sales');

sheet.columns = [
  { header: 'invoice_id', key: 'invoice_id', width: 14 },
  { header: 'order_date', key: 'order_date', width: 14 },
  { header: 'region', key: 'region', width: 12 },
  { header: 'rep', key: 'rep', width: 8 },
  { header: 'amount', key: 'amount', width: 12 }
];

for (const row of cleanedRows) {
  sheet.addRow(row);
}

sheet.getColumn('order_date').eachCell((cell, rowNumber) => {
  if (rowNumber > 1) {
    cell.numFmt = 'yyyy-mm-dd';
  }
});

await workbook.xlsx.writeFile('cleaned_sales.xlsx');
console.log(`Wrote ${cleanedRows.length} cleaned rows to cleaned_sales.xlsx`);
