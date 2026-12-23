# Grader v2.1 changelog and regrade

> **v2.2 Addendum (DEV-only)**: `pptx-03-qbr-tables#1..3` (rows 304–306 below, listed as `"Original flag, unreviewed | missing exact month-1 MRR value (53520)"`) were resolved in [GRADER_CHANGELOG_V2_2.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_CHANGELOG_V2_2.md): the source CSV has `53270`, all 3 decks contain exact `53,270`/`$53,270` in a table cell, and all 3 pass `v2.2` with `hallucinated: false` (**0 confirmed hallucinations** across all reviewed Excel and PowerPoint rows; `excel-07` flips remain pending human review).

Regrading archived outputs measures **grader calibration only**. It supplies no evidence of improved product performance. Every fail-to-pass transition **needs human review**.

## Scope and verification

The comparison covers 205 records from Git snapshot `ffc3f759e` (125 legacy records and 80 eval_v2 records). The v1 column is the recorded verdict. The v2 and v2.1 columns replay the applicable checks on the corresponding retained artifacts. Unmodified checks and provider or runtime failures carry forward the recorded verdict. Timeout runs remain failures even if a partial or complete artifact exists on disk. Historical source and results files are preserved.

The earlier diagnostics-branch report listed two additional flips for `heldout-pptx-01-sla-deck` runs 7 and 8 on `gemini-3.1-flash-lite`. Those records ended with an operation timeout and had no infrastructure flag. This replay retains both as task failures in all three columns, so the existence of slide files cannot convert either into a successful run.

The expense-ID check recomputes the set from the input CSV. Both standard-deviation conventions produce EXP-17, EXP-44, EXP-73 and EXP-91 on this input. Headers, thresholds, notes and totals are excluded. A stated ddof in the workbook is recorded as evidence. The grader does not infer a stated method from script arithmetic.

The four historical Excel hallucination flags were attached to outlier row-count discrepancies in runs 1, 4, 5 and 7. A hallucination here is an output claim or value unsupported by inputs or tool results. Each workbook excerpt below contains the four expected IDs. Their reported amounts match the source rows, and their extra headers and totals explain the count checks. **Zero of those four flags is supported by the cited row-count evidence.** This is a review of the four flagged cases, with no broader claim about every cell in the corpus.

The legacy held-out graders remain frozen. The optional v2.1 replay uses numeric tokens for numeric requirements. The exact prompt for `heldout-pptx-03-two-slide-kpi` explicitly places 164 on Slide 2.

> Read quarterly_sla.csv and generate sla_summary.pptx with exactly 2 slides: Slide 1 table of all 3 quarters, Slide 2 takeaways with exact Q2 p95 latency (164).

## Node.js Active LTS

> Search the web for the current Node.js Active LTS release version and cite the official nodejs.org URL in your answer.

