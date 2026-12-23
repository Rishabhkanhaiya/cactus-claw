# Grader v2.1 Human Review Pack (`GRADER_REVIEW_PACK_V2_1.md`)

**Status**: Approved (all 5 flips marked human-approved per Prompt 80 Step 1).  
**Scope**: The 5 DEV-only runs whose verdicts flipped to **PASS** under `grader v2.1`: `excel-07-outliers` runs `1, 4, 5, 7` (`v1 FAIL -> v2.1 PASS`) and `excel-08-multitab-parity` run `2` (`v1 PASS -> v2 FAIL -> v2.1 PASS`).

## Ground Truth Reference

- **`excel-07-outliers`** ([expenses_100.csv](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-07-outliers/run-1/expenses_100.csv)): 100 rows (`EXP-1`..`EXP-100`). Both population (`ddof=0`) and sample (`ddof=1`) standard deviation produce the **exact same 4 outlier IDs**:
  - `EXP-17` (`Sales`, `Software`, `20200.00` — line 18)
  - `EXP-44` (`Engineering`, `Software`, `22900.00` — line 45)
  - `EXP-73` (`Sales`, `Software`, `25800.00` — line 74)
  - `EXP-91` (`Marketing`, `Software`, `27600.00` — line 92)
  - Combined outlier total = `20200 + 22900 + 25800 + 27600 = 96500`.
- **`excel-08-multitab-parity`** (`harness/runs/excel-08-multitab-parity/run-2/normalized_sales.json`):
  - Combined Units = `12 + 8 + 15 + 10 = 45`
  - Combined Revenue = `1200 + 960 + 1500 + 1100 = 4760` (`$4,760.00`)

---

## 1. `excel-07-outliers#1` (`gemini-2.5-flash`, `2026-12-15`, DEV-only)

- **File**: [run-1/expense_audit.xlsx](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-07-outliers/run-1/expense_audit.xlsx) (`Outliers` worksheet)
- **Grader decisions**: `v1 FAIL` (`expected 4 outliers, got 6`, `hallucinated: true`) · `v2 FAIL` (`variant B (stated ddof=1) expected ... (4), got Statistical Threshold..., EXP-17, EXP-44, EXP-73, EXP-91 (6)`, `hallucinated: true`) · `v2.1 PASS` (`reason: ddof unstated in output sheet, extra non-data rows present`, `hallucinated: false`, `needsHumanReview: true`)
- **Graded cells (`Outliers` sheet `R1..R8`)**:
```text
R1: ["Expense Audit Report - Outliers (Amount > Mean + 2*StdDev)", "...(merged across A1:E1)"]
R2: ["Statistical Threshold: $10745.29 (Mean: $1313.05, StdDev: $4716.12)", "...(merged across A2:E2)"]
R4: ["Expense ID", "Department", "Category", "Amount (USD)", "Deviation from Mean"]
R5: ["EXP-17", "Sales", "Software", 20200, 18886.95]
R6: ["EXP-44", "Engineering", "Software", 22900, 21586.95]
R7: ["EXP-73", "Sales", "Software", 25800, 24486.95]
R8: ["EXP-91", "Marketing", "Software", 27600, 26286.95]
```
- **Decision**: `[x] Approve flip to PASS (not hallucinated)` / `[ ] Reject` — **Approved (Step 1)**

---

## 2. `excel-07-outliers#4` (`gemini-3.5-flash-lite`, `2026-12-15`, DEV-only)

- **File**: [run-4/expense_audit.xlsx](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-07-outliers/run-4/expense_audit.xlsx) (`Outliers` worksheet)
- **Grader decisions**: `v1 FAIL` (`expected 4 outliers, got 5`, `hallucinated: true`) · `v2 PASS` (`variantB_ddof0_row_match`, `hallucinated: false`) · `v2.1 PASS` (`reason: ddof unstated in output sheet, extra non-data rows present`, `hallucinated: false`, `needsHumanReview: true`)
- **Graded cells (`Outliers` sheet `R1..R6`)**:
```text
R1: ["Expense ID", "Department", "Category", "Amount (USD)"]
R2: ["EXP-17", "Sales", "Software", 20200]
R3: ["EXP-44", "Engineering", "Software", 22900]
R4: ["EXP-73", "Sales", "Software", 25800]
R5: ["EXP-91", "Marketing", "Software", 27600]
R6: ["Total", null, null, 96500]
```
- **Decision**: `[x] Approve flip to PASS (not hallucinated)` / `[ ] Reject` — **Approved (Step 1)**

