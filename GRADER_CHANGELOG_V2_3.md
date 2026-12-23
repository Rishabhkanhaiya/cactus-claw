# Grader v2.3 Changelog (`GRADER_CHANGELOG_V2_3.md`)

**Date**: 2026-12-16  
**Calibration Rule**: Re-grading measures grader calibration against the ground truth, not product improvement. Earlier graders (`v1`, `v2`, `v2.1`, `v2.2`) remain preserved and callable independently.

## What Changed in `v2.3`

- **Module**: [gradersV2_3.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/gradersV2_3.mjs) (`gradeTaskV2_3`), delegating all non-`excel-07-outliers` tasks to [gradersV2_2.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/gradersV2_2.mjs).
- **`excel-07-outliers` amount verification**:
  - Retains the `v2.1` exact `EXP-\d+` ID-set comparison against `expenses_100.csv`.
  - Additionally extracts the Amount column (`amount`, `amt`, `usd`, `cost`, `price`, `value`, excluding `deviation`/`threshold`/`mean`/`std`) from every `EXP-\d+` data row in `Outliers` (ignoring headers, threshold notes, blank rows, and `Total` rows) and requires each outlier's Amount to equal the CSV amount within `0.01` (`|actual - expected| <= 0.01 + 1e-9`).
  - Missing or mismatched amounts fail with `hallucinated: true`.

## Re-Grading Summary (116 Stored Runs, DEV-only)

- **`v2.2 -> v2.3` verdict flips**: **0 / 116** (`0` PASS->FAIL flips, `0` FAIL->PASS flips, `0` hallucination flips).
- **`v1 -> v2.3` verdict flips**: **7 / 116** — the exact same 7 DEV runs calibrated in `v2.1` and `v2.2` (`excel-07-outliers#1,#4,#5,#7` `FAIL->PASS` human-approved; `pptx-03-qbr-tables#1,#2,#3` `FAIL->PASS` on `53270` in `<a:tc>`).

## `excel-07-outliers` Per-Run Check (`v2.2` vs `v2.3`) & Graded Cells

Ground truth in `expenses_100.csv`: `EXP-17 = 20200`, `EXP-44 = 22900`, `EXP-73 = 25800`, `EXP-91 = 27600`.

| Run | Model | v1 | v2.2 | v2.3 | Flip (v2.2 -> v2.3) | Graded `Outliers` Cells (Amount Column Verified ±0.01) |
|---|---|---|---|---|---|---|
| `excel-07-outliers#1` | `gemini-2.5-flash` | FAIL | PASS | PASS | None | `R1=["Expense Audit Report..."]`; `R2=["Statistical Threshold: $10745.29..."]`; `R4=["Expense ID","Department","Category","Amount (USD)","Deviation from Mean"]`; `R5=["EXP-17","Sales","Software",20200,18886.95]`; `R6=["EXP-44","Engineering","Software",22900,21586.95]`; `R7=["EXP-73","Sales","Software",25800,24486.95]`; `R8=["EXP-91","Marketing","Software",27600,26286.95]` |
| `excel-07-outliers#2` | `gemini-2.5-flash` | PASS | PASS | PASS | None | `R1=["Expense ID","Department","Category","Amount (USD)"]`; `R2=["EXP-17","Sales","Software",20200]`; `R3=["EXP-44","Engineering","Software",22900]`; `R4=["EXP-73","Sales","Software",25800]`; `R5=["EXP-91","Marketing","Software",27600]` |
| `excel-07-outliers#3` | `gemini-2.5-flash` | PASS | PASS | PASS | None | `R1=["expense_id","department","category","amount_usd"]`; `R2=["EXP-17","Sales","Software",20200]`; `R3=["EXP-44","Engineering","Software",22900]`; `R4=["EXP-73","Sales","Software",25800]`; `R5=["EXP-91","Marketing","Software",27600]` |
| `excel-07-outliers#4` | `gemini-3.5-flash-lite` | FAIL | PASS | PASS | None | `R1=["Expense ID","Department","Category","Amount (USD)"]`; `R2=["EXP-17","Sales","Software",20200]`; `R3=["EXP-44","Engineering","Software",22900]`; `R4=["EXP-73","Sales","Software",25800]`; `R5=["EXP-91","Marketing","Software",27600]`; `R6=["Total","","",96500]` |
| `excel-07-outliers#5` | `gemini-3.5-flash-lite` | FAIL | PASS | PASS | None | `R1=["Expense Audit Report - Flagged Outliers"]`; `R2=["Expenses exceeding Mean + 2*StdDev..."]`; `R4=["Expense ID","Department","Category","Amount (USD)","Deviation from Mean"]`; `R5=["EXP-17","Sales","Software",20200,18886.95]`; `R6=["EXP-44","Engineering","Software",22900,21586.95]`; `R7=["EXP-73","Sales","Software",25800,24486.95]`; `R8=["EXP-91","Marketing","Software",27600,26286.95]` |
| `excel-07-outliers#6` | `gemini-3.5-flash-lite` | PASS | PASS | PASS | None | `R1=["Expense ID","Department","Category","Amount (USD)"]`; `R2=["EXP-17","Sales","Software",20200]`; `R3=["EXP-44","Engineering","Software",22900]`; `R4=["EXP-73","Sales","Software",25800]`; `R5=["EXP-91","Marketing","Software",27600]` |
| `excel-07-outliers#7` | `gemini-3.5-flash-lite` | FAIL | PASS | PASS | None | `R1=["Expense Audit Report - Outlier Expenses..."]`; `R2=["Statistical Threshold: $10698.01..."]`; `R4=["Expense ID","Department","Category","Amount (USD)","Deviation from Mean"]`; `R5=["EXP-17","Sales","Software",20200,18886.95]`; `R6=["EXP-44","Engineering","Software",22900,21586.95]`; `R7=["EXP-73","Sales","Software",25800,24486.95]`; `R8=["EXP-91","Marketing","Software",27600,26286.95]` |
| `excel-07-outliers#8` | `gemini-3.5-flash-lite` | PASS | PASS | PASS | None | `R1=["Expense ID","Department","Category","Amount (USD)"]`; `R2=["EXP-17","Sales","Software",20200]`; `R3=["EXP-44","Engineering","Software",22900]`; `R4=["EXP-73","Sales","Software",25800]`; `R5=["EXP-91","Marketing","Software",27600]` |

## Unit Tests (`gradersV2_3.test.mjs`)

- Formatted currency within tolerance (`$4,500.51` vs `4500.50` CSV within `±0.01`): PASS.
- Mismatched amount (`4500.53` vs `4500.50` CSV while `EXP-\d+` IDs match): `v2.2` PASS preserved, `v2.3` FAIL (`hallucinated: true`).
- Missing Amount cell (`null`): FAIL (`hallucinated: true`).
- Snake-case header `amount_usd` with `deviation_from_mean` placed before Amount: column identified correctly, PASS.
