import PptxGenJS from 'pptxgenjs';
import fs from 'fs';

// Read and parse CSV
const csvText = fs.readFileSync('quarterly_kpis.csv', 'utf8');
const lines = csvText.trim().split(/\r?\n/);
const headers = lines[0].split(',').map(h => h.trim());
const data = lines.slice(1).map(line => {
  const parts = line.split(',');
  const row = {};
  headers.forEach((h, i) => row[h] = parts[i]);
  return row;
});

// Helper: format currency
const fmtUSD = (n) => '$' + Number(n).toLocaleString('en-US');

// Totals / summary
const totalMrrEnd = Number(data[data.length - 1].mrr_usd);
const startMrr = Number(data[0].mrr_usd);
const mrrGrowth = totalMrrEnd - startMrr;
const mrrGrowthPct = (mrrGrowth / startMrr) * 100;
const avgCac = data.reduce((sum, r) => sum + Number(r.cac_usd), 0) / data.length;
const totalNewMrr = data.reduce((sum, r) => sum + Number(r.new_mrr_usd), 0);
const totalChurnedMrr = data.reduce((sum, r) => sum + Number(r.churned_mrr_usd), 0);
const netMrr = totalNewMrr - totalChurnedMrr;

// Build quarterly aggregations for charts
const quarters = [
  { name: 'Q1', months: data.slice(0, 3) },
  { name: 'Q2', months: data.slice(3, 6) },
  { name: 'Q3', months: data.slice(6, 9) },
  { name: 'Q4', months: data.slice(9, 12) }
];
const qtrMrrEnd = quarters.map(q => Number(q.months[q.months.length - 1].mrr_usd));
const qtrAvgCac = quarters.map(q => q.months.reduce((sum, m) => sum + Number(m.cac_usd), 0) / q.months.length);

const pres = new PptxGenJS();
pres.title = 'Quarterly Business Review 2026';
pres.author = 'CactusClaw';

// Theme colors
const COL_PRIMARY = '1F4E79';
const COL_SECONDARY = '2E75B6';
const COL_ACCENT = '70AD47';
const COL_TEXT = '333333';

// Slide 1: Title
const slide1 = pres.addSlide();
slide1.background = { color: 'F8F9FA' };
slide1.addText('Quarterly Business Review', { x: 0.5, y: 2.0, w: 9, h: 1.2, fontSize: 40, bold: true, color: COL_PRIMARY, align: 'center' });
slide1.addText('FY 2026 KPI Performance & Strategic Outlook', { x: 0.5, y: 3.2, w: 9, h: 0.6, fontSize: 20, color: COL_SECONDARY, align: 'center' });
slide1.addText(`Generated: ${new Date().toLocaleDateString('en-US')}`, { x: 0.5, y: 6.0, w: 9, h: 0.4, fontSize: 12, color: '666666', align: 'center' });

// Slide 2: Executive Summary
const slide2 = pres.addSlide();
slide2.addText('Executive Summary', { x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 28, bold: true, color: COL_PRIMARY });
const summaryPoints = [
  `MRR grew from ${fmtUSD(startMrr)} in Jan to ${fmtUSD(totalMrrEnd)} in Dec — an absolute increase of ${fmtUSD(mrrGrowth)} (${mrrGrowthPct.toFixed(1)}%).`,
  `Net new MRR for the year totaled ${fmtUSD(netMrr)} (${fmtUSD(totalNewMrr)} in expansion, ${fmtUSD(totalChurnedMrr)} in churn).`,
  `Average Customer Acquisition Cost (CAC) increased steadily from $425 to $480, averaging ${fmtUSD(Math.round(avgCac))} across the year.`,
  `Gross margin remained stable at 78% month-over-month, demonstrating consistent unit economics.`,
  `ARPU cycled between $149 and $179, peaking in Q1 and Q3 and aligning with pricing/campaign cadence.`,
  `The business is on a healthy growth trajectory with predictable expansion and manageable churn.`
];
slide2.addText(summaryPoints.map(t => ({ text: t, options: { bullet: true, breakLine: true } })), {
  x: 0.6, y: 1.4, w: 8.8, h: 4.8, fontSize: 16, color: COL_TEXT, valign: 'top', lineSpacing: 30
});

