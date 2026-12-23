import pptxgen from 'pptxgenjs';
import fs from 'fs';

const data = JSON.parse(fs.readFileSync('three_statement_inputs.json', 'utf8'));

const years = data.years;
const revenue = data.revenue;
// Gross Profit = Revenue - (Revenue * cogs_pct)
const grossProfit = revenue.map((r, i) => r - (r * data.cogs_pct[i]));
// Net Income Calculation:
// EBIT = Gross Profit - OpEx - Depreciation
// EBT = EBIT - Interest
// Net Income = EBT * (1 - tax_rate)
const netIncome = revenue.map((r, i) => {
    const gp = grossProfit[i];
    const ebit = gp - data.opex[i] - data.depreciation[i];
    const ebt = ebit - data.interest_expense[i];
    return ebt * (1 - data.tax_rate);
});

const pres = new pptxgen();

// Slide 1: Title Slide
let slide1 = pres.addSlide();
slide1.addText(data.company, { x: 1, y: 2, w: '80%', fontSize: 44, color: '363636', bold: true, align: 'center' });
slide1.addText('Financial Summary (2024-2026)', { x: 1, y: 3, w: '80%', fontSize: 24, color: '666666', align: 'center' });

// Slide 2: Revenue Summary
let slide2 = pres.addSlide();
slide2.addText('Revenue Overview', { x: 0.5, y: 0.5, fontSize: 28, bold: true });
let tableData2 = [
    ['Year', ...years.map(String)],
    ['Revenue (USD)', ...revenue.map(v => `$${v.toLocaleString()}`)]
];
slide2.addTable(tableData2, { x: 0.5, y: 1.5, w: 9, border: { pt: 1, color: 'CCCCCC' }, fontSize: 18 });

// Slide 3: Gross Profit Summary
let slide3 = pres.addSlide();
slide3.addText('Gross Profit Summary', { x: 0.5, y: 0.5, fontSize: 28, bold: true });
let tableData3 = [
    ['Year', ...years.map(String)],
    ['Gross Profit (USD)', ...grossProfit.map(v => `$${Math.round(v).toLocaleString()}`)]
];
slide3.addTable(tableData3, { x: 0.5, y: 1.5, w: 9, border: { pt: 1, color: 'CCCCCC' }, fontSize: 18 });

// Slide 4: Net Income Summary
let slide4 = pres.addSlide();
slide4.addText('Net Income Summary', { x: 0.5, y: 0.5, fontSize: 28, bold: true });
let tableData4 = [
    ['Year', ...years.map(String)],
    ['Net Income (USD)', ...netIncome.map(v => `$${Math.round(v).toLocaleString()}`)]
];
slide4.addTable(tableData4, { x: 0.5, y: 1.5, w: 9, border: { pt: 1, color: 'CCCCCC' }, fontSize: 18 });

await pres.writeFile({ fileName: 'financial_summary.pptx' });
console.log('PPTX created successfully');
