The three-statement financial model has been successfully built and saved as `three_statement_model.xlsx`.

### Model Structure:
1.  **Income Statement**: 
    *   Includes Revenue, COGS, Gross Profit, Operating Expenses, Depreciation, EBITDA, EBIT, Interest Expense, EBT, Tax, and Net Income.
    *   All calculated rows (Gross Profit, EBITDA, EBIT, EBT, Tax, Net Income) use Excel formulas referencing the respective input and calculated rows.
2.  **Cash Flow**:
    *   Includes Net Income (linked from IS), Depreciation (linked from IS), Capex, and Debt Repayments.
    *   Calculates **Net Cash Flow**, **Beginning Cash**, and **Ending Cash**.
    *   Calculates the **Debt Balance (End of Year)** by applying annual repayments to the opening debt.
3.  **Balance Sheet**:
    *   **Cash**: Linked directly to the "Ending Cash" from the Cash Flow statement.
    *   **Debt**: Linked directly to the "Debt Balance" from the Cash Flow statement.

All calculations are performed using native Excel formulas to ensure the model remains dynamic and avoids hardcoded values in the output sheets.