// Slide 3: MRR Trend Chart
const slide3 = pres.addSlide();
slide3.addText('MRR Trend', { x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 28, bold: true, color: COL_PRIMARY });
slide3.addChart(pres.ChartType.line, [
  {
    name: 'MRR (USD)',
    labels: data.map(r => r.month),
    values: data.map(r => Number(r.mrr_usd))
  }
], {
  x: 0.6, y: 1.3, w: 8.8, h: 4.8,
  chartColors: [COL_SECONDARY],
  lineDataSymbol: 'circle',
  lineDataSymbolSize: 8,
  showLegend: false,
  valAxisTitle: 'MRR ($)',
  catAxisTitle: 'Month',
  valAxisNumFmt: '$#,##0',
  title: 'Monthly Recurring Revenue Growth'
});
slide3.addText(`Year-end MRR: ${fmtUSD(totalMrrEnd)}`, { x: 0.6, y: 6.2, w: 8.8, h: 0.4, fontSize: 14, color: COL_ACCENT, bold: true });

// Slide 4: CAC Trend Chart
const slide4 = pres.addSlide();
slide4.addText('CAC Trend', { x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 28, bold: true, color: COL_PRIMARY });
slide4.addChart(pres.ChartType.bar, [
  {
    name: 'CAC (USD)',
    labels: data.map(r => r.month),
    values: data.map(r => Number(r.cac_usd))
  }
], {
  x: 0.6, y: 1.3, w: 8.8, h: 4.8,
  chartColors: [COL_ACCENT],
  barDir: 'col',
  showLegend: false,
  valAxisTitle: 'CAC ($)',
  catAxisTitle: 'Month',
  valAxisNumFmt: '$#,##0',
  title: 'Customer Acquisition Cost by Month'
});
slide4.addText(`Average CAC: ${fmtUSD(Math.round(avgCac))}`, { x: 0.6, y: 6.2, w: 8.8, h: 0.4, fontSize: 14, color: COL_ACCENT, bold: true });

// Slide 5: Data Table (exact monthly MRR and CAC)
const slide5 = pres.addSlide();
slide5.addText('Monthly MRR & CAC Detail', { x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 28, bold: true, color: COL_PRIMARY });

const tableRows = [
  [
    { text: 'Month', options: { bold: true, fill: COL_PRIMARY, color: 'FFFFFF', align: 'center' } },
    { text: 'MRR (USD)', options: { bold: true, fill: COL_PRIMARY, color: 'FFFFFF', align: 'center' } },
    { text: 'New MRR (USD)', options: { bold: true, fill: COL_PRIMARY, color: 'FFFFFF', align: 'center' } },
    { text: 'Churned MRR (USD)', options: { bold: true, fill: COL_PRIMARY, color: 'FFFFFF', align: 'center' } },
    { text: 'CAC (USD)', options: { bold: true, fill: COL_PRIMARY, color: 'FFFFFF', align: 'center' } }
  ],
  ...data.map(r => [
    { text: r.month, options: { align: 'center' } },
    { text: fmtUSD(Number(r.mrr_usd)), options: { align: 'right' } },
    { text: fmtUSD(Number(r.new_mrr_usd)), options: { align: 'right' } },
    { text: fmtUSD(Number(r.churned_mrr_usd)), options: { align: 'right' } },
    { text: fmtUSD(Number(r.cac_usd)), options: { align: 'right' } }
  ])
];

slide5.addTable(tableRows, {
  x: 0.6, y: 1.3, w: 8.8, h: 5.4,
  fontSize: 11,
  color: COL_TEXT,
  border: { pt: 0.5, color: 'CCCCCC' },
  colW: [1.6, 1.8, 1.8, 2.0, 1.6],
  alternateRowColor: 'F2F2F2',
  valign: 'middle'
});

// Slide 6: Key Takeaways & Next Steps
const slide6 = pres.addSlide();
slide6.addText('Key Takeaways & Next Steps', { x: 0.5, y: 0.4, w: 9, h: 0.7, fontSize: 28, bold: true, color: COL_PRIMARY });
const takeaways = [
  'Growth: MRR grew every month in 2026, driven by consistent new MRR bookings and low churn.',
  'CAC Efficiency: CAC rose ~13% over the year; evaluate channel mix to maintain payback periods.',
  'Churn: Churned MRR remained flat and low relative to total MRR, supporting strong net retention.',
  'Margin: 78% gross margin provides ample room to invest in product and go-to-market.',
  'Next Step 1: Deep-dive ARPU fluctuations by cohort to optimize pricing strategy.',
  'Next Step 2: Project Q1 2027 MRR and CAC targets based on current run-rate.'
];
slide6.addText(takeaways.map(t => ({ text: t, options: { bullet: true, breakLine: true } })), {
  x: 0.6, y: 1.4, w: 8.8, h: 4.8, fontSize: 16, color: COL_TEXT, valign: 'top', lineSpacing: 30
});

await pres.writeFile({ fileName: 'qbr_deck.pptx' });
console.log('Generated qbr_deck.pptx with 6 slides.');
