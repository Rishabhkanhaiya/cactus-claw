import ExcelJS from 'exceljs';

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile('cleaned_sales.xlsx');
const sheet = workbook.getWorksheet('Sales');
console.log('Sheet name:', sheet.name);
console.log('Row count:', sheet.rowCount);
console.log('Headers:', sheet.getRow(1).values.slice(1));
console.log('First 5 data rows:');
for (let i = 2; i <= Math.min(6, sheet.rowCount); i++) {
  const row = sheet.getRow(i);
  console.log(i - 1, row.getCell(1).value, row.getCell(2).value, row.getCell(2).numFmt, row.getCell(3).value, row.getCell(4).value, row.getCell(5).value);
}
console.log('Last 5 data rows:');
for (let i = Math.max(2, sheet.rowCount - 4); i <= sheet.rowCount; i++) {
  const row = sheet.getRow(i);
  console.log(i - 1, row.getCell(1).value, row.getCell(2).value, row.getCell(3).value, row.getCell(4).value, row.getCell(5).value);
}

const ids = new Set();
for (let i = 2; i <= sheet.rowCount; i++) {
  ids.add(sheet.getRow(i).getCell(1).value);
}
console.log('Unique invoice IDs:', ids.size);