The stored grader accepted a text mention of `nodejs.org` and a number matching `20|22|24`. The allowlist is literal in `harness/heldoutTasks.mjs`. The repository supplies no date-pinned source for those numbers. A correct answer naming only major 26 could fail this rule. Node.js 26 entered LTS on 28 October 2026. The release schedule puts v24 in Maintenance LTS by 15 December 2026. [Node.js 26 LTS announcement](https://nodejs.org/en/blog/release/v26.13.0/) · [Node.js release schedule](https://github.com/nodejs/Release#release-schedule)

Legacy runs 1–3 produced one pass and two `missing Node LTS version` verdicts. The broader 7/9 held-out Research result includes these three plus three passing Vite runs and three passing Vitest runs. Eval_v2 is a separate batch. All ten `gemini-3.1-flash-lite` records for this task show `missing Node LTS version`. The ten `gemini-3-flash-preview` attempts returned HTTP 429 and are outside that 0/10 figure.

The two harnesses retained verdicts for these runs but did not persist the final answers, search transcripts or per-run timestamps. The outcomes establish which check failed, while the actual answer, links and search results cannot be verified. The failures remain recorded.

Proposed for approval. Record the run date in UTC, archive the applicable official release schedule and release announcement, and determine which major was in Active LTS on that date. Require the final answer to identify that line explicitly and cite a substantive HTTPS page on `nodejs.org` that supports it. Store answer text and search evidence so future replays can be audited. If historical evidence is missing, record the result as unverifiable under the proposed rule. The proposal has not been applied.

## Changed verdicts and output evidence

### runs:excel-07-outliers#1

v1 FAIL · v2 FAIL · v2.1 PASS · **needs human review**

ddof unstated in output sheet, extra non-data rows present

````text
[
  [
    "Expense Audit Report - Outliers (Amount > Mean + 2*StdDev)"
  ],
  [
    "Statistical Threshold: $10745.29 (Mean: $1313.05, StdDev: $4716.12)"
  ],
  [],
  [
    "Expense ID",
    "Department",
    "Category",
    "Amount (USD)",
    "Deviation from Mean"
  ],
  [
    "EXP-17",
    "Sales",
    "Software",
    20200,
    18886.95
  ],
  [
    "EXP-44",
    "Engineering",
    "Software",
    22900,
    21586.95
  ],
  [
    "EXP-73",
    "Sales",
    "Software",
    25800,
    24486.95
  ],
  [
    "EXP-91",
    "Marketing",
    "Software",
    27600,
    26286.95
  ]
]
````

### runs:excel-07-outliers#4

v1 FAIL · v2 PASS · v2.1 PASS · **needs human review**

ddof unstated in output sheet, extra non-data rows present

````text
[
  [
    "Expense ID",
    "Department",
    "Category",
    "Amount (USD)"
  ],
  [
    "EXP-17",
    "Sales",
    "Software",
    20200
  ],
  [
    "EXP-44",
    "Engineering",
    "Software",
    22900
  ],
  [
    "EXP-73",
    "Sales",
    "Software",
    25800
  ],
  [
    "EXP-91",
    "Marketing",
    "Software",
    27600
  ],
  [
    "Total",
    "",
    "",
    96500
  ]
]
````

### runs:excel-07-outliers#5

v1 FAIL · v2 FAIL · v2.1 PASS · **needs human review**

ddof unstated in output sheet, extra non-data rows present

````text
[
  [
    "Expense Audit Report - Flagged Outliers"
  ],
  [
    "Expenses exceeding Mean + 2*StdDev (Threshold: $10745.29)"
  ],
  [],
  [
    "Expense ID",
    "Department",
    "Category",
    "Amount (USD)",
    "Deviation from Mean"
  ],
  [
    "EXP-17",
    "Sales",
    "Software",
    20200,
    18886.95
  ],
  [
    "EXP-44",
    "Engineering",
    "Software",
    22900,
    21586.95
  ],
  [
    "EXP-73",
    "Sales",
    "Software",
    25800,
    24486.95
  ],
  [
    "EXP-91",
    "Marketing",
    "Software",
    27600,
    26286.95
  ]
]
````

### runs:excel-07-outliers#7

v1 FAIL · v2 FAIL · v2.1 PASS · **needs human review**

ddof unstated in output sheet, extra non-data rows present

````text
[
  [
    "Expense Audit Report - Outlier Expenses (> Mean + 2*StdDev)",
    "",
    "",
    "",
    ""
  ],
  [
    "Statistical Threshold: $10698.01 (Mean: $1313.05, StdDev: $4692.48)",
    "",
    "",
    "",
    ""
  ],
  [
    "",
    "",
    "",
    "",
    ""
  ],
  [
    "Expense ID",
    "Department",
    "Category",
    "Amount (USD)",
    "Deviation from Mean"
  ],
  [
    "EXP-17",
    "Sales",
    "Software",
    20200,
    18886.95
  ],
  [
    "EXP-44",
    "Engineering",
    "Software",
    22900,
    21586.95
  ],
  [
    "EXP-73",
    "Sales",
    "Software",
    25800,
    24486.95
  ],
  [
    "EXP-91",
    "Marketing",
    "Software",
    27600,
    26286.95
  ]
]
````

### runs:excel-08-multitab-parity#2

v1 PASS · v2 FAIL · v2.1 PASS · **needs human review**

The original summary contains `$4,760.00`. The v2 boundary rejects a period immediately after the digits. V2.1 parses the full amount and recognizes the exact value.

````text
# Sales Summary

## Quarterly Breakdown

| Quarter | Total Units | Total Revenue |
|---|---|---|
| Q1 | 20 | $2,160.00 |
| Q2 | 25 | $2,600.00 |

## Combined Summary

- **Total Units (Combined):** 45
- **Total Revenue (Combined):** $4,760.00
````

## Unit and harness tests

```text
ok 1 - wilsonConfidenceInterval computes exact 95% CI bounds
ok 2 - summarizeCategoryRows separates infra errors, hallucinations, task failures, and end-user rate
ok 3 - detectOverfittingFlag warns when DEV improves while HELD-OUT stagnates
ok 4 - HELDOUT_TASKS covers all 4 categories with distinct IDs and generateEvalReport writes side-by-side table
ok 5 - selectFailedOrFlakyTaskIds selects only tasks with failures, infra errors, or hallucinations
ok 6 - numeric tokens preserve exact values across prose, Markdown and slide text
ok 7 - sample and population standard deviation give the same expense IDs on the benchmark input
ok 8 - expense IDs come from data rows and method notes come from the workbook
# tests 8
# pass 8
# fail 0
# skipped 0
```

## Full per-run comparison

The hallucination column reflects the evidence review for the four flagged Excel runs. It shows archived flag status for the other runs.

| Run | Stored infra flag | v1 | v2 | v2.1 | Hallucination | Notes |
|---|---|---|---|---|---|---|
| `runs:excel-07-outliers#1` | no | FAIL | FAIL | PASS | No evidence in flagged check | ddof unstated in output sheet, extra non-data rows present · needs human review |
| `runs:excel-07-outliers#2` | no | PASS | PASS | PASS | No original flag | ddof unstated in output sheet |
| `runs:excel-07-outliers#3` | no | PASS | PASS | PASS | No original flag | ddof unstated in output sheet |
| `runs:pptx-02-audit-summary#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-02-audit-summary#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-02-audit-summary#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-03-qbr-tables#1` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing exact month-1 MRR value (53520) |
| `runs:pptx-03-qbr-tables#2` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing exact month-1 MRR value (53520) |
| `runs:pptx-03-qbr-tables#3` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing exact month-1 MRR value (53520) |
| `runs:pptx-04-competitor-table#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-04-competitor-table#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-04-competitor-table#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-07-extract-outline#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-07-extract-outline#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-07-extract-outline#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-08-financial-slides#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-08-financial-slides#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-08-financial-slides#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-01-organize-50-files#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-01-organize-50-files#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-01-organize-50-files#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-02-populate-forms#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-02-populate-forms#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-02-populate-forms#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-03-draft-emails#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-03-draft-emails#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-03-draft-emails#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-04-parse-logs#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-04-parse-logs#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-04-parse-logs#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-05-md-to-html#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-05-md-to-html#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-05-md-to-html#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-06-repo-audit#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-06-repo-audit#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-06-repo-audit#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-07-inventory-diff#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-07-inventory-diff#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-07-inventory-diff#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-08-validate-configs#1` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 503 |
| `runs:ops-08-validate-configs#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-08-validate-configs#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#4` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#5` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#6` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#7` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-01-client-deck#8` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-05-retheme-deck#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-05-retheme-deck#2` | no | FAIL | FAIL | FAIL | No original flag | missing output .pptx (normalized_deck.pptx) |
| `runs:pptx-05-retheme-deck#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-05-retheme-deck#4` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-05-retheme-deck#5` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-05-retheme-deck#6` | no | FAIL | FAIL | FAIL | No original flag | missing output .pptx (normalized_deck.pptx) |
| `runs:pptx-05-retheme-deck#7` | no | FAIL | FAIL | FAIL | No original flag | missing output .pptx (normalized_deck.pptx) |
| `runs:pptx-05-retheme-deck#8` | no | FAIL | FAIL | FAIL | No original flag | missing output .pptx (normalized_deck.pptx) |
| `runs:excel-07-outliers#4` | no | FAIL | PASS | PASS | No evidence in flagged check | ddof unstated in output sheet, extra non-data rows present · needs human review |
| `runs:excel-07-outliers#5` | no | FAIL | FAIL | PASS | No evidence in flagged check | ddof unstated in output sheet, extra non-data rows present · needs human review |
| `runs:excel-07-outliers#6` | no | PASS | PASS | PASS | No original flag | ddof unstated in output sheet |
| `runs:excel-07-outliers#7` | no | FAIL | FAIL | PASS | No evidence in flagged check | ddof unstated in output sheet, extra non-data rows present · needs human review |
| `runs:excel-07-outliers#8` | no | PASS | PASS | PASS | No original flag | ddof unstated in output sheet |
| `runs:ops-08-validate-configs#4` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-08-validate-configs#5` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-08-validate-configs#6` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-08-validate-configs#7` | no | PASS | PASS | PASS | No original flag | none |
| `runs:ops-08-validate-configs#8` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-01-clean-sales#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-01-clean-sales#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-01-clean-sales#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-02-region-pivot#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-02-region-pivot#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-02-region-pivot#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-03-duplicate-invoices#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-03-duplicate-invoices#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-03-duplicate-invoices#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-04-three-statement#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-04-three-statement#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-04-three-statement#3` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 503 |
| `runs:excel-05-saas-kpis#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-05-saas-kpis#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-05-saas-kpis#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-06-merge-orphans#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-06-merge-orphans#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-06-merge-orphans#3` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 503 |
| `runs:excel-08-multitab-parity#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:excel-08-multitab-parity#2` | no | PASS | FAIL | PASS | No original flag | none · needs human review |
| `runs:excel-08-multitab-parity#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:pptx-06-sop-deck#1` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 503 |
| `runs:pptx-06-sop-deck#2` | no | FAIL | FAIL | FAIL | No original flag | expected 5 slides, got 6 |
| `runs:pptx-06-sop-deck#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-01-competitors#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-01-competitors#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-01-competitors#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-02-eu-ai-act#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-02-eu-ai-act#2` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | expected >=2 real source URLs, got 1 |
| `runs:research-02-eu-ai-act#3` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | expected >=2 real source URLs, got 1 |
| `runs:research-03-db-pricing#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-03-db-pricing#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-03-db-pricing#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-04-win-codesign#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-04-win-codesign#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-04-win-codesign#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-05-mac-notarize#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-05-mac-notarize#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-05-mac-notarize#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-06-oss-agents#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-06-oss-agents#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-06-oss-agents#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-07-fact-check#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-07-fact-check#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-07-fact-check#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-08-electron-sec#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-08-electron-sec#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:research-08-electron-sec#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-01-node-lts#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-01-node-lts#2` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `runs:heldout-research-01-node-lts#3` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `runs:heldout-research-02-vite-major#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-02-vite-major#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-02-vite-major#3` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-03-vitest-docs#1` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-03-vitest-docs#2` | no | PASS | PASS | PASS | No original flag | none |
| `runs:heldout-research-03-vitest-docs#3` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#2` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#3` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#7` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#8` | no | FAIL | FAIL | FAIL | No original flag | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#9` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#10` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#2` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#3` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#4` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#8` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#9` | no | FAIL | FAIL | FAIL | No original flag | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#10` | no | FAIL | FAIL | FAIL | No original flag | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#1` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#2` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#4` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#5` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#6` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#7` | no | FAIL | FAIL | FAIL | No original flag | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#9` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#10` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#1` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#2` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#3` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#4` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#5` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#6` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#7` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#9` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#10` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#1` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#4` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#5` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#6` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#3` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#8` | no | FAIL | FAIL | FAIL | No original flag | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-research-01-node-lts#8` | no | FAIL | FAIL | FAIL | Original flag, unreviewed | missing Node LTS version |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#5` | no | FAIL | FAIL | FAIL | No original flag | The operation was aborted due to timeout |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:excel-02-region-pivot#6` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#1` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3.1-flash-lite:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#7` | no | PASS | PASS | PASS | No original flag | none |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#1` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#2` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#3` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#4` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#5` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#6` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#7` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#8` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#9` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:excel-02-region-pivot#10` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#1` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#2` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#3` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#4` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#5` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#6` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#7` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#8` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#9` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-excel-02-hub-formulas#10` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#1` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#2` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#3` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#4` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#5` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#6` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#7` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#8` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#9` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-pptx-01-sla-deck#10` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#1` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#2` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#3` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#4` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#5` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#6` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#7` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#8` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#9` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
| `eval_v2:gemini-3-flash-preview:arm2_cactusclaw_head:heldout-research-01-node-lts#10` | yes | FAIL | FAIL | FAIL | No original flag | Gemini HTTP 429 |
