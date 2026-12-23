const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

(async () => {
const inputPath = path.resolve('messy_sales.csv');
const outputPath = path.resolve('region_summary.xlsx');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }

  if (inQuotes) throw new Error('Unclosed quoted field in CSV.');
  return rows.filter((r) => r.some((value) => value !== ''));
}

const rows = parseCsv(fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, ''));
const headers = rows.shift();
const expectedHeaders = ['invoice_id', 'order_date', 'region', 'rep', 'amount'];
if (JSON.stringify(headers) !== JSON.stringify(expectedHeaders)) {
  throw new Error(`Unexpected CSV headers: ${JSON.stringify(headers)}`);
}

const records = rows.map((row, index) => {
  if (row.length !== 5) {
    throw new Error(`CSV row ${index + 2} has ${row.length} fields; expected 5.`);
  }

  const rawAmount = row[4].trim();
  const cleanedAmount = rawAmount.replace(/[$,\s]/g, '');
  const amount = Number(cleanedAmount);
  if (cleanedAmount === '' || !Number.isFinite(amount)) {
    throw new Error(`Invalid amount on CSV row ${index + 2}: ${rawAmount}`);
  }

  const region = row[2].trim() || 'Unknown';
  return {
    invoice_id: row[0].trim(),
    order_date: row[1].trim(),
    region,
    rep: row[3].trim(),
    amount,
  };
});

if (records.length === 0) throw new Error('No sales records found.');

const totals = new Map();
for (const record of records) {
  if (!totals.has(record.region)) totals.set(record.region, { revenue: 0, count: 0 });
  const total = totals.get(record.region);
  total.revenue += record.amount;
  total.count += 1;
}
const regions = [...totals.keys()].sort((a, b) => a.localeCompare(b));

const workbook = new ExcelJS.Workbook();
workbook.creator = 'CactusClaw';
workbook.created = new Date();
workbook.modified = new Date();
workbook.calcProperties.fullCalcOnLoad = true;
workbook.calcProperties.forceFullCalc = true;

const dataSheet = workbook.addWorksheet('Data', {
  views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
});
dataSheet.columns = [
  { header: 'invoice_id', key: 'invoice_id', width: 16 },
  { header: 'order_date', key: 'order_date', width: 16 },
  { header: 'region', key: 'region', width: 14 },
  { header: 'rep', key: 'rep', width: 12 },
  { header: 'amount', key: 'amount', width: 16, style: { numFmt: '$#,##0.00' } },
];
for (const record of records) dataSheet.addRow(record);

dataSheet.autoFilter = { from: 'A1', to: `E${records.length + 1}` };
dataSheet.getColumn('order_date').numFmt = '@';
dataSheet.getColumn('amount').alignment = { horizontal: 'right' };
dataSheet.eachRow((row, rowNumber) => {
  row.height = rowNumber === 1 ? 24 : 20;
  if (rowNumber > 1) {
    row.getCell('invoice_id').alignment = { horizontal: 'left' };
    row.getCell('region').alignment = { horizontal: 'left' };
    row.getCell('rep').alignment = { horizontal: 'left' };
  }
});

const summarySheet = workbook.addWorksheet('Summary', {
  views: [{ state: 'frozen', ySplit: 1, showGridLines: false }],
});
summarySheet.columns = [
  { header: 'Region', key: 'region', width: 20 },
  { header: 'Total Revenue', key: 'revenue', width: 20 },
  { header: 'Order Count', key: 'count', width: 16 },
];

const lastDataRow = records.length + 1;
regions.forEach((region, index) => {
  const rowNumber = index + 2;
  const total = totals.get(region);
  const row = summarySheet.getRow(rowNumber);
  row.getCell(1).value = region;
  row.getCell(2).value = {
    formula: `SUMIF(Data!$C$2:$C$${lastDataRow},A${rowNumber},Data!$E$2:$E$${lastDataRow})`,
    result: Number(total.revenue.toFixed(2)),
  };
  row.getCell(3).value = {
    formula: `COUNTIF(Data!$C$2:$C$${lastDataRow},A${rowNumber})`,
    result: total.count,
  };
  row.getCell(2).numFmt = '$#,##0.00';
  row.getCell(3).numFmt = '0';
  row.getCell(2).alignment = { horizontal: 'right' };
  row.getCell(3).alignment = { horizontal: 'right' };
  row.height = 22;
});

summarySheet.autoFilter = { from: 'A1', to: `C${regions.length + 1}` };

const headerStyle = {
  font: { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 },
  fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } },
  alignment: { vertical: 'middle', horizontal: 'left' },
  border: { bottom: { style: 'thin', color: { argb: 'FF163A5C' } } },
};
for (const sheet of [dataSheet, summarySheet]) {
  sheet.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));
  sheet.getRow(1).height = 24;
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

for (let rowNumber = 2; rowNumber <= regions.length + 1; rowNumber++) {
  if (rowNumber % 2 === 0) {
    summarySheet.getRow(rowNumber).eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } };
    });
  }
}

summarySheet.getColumn(1).alignment = { horizontal: 'left' };
summarySheet.properties.tabColor = { argb: 'FF70AD47' };
dataSheet.properties.tabColor = { argb: 'FF5B9BD5' };

await workbook.xlsx.writeFile(outputPath);

// Reopen the saved workbook and validate its structure, cleaned values, and formulas.
const check = new ExcelJS.Workbook();
await check.xlsx.readFile(outputPath);
const savedData = check.getWorksheet('Data');
const savedSummary = check.getWorksheet('Summary');
if (!savedData || !savedSummary) throw new Error('Required worksheets were not saved.');
if (savedData.rowCount !== records.length + 1) throw new Error('Data row count mismatch.');
if (savedSummary.rowCount !== regions.length + 1) throw new Error('Summary row count mismatch.');

const checkTotals = new Map();
for (let rowNumber = 2; rowNumber <= lastDataRow; rowNumber++) {
  const regionCell = savedData.getCell(`C${rowNumber}`).value;
  const amountCell = savedData.getCell(`E${rowNumber}`).value;
  if (typeof regionCell !== 'string' || regionCell !== regionCell.trim() || regionCell === '') {
    throw new Error(`Region was not cleaned correctly at Data row ${rowNumber}.`);
  }
  if (typeof amountCell !== 'number' || !Number.isFinite(amountCell)) {
    throw new Error(`Amount is not numeric at Data row ${rowNumber}.`);
  }
  if (!checkTotals.has(regionCell)) checkTotals.set(regionCell, { revenue: 0, count: 0 });
  const total = checkTotals.get(regionCell);
  total.revenue += amountCell;
  total.count += 1;
}

for (let rowNumber = 2; rowNumber <= regions.length + 1; rowNumber++) {
  const region = savedSummary.getCell(`A${rowNumber}`).value;
  const revenue = savedSummary.getCell(`B${rowNumber}`).value;
  const count = savedSummary.getCell(`C${rowNumber}`).value;
  const expected = checkTotals.get(region);
  if (!revenue.formula?.startsWith('SUMIF(') || !count.formula?.startsWith('COUNTIF(')) {
    throw new Error(`Missing live formulas on Summary row ${rowNumber}.`);
  }
  if (Math.abs(revenue.result - expected.revenue) > 0.001 || count.result !== expected.count) {
    throw new Error(`Cached formula result mismatch for ${region}.`);
  }
}

console.log(`Created ${path.basename(outputPath)} with ${records.length} data rows and ${regions.length} regions.`);
for (const region of regions) {
  const total = totals.get(region);
  console.log(`${region}: ${total.count} orders, $${total.revenue.toFixed(2)}`);
}
console.log(`File size: ${fs.statSync(outputPath).size} bytes`);

})().catch((error) => { console.error(error); process.exitCode = 1; });
