---
name: excel-workbook
description: Create, edit, recalculate, and validate Excel (.xlsx) workbooks with live formulas and mandatory post-write verification.
---

# Excel Workbook Workflow (CactusClaw)

Use this skill whenever creating, transforming, or editing `.xlsx` spreadsheets.

## 1. Writing Live Formulas
- Always write live formula strings (for example `exceljs` `worksheet.getCell('B6').value = { formula: 'SUM(B2:B5)' }` or `openpyxl` `cell.value = "=SUM(B2:B5)"`) instead of precomputing static numbers.
- Avoid `XLSX.utils.aoa_to_sheet()` for formula sheets because it writes `"=..."` as plain strings or drops formula objects.
- Prefer standard spreadsheet functions supported by both Excel and LibreOffice Calc (`SUM`, `AVERAGE`, `COUNT`, `COUNTIF`, `SUMIF`, `SUMIFS`, `INDEX`/`MATCH`, `VLOOKUP`, `IF`, `ROUND`) when an equivalent exists, so headless recalculation can verify cached values.

## 2. Mandatory Post-Write Recalculation & Validation
Every `.xlsx` write goes through `sheetRecalcValidator` (both via `OfficeFileStore` and the workspace finalizer):
1. **Snapshot**: Original workbook bytes are snapshotted before changes so a failed repair can roll back byte-for-byte.
2. **Recalculate**: Headless LibreOffice (`soffice --headless --convert-to xlsx`) runs in an isolated temporary profile directory with a timeout scaled by formula count (`10,000 + formulaCount * 15` ms).
3. **Validate**: The recalculated workbook is reopened and checked for:
   - `errors`: `#REF!`, `#DIV/0!`, `#NAME?`, `#VALUE!`, `#N/A`, `#NUM!`, `#NULL!`, `#SPILL!`, `#CALC!`
   - `deadRefs`: formulas referencing missing sheets or completely empty ranges
   - `circularRefs`: circular reference errors (e.g. `Err:522` or direct self-reference; reported as unverified because LibreOffice does not run Excel iterative calculation)
   - `unverifiedFormulas`: formulas whose cached value is missing, `None`, or empty string after recalculation, or when LibreOffice is unavailable
   - `warnings`: hardcoded numeric literals adjacent to formula cells (legitimate inputs are allowed, but review to ensure a formula was not accidentally overwritten)

## 3. Reading the Report & Repair Loop
- If `errors` or `deadRefs` are non-empty, inspect the `(sheet, cell, formula, detail)` entries and fix the root formula or range reference.
- Up to **3 repair rounds** are allowed.
- If unresolved errors remain after the final round, the snapshot is restored automatically. Never claim success or deliver a workbook with unresolved formula errors.
- If LibreOffice is unavailable on the user's machine, structural validation (`errors`, `deadRefs`, `circularRefs`, adjacent hardcoded `warnings`) still runs and the workbook is delivered without blocking — include a clear visible warning in the final reply that formulas were not recalculated or verified, state why (LibreOffice not installed), and include the LibreOffice install hint.

## 4. Required Final Summary
In your final response to the user, always state:
- Number of formulas checked
- Errors found and fixed
- Warnings count (adjacent hardcoded numbers)
- Any items that could not be verified (and why)
- Whether a rollback occurred
