Done. I read invoices_with_dups.xlsx and saved invoices_flagged.xlsx with two new formula columns:

- **F: is_duplicate** — `=IF(COUNTIF($A$2:$A$86,A2)>1,TRUE,FALSE)`  
  Flags TRUE when an invoice_id appears more than once.

- **G: total_mismatch** — `=IF(C2*D2<>E2,TRUE,FALSE)`  
  Flags TRUE when qty × unit_price does not equal line_total.

Both formulas are stored as native Excel formulas and apply to all 85 data rows.