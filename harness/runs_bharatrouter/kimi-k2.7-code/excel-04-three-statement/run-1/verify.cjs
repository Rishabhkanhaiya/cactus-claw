const ExcelJS = require('exceljs');

(async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile('three_statement_model.xlsx');

  function showSheet(sheetName) {
    const sheet = workbook.getWorksheet(sheetName);
    console.log(`\n=== ${sheetName} ===`);
    sheet.eachRow((row, rowNumber) => {
      const vals = [];
      for (let c = 1; c <= 4; c++) {
        const cell = row.getCell(c);
        if (cell && cell.value && typeof cell.value === 'object' && cell.value.formula) {
          vals.push(cell.value.formula);
        } else {
          vals.push(cell.value);
        }
      }
      console.log(rowNumber + ': ' + vals.map(v => v === undefined ? '' : v).join('\t'));
    });
  }

  showSheet('Income Statement');
  showSheet('Balance Sheet');
  showSheet('Cash Flow');
})();
