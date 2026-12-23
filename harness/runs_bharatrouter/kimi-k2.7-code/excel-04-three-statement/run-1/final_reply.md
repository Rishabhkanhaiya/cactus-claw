Done. I created **three_statement_model.xlsx** from **three_statement_inputs.json** with three sheets:

- **Income Statement** — Revenue, COGS (formula: `=-Revenue × cogs_pct`), **Gross Profit** (formula), OpEx, **EBITDA** (formula), D&A, EBIT, Interest, EBT, Taxes (formula: `=EBT × -24%`), and **Net Income** (formula).
- **Balance Sheet** — Assets, Liabilities, Equity, **Ending Cash** linked to the Cash Flow sheet, **Long-Term Debt** linked to Cash Flow debt repayment, and a `Check: Assets = L+E` formula row.
- **Cash Flow** — Net Income, D&A add-back, working-capital changes (linked to Balance Sheet deltas), **Cash Flow from Operations**, CapEx, Financing, **Net Change in Cash**, Beginning/Ending Cash.

All calculated rows use Excel formulas, not hardcoded values. The file exists in the workspace.