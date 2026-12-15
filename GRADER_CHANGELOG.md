# Grader Audit & Proposed Changelog (`GRADER_CHANGELOG.md`)

**Status**: **PROPOSED ONLY — NOT APPLIED** to `harness/tasks.mjs` or `harness/heldoutTasks.mjs` (awaiting approval).  
**Important**: Re-grading old runs under proposed rules measures *grader calibration*, **not** an improvement in the CactusClaw product.

---

## 1. Inventory of Literal-String & Strict Checks

| Task ID | Current Check | Issue / Strictness Assessment | Proposed Rule (Pending Approval) |
|---|---|---|---|
| `pptx-03-qbr-tables` | `!xmlText.includes('53520') && !xmlText.includes('53,520')` | Prompt says *"exact monthly MRR"*, so `53520` / `53,520` is justified when exact digits are requested; however, `$53.5K` / `$53.52K` was rejected in `run-1` and `run-3`. | Keep exact check for prompts requiring *"exact"*; add a separate non-exact variant accepting formatted `$53.5K` / `$53.52K` (within ±0.5% rounding). |
| `pptx-08-financial-slides` | `xmlText.includes('4,200,000') \|\| xmlText.includes('4.2M') \|\| xmlText.includes('4200000')` | Already accepts `4.2M` equivalent, but misses `$4.20M`. | Accept `$4.2M` / `$4.20M` / `4,200,000` / `4200000`. |
| `excel-08-multitab-parity` | `!md.includes('45') \|\| (!md.includes('4760') && !md.includes('4,760'))` | Prompt asks for *"exact total units and total revenue"* — keep exact check. | Keep exact. |
| `pptx-01-client-deck` | `!xmlText.includes('Kestrel Logistics')` | Case-sensitive literal match. | Case-insensitive match (`kestrel logistics`). |
| `pptx-02-audit-summary` | `!xmlText.includes('Northstar')` | Case-sensitive literal match. | Case-insensitive match (`northstar`). |
| `pptx-04-competitor-table` | `!xmlText.includes('CactusClaw')` | Case-sensitive literal match. | Case-insensitive match (`cactusclaw`). |
| `pptx-05-retheme-deck` | `!xmlText.includes('Regional Overview')` | Case-sensitive literal match. | Case-insensitive match (`regional overview`). |
| `pptx-06-sop-deck` | `!xmlText.includes('SHA-256') && !xmlText.includes('PKCE')` | Literal string check. | Case-insensitive (`sha-256` / `sha256` / `pkce`). |
| `pptx-07-extract-outline` | `!md.includes('Sample Slide 1') \|\| !md.includes('Sample Slide 5') \|\| !md.includes('Speaker note for slide 1')` | Too brittle on markdown heading wording (`Slide 1` vs `Sample Slide 1`). | Match `slide 1`, `slide 5`, and `verify q1 totals` (actual note content), case-insensitive. |
| `ops-03-draft-emails` | `content.includes('{{')` | Unreplaced mustache check — valid. | Keep as-is. |
| `ops-04-parse-logs` | `!raw.includes('ERR_DB_1') \|\| !raw.includes('ERR_DB_4')` | Valid exact error-code check. | Keep as-is. |
| `ops-06-repo-audit` | `!txt.includes('config.js') \|\| !txt.includes('missing-guide.md') \|\| !txt.includes('unused-banner.txt')` | Valid exact filename check. | Keep as-is. |
| `heldout-pptx-01-sla-deck` | `!xmlText.includes('99.94') \|\| (!xmlText.includes('1710') && !xmlText.includes('1,710'))` | Prompt explicitly asks for *"exact"* values — keep exact. | Keep exact. |
| `heldout-pptx-02-vendor-audit` | `!xmlText.includes('96.4') \|\| !xmlText.includes('48')` | Literal number check. | Accept `96.4%` / `96.4` and `48`. |
| `heldout-pptx-03-two-slide-kpi` | `!xmlText.includes('164')` | Prompt explicitly asks for *"exact"* Q2 p95 latency — keep exact. | Keep exact. |
| `excel-07-outliers` | `rows.length !== 4` | Prompt says `amount_usd > mean + 2*stddev` without specifying `ddof=1` vs `ddof=0` (population `n` yields 5/6 outliers, sample `n-1` yields 4, plus trailing `Total` rows were counted). | Split into **Variant A** (explicit `ddof=1`, expects `4`) and **Variant B** (unqualified definition: accept `4` (`ddof=1`) or `5`/`6` (`ddof=0`) if the workbook/script states its method and excludes trailing `Total` rows). |

---

## 2. Old vs. Proposed Grader Re-Grade on Existing `runs.json`

*(Populated by `node harness/regrade-compare.mjs` — see `EVAL_V2_REPORT.md`.)*
