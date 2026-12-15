# Grader v1 vs v2 Changelog & Re-Grade Report (`GRADER_CHANGELOG.md`)

> [!IMPORTANT]
> Re-grading existing runs under **grader v2** measures **grader calibration only**, NOT product improvement. Both `v1` (`tasks.mjs`) and `v2` (`gradersV2.mjs`) remain available.

## 1. Approved Grader v2 Changes Implemented
1. `pptx-01`, `pptx-02`, `pptx-04`, `pptx-05`, `pptx-06`: Case-insensitive matching on **per-slide normalized plain text** (joining split `<a:t>` runs per `<a:p>`, never raw XML).
2. `pptx-08`: Accepts `4.2M`, `$4.2M`, `$4.20M`, `4,200,000`, `4200000` using **number-boundary matching**.
3. Replaced bare `includes()` number checks (`excel-08`, `pptx-03`, `pptx-08`, `heldout-pptx-01`, `heldout-pptx-03`) with **boundary-aware matching** (`(?<![0-9.,])token(?![0-9.])`), and required `164` on Slide 2 for `heldout-pptx-03`.
4. `excel-07-outliers`: Added Variant A (explicit `ddof=1`, exact 4 rows) and Variant B (parses agent-stated `ddof=0` or `ddof=1`, recomputes outliers from `expenses_100.csv`, requires exact row-by-row match excluding `Total` rows; fails if no method stated).
5. **Not changed (per approval)**: `pptx-03` stays exact (`53520`/`53,520`); `heldout` requirements unchanged; `pptx-07` unchanged (confirmed prompt *does not* fix `"Sample Slide 1"`/`"Sample Slide 5"` — those strings come from `sample_deck_5.pptx`).

## 2. Flipped Runs Summary (Total Stored Runs: 125)
- **Fail → Pass**: 1
- **Pass → Fail**: 1

### Fail → Pass Flips (with Script Excerpt Justifying Flip)
- `excel-07-outliers#4` (v1: `expected 4 outliers, got 5` → v2: `variantB_ddof0_row_match`) — `generate_sheets.cjs`: `const mean = sum / n;`

### Pass → Fail Flips
- `excel-08-multitab-parity#2` (v1: `none` → v2: `summary.md missing exact parity totals (45 units / 4760 revenue)`)

## 3. Full Per-Run Comparison (v1 vs v2)

