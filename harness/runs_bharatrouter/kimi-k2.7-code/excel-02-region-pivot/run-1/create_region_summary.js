const fs = require('fs');
const ExcelJS = require('exceljs');

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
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

function cleanAmount(raw) {
  if (raw == null) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  const cleaned = s.replace(/[$,]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

async function main() {
  const text = fs.readFileSync('messy_sales.csv', 'utf8');
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
  const headers = parseCSVLine(lines[0]);
  const rawRows = lines.slice(1).map(parseCSVLine);

  const workbook = new ExcelJS.Workbook();

  // Data sheet
  const dataSheet = workbook.addWorksheet('Data');
  dataSheet.addRow(headers);
  const regions = new Set();

  for (const row of rawRows) {
    const invoice_id = row[0] || '';
    const order_date = row[1] || '';
    const rawRegion = row[2] || '';
    const region = rawRegion.trim() || 'Unknown';
    const rep = row[3] || '';
    const amount = cleanAmount(row[4]);

    dataSheet.addRow([invoice_id, order_date, region, rep, amount]);
    regions.add(region);
  }

  // Numeric amount formatting
  for (let r = 2; r <= dataSheet.rowCount; r++) {
    dataSheet.getCell(r, 5).numFmt = '$#,##0.00';
  }

  // Summary sheet
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.addRow(['Region', 'Total Revenue', 'Order Count']);
  const sortedRegions = Array.from(regions).sort();

  for (const region of sortedRegions) {
    const rowNum = summarySheet.rowCount + 1;
    const regionCell = summarySheet.getCell(`A${rowNum}`);
    regionCell.value = region;

    summarySheet.getCell(`B${rowNum}`).value = {
      formula: `SUMIF(Data!$C:$C,A${rowNum},Data!$E:$E)`
    };
    summarySheet.getCell(`C${rowNum}`).value = {
      formula: `COUNTIF(Data!$C:$C,A${rowNum})`
    };

    summarySheet.getCell(`B${rowNum}`).numFmt = '$#,##0.00';
  }

  summarySheet.getColumn(1).width = 15;
  summarySheet.getColumn(2).width = 18;
  summarySheet.getColumn(3).width = 14;

  await workbook.xlsx.writeFile('region_summary.xlsx');
  console.log('Created region_summary.xlsx');
  console.log('Regions:', sortedRegions);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