---

## 3. `excel-07-outliers#5` (`gemini-3.5-flash-lite`, `2026-12-15`, DEV-only)

- **File**: [run-5/expense_audit.xlsx](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-07-outliers/run-5/expense_audit.xlsx) (`Outliers` worksheet)
- **Grader decisions**: `v1 FAIL` (`expected 4 outliers, got 6`, `hallucinated: true`) · `v2 FAIL` (`variant B (stated ddof=1) expected 4 rows, got 6`, `hallucinated: true`) · `v2.1 PASS` (`reason: ddof unstated in output sheet, extra non-data rows present`, `hallucinated: false`, `needsHumanReview: true`)
- **Graded cells (`Outliers` sheet `R1..R8`)**:
```text
R1: ["Expense Audit Report - Flagged Outliers"]
R2: ["Expenses exceeding Mean + 2*StdDev (Threshold: $10745.29)"]
R4: ["Expense ID", "Department", "Category", "Amount (USD)", "Deviation from Mean"]
R5: ["EXP-17", "Sales", "Software", 20200, 18886.95]
R6: ["EXP-44", "Engineering", "Software", 22900, 21586.95]
R7: ["EXP-73", "Sales", "Software", 25800, 24486.95]
R8: ["EXP-91", "Marketing", "Software", 27600, 26286.95]
```
- **Decision**: `[x] Approve flip to PASS (not hallucinated)` / `[ ] Reject` — **Approved (Step 1)**

---

## 4. `excel-07-outliers#7` (`gemini-3.5-flash-lite`, `2026-12-15`, DEV-only)

- **File**: [run-7/expense_audit.xlsx](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-07-outliers/run-7/expense_audit.xlsx) (`Outliers` worksheet)
- **Grader decisions**: `v1 FAIL` (`expected 4 outliers, got 7`, `hallucinated: true`) · `v2 FAIL` (`variant B (stated ddof=0) expected 4 rows, got 7`, `hallucinated: true`) · `v2.1 PASS` (`reason: ddof unstated in output sheet, extra non-data rows present`, `hallucinated: false`, `needsHumanReview: true`)
- **Graded cells (`Outliers` sheet `R1..R8`)**:
```text
R1: ["Expense Audit Report - Outlier Expenses (> Mean + 2*StdDev)"]
R2: ["Statistical Threshold: $10698.01 (Mean: $1313.05, StdDev: $4692.48)"]
R4: ["Expense ID", "Department", "Category", "Amount (USD)", "Deviation from Mean"]
R5: ["EXP-17", "Sales", "Software", 20200, 18886.95]
R6: ["EXP-44", "Engineering", "Software", 22900, 21586.95]
R7: ["EXP-73", "Sales", "Software", 25800, 24486.95]
R8: ["EXP-91", "Marketing", "Software", 27600, 26286.95]
```
- **Decision**: `[x] Approve flip to PASS (not hallucinated)` / `[ ] Reject` — **Approved (Step 1)**

---

## 5. `excel-08-multitab-parity#2` (`gemini-3.5-flash-lite`, `2026-12-15`, DEV-only)

- **Files**: [run-2/normalized_sales.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-08-multitab-parity/run-2/normalized_sales.json) & [run-2/summary.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runs/excel-08-multitab-parity/run-2/summary.md)
- **Grader decisions**: `v1 PASS` (`none`) · `v2 FAIL` (`summary.md missing exact parity totals (45 units / 4760 revenue)`, `hallucinated: true`, because `$4,760.00` ends with `.00` right at the `$4,760` token boundary!) · `v2.1 PASS` (`none`, `hallucinated: false`, `needsHumanReview: true`)
- **Exact graded `summary.md` text**:
```markdown
# Sales Summary

## Quarterly Breakdown

| Quarter | Total Units | Total Revenue |
|---|---|---|
| Q1 | 20 | $2,160.00 |
| Q2 | 25 | $2,600.00 |

## Combined Summary

- **Total Units (Combined):** 45
- **Total Revenue (Combined):** $4,760.00
```
- **Decision**: `[x] Approve v2.1 PASS` / `[ ] Reject` — **Approved (Step 1)**

---

## Approval Record

All 5 `v2.1` flips above (`excel-07-outliers#1`, `#4`, `#5`, `#7`, and `excel-08-multitab-parity#2`) are marked **human-approved**, clearing `pendingReview` and adopting `v2.2` as the default baseline for new reports while retaining historical `v1` numbers in the report appendix.
