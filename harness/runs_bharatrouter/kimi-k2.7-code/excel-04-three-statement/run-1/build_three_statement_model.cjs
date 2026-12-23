const ExcelJS = require('exceljs');
const fs = require('fs');

const inputs = JSON.parse(fs.readFileSync('three_statement_inputs.json', 'utf8'));
const { company, currency, years, revenue, cogs_pct, opex, depreciation, interest_expense, tax_rate, capex, starting_cash_2024, starting_debt_2024, annual_debt_repayment } = inputs;

const workbook = new ExcelJS.Workbook();

const currencyFormat = '"$"#,##0';

function addHeader(sheet, title) {
  sheet.addRow([title]);
  sheet.addRow(['All amounts in ' + currency]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(['', ...years]);
  headerRow.font = { bold: true };
  sheet.getColumn(1).width = 34;
  for (let i = 2; i <= 4; i++) {
    sheet.getColumn(i).width = 18;
  }
}

// ==================== INCOME STATEMENT ====================
const isSheet = workbook.addWorksheet('Income Statement');
addHeader(isSheet, company + ' - Income Statement');

const isData = [
  { label: 'Revenue', values: revenue, type: 'input' },
  { label: 'Cost of Goods Sold', type: 'calc' },
  { label: 'Gross Profit', type: 'total' },
  { label: 'Operating Expenses', values: opex.map(v => -v), type: 'input' },
  { label: 'EBITDA', type: 'total' },
  { label: 'Depreciation & Amortization', values: depreciation.map(v => -v), type: 'input' },
  { label: 'EBIT', type: 'total' },
  { label: 'Interest Expense', values: interest_expense.map(v => -v), type: 'input' },
  { label: 'Earnings Before Tax (EBT)', type: 'total' },
  { label: 'Taxes', type: 'calc' },
  { label: 'Net Income', type: 'total' },
];

let isRowIndex = 5;
isData.forEach((item) => {
  const row = isSheet.addRow(['', '', '', '']);
  row.getCell(1).value = item.label;
  for (let col = 2; col <= 4; col++) {
    const cell = row.getCell(col);
    if (item.type === 'input') {
      cell.value = item.values[col - 2];
    } else if (item.label === 'Cost of Goods Sold') {
      cell.value = { formula: `=-${isSheet.name}!B${isRowIndex - 1}*${cogs_pct[col - 2]}` };
    } else if (item.label === 'Gross Profit') {
      cell.value = { formula: `=${isSheet.name}!B${isRowIndex - 2}+${isSheet.name}!B${isRowIndex - 1}` };
    } else if (item.label === 'EBITDA') {
      cell.value = { formula: `=${isSheet.name}!B${isRowIndex - 2}+${isSheet.name}!B${isRowIndex - 1}` };
    } else if (item.label === 'EBIT') {
      cell.value = { formula: `=${isSheet.name}!B${isRowIndex - 2}+${isSheet.name}!B${isRowIndex - 1}` };
    } else if (item.label === 'Earnings Before Tax (EBT)') {
      cell.value = { formula: `=${isSheet.name}!B${isRowIndex - 2}+${isSheet.name}!B${isRowIndex - 1}` };
    } else if (item.label === 'Taxes') {
      cell.value = { formula: `=${isSheet.name}!B${isRowIndex - 1}*${-tax_rate}` };
    } else if (item.label === 'Net Income') {
      cell.value = { formula: `=${isSheet.name}!B${isRowIndex - 2}+${isSheet.name}!B${isRowIndex - 1}` };
    }
    cell.numFmt = currencyFormat;
  }
  if (item.type === 'total') {
    row.font = { bold: true };
  }
  isRowIndex++;
});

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

// ==================== CASH FLOW (build first to get row refs for BS) ====================
const cfSheet = workbook.addWorksheet('Cash Flow');
addHeader(cfSheet, company + ' - Cash Flow Statement');

// Balance sheet row map must be known. Define structure first.
const bsStructure = [
  { label: 'Cash & Cash Equivalents', type: 'calc' },
  { label: 'Accounts Receivable', values: revenue.map(r => Math.round(r * 0.12)), type: 'input' },
  { label: 'Inventory', values: revenue.map(r => Math.round(r * 0.18)), type: 'input' },
  { label: 'Prepaid Expenses', values: [45000, 52000, 60000], type: 'input' },
  { label: 'Total Current Assets', type: 'total' },
  { label: 'Property, Plant & Equipment (Gross)', values: [1800000, 2100000, 2420000], type: 'input' },
  { label: 'Accumulated Depreciation', type: 'calc' },
  { label: 'Net PP&E', type: 'total' },
  { label: 'Total Assets', type: 'total' },
  { label: '', type: 'blank' },
  { label: 'Accounts Payable', values: revenue.map(r => Math.round(r * 0.10)), type: 'input' },
  { label: 'Accrued Expenses', values: revenue.map(r => Math.round(r * 0.05)), type: 'input' },
  { label: 'Short-Term Debt', values: [annual_debt_repayment, annual_debt_repayment, annual_debt_repayment], type: 'input' },
  { label: 'Total Current Liabilities', type: 'total' },
  { label: 'Long-Term Debt', type: 'calc' },
  { label: 'Total Liabilities', type: 'total' },
  { label: '', type: 'blank' },
  { label: 'Common Stock', values: [500000, 500000, 500000], type: 'input' },
  { label: 'Retained Earnings', type: 'calc' },
  { label: 'Total Equity', type: 'total' },
  { label: 'Total Liabilities & Equity', type: 'total' },
  { label: '', type: 'blank' },
  { label: 'Check: Assets = L+E', type: 'check' },
];

const bsRowMap = {};
let tempBsRow = 5;
bsStructure.forEach((item) => {
  if (item.type !== 'blank') {
    bsRowMap[item.label] = tempBsRow;
  }
  tempBsRow++;
});

const cfData = [
  { label: 'Net Income', type: 'cf-is', isRow: isNetIncomeRow },
  { label: 'Add: Depreciation & Amortization', type: 'cf-is-neg', isRow: isDARow },
  { label: 'Changes in Accounts Receivable', type: 'cf-bs-delta', bsRow: bsRowMap['Accounts Receivable'] },
  { label: 'Changes in Inventory', type: 'cf-bs-delta', bsRow: bsRowMap['Inventory'] },
  { label: 'Changes in Prepaid Expenses', type: 'cf-bs-delta', bsRow: bsRowMap['Prepaid Expenses'] },
  { label: 'Changes in Accounts Payable', type: 'cf-bs-delta', bsRow: bsRowMap['Accounts Payable'] },
  { label: 'Changes in Accrued Expenses', type: 'cf-bs-delta', bsRow: bsRowMap['Accrued Expenses'] },
  { label: 'Cash Flow from Operations', type: 'total' },
  { label: 'Capital Expenditures (CapEx)', values: capex.map(v => -v), type: 'input' },
  { label: 'Cash Flow from Investing', type: 'total-single' },
  { label: 'Debt Repayment', values: [0, -annual_debt_repayment, -annual_debt_repayment], type: 'input' },
  { label: 'Cash Flow from Financing', type: 'total-single' },
  { label: 'Net Change in Cash', type: 'total' },
  { label: 'Beginning Cash', type: 'cash' },
  { label: 'Ending Cash', type: 'total' },
];

let cfRowIndex = 5;
let cfEndingCashRow = 0;
let cfDebtRepaymentRow = 0;

cfData.forEach((item) => {
  const row = cfSheet.addRow(['', '', '', '']);
  row.getCell(1).value = item.label;
  for (let col = 2; col <= 4; col++) {
    const cell = row.getCell(col);
    if (item.type === 'input') {
      cell.value = item.values[col - 2];
    } else if (item.type === 'cf-is') {
      cell.value = { formula: `='Income Statement'!B${item.isRow + (col - 2)}` };
    } else if (item.type === 'cf-is-neg') {
      cell.value = { formula: `=-'Income Statement'!B${item.isRow + (col - 2)}` };
    } else if (item.type === 'cf-bs-delta') {
      if (col === 2) {
        cell.value = 0;
      } else {
        cell.value = { formula: `='Balance Sheet'!B${item.bsRow + (col - 3)}-'Balance Sheet'!B${item.bsRow + (col - 2)}` };
      }
    } else if (item.type === 'total') {
      cell.value = { formula: `=SUM(B${cfRowIndex - (item.label === 'Cash Flow from Operations' ? 7 : item.label === 'Net Change in Cash' ? 5 : 2)}:B${cfRowIndex - 1})` };
    } else if (item.type === 'total-single') {
      cell.value = { formula: `=B${cfRowIndex - 1}` };
    } else if (item.type === 'cash') {
      cell.value = col === 2 ? starting_cash_2024 : { formula: `=B${cfRowIndex - 1}` };
    }
    cell.numFmt = currencyFormat;
  }
  if (item.type === 'total' || item.type === 'total-single') {
    row.font = { bold: true };
  }
  if (item.label === 'Ending Cash') cfEndingCashRow = cfRowIndex;
  if (item.label === 'Debt Repayment') cfDebtRepaymentRow = cfRowIndex;
  cfRowIndex++;
});

// ==================== BALANCE SHEET ====================
const bsSheet = workbook.addWorksheet('Balance Sheet');
addHeader(bsSheet, company + ' - Balance Sheet');

let bsRowIndex = 5;
bsStructure.forEach((item) => {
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
    } else if (item.label === 'Cash & Cash Equivalents') {
      if (col === 2) {
        cell.value = starting_cash_2024;
      } else {
        cell.value = { formula: `='Cash Flow'!B${cfEndingCashRow + (col - 3)}` };
      }
    } else if (item.label === 'Total Current Assets') {
      cell.value = { formula: `=SUM(B${bsRowIndex - 4}:B${bsRowIndex - 1})` };
    } else if (item.label === 'Accumulated Depreciation') {
      if (col === 2) {
        cell.value = -depreciation[0];
      } else {
        cell.value = { formula: `=B${bsRowIndex - 1}+'Income Statement'!B${isDARow + (col - 3)}` };
      }
    } else if (item.label === 'Net PP&E') {
      cell.value = { formula: `=B${bsRowIndex - 2}+B${bsRowIndex - 1}` };
    } else if (item.label === 'Total Assets') {
      cell.value = { formula: `=B${bsRowIndex - 4}+B${bsRowIndex - 1}` };
    } else if (item.label === 'Total Current Liabilities') {
      cell.value = { formula: `=SUM(B${bsRowIndex - 3}:B${bsRowIndex - 1})` };
    } else if (item.label === 'Long-Term Debt') {
      if (col === 2) {
        cell.value = starting_debt_2024 - annual_debt_repayment;
      } else {
        cell.value = { formula: `=B${bsRowIndex - 1}-'Cash Flow'!B${cfDebtRepaymentRow + (col - 3)}` };
      }
    } else if (item.label === 'Total Liabilities') {
      cell.value = { formula: `=B${bsRowIndex - 5}+B${bsRowIndex - 1}` };
    } else if (item.label === 'Retained Earnings') {
      if (col === 2) {
        cell.value = 0;
      } else {
        cell.value = { formula: `=B${bsRowIndex - 1}+'Income Statement'!B${isNetIncomeRow + (col - 3)}` };
      }
    } else if (item.label === 'Total Equity') {
      cell.value = { formula: `=B${bsRowIndex - 2}+B${bsRowIndex - 1}` };
    } else if (item.label === 'Total Liabilities & Equity') {
      cell.value = { formula: `=B${bsRowIndex - 5}+B${bsRowIndex - 1}` };
    } else if (item.label === 'Check: Assets = L+E') {
      cell.value = { formula: `=B${bsRowMap['Total Assets']}-B${bsRowMap['Total Liabilities & Equity']}` };
    }
    cell.numFmt = item.label === 'Check: Assets = L+E' ? '0.00' : currencyFormat;
  }
  if (item.type === 'total') {
    row.font = { bold: true };
  }
  bsRowIndex++;
});

workbook.xlsx.writeFile('three_statement_model.xlsx')
  .then(() => {
    console.log('Created three_statement_model.xlsx');
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
