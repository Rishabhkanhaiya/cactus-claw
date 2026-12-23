const ExcelJS = require('exceljs');

(async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile('three_statement_model.xlsx');

  function showVals(sheetName, rows) {
    const sheet = workbook.getWorksheet(sheetName);
    console.log(`\n=== ${sheetName} values ===`);
    rows.forEach(r => {
      const row = sheet.getRow(r);
      const label = row.getCell(1).value;
      const out = [label];
      for (let c = 2; c <= 4; c++) {
        const cell = row.getCell(c);
        const v = cell.type === ExcelJS.ValueType.Formula ? `[Formula: ${cell.value.formula}]` : cell.value;
        out.push(v);
      }
      console.log(out.join(' | '));
    });
  }

  showVals('Income Statement', [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  showVals('Balance Sheet', [5, 9, 13, 18, 19, 20, 23, 24, 25, 27]);
  showVals('Cash Flow', [5, 12, 14, 16, 17, 18, 19]);
})();
