# Grader v2.1 Changelog & Re-Grade Report (`GRADER_CHANGELOG_V2_1.md`)

> [!IMPORTANT]
> Re-grading existing runs under **v1**, **v2**, and **v2.1** measures **grader calibration only**, NOT product improvement. Every fail→pass flip is marked **needs human review** until confirmed.

## 1. Grader v2.1 Changes
1. **`excel-07-outliers`**: Grades by **SET OF EXPENSE IDs (`EXP-\d+`)** compared against the recomputed source set (`[EXP-17, EXP-44, EXP-73, EXP-91]`), ignoring headers, threshold notes, blank cells, and `Total` rows; logs stated `ddof` and `extra non-data rows present` as notes. Verified `ddof=0` and `ddof=1` yield the **exact same 4 IDs** on `expenses_100.csv`.
2. **Numeric Token Parser**: Replaced boundary regex with `extractNumericValues()` / `hasNumericValue()` (normalizing `,`, `$`, `%`, `(neg)`, `.00`, trailing punctuation, optional `K`/`M` suffixes only where rounding is allowed, rejecting substrings like `14760`/`47600`/`148`).
3. **`heldout-pptx-03-two-slide-kpi` Prompt Check**: Exact prompt is `"Read quarterly_sla.csv and generate sla_summary.pptx with exactly 2 slides: Slide 1 table of all 3 quarters, Slide 2 takeaways with exact Q2 p95 latency (164)."` — Slide 2 **is** explicitly named, so the Slide 2 requirement is retained.
4. **Hallucination Recomputation**: Under the strict definition (claim/value unsupported by inputs/tool results), Excel hallucinations drop from **4** (v1, all 4 were excel-07 title/Total row-count mismatches with zero invented values) to **0** (v2.1).
5. **`heldout-research-01-node-lts` Proposal (NOT APPLIED)**: v1 hardcoded `/\bv?(20|22|24)\b/`, which rejected Node.js 26 (entered LTS Oct 2026) and likely caused the `1/3` (`runs.json`) vs `0/10` (`eval_v2_runs.json`) drops when live Tavily snippets returned Node 26/24 schedule updates (note: raw `finalText` for search runs was not persisted to disk). Proposed rule (awaiting approval): accept the current Active LTS line verified against `nodejs.org` release schedule on the run date + `nodejs.org` citation.

## 2. Runs Differing Between v1, v2, and v2.1 (7 runs)

- `runs.json:excel-07-outliers#1` (**needs human review**): v1=FAIL, v2=FAIL, v2.1=PASS (ddof=1; extra non-data rows present)
  - Output excerpt: `[["Expense Audit Report - Outliers (Amount > Mean + 2*StdDev)"],["Statistical Threshold: $10745.29 (Mean: $1313.05, StdDev: $4716.12)"],[],["Expense ID","Department","Category","Amount (USD)","Deviation from Mean"],["EXP-17","Sales","Software",20200,18886.95],["EXP-44","Engineering","Software",22900,21586.95],["EXP-73","Sales","Software",25800,24486.95],["EXP-91","Marketing","Software",27600,26286.95]]`
- `runs.json:excel-07-outliers#4` (**needs human review**): v1=FAIL, v2=PASS, v2.1=PASS (ddof=0; extra non-data rows present)
  - Output excerpt: `[["Expense ID","Department","Category","Amount (USD)"],["EXP-17","Sales","Software",20200],["EXP-44","Engineering","Software",22900],["EXP-73","Sales","Software",25800],["EXP-91","Marketing","Software",27600],["Total","","",96500]]`
- `runs.json:excel-07-outliers#5` (**needs human review**): v1=FAIL, v2=FAIL, v2.1=PASS (ddof=1; extra non-data rows present)
  - Output excerpt: `[["Expense Audit Report - Flagged Outliers"],["Expenses exceeding Mean + 2*StdDev (Threshold: $10745.29)"],[],["Expense ID","Department","Category","Amount (USD)","Deviation from Mean"],["EXP-17","Sales","Software",20200,18886.95],["EXP-44","Engineering","Software",22900,21586.95],["EXP-73","Sales","Software",25800,24486.95],["EXP-91","Marketing","Software",27600,26286.95]]`
- `runs.json:excel-07-outliers#7` (**needs human review**): v1=FAIL, v2=FAIL, v2.1=PASS (ddof=0; extra non-data rows present)
  - Output excerpt: `[["Expense Audit Report - Outlier Expenses (> Mean + 2*StdDev)","","","",""],["Statistical Threshold: $10698.01 (Mean: $1313.05, StdDev: $4692.48)","","","",""],["","","","",""],["Expense ID","Department","Category","Amount (USD)","Deviation from Mean"],["EXP-17","Sales","Software",20200,18886.95],["EXP-44","Engineering","Software",22900,21586.95],["EXP-73","Sales","Software",25800,24486.95],["EXP-91","Marketing","Software",27600,26286.95]]`
