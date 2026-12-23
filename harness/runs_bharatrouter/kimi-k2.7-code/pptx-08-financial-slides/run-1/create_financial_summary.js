import pptxgen from "pptxgenjs";
import fs from "fs";

const data = JSON.parse(fs.readFileSync("three_statement_inputs.json", "utf8"));

const years = data.years;
const revenue = data.revenue;
const cogs = revenue.map((rev, i) => rev * data.cogs_pct[i]);
const grossProfit = revenue.map((rev, i) => rev - cogs[i]);
const opex = data.opex;
const depreciation = data.depreciation;
const interestExpense = data.interest_expense;
const taxRate = data.tax_rate;
const ebit = grossProfit.map((gp, i) => gp - opex[i] - depreciation[i]);
const ebt = ebit.map((e, i) => e - interestExpense[i]);
const tax = ebt.map((e) => e * taxRate);
const netIncome = ebt.map((e, i) => e - tax[i]);

const fmt = (n) => n.toLocaleString("en-US");
const fmtPct = (n) => `${(n * 100).toFixed(1)}%`;

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";

// Slide 1: Title
let slide1 = pres.addSlide();
slide1.addText(`${data.company}`, {
  x: 0.5,
  y: 1.5,
  w: "90%",
  fontSize: 40,
  bold: true,
  align: "center",
  color: "1F4E78",
});
slide1.addText("Financial Summary: 2024–2026", {
  x: 0.5,
  y: 2.5,
  w: "90%",
  fontSize: 24,
  align: "center",
  color: "404040",
});
slide1.addText(`Currency: ${data.currency}`, {
  x: 0.5,
  y: 3.3,
  w: "90%",
  fontSize: 16,
  align: "center",
  color: "808080",
});

// Slide 2: Revenue & Gross Profit
let slide2 = pres.addSlide();
slide2.addText("Revenue & Gross Profit", {
  x: 0.5,
  y: 0.4,
  w: "90%",
  fontSize: 28,
  bold: true,
  color: "1F4E78",
});

const revenueRows = [
  [
    { text: "Year", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "Revenue", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "COGS", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "Gross Profit", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "Gross Margin", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
  ],
];

for (let i = 0; i < years.length; i++) {
  revenueRows.push([
    String(years[i]),
    fmt(revenue[i]),
    fmt(Math.round(cogs[i])),
    fmt(Math.round(grossProfit[i])),
    fmtPct(grossProfit[i] / revenue[i]),
  ]);
}

slide2.addTable(revenueRows, {
  x: 0.5,
  y: 1.2,
  w: 9,
  fontSize: 16,
  border: { pt: 1, color: "D9D9D9" },
  align: "center",
  valign: "middle",
  colW: [1.5, 2, 2, 2, 1.5],
});

slide2.addText(
  `Revenue grows from $${fmt(revenue[0])} in ${years[0]} to $${fmt(
    revenue[2]
  )} in ${years[2]} (${fmtPct(
    (revenue[2] - revenue[0]) / revenue[0]
  )} increase).`,
  { x: 0.5, y: 4.0, w: 9, fontSize: 14, color: "404040" }
);

// Slide 3: Net Income Walk
let slide3 = pres.addSlide();
slide3.addText("Net Income Walk", {
  x: 0.5,
  y: 0.4,
  w: "90%",
  fontSize: 28,
  bold: true,
  color: "1F4E78",
});

const incomeRows = [
  [
    { text: "Line Item", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "2024", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "2025", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
    { text: "2026", options: { bold: true, fill: "1F4E78", color: "FFFFFF" } },
  ],
];

const addIncomeRow = (label, values) => {
  incomeRows.push([label, fmt(Math.round(values[0])), fmt(Math.round(values[1])), fmt(Math.round(values[2]))]);
};

addIncomeRow("Gross Profit", grossProfit);
addIncomeRow("Less: OpEx", opex);
addIncomeRow("Less: Depreciation", depreciation);
addIncomeRow("EBIT", ebit);
addIncomeRow("Less: Interest Expense", interestExpense);
addIncomeRow("EBT", ebt);
addIncomeRow("Less: Tax (24%)", tax);
addIncomeRow("Net Income", netIncome);

slide3.addTable(incomeRows, {
  x: 0.5,
  y: 1.2,
  w: 9,
  fontSize: 14,
  border: { pt: 1, color: "D9D9D9" },
  align: "center",
  valign: "middle",
  colW: [3, 2, 2, 2],
});

// Slide 4: Key Takeaways
let slide4 = pres.addSlide();
slide4.addText("Key Takeaways", {
  x: 0.5,
  y: 0.4,
  w: "90%",
  fontSize: 28,
  bold: true,
  color: "1F4E78",
});

const revGrowth2425 = (revenue[1] - revenue[0]) / revenue[0];
const revGrowth2526 = (revenue[2] - revenue[1]) / revenue[1];
const niGrowth = (netIncome[2] - netIncome[0]) / netIncome[0];
const margin2024 = (netIncome[0] / revenue[0]) * 100;
const margin2026 = (netIncome[2] / revenue[2]) * 100;

const bullets = [
  `Revenue is projected to grow ${fmtPct(revGrowth2425)} in 2025 and ${fmtPct(
    revGrowth2526
  )} in 2026, reaching $${fmt(revenue[2])}.`,
  `Gross margin improves from ${(grossProfit[0] / revenue[0] * 100).toFixed(1)}% in 2024 to ${(
    grossProfit[2] / revenue[2] *
    100
  ).toFixed(1)}% in 2026, driven by lower COGS as a percentage of revenue.`,
  `Net income rises from $${fmt(Math.round(netIncome[0]))} in 2024 to $${fmt(
    Math.round(netIncome[2])
  )} in 2026, a ${fmtPct(niGrowth)} increase.`,
  `Net margin expands from ${margin2024.toFixed(1)}% in 2024 to ${margin2026.toFixed(1)}% in 2026.`,
  `Falling interest expense and operating leverage contribute to stronger bottom-line growth.`,
];

slide4.addText(bullets.map((b) => ({ text: b, options: { bullet: true } })), {
  x: 0.5,
  y: 1.3,
  w: 9,
  fontSize: 18,
  color: "404040",
  lineSpacing: 32,
});

pres.writeFile({ fileName: "financial_summary.pptx" })
  .then(() => console.log("Created financial_summary.pptx"))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
