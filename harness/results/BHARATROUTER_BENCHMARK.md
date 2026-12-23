# BharatRouter Capability Benchmark (Stage 1 + Stage 2)

**Purpose:** Cost-efficient screening and expanded capability evaluation on BharatRouter models using unmodified `harness/tasks.mjs` fixtures and `gradeTaskV2_3` (`n = 1` per model × task; expanded screening cohort, not final 95% confidence-interval certification).

**Stage 1 Tasks (1 representative task per category, all 6 active models):**
- **Excel:** `excel-02-region-pivot`
- **PowerPoint:** `pptx-01-client-deck`
- **Research:** `research-01-competitors` (live Tavily search + `web_fetch`; graded on `finalText` reply)
- **Ops:** `ops-01-organize-50-files`

## Stage 1 Results Matrix

| Model | Excel | PowerPoint | Research | Ops | Pass Rate | Total Cost | Verdict |
|---|---|---|---|---|---:|---:|---|
| **`gemma-4-26b-a4b-it`** | PASS (65s, ₹0.48) | PASS (39s, ₹0.14) | PASS (4.2s, ₹0.23) | FAIL (`bad folder name 2025-02-02`, ₹0.08) | **3/4 (75%)** | **₹0.93** | **Best overall value** — cheapest, 0 infra errors, only model to pass Research |
| **`kimi-k2.7-code`** | PASS (34s, ₹3.84) | PASS (28s, ₹1.83) | FAIL (16-turn loop, 39 tools, ₹35.48) | PASS (20s, ₹2.38) | **3/4 (75%)** | **₹43.53** | **Best for Excel/PPTX/Ops** — 0 infra errors; do not use for un-capped Research |
| **`gpt-oss-20b`** | PASS (13s, ₹0.43) | PASS (5.9s, ₹0.16) | FAIL (hit 16-turn cap, ₹1.31) | PASS* (HTTP 400 parse err on turn 9 after creating dir, ₹0.16) | **3/4 (75%)** | **₹2.05** | Fast & cheap, but Groq tool-call JSON parse errors occur |
| **`qwen3.6-35b-a3b`** | PASS (76s, ₹2.44) | PASS (67s, ₹1.92) | FAIL (0 URLs in reply, ₹1.49) | FAIL (`bad folder name 2025-02-02`, ₹1.07) | **2/4 (50%)** | **₹6.92** | Dominated by `gemma-4-26b-a4b-it` on both cost and pass rate |
| **`gpt-oss-120b`** | FAIL (HTTP 400 bad tool JSON, ₹0.02) | PASS (5.3s, ₹0.16) | *not re-run* | FAIL (HTTP 400 bad tool JSON, ₹0.03) | **1/3 (33%)** | **₹0.21** | Unreliable for multi-step agent tool calling (Groq JSON parse errors on 2/3 runs) |
| **`kimi-k3.1-pro`** | PASS (148s, ₹12.82) | FAIL (timeout 94s, ₹0.20) | *stopped early* | *stopped early* | **1/2 (50%)** | **₹13.02** | Stopped early — 25× costlier and 2× slower than Gemma on Excel |

---

## Stage 2 Expanded Benchmark (11 New Tasks × 2 Winning Models)

**Date:** `2026-12-20` · **Grader:** `v2.3` · **Raw JSON:** `harness/results/bharatrouter_stage2.json` · **Research turn cap:** `10`

### Stage 2 Summary

| Model | Excel | PowerPoint | Research | Ops | Pass Rate | Infra Errors | Avg Time | Total Cost |
|---|---|---|---|---|---:|---:|---:|---:|
| **`gemma-4-26b-a4b-it`** | **3/3** | **3/3** | **1/2** | **3/3** | **10/11 (91%)** | 0 | **38.2s** | **₹2.60 (~$0.031)** |
| **`kimi-k2.7-code`** | **3/3** | **3/3** | **1/2** | **3/3** | **10/11 (91%)** | 0 | **43.5s** | **₹73.60 (~$0.866)** |

### Stage 2 Per-Task Results

