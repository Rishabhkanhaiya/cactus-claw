# CactusClaw Evaluation v2 Report (`EVAL_V2_REPORT.md`)

**Branch**: `diag/root-cause-analysis`  
**Status**: **Research & `gemini-3.1-flash-lite` Matrix Complete; 2nd Paid Model & Grader Approval Pending**

---

## 1. Model Matrix & Cost per Task (`--max-turns=30`, `temperature=0.2`)

| Model | Task ID (Split) | Valid Pass (95% Wilson CI) | Infra / Timeout | End-User Success Rate (95% CI) | Avg Cost / Run |
|---|---|---:|---:|---:|---:|
| `gemini-3.1-flash-lite` | `excel-02-region-pivot` (DEV) | **8/8 (100.0% [67.6%–100.0%])** | 2 | 8/10 (80.0% [49.0%–94.3%]) | $0.00433 |
| `gemini-3.1-flash-lite` | `heldout-excel-02-hub-formulas` (HELD-OUT) | **8/8 (100.0% [67.6%–100.0%])** | 2 | 8/10 (80.0% [49.0%–94.3%]) | $0.00090 |
| `gemini-3.1-flash-lite` | `heldout-pptx-01-sla-deck` (HELD-OUT) | **8/8 (100.0% [67.6%–100.0%])** | 2 | 8/10 (80.0% [49.0%–94.3%]) | $0.00059 |
| `gemini-3.1-flash-lite` | `heldout-research-01-node-lts` (HELD-OUT) | 0/10 (0.0% [0.0%–27.8%]) | 0 | 0/10 (0.0% [0.0%–27.8%]) | $0.00040 |
| `gemini-3-flash-preview` | All 4 tasks above | 0/0 (N/A) | 40 (`HTTP 429`) | 0/40 (0.0% [0.0%–8.8%]) | $0.00000 |

- **DEV vs. HELD-OUT Overfitting Check (`gemini-3.1-flash-lite`)**: Excel DEV `8/8 (100.0%)` vs Excel HELD-OUT `8/8 (100.0%)` — **no overfitting** on the formula-workbook tasks.

---

## 2. Live Research Evaluation (`Tavily` + `gemini-3.1-flash-lite`, `runs.json`)
- **Smoke Test**: Passed (`[preflight] gemini-3.1-flash-lite: OK`, `[preflight] Tavily: OK`).
- **DEV Research (`research-01..08`, 24 runs)**: **22/24 (91.7% [74.2%–97.7%])** valid & end-user, `0` infra errors, avg latency `8.9s` (`research-02-eu-ai-act#2,#3` cited 1 URL instead of `>=2`).
- **HELD-OUT Research (`heldout-research-01..03`, 9 runs)**: **7/9 (77.8% [45.3%–93.7%])** valid & end-user, `0` infra errors (`heldout-research-01-node-lts#2,#3` omitted Node LTS version; `heldout-research-02` & `heldout-research-03` passed `3/3`).

---

## 3. Turn-Budget Finding (#5)
- Searched `src/main/libs/dsh/*.ts` and `dshRuntimeAdapter.ts` for `maxTurns`, `max_turns`, `turnLimit`, `maxSteps` — **0 matches**.
- **Conclusion**: The 10-turn cap was **harness-only**, not in the CactusClaw desktop product. `eval_v2.mjs` defaults to `--max-turns=30`.

---

## 4. Grader Audit & Old-vs-Proposed Re-Grade (#6)
See [GRADER_CHANGELOG.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_CHANGELOG.md) (**PROPOSED ONLY — NOT APPLIED**). Re-grading existing DEV runs (grader calibration, not product change):
- **Excel**: `23/27 (85.2%)` → `26/27 (96.3%)` (`+3` on `excel-07-outliers` accepting consistent `ddof=0`/`ddof=1`).
- **PowerPoint**: `25/33 (75.8%)` → `25/33 (75.8%)` (`pptx-03` remains `0/3`).
- **Computer-Use / Ops**: `28/28 (100.0%)` → `28/28 (100.0%)`.

---

## 5. Clean-Room Similarity Check (#7)
Compared `buildOfficeFileCreationGuidance()` (`317` tokens) against all 4 removed Anthropic `SKILLs/{docx,pdf,pptx,xlsx}/SKILL.md` from fork commit `129c2f0e` via [cleanroom-check.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/cleanroom-check.mjs): **0.0000 3-gram Jaccard / containment and `[]` 5-gram overlap** across all 4 files.

---

## 6. Needed From You to Complete 2nd Model & Full Ablation
1. **Paid model key** (paid Gemini / OpenAI / Anthropic) for the 2nd model in the matrix & 3-arm ablation without `429` exhaustion.
2. **Approval of [GRADER_CHANGELOG.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_CHANGELOG.md)** before applying proposed grader rules.
