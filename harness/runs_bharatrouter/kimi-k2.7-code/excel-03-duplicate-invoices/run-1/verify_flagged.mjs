import ExcelJS from 'exceljs';

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile('invoices_flagged.xlsx');
const ws = wb.worksheets[0];

console.log('Headers:', ws.getRow(1).values.slice(1));
console.log('Last row:', ws.rowCount);

// Print first 10 rows with formula strings
for (let r = 1; r <= Math.min(ws.rowCount, 10); r++) {
  const row = ws.getRow(r);
  console.log(
    r,
    row.getCell('A').value,
    row.getCell('B').value,
    row.getCell('C').value,
    row.getCell('D').value,
    row.getCell('E').value,
    JSON.stringify(row.getCell('F').value),
    JSON.stringify(row.getCell('G').value)
  );
}