| Category | Task ID | `gemma-4-26b-a4b-it` | `kimi-k2.7-code` |
|---|---|---|---|
| Excel | `excel-01-clean-sales` | PASS (99.6s, 10 turns, ₹0.5186) | PASS (117.8s, 16 turns, ₹19.3445) |
| Excel | `excel-03-duplicate-invoices` | PASS (45.4s, 7 turns, ₹0.1545) | PASS (23.4s, 10 turns, ₹4.7016) |
| Excel | `excel-04-three-statement` | PASS (92.6s, 8 turns, ₹0.5472) | PASS (99.2s, 16 turns, ₹15.8168) |
| PowerPoint | `pptx-02-audit-summary` | PASS (49.5s, 10 turns, ₹0.4120) | PASS (16.0s, 6 turns, ₹1.3210) |
| PowerPoint | `pptx-03-qbr-tables` | PASS (37.0s, 8 turns, ₹0.3061) | PASS (32.2s, 5 turns, ₹2.3193) |
| PowerPoint | `pptx-08-financial-slides` | PASS (22.4s, 8 turns, ₹0.1867) | PASS (49.4s, 7 turns, ₹4.7811) |
| Research | `research-02-eu-ai-act` | **FAIL** (`expected >=2 real source URLs, got 0`; 18.3s, 3 turns, ₹0.0977) | PASS (81.7s, 10 turns, ₹17.3181) |
| Research | `research-03-db-pricing` | PASS (9.9s, 2 turns, ₹0.0693) | **FAIL** (`expected >=4 real source URLs, got 0`; 23.2s, 4 turns, ₹4.1590) |
| Ops | `ops-02-populate-forms` | PASS (15.6s, 9 turns, ₹0.1196) | PASS (14.5s, 10 turns, ₹1.5973) |
| Ops | `ops-04-parse-logs` | PASS (8.0s, 6 turns, ₹0.0601) | PASS (8.1s, 5 turns, ₹0.5573) |
| Ops | `ops-07-inventory-diff` | PASS (22.0s, 7 turns, ₹0.1235) | PASS (12.5s, 8 turns, ₹1.6796) |

---

## Combined Stage 1 + Stage 2 Scoreboard (15 Distinct Tasks)

| Model | Excel | PowerPoint | Research | Ops | Combined Pass Rate | Total Cost (15 tasks) | Cost Ratio |
|---|---|---|---|---|---:|---:|---:|
| **`gemma-4-26b-a4b-it`** | **4/4 (100%)** | **4/4 (100%)** | **2/3 (67%)** | **3/4 (75%)** | **13/15 (87%)** | **₹3.53 (~$0.042)** | **1×** |
| **`kimi-k2.7-code`** | **4/4 (100%)** | **4/4 (100%)** | **1/3 (33%)** | **4/4 (100%)** | **13/15 (87%)** | **₹117.13 (~$1.38)** | **33.2×** |

### Failure Summary Across All 15 Tasks
- **`gemma-4-26b-a4b-it` (2 failures):**
  - `ops-01-organize-50-files` (Stage 1): created folder named `2025-02-02` instead of expected folder name.
  - `research-02-eu-ai-act` (Stage 2): stopped at 3 turns with `expected >=2 real source URLs, got 0`.
- **`kimi-k2.7-code` (2 failures):**
  - `research-01-competitors` (Stage 1): hit 16-turn loop with 39 tool calls (₹35.48).
  - `research-03-db-pricing` (Stage 2): stopped at 4 turns with `expected >=4 real source URLs, got 0`.

## Recommended Routing Strategy
1. **Primary Default (`free` / `pro` / `team` + Research):** **`gemma-4-26b-a4b-it`** — tied `kimi-k2.7-code` at **13/15 (87%)**, ran **faster** on Stage 2 (`38.2s` vs `43.5s` avg), scored **higher on Research (2/3 vs 1/3)**, had **0 infra errors**, and cost **33× less** (`₹3.53` vs `₹117.13` across all 15 tasks).
2. **Optional Specialist (`pro` / `team` — Excel, PowerPoint, Ops):** **`kimi-k2.7-code`** — perfect **12/12** across Excel (4/4), PowerPoint (4/4), and Ops (4/4) with zero tool-call parse errors. Do **not** route open-ended Research tasks to it (expensive loops and lower pass rate).
3. **Avoid as default:** `gpt-oss-120b` / `gpt-oss-20b` (Groq tool-call JSON parse HTTP 400s), `kimi-k3.1-pro` (slow & expensive), `qwen3.6-35b-a3b` (dominated by Gemma on both cost and pass rate).

## Caveat
Both Stage 1 and Stage 2 are **`n = 1` per task/model** screening cohorts (15 distinct tasks total for the 2 winners, grader `v2.3`). Before publishing formal SLA pass-rate guarantees, run a multi-rep (`n = 5`–`10`) cohort across DEV and held-out tasks with the final production prompt/skill bundle.
