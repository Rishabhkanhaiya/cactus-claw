import ExcelJS from 'exceljs';

async function processInvoices() {
  const inputPath = 'invoices_with_dups.xlsx';
  const outputPath = 'invoices_flagged.xlsx';
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(inputPath);
  const worksheet = workbook.getWorksheet(1);

  const headerRow = worksheet.getRow(1);
  const colMap = {};
  
  // Correct way to iterate through cells in a row using exceljs
  headerRow.eachCell((cell, colNumber) => {
    colMap[cell.value] = colNumber;
  });

  const maxCol = headerRow.actualCellCount;
  const isDuplicateIdx = maxCol + 1;
  const totalMismatchIdx = maxCol + 2;

  // Set headers
  headerRow.getCell(isDuplicateIdx).value = 'is_duplicate';
  headerRow.getCell(totalMismatchIdx).value = 'total_mismatch';

  const rowCount = worksheet.rowCount;

  const qtyCol = colMap['qty'];
  const unitPriceCol = colMap['unit_price'];
  const lineTotalCol = colMap['line_total'];
  const invoiceIdCol = colMap['invoice_id'] || 1;

  const getColLetter = (n) => {
    let letter = '';
    while (n > 0) {
      let m = (n - 1) % 26;
      letter = String.fromCharCode(65 + m) + letter;
      n = Math.floor((n - m) / 26);
    }
    return letter;
  };

  const critLetter = getColLetter(invoiceIdCol);
  const range = `${critLetter}2:${critLetter}${rowCount}`;

  const qLetter = getColLetter(qtyCol);
  const uLetter = getColLetter(unitPriceCol);
  const lLetter = getColLetter(lineTotalCol);

  for (let i = 2; i <= rowCount; i++) {
    const row = worksheet.getRow(i);
    
    // is_duplicate: =COUNTIF(range, cell) > 1
    row.getCell(isDuplicateIdx).value = {
      formula: `COUNTIF(${range}, ${critLetter}${i}) > 1`
    };

    // total_mismatch: =qty * unit_price <> line_total
    row.getCell(totalMismatchIdx).value = {
      formula: `${qLetter}${i} * ${uLetter}${i} <> ${lLetter}${i}`
    };
  }

  await workbook.xlsx.writeFile(outputPath);
  console.log('Success');
}

processInvoices().catch(err => {
  console.error(err);
  process.exit(1);
});
