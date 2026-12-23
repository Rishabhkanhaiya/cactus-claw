# Grader v2.2 Changelog & Hallucination Recomputation (`GRADER_CHANGELOG_V2_2.md`)

> Re-grading archived outputs measures **grader calibration only**, not product improvement. Every figure derived from `harness/results/runs.json` is **DEV-only**. Legacy `v1`, `v2`, and `v2.1` graders remain intact and callable.

## 1. What Changed in `v2.2`

1. Fixed the transposed expected month-1 MRR constant for `pptx-03-qbr-tables` in [gradersV2_2.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/gradersV2_2.mjs) from `53520` (incorrect literal in `harness/tasks.mjs:252-253`, `gradersV2.mjs:128`, and `gradersV2_1.mjs:131`) to `53270`, matching [quarterly_kpis.csv](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/fixtures/quarterly_kpis.csv#L2) (`2026-01,53270,6920,1650,425,159,0.78`) and [generate-fixtures.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/generate-fixtures.mjs#L80-L85) (`48000 + 6920 - 1650 = 53270`).
2. Added DrawingML table-cell extraction (`extractPptxTableCellTexts` parsing `<a:tbl>` / `<a:tc>` / `<a:p>` / `<a:t>`) in `gradersV2_2.mjs` so exact `53270` (e.g., `53,270` or `$53,270`) is verified inside a table cell while rounded summary figures (e.g., `$53.2K`, `$53.27K`, `$53.3K`) in prose remain allowed.
3. All other tasks delegate to `gradeTaskV2_1` (`harness/gradersV2_1.mjs`). `v1`, `v2`, and `v2.1` remain unchanged for reproducibility.

## 2. Re-Grade of `pptx-03-qbr-tables` (Runs 1–3, DEV-only, `gemini-2.5-flash`)

| Run | `v1` | `v2` | `v2.1` | `v2.2` | `hallucinated` (`v1` → `v2.2`) | Direct Table-Cell & Slide Evidence |
|---|---|---|---|---|---|---|
| `pptx-03-qbr-tables#1` | FAIL (`missing exact month-1 MRR value (53520)`) | FAIL | FAIL | **PASS** | `true` → **`false`** | `run-1/qbr_deck.pptx` Slide 4 `<a:tc>`: `"53,270"` (Slide 1 prose: `"from $53,270 in January"`) |
| `pptx-03-qbr-tables#2` | FAIL (`missing exact month-1 MRR value (53520)`) | FAIL | FAIL | **PASS** | `true` → **`false`** | `run-2/qbr_deck.pptx` Slide 5 `<a:tc>`: `"$53,270"` (Slide 2 prose: `"$53.2K"` / `"$53.27K"`) |
| `pptx-03-qbr-tables#3` | FAIL (`missing exact month-1 MRR value (53520)`) | FAIL | FAIL | **PASS** | `true` → **`false`** | `run-3/qbr_deck.pptx` Slide 5 `<a:tc>`: `"$53,270"` (Slide 2 prose: `"from $53.3K in January"`) |

## 3. Recomputed Hallucination Counts Across Reports (DEV-only)

| Report / Dataset | PowerPoint (`pptx-03` resolved by `v2.2`) | Excel (`excel-07` 4 flips pending Step 4 review) | Research | Ops | Total |
|---|---|---|---|---|---|
| `RELIABILITY_REPORT_v1_raw.md` (96 initial runs under `v1`, `gemini-2.5-flash`) | `3` (all `pptx-03#1..3`, false positive from `53520` bug; corrected = **`0`**) | `1` (`excel-07` in 3-run `v1` batch; see Step 4 review) | `0` | `0` | `4` raw (`1` after `pptx-03` fix, pending `excel-07` review) |
| `RELIABILITY_REPORT.md` & `EVAL_REPORT.md` (`116` DEV runs under `v1` before `v2.2`) | `3` (`pptx-03#1..3`) | `4` (`excel-07#1,#4,#5,#7`) | `0` | `0` | `7` (`v1`) |
| **Canonical `runs.json` under `v2.2`** (`116` DEV runs, separated by model in reports) | **`0`** (`-3`: `pptx-03#1..3` cleared) | **`0` under `v2.2`** (`4` `v1`-flagged `excel-07` runs flip `FAIL -> PASS` via `v2.1` delegation, **pending human review**; `4` if rejected) | **`0`** | **`0`** | **`0` (`4` if Step 4 review rejects `excel-07` flips)** |
| `DIAGNOSIS_REPORT.md` (audited on `develop`) | **`0`** (updated from `3` to `0`) | `4` under `v1` (`0` under `v2.1`/`v2.2`, pending human review) | `0` | `0` | `0` (`v2.2`, pending `excel-07` sign-off) |
| `GRADER_CHANGELOG_V2_1.md` (lines 304–306) | `3` unreviewed in `v2.1` → **`0`** in `v2.2` | `0` supported in checked flagged rows (`excel-07#1,#4,#5,#7`, pending sign-off) | N/A | `0` | **`0`** across reviewed PowerPoint + Excel rows (`v2.2`) |
