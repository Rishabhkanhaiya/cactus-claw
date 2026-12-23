import ExcelJS from 'exceljs';

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile('invoices_with_dups.xlsx');
const ws = wb.worksheets[0];

const lastRow = ws.rowCount;

// Add new headers in F1 and G1
ws.getCell('F1').value = 'is_duplicate';
ws.getCell('G1').value = 'total_mismatch';

// Add formulas for each data row
for (let r = 2; r <= lastRow; r++) {
  // is_duplicate: COUNTIF on invoice_id column > 1
  ws.getCell(`F${r}`).value = { formula: `=IF(COUNTIF($A$2:$A$${lastRow},A${r})>1,TRUE,FALSE)` };

  // total_mismatch: qty * unit_price != line_total
  ws.getCell(`G${r}`).value = { formula: `=IF(C${r}*D${r}<>E${r},TRUE,FALSE)` };
}

await wb.xlsx.writeFile('invoices_flagged.xlsx');
console.log('Saved invoices_flagged.xlsx with', lastRow - 1, 'data rows.');