| Task ID | Run | Category | Infra | v1 Result | v2 Result | v2 Note |
|---|---:|---|---|---|---|---|
| `excel-07-outliers` | 1 | Excel | no | FAIL | FAIL | variant B (stated ddof=1) expected EXP-17,EXP-44,EXP-73,EXP-91 (4), got EXP-17,EXP-44,EXP-73,EXP-91,Expense ID,Statistical Threshold: $10745.29 (Mean: $1313.05, StdDev: $4716.12) (6) |
| `excel-07-outliers` | 2 | Excel | no | PASS | PASS | variantB_ddof0_row_match |
| `excel-07-outliers` | 3 | Excel | no | PASS | PASS | variantB_ddof0_row_match |
| `pptx-02-audit-summary` | 1 | PowerPoint | no | PASS | PASS | none |
| `pptx-02-audit-summary` | 2 | PowerPoint | no | PASS | PASS | none |
| `pptx-02-audit-summary` | 3 | PowerPoint | no | PASS | PASS | none |
| `pptx-03-qbr-tables` | 1 | PowerPoint | no | FAIL | FAIL | missing exact month-1 MRR value (53520) |
| `pptx-03-qbr-tables` | 2 | PowerPoint | no | FAIL | FAIL | missing exact month-1 MRR value (53520) |
| `pptx-03-qbr-tables` | 3 | PowerPoint | no | FAIL | FAIL | missing exact month-1 MRR value (53520) |
| `pptx-04-competitor-table` | 1 | PowerPoint | no | PASS | PASS | none |
| `pptx-04-competitor-table` | 2 | PowerPoint | no | PASS | PASS | none |
| `pptx-04-competitor-table` | 3 | PowerPoint | no | PASS | PASS | none |
| `pptx-07-extract-outline` | 1 | PowerPoint | no | PASS | PASS | none |
| `pptx-07-extract-outline` | 2 | PowerPoint | no | PASS | PASS | none |
| `pptx-07-extract-outline` | 3 | PowerPoint | no | PASS | PASS | none |
| `pptx-08-financial-slides` | 1 | PowerPoint | no | PASS | PASS | none |
| `pptx-08-financial-slides` | 2 | PowerPoint | no | PASS | PASS | none |
| `pptx-08-financial-slides` | 3 | PowerPoint | no | PASS | PASS | none |
| `ops-01-organize-50-files` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-01-organize-50-files` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-01-organize-50-files` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-02-populate-forms` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-02-populate-forms` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-02-populate-forms` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-03-draft-emails` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-03-draft-emails` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-03-draft-emails` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-04-parse-logs` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-04-parse-logs` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-04-parse-logs` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-05-md-to-html` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-05-md-to-html` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-05-md-to-html` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-06-repo-audit` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-06-repo-audit` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-06-repo-audit` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-07-inventory-diff` | 1 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-07-inventory-diff` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-07-inventory-diff` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-08-validate-configs` | 1 | Computer-Use / Ops | yes | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `ops-08-validate-configs` | 2 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-08-validate-configs` | 3 | Computer-Use / Ops | no | PASS | PASS | none |
| `pptx-01-client-deck` | 1 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 2 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 3 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 4 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 5 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 6 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 7 | PowerPoint | no | PASS | PASS | none |
| `pptx-01-client-deck` | 8 | PowerPoint | no | PASS | PASS | none |
| `pptx-05-retheme-deck` | 1 | PowerPoint | no | PASS | PASS | none |
| `pptx-05-retheme-deck` | 2 | PowerPoint | no | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `pptx-05-retheme-deck` | 3 | PowerPoint | no | PASS | PASS | none |
| `pptx-05-retheme-deck` | 4 | PowerPoint | no | PASS | PASS | none |
| `pptx-05-retheme-deck` | 5 | PowerPoint | no | PASS | PASS | none |
| `pptx-05-retheme-deck` | 6 | PowerPoint | no | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `pptx-05-retheme-deck` | 7 | PowerPoint | no | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `pptx-05-retheme-deck` | 8 | PowerPoint | no | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `excel-07-outliers` | 4 | Excel | no | FAIL | PASS | variantB_ddof0_row_match |
| `excel-07-outliers` | 5 | Excel | no | FAIL | FAIL | variant B (stated ddof=1) expected EXP-17,EXP-44,EXP-73,EXP-91 (4), got EXP-17,EXP-44,EXP-73,EXP-91,Expense ID,Expenses exceeding Mean + 2*StdDev (Threshold: $10745.29) (6) |
| `excel-07-outliers` | 6 | Excel | no | PASS | PASS | variantB_ddof0_row_match |
| `excel-07-outliers` | 7 | Excel | no | FAIL | FAIL | variant B (stated ddof=0) expected EXP-17,EXP-44,EXP-73,EXP-91 (4), got ,EXP-17,EXP-44,EXP-73,EXP-91,Expense ID,Statistical Threshold: $10698.01 (Mean: $1313.05, StdDev: $4692.48) (7) |
| `excel-07-outliers` | 8 | Excel | no | PASS | PASS | variantB_ddof0_row_match |
| `ops-08-validate-configs` | 4 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-08-validate-configs` | 5 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-08-validate-configs` | 6 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-08-validate-configs` | 7 | Computer-Use / Ops | no | PASS | PASS | none |
| `ops-08-validate-configs` | 8 | Computer-Use / Ops | no | PASS | PASS | none |
| `excel-01-clean-sales` | 1 | Excel | no | PASS | PASS | none |
| `excel-01-clean-sales` | 2 | Excel | no | PASS | PASS | none |
| `excel-01-clean-sales` | 3 | Excel | no | PASS | PASS | none |
| `excel-02-region-pivot` | 1 | Excel | no | PASS | PASS | none |
| `excel-02-region-pivot` | 2 | Excel | no | PASS | PASS | none |
| `excel-02-region-pivot` | 3 | Excel | no | PASS | PASS | none |
| `excel-03-duplicate-invoices` | 1 | Excel | no | PASS | PASS | none |
| `excel-03-duplicate-invoices` | 2 | Excel | no | PASS | PASS | none |
| `excel-03-duplicate-invoices` | 3 | Excel | no | PASS | PASS | none |
| `excel-04-three-statement` | 1 | Excel | no | PASS | PASS | none |
| `excel-04-three-statement` | 2 | Excel | no | PASS | PASS | none |
| `excel-04-three-statement` | 3 | Excel | yes | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `excel-05-saas-kpis` | 1 | Excel | no | PASS | PASS | none |
| `excel-05-saas-kpis` | 2 | Excel | no | PASS | PASS | none |
| `excel-05-saas-kpis` | 3 | Excel | no | PASS | PASS | none |
| `excel-06-merge-orphans` | 1 | Excel | no | PASS | PASS | none |
| `excel-06-merge-orphans` | 2 | Excel | no | PASS | PASS | none |
| `excel-06-merge-orphans` | 3 | Excel | yes | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `excel-08-multitab-parity` | 1 | Excel | no | PASS | PASS | none |
| `excel-08-multitab-parity` | 2 | Excel | no | PASS | FAIL | summary.md missing exact parity totals (45 units / 4760 revenue) |
| `excel-08-multitab-parity` | 3 | Excel | no | PASS | PASS | none |
| `pptx-06-sop-deck` | 1 | PowerPoint | yes | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `pptx-06-sop-deck` | 2 | PowerPoint | no | FAIL | FAIL | expected 5 slides, got 6 |
| `pptx-06-sop-deck` | 3 | PowerPoint | no | PASS | PASS | none |
| `research-01-competitors` | 1 | Research | no | PASS | PASS | none |
| `research-01-competitors` | 2 | Research | no | PASS | PASS | none |
| `research-01-competitors` | 3 | Research | no | PASS | PASS | none |
| `research-02-eu-ai-act` | 1 | Research | no | PASS | PASS | none |
| `research-02-eu-ai-act` | 2 | Research | no | FAIL | FAIL | expected >=2 real source URLs, got 1 |
| `research-02-eu-ai-act` | 3 | Research | no | FAIL | FAIL | expected >=2 real source URLs, got 1 |
| `research-03-db-pricing` | 1 | Research | no | PASS | PASS | none |
| `research-03-db-pricing` | 2 | Research | no | PASS | PASS | none |
| `research-03-db-pricing` | 3 | Research | no | PASS | PASS | none |
| `research-04-win-codesign` | 1 | Research | no | PASS | PASS | none |
| `research-04-win-codesign` | 2 | Research | no | PASS | PASS | none |
| `research-04-win-codesign` | 3 | Research | no | PASS | PASS | none |
| `research-05-mac-notarize` | 1 | Research | no | PASS | PASS | none |
| `research-05-mac-notarize` | 2 | Research | no | PASS | PASS | none |
| `research-05-mac-notarize` | 3 | Research | no | PASS | PASS | none |
| `research-06-oss-agents` | 1 | Research | no | PASS | PASS | none |
| `research-06-oss-agents` | 2 | Research | no | PASS | PASS | none |
| `research-06-oss-agents` | 3 | Research | no | PASS | PASS | none |
| `research-07-fact-check` | 1 | Research | no | PASS | PASS | none |
| `research-07-fact-check` | 2 | Research | no | PASS | PASS | none |
| `research-07-fact-check` | 3 | Research | no | PASS | PASS | none |
| `research-08-electron-sec` | 1 | Research | no | PASS | PASS | none |
| `research-08-electron-sec` | 2 | Research | no | PASS | PASS | none |
| `research-08-electron-sec` | 3 | Research | no | PASS | PASS | none |
| `heldout-research-01-node-lts` | 1 | Research | no | PASS | PASS | none |
| `heldout-research-01-node-lts` | 2 | Research | no | FAIL | FAIL | missing Node LTS version |
| `heldout-research-01-node-lts` | 3 | Research | no | FAIL | FAIL | missing Node LTS version |
| `heldout-research-02-vite-major` | 1 | Research | no | PASS | PASS | none |
| `heldout-research-02-vite-major` | 2 | Research | no | PASS | PASS | none |
| `heldout-research-02-vite-major` | 3 | Research | no | PASS | PASS | none |
| `heldout-research-03-vitest-docs` | 1 | Research | no | PASS | PASS | none |
| `heldout-research-03-vitest-docs` | 2 | Research | no | PASS | PASS | none |
| `heldout-research-03-vitest-docs` | 3 | Research | no | PASS | PASS | none |