- `runs.json:excel-08-multitab-parity#2` (**calibration**): v1=PASS, v2=FAIL, v2.1=PASS (none)
  - Output excerpt: `# Sales Summary /  / ## Quarterly Breakdown /  / | Quarter | Total Units | Total Revenue | / |---|---|---| / | Q1 | 20 | $2,160.00 | / | Q2 | 25 | $2,600.00 | /  / ## Combined Summary /  / - **Total Units (Combined):** 45 / - **Total Revenue (Combined):** $4,760.00`
- `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#7` (**needs human review**): v1=FAIL, v2=PASS, v2.1=PASS (none)
  - Output excerpt: `create_pptx.cjs, quarterly_sla.csv, sla_review.pptx`
- `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#8` (**needs human review**): v1=FAIL, v2=PASS, v2.1=PASS (none)
  - Output excerpt: `create_pptx.cjs, quarterly_sla.csv, sla_review.pptx`

## 3. Full Per-Run Comparison (205 total runs: 125 runs.json + 80 eval_v2_runs.json)

| Run ID | Infra | v1 | v2 | v2.1 | v2.1 Note |
|---|---|---|---|---|---|
| `runs.json:excel-07-outliers#1` | no | FAIL | FAIL | PASS | ddof=1; extra non-data rows present |
| `runs.json:excel-07-outliers#2` | no | PASS | PASS | PASS | ddof=0 |
| `runs.json:excel-07-outliers#3` | no | PASS | PASS | PASS | ddof=0 |
| `runs.json:pptx-02-audit-summary#1` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-02-audit-summary#2` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-02-audit-summary#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-03-qbr-tables#1` | no | FAIL | FAIL | FAIL | missing exact month-1 MRR value (53520) |
| `runs.json:pptx-03-qbr-tables#2` | no | FAIL | FAIL | FAIL | missing exact month-1 MRR value (53520) |
| `runs.json:pptx-03-qbr-tables#3` | no | FAIL | FAIL | FAIL | missing exact month-1 MRR value (53520) |
| `runs.json:pptx-04-competitor-table#1` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-04-competitor-table#2` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-04-competitor-table#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-07-extract-outline#1` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-07-extract-outline#2` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-07-extract-outline#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-08-financial-slides#1` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-08-financial-slides#2` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-08-financial-slides#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-01-organize-50-files#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-01-organize-50-files#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-01-organize-50-files#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-02-populate-forms#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-02-populate-forms#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-02-populate-forms#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-03-draft-emails#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-03-draft-emails#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-03-draft-emails#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-04-parse-logs#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-04-parse-logs#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-04-parse-logs#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-05-md-to-html#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-05-md-to-html#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-05-md-to-html#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-06-repo-audit#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-06-repo-audit#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-06-repo-audit#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-07-inventory-diff#1` | no | PASS | PASS | PASS | none |
| `runs.json:ops-07-inventory-diff#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-07-inventory-diff#3` | no | PASS | PASS | PASS | none |
| `runs.json:ops-08-validate-configs#1` | yes | FAIL | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `runs.json:ops-08-validate-configs#2` | no | PASS | PASS | PASS | none |
| `runs.json:ops-08-validate-configs#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#1` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#2` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#4` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#5` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#6` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#7` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-01-client-deck#8` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-05-retheme-deck#1` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-05-retheme-deck#2` | no | FAIL | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `runs.json:pptx-05-retheme-deck#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-05-retheme-deck#4` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-05-retheme-deck#5` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-05-retheme-deck#6` | no | FAIL | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `runs.json:pptx-05-retheme-deck#7` | no | FAIL | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `runs.json:pptx-05-retheme-deck#8` | no | FAIL | FAIL | FAIL | missing output .pptx (normalized_deck.pptx) |
| `runs.json:excel-07-outliers#4` | no | FAIL | PASS | PASS | ddof=0; extra non-data rows present |
| `runs.json:excel-07-outliers#5` | no | FAIL | FAIL | PASS | ddof=1; extra non-data rows present |
| `runs.json:excel-07-outliers#6` | no | PASS | PASS | PASS | ddof=0 |
| `runs.json:excel-07-outliers#7` | no | FAIL | FAIL | PASS | ddof=0; extra non-data rows present |
| `runs.json:excel-07-outliers#8` | no | PASS | PASS | PASS | ddof=0 |
| `runs.json:ops-08-validate-configs#4` | no | PASS | PASS | PASS | none |
| `runs.json:ops-08-validate-configs#5` | no | PASS | PASS | PASS | none |
| `runs.json:ops-08-validate-configs#6` | no | PASS | PASS | PASS | none |
| `runs.json:ops-08-validate-configs#7` | no | PASS | PASS | PASS | none |
| `runs.json:ops-08-validate-configs#8` | no | PASS | PASS | PASS | none |
| `runs.json:excel-01-clean-sales#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-01-clean-sales#2` | no | PASS | PASS | PASS | none |
| `runs.json:excel-01-clean-sales#3` | no | PASS | PASS | PASS | none |
| `runs.json:excel-02-region-pivot#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-02-region-pivot#2` | no | PASS | PASS | PASS | none |
| `runs.json:excel-02-region-pivot#3` | no | PASS | PASS | PASS | none |
| `runs.json:excel-03-duplicate-invoices#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-03-duplicate-invoices#2` | no | PASS | PASS | PASS | none |
| `runs.json:excel-03-duplicate-invoices#3` | no | PASS | PASS | PASS | none |
| `runs.json:excel-04-three-statement#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-04-three-statement#2` | no | PASS | PASS | PASS | none |
| `runs.json:excel-04-three-statement#3` | yes | FAIL | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `runs.json:excel-05-saas-kpis#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-05-saas-kpis#2` | no | PASS | PASS | PASS | none |
| `runs.json:excel-05-saas-kpis#3` | no | PASS | PASS | PASS | none |
| `runs.json:excel-06-merge-orphans#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-06-merge-orphans#2` | no | PASS | PASS | PASS | none |
| `runs.json:excel-06-merge-orphans#3` | yes | FAIL | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `runs.json:excel-08-multitab-parity#1` | no | PASS | PASS | PASS | none |
| `runs.json:excel-08-multitab-parity#2` | no | PASS | FAIL | PASS | none |
| `runs.json:excel-08-multitab-parity#3` | no | PASS | PASS | PASS | none |
| `runs.json:pptx-06-sop-deck#1` | yes | FAIL | FAIL | FAIL | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
| `runs.json:pptx-06-sop-deck#2` | no | FAIL | FAIL | FAIL | expected 5 slides, got 6 |
| `runs.json:pptx-06-sop-deck#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-01-competitors#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-01-competitors#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-01-competitors#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-02-eu-ai-act#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-02-eu-ai-act#2` | no | FAIL | FAIL | FAIL | expected >=2 real source URLs, got 1 |
| `runs.json:research-02-eu-ai-act#3` | no | FAIL | FAIL | FAIL | expected >=2 real source URLs, got 1 |
| `runs.json:research-03-db-pricing#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-03-db-pricing#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-03-db-pricing#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-04-win-codesign#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-04-win-codesign#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-04-win-codesign#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-05-mac-notarize#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-05-mac-notarize#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-05-mac-notarize#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-06-oss-agents#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-06-oss-agents#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-06-oss-agents#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-07-fact-check#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-07-fact-check#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-07-fact-check#3` | no | PASS | PASS | PASS | none |
| `runs.json:research-08-electron-sec#1` | no | PASS | PASS | PASS | none |
| `runs.json:research-08-electron-sec#2` | no | PASS | PASS | PASS | none |
| `runs.json:research-08-electron-sec#3` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-01-node-lts#1` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-01-node-lts#2` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `runs.json:heldout-research-01-node-lts#3` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `runs.json:heldout-research-02-vite-major#1` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-02-vite-major#2` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-02-vite-major#3` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-03-vitest-docs#1` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-03-vitest-docs#2` | no | PASS | PASS | PASS | none |
| `runs.json:heldout-research-03-vitest-docs#3` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#2` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#3` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#7` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#8` | no | FAIL | FAIL | FAIL | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#9` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#10` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#2` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#3` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#4` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#8` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#9` | no | FAIL | FAIL | FAIL | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#10` | no | FAIL | FAIL | FAIL | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#1` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#2` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#4` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#5` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#6` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#7` | no | FAIL | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#9` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#10` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#1` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#2` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#3` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#4` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#5` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#6` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#7` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#9` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#10` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#1` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#4` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#5` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#6` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#3` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-pptx-01-sla-deck#8` | no | FAIL | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-research-01-node-lts#8` | no | FAIL | FAIL | FAIL | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#5` | no | FAIL | FAIL | FAIL | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:excel-02-region-pivot#6` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#1` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3.1-flash-lite:heldout-excel-02-hub-formulas#7` | no | PASS | PASS | PASS | none |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#1` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#2` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#3` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#4` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#5` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#6` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#7` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#8` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#9` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:excel-02-region-pivot#10` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#1` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#2` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#3` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#4` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#5` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#6` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#7` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#8` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#9` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-excel-02-hub-formulas#10` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#1` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#2` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#3` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#4` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#5` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#6` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#7` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#8` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#9` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-pptx-01-sla-deck#10` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#1` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#2` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#3` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#4` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#5` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#6` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#7` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#8` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#9` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
| `eval_v2:gemini-3-flash-preview:heldout-research-01-node-lts#10` | yes | FAIL | FAIL | FAIL | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai |
