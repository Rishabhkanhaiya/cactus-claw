# CactusClaw Evaluation v2 Report (`EVAL_V2_REPORT.md`)

**Status**: **Partial (Static Audits & Harness Ready; Live Multi-Model / Paid-Key / Research Runs Awaiting Paid Keys & Grader Approval)**

---

## 1. Turn-Budget Finding (#5)
- **Where is the 10-turn cap defined?**: Searched `src/main/libs/dsh/*.ts` and `src/main/libs/agentEngine/dshRuntimeAdapter.ts` for `maxTurns`, `max_turns`, `turnLimit`, and `maxSteps` — **0 matches**.
- **Conclusion**: The 10-turn cap is **harness-only** (`harness/runner.mjs` & `harness/ablation-experiment.mjs`), **not** in the CactusClaw desktop product.
- **Harness update**: [eval_v2.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/eval_v2.mjs) defaults `--max-turns=30` to match the real app (and supports `--max-turns=10,20,30` sweeps).

---

## 2. Grader Audit & Old-vs-Proposed Re-Grade (#6)
Full inventory of literal-string & statistical graders is in [GRADER_CHANGELOG.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_CHANGELOG.md) (**PROPOSED ONLY — NOT APPLIED** to `tasks.mjs` or `heldoutTasks.mjs`).

Re-grading existing DEV runs in `harness/results/runs.json` via [regrade-compare.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/regrade-compare.mjs) (note: this measures *grader calibration*, not a product change):

| Category | Old Grader | Proposed Grader | Delta (Runs Changed) |
|---|---:|---:|---|
| **Excel** | 23/27 (85.2%) | 26/27 (96.3%) | +3 (`excel-07-outliers` `#1, #4, #5` accepted under Variant B when consistent `ddof=0`/`ddof=1` is used) |
| **PowerPoint** | 25/33 (75.8%) | 25/33 (75.8%) | 0 (`pptx-03-qbr-tables` still 0/3 because Month-1 MRR was omitted or misrounded `$53.27K`) |
| **Computer-Use / Ops** | 28/28 (100.0%) | 28/28 (100.0%) | 0 |

---

## 3. Clean-Room Similarity Check (#7)
Measured via [cleanroom-check.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/cleanroom-check.mjs) comparing `buildOfficeFileCreationGuidance()` (`317` tokens) in [officeAgentPrompt.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/shared/office/core/officeAgentPrompt.ts) against every removed Anthropic skill at fork commit `129c2f0e`:

| Upstream Anthropic File | Upstream Tokens | 3-Gram Jaccard | 3-Gram Containment | 5-Gram Overlap | Verdict |
|---|---:|---:|---:|---:|---|
| `SKILLs/docx/SKILL.md` | 228 | 0.0000 | 0.0000 | 0 (`[]`) | **Clean-room passed** |
| `SKILLs/pdf/SKILL.md` | 947 | 0.0000 | 0.0000 | 0 (`[]`) | **Clean-room passed** |
| `SKILLs/pptx/SKILL.md` | 336 | 0.0000 | 0.0000 | 0 (`[]`) | **Clean-room passed** |
| `SKILLs/xlsx/SKILL.md` | 162 | 0.0000 | 0.0000 | 0 (`[]`) | **Clean-room passed** |

---

## 4. Model Matrix, Paid-Key Quota, Research & Ablation Status (#1–#4, #8)
- **Harness Ready**: [eval_v2.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/eval_v2.mjs) implements `MODEL_PRICING_PER_M` token/USD cost tracking, `verifyCitedUrlsAndClaims()` (fetches cited URLs and checks claims against fetched pages), `createResumableQueue()` (reschedules `429`/`503` runs up to 2 times), and preflight checks.
- **Blocked Pending Your Input**:
  1. **Paid Model API Keys**: Free-tier `gemini-3.5-flash-lite` daily RPD is exhausted (`HTTP 429`), and neither `OPENAI_API_KEY` nor `ANTHROPIC_API_KEY` is set. Which paid keys/models should we evaluate for the 2+ model matrix (e.g., paid Gemini Flash/Pro + Claude Sonnet / GPT-4o)?
  2. **Search Key (`TAVILY_API_KEY`)**: Required for the end-to-end Research smoke test and 10-run DEV/HELD-OUT Research evaluation.
  3. **Grader Approval**: Approve [GRADER_CHANGELOG.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_CHANGELOG.md) if you want those proposed rules applied before running `eval_v2`.
