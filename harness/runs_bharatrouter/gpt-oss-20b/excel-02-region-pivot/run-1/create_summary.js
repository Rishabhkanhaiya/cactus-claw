// create_summary.js
const fs = require('fs');
const Excel = require('exceljs');

(async () => {
  const csvData = fs.readFileSync('messy_sales.csv', 'utf8');
  const lines = csvData.split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length === 0) {
    console.error('CSV is empty');
    process.exit(1);
  }
  const header = lines[0].split(',').map(h => h.trim().toLowerCase());
  const regionIdx = header.findIndex(h => h === 'region');
  const amountIdx = header.findIndex(h => h === 'amount');
  if (regionIdx === -1 || amountIdx === -1) {
    console.error('CSV must contain Region and Amount columns');
    process.exit(1);
  }
  const cleanedRows = [];
  for (let i = 1; i < lines.length; i++) {
    const rowVals = lines[i].split(',');
    // If row has fewer columns, pad with empty strings
    while (rowVals.length < header.length) rowVals.push('');
    let region = rowVals[regionIdx] ? rowVals[regionIdx].trim() : '';
    if (!region) region = 'Unknown';
    let amtStr = rowVals[amountIdx] || '';
    // Remove any non-numeric except decimal and minus
    amtStr = amtStr.replace(/[^0-9.\-]/g, '');
    let amt = parseFloat(amtStr);
    if (isNaN(amt)) amt = 0;
    // Construct cleaned row preserving original order
    const cleaned = [];
    for (let j = 0; j < header.length; j++) {
      if (j === regionIdx) cleaned.push(region);
      else if (j === amountIdx) cleaned.push(amt.toString());
      else cleaned.push(rowVals[j] ?? '');
    }
    cleanedRows.push(cleaned);
  }

  const wb = new Excel.Workbook();
  const dataSheet = wb.addWorksheet('Data');
  const dataColumns = header.map(h => ({ header: h, key: h, width: 15 }));
  dataSheet.columns = dataColumns;

  cleanedRows.forEach(row => {
    const obj = {};
    header.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    dataSheet.addRow(obj);
  });

  const sumSheet = wb.addWorksheet('Summary');
  sumSheet.columns = [
    { header: 'Region', key: 'region', width: 20 },
    { header: 'Total Revenue', key: 'total', width: 15 },
    { header: 'Order Count', key: 'count', width: 12 },
  ];

  const uniqueRegions = Array.from(new Set(cleanedRows.map(r => r[regionIdx])));

  uniqueRegions.forEach((region, idx) => {
    const rowNum = idx + 2; // 1 is header
    const regionCell = `A${rowNum}`;
    const totalFormula = `=SUMIF(Data!B:B, ${regionCell}, Data!C:C)`;
    const countFormula = `=COUNTIF(Data!B:B, ${regionCell})`;
    sumSheet.addRow({
      region: region,
      total: { formula: totalFormula },
      count: { formula: countFormula },
    });
  });

  await wb.xlsx.writeFile('region_summary.xlsx');
  console.log('region_summary.xlsx created.');
})();
