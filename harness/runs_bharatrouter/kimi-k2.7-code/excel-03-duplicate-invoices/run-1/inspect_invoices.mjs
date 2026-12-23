import ExcelJS from 'exceljs';

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile('invoices_with_dups.xlsx');
const ws = wb.worksheets[0];

console.log('Columns:', ws.getRow(1).values);
console.log('Row count:', ws.rowCount);
for (let r = 2; r <= Math.min(ws.rowCount, 10); r++) {
  console.log(r, ws.getRow(r).values);
}
