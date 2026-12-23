import ExcelJS from 'exceljs';
import fs from 'fs';

const inputs = JSON.parse(fs.readFileSync('three_statement_inputs.json', 'utf8'));
const workbook = new ExcelJS.Workbook();

const years = inputs.years;

// 1. INCOME STATEMENT
const isSheet = workbook.addWorksheet('Income Statement');
isSheet.getRow(1).values = ['Metric', ...years];
isSheet.getRow(1).font = { bold: true };

isSheet.getCell('A2').value = 'Revenue';
years.forEach((y, i) => isSheet.getCell(2, i + 2).value = inputs.revenue[i]);

isSheet.getCell('A3').value = 'COGS';
years.forEach((y, i) => isSheet.getCell(3, i + 2).value = inputs.revenue[i] * inputs.cogs_pct[i]);

isSheet.getCell('A4').value = 'Gross Profit';
years.forEach((y, i) => {
    const col = i + 2;
    isSheet.getCell(4, col).value = { formula: `=${isSheet.getCell(2, col).address} - ${isSheet.getCell(3, col).address}` };
});

isSheet.getCell('A5').value = 'Operating Expenses';
years.forEach((y, i) => isSheet.getCell(5, i + 2).value = inputs.opex[i]);

isSheet.getCell('A6').value = 'Depreciation';
years.forEach((y, i) => isSheet.getCell(6, i + 2).value = inputs.depreciation[i]);

isSheet.getCell('A7').value = 'EBITDA';
years.forEach((y, i) => {
    const col = i + 2;
    isSheet.getCell(7, col).value = { formula: `=${isSheet.getCell(4, col).address} - ${isSheet.getCell(5, col).address}` };
});

isSheet.getCell('A8').value = 'EBIT';
years.forEach((y, i) => {
    const col = i + 2;
    isSheet.getCell(8, col).value = { formula: `=${isSheet.getCell(7, col).address} - ${isSheet.getCell(6, col).address}` };
});

isSheet.getCell('A9').value = 'Interest Expense';
years.forEach((y, i) => isSheet.getCell(9, i + 2).value = inputs.interest_expense[i]);

isSheet.getCell('A10').value = 'EBT';
years.forEach((y, i) => {
    const col = i + 2;
    isSheet.getCell(10, col).value = { formula: `=${isSheet.getCell(8, col).address} - ${isSheet.getCell(9, col).address}` };
});

isSheet.getCell('A11').value = 'Tax';
years.forEach((y, i) => {
    const col = i + 2;
    isSheet.getCell(11, col).value = { formula: `=${isSheet.getCell(10, col).address} * ${inputs.tax_rate}` };
});

isSheet.getCell('A12').value = 'Net Income';
years.forEach((y, i) => {
    const col = i + 2;
    isSheet.getCell(12, col).value = { formula: `=${isSheet.getCell(10, col).address} - ${isSheet.getCell(11, col).address}` };
});

// 2. CASH FLOW
const cfSheet = workbook.addWorksheet('Cash Flow');
cfSheet.getRow(1).values = ['Metric', ...years];
cfSheet.getRow(1).font = { bold: true };

cfSheet.getCell('A2').value = 'Net Income';
years.forEach((y, i) => {
    const colL = String.fromCharCode(64 + i + 2);
    cfSheet.getCell(2, i + 2).value = { formula: `'Income Statement'!${colL}12` };
});

cfSheet.getCell('A3').value = 'Depreciation';
years.forEach((y, i) => {
    const colL = String.fromCharCode(64 + i + 2);
    cfSheet.getCell(3, i + 2).value = { formula: `'Income Statement'!${colL}6` };
});

cfSheet.getCell('A4').value = 'Capex';
years.forEach((y, i) => cfSheet.getCell(4, i + 2).value = inputs.capex[i]);

cfSheet.getCell('A5').value = 'Debt Repayment';
years.forEach((y, i) => cfSheet.getCell(5, i + 2).value = inputs.annual_debt_repayment);

cfSheet.getCell('A6').value = 'Net Cash Flow';
years.forEach((y, i) => {
    const col = i + 2;
    const colL = String.fromCharCode(64 + col);
    cfSheet.getCell(6, col).value = { formula: `=${colL}2 + ${colL}3 - ${colL}4 - ${colL}5` };
});

cfSheet.getCell('A7').value = 'Beginning Cash';
cfSheet.getCell(7, 2).value = inputs.starting_cash_2024;
years.slice(1).forEach((y, i) => {
    const prevColL = String.fromCharCode(64 + i + 2);
    cfSheet.getCell(7, i + 3).value = { formula: `'Cash Flow'!${prevColL}8` };
});

cfSheet.getCell('A8').value = 'Ending Cash';
years.forEach((y, i) => {
    const col = i + 2;
    const colL = String.fromCharCode(64 + col);
    cfSheet.getCell(8, col).value = { formula: `=${colL}7 + ${colL}6` };
});

cfSheet.getCell('A9').value = 'Debt Balance (End of Year)';
years.forEach((y, i) => {
    const col = i + 2;
    const colL = String.fromCharCode(64 + col);
    if (i === 0) {
        cfSheet.getCell(9, col).value = { formula: `${inputs.starting_debt_2024} - ${colL}5` };
    } else {
        const prevColL = String.fromCharCode(64 + col - 1);
        cfSheet.getCell(9, col).value = { formula: `'Cash Flow'!${prevColL}9 - ${colL}5` };
    }
});

// 3. BALANCE SHEET
const bsSheet = workbook.addWorksheet('Balance Sheet');
bsSheet.getRow(1).values = ['Metric', ...years];
bsSheet.getRow(1).font = { bold: true };

bsSheet.getCell('A2').value = 'Cash';
years.forEach((y, i) => {
    const colL = String.fromCharCode(64 + i + 2);
    bsSheet.getCell(2, i + 2).value = { formula: `'Cash Flow'!${colL}8` };
});

bsSheet.getCell('A3').value = 'Debt';
years.forEach((y, i) => {
    const colL = String.fromCharCode(64 + i + 2);
    bsSheet.getCell(3, i + 2).value = { formula: `'Cash Flow'!${colL}9` };
});

await workbook.xlsx.writeFile('three_statement_model.xlsx');
console.log('File created successfully');
