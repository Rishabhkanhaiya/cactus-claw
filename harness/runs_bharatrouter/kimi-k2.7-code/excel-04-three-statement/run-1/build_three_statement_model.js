const ExcelJS = require('exceljs');
const fs = require('fs');

const inputs = JSON.parse(fs.readFileSync('three_statement_inputs.json', 'utf8'));
const { company, currency, years, revenue, cogs_pct, opex, depreciation, interest_expense, tax_rate, capex, starting_cash_2024, starting_debt_2024, annual_debt_repayment } = inputs;

const workbook = new ExcelJS.Workbook();

// Helper to format numbers as currency
const currencyFormat = `"$"#,##0`;
const pctFormat = '0.0%';

function addHeader(sheet, title) {
  sheet.addRow([title]);
  sheet.addRow(['All amounts in ' + currency]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(['', ...years]);
  headerRow.font = { bold: true };
  sheet.getColumn(1).width = 30;
  for (let i = 2; i <= 4; i++) {
    sheet.getColumn(i).width = 18;
  }
}

// ==================== INCOME STATEMENT ====================
const isSheet = workbook.addWorksheet('Income Statement');
addHeader(isSheet, company + ' - Income Statement');

const isData = [
  { label: 'Revenue', values: revenue, type: 'input' },
  { label: 'Cost of Goods Sold', formula: (col) => ({ formula: `=-B${2}*${cogs_pct[col - 2]}` }), type: 'calc' }, // references Revenue row
  { label: 'Gross Profit', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
  { label: 'Operating Expenses', values: opex.map(v => -v), type: 'input' },
  { label: 'EBITDA', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
  { label: 'Depreciation & Amortization', values: depreciation.map(v => -v), type: 'input' },
  { label: 'EBIT', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
  { label: 'Interest Expense', values: interest_expense.map(v => -v), type: 'input' },
  { label: 'Earnings Before Tax (EBT)', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
  { label: 'Taxes', formula: (col, row) => ({ formula: `=B${row - 1}*${-tax_rate}` }), type: 'calc' },
  { label: 'Net Income', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
];

let isRowIndex = 5;
isData.forEach((item, idx) => {
  const row = isSheet.addRow(['', '', '', '']);
  row.getCell(1).value = item.label;
  for (let col = 2; col <= 4; col++) {
    const cell = row.getCell(col);
    if (item.type === 'input') {
      cell.value = item.values[col - 2];
    } else {
      cell.value = item.formula(col, isRowIndex);
    }
    cell.numFmt = currencyFormat;
  }
  if (item.type === 'total') {
    row.font = { bold: true };
  }
  isRowIndex++;
});

// ==================== BALANCE SHEET ====================
const bsSheet = workbook.addWorksheet('Balance Sheet');
addHeader(bsSheet, company + ' - Balance Sheet');

const bsData = [
  { label: 'Cash & Cash Equivalents', formula: (col, row) => ({ formula: col === 2 ? starting_cash_2024 : `='Cash Flow'!B${cfEndingCashRow + (col - 3)}` }), type: 'calc' },
  { label: 'Accounts Receivable', values: revenue.map(r => Math.round(r * 0.12)), type: 'input' },
  { label: 'Inventory', values: revenue.map(r => Math.round(r * 0.18)), type: 'input' },
  { label: 'Prepaid Expenses', values: [45000, 52000, 60000], type: 'input' },
  { label: 'Total Current Assets', formula: (col, row) => ({ formula: `=SUM(B${row - 4}:B${row - 1})` }), type: 'total' },
  { label: 'Property, Plant & Equipment (Gross)', values: [1800000, 2100000, 2420000], type: 'input' },
  { label: 'Accumulated Depreciation', formula: (col, row) => ({ formula: col === 2 ? -depreciation[0] : `=B${row - 1}+'Income Statement'!B${isDARow + (col - 3)}` }), type: 'calc' },
  { label: 'Net PP&E', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
  { label: 'Total Assets', formula: (col, row) => ({ formula: `=B${row - 4}+B${row - 1}` }), type: 'total' },
  { label: '', type: 'blank' },
  { label: 'Accounts Payable', values: revenue.map(r => Math.round(r * 0.10)), type: 'input' },
  { label: 'Accrued Expenses', values: revenue.map(r => Math.round(r * 0.05)), type: 'input' },
  { label: 'Short-Term Debt', values: [annual_debt_repayment, annual_debt_repayment, annual_debt_repayment], type: 'input' },
  { label: 'Total Current Liabilities', formula: (col, row) => ({ formula: `=SUM(B${row - 3}:B${row - 1})` }), type: 'total' },
  { label: 'Long-Term Debt', formula: (col, row) => ({ formula: col === 2 ? starting_debt_2024 - annual_debt_repayment : `=B${row - 1}-'Cash Flow'!B${cfDebtRepaymentRow + (col - 3)}` }), type: 'calc' },
  { label: 'Total Liabilities', formula: (col, row) => ({ formula: `=B${row - 5}+B${row - 1}` }), type: 'total' },
  { label: '', type: 'blank' },
  { label: 'Common Stock', values: [500000, 500000, 500000], type: 'input' },
  { label: 'Retained Earnings', formula: (col, row) => ({ formula: col === 2 ? 0 : `=B${row - 1}+'Income Statement'!B${isNetIncomeRow + (col - 3)}` }), type: 'calc' },
  { label: 'Total Equity', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
  { label: 'Total Liabilities & Equity', formula: (col, row) => ({ formula: `=B${row - 5}+B${row - 1}` }), type: 'total' },
  { label: '', type: 'blank' },
  { label: 'Check: Assets = L+E', formula: (col, row) => ({ formula: `=B${row - (col === 2 ? 9 : 10)}-B${row - 3}` }), type: 'check' },
];

// We need to know row numbers. Calculate them.
const isRevenueRow = 5;
const isCOGSRow = 6;
const isGrossProfitRow = 7;
const isOpExRow = 8;
const isEBITDARow = 9;
const isDARow = 10;
const isEBITRow = 11;
const isInterestRow = 12;
const isEBTRow = 13;
const isTaxRow = 14;
const isNetIncomeRow = 15;

let bsRowIndex = 5;
let cfEndingCashRow = 0;
let cfDebtRepaymentRow = 0;

// First pass: build balance sheet with placeholder formulas for cash flow references
bsData.forEach((item) => {
  if (item.type === 'blank') {
    bsSheet.addRow([]);
    bsRowIndex++;
    return;
  }
  const row = bsSheet.addRow(['', '', '', '']);
  row.getCell(1).value = item.label;
  for (let col = 2; col <= 4; col++) {
    const cell = row.getCell(col);
    if (item.type === 'input') {
      cell.value = item.values[col - 2];
    } else {
      // placeholder, will be patched later
      cell.value = { formula: '0' };
    }
    cell.numFmt = item.label.includes('Check') ? '0.00' : currencyFormat;
  }
  if (item.type === 'total') {
    row.font = { bold: true };
  }
  if (item.label === 'Cash & Cash Equivalents') {
    // placeholder
  }
  bsRowIndex++;
});

// ==================== CASH FLOW ====================
const cfSheet = workbook.addWorksheet('Cash Flow');
addHeader(cfSheet, company + ' - Cash Flow Statement');

const cfData = [
  { label: 'Net Income', formula: (col, row) => ({ formula: `='Income Statement'!B${isNetIncomeRow + (col - 2)}` }), type: 'calc' },
  { label: 'Add: Depreciation & Amortization', formula: (col, row) => ({ formula: `=-'Income Statement'!B${isDARow + (col - 2)}` }), type: 'calc' },
  { label: 'Changes in Accounts Receivable', formula: (col, row) => ({ formula: col === 2 ? 0 : `='Balance Sheet'!B${bsRowMap['Accounts Receivable'] + (col - 3)}-'Balance Sheet'!B${bsRowMap['Accounts Receivable'] + (col - 2)}` }), type: 'calc' },
  { label: 'Changes in Inventory', formula: (col, row) => ({ formula: col === 2 ? 0 : `='Balance Sheet'!B${bsRowMap['Inventory'] + (col - 3)}-'Balance Sheet'!B${bsRowMap['Inventory'] + (col - 2)}` }), type: 'calc' },
  { label: 'Changes in Prepaid Expenses', formula: (col, row) => ({ formula: col === 2 ? 0 : `='Balance Sheet'!B${bsRowMap['Prepaid Expenses'] + (col - 3)}-'Balance Sheet'!B${bsRowMap['Prepaid Expenses'] + (col - 2)}` }), type: 'calc' },
  { label: 'Changes in Accounts Payable', formula: (col, row) => ({ formula: col === 2 ? 0 : `='Balance Sheet'!B${bsRowMap['Accounts Payable'] + (col - 3)}-'Balance Sheet'!B${bsRowMap['Accounts Payable'] + (col - 2)}` }), type: 'calc' },
  { label: 'Changes in Accrued Expenses', formula: (col, row) => ({ formula: col === 2 ? 0 : `='Balance Sheet'!B${bsRowMap['Accrued Expenses'] + (col - 3)}-'Balance Sheet'!B${bsRowMap['Accrued Expenses'] + (col - 2)}` }), type: 'calc' },
  { label: 'Cash Flow from Operations', formula: (col, row) => ({ formula: `=SUM(B${row - 7}:B${row - 1})` }), type: 'total' },
  { label: 'Capital Expenditures (CapEx)', values: capex.map(v => -v), type: 'input' },
  { label: 'Cash Flow from Investing', formula: (col, row) => ({ formula: `=B${row - 1}` }), type: 'total' },
  { label: 'Debt Repayment', values: [0, -annual_debt_repayment, -annual_debt_repayment], type: 'input' },
  { label: 'Cash Flow from Financing', formula: (col, row) => ({ formula: `=B${row - 1}` }), type: 'total' },
  { label: 'Net Change in Cash', formula: (col, row) => ({ formula: `=B${row - 5}+B${row - 3}+B${row - 1}` }), type: 'total' },
  { label: 'Beginning Cash', formula: (col, row) => ({ formula: col === 2 ? starting_cash_2024 : `=B${row - 1}` }), type: 'calc' },
  { label: 'Ending Cash', formula: (col, row) => ({ formula: `=B${row - 2}+B${row - 1}` }), type: 'total' },
];

// Build bsRowMap first
const bsRowMap = {};
let tempBsRow = 5;
bsData.forEach((item) => {
  if (item.type !== 'blank') {
    bsRowMap[item.label] = tempBsRow;
  }
  tempBsRow++;
});

let cfRowIndex = 5;
cfData.forEach((item) => {
  const row = cfSheet.addRow(['', '', '', '']);
  row.getCell(1).value = item.label;
  for (let col = 2; col <= 4; col++) {
    const cell = row.getCell(col);
    if (item.type === 'input') {
      cell.value = item.values[col - 2];
    } else {
      cell.value = item.formula(col, cfRowIndex);
    }
    cell.numFmt = currencyFormat;
  }
  if (item.type === 'total') {
    row.font = { bold: true };
  }
  if (item.label === 'Ending Cash') cfEndingCashRow = cfRowIndex;
  if (item.label === 'Debt Repayment') cfDebtRepaymentRow = cfRowIndex;
  cfRowIndex++;
});

// ==================== PATCH BALANCE SHEET FORMULAS ====================
let patchBsRow = 5;
bsData.forEach((item) => {
  if (item.type === 'blank') {
    patchBsRow++;
    return;
  }
  const row = bsSheet.getRow(patchBsRow);
  for (let col = 2; col <= 4; col++) {
    const cell = row.getCell(col);
    if (item.type !== 'input') {
      cell.value = item.formula(col, patchBsRow);
    }
  }
  patchBsRow++;
});

// Set number formats for percentage inputs
// None needed, all percentages are used as decimals in formulas

// Save workbook
workbook.xlsx.writeFile('three_statement_model.xlsx')
  .then(() => {
    console.log('Created three_statement_model.xlsx');
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
