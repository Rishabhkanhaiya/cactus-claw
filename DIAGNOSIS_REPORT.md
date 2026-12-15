# CactusClaw Root-Cause Diagnosis Report (`DIAGNOSIS_REPORT.md`)

**Branch**: `diag/root-cause-analysis`  
**Upstream Fork Commit**: `129c2f0e83e9bdc46fb06c1f61e492a113a9c9d8` (`upstream/main`, NetEase Youdao LobsterAI)  
**Commits Since Fork**: 54  
**Scope**: History & license audit, controlled ablation experiments, failed transcript audit, and headless Univer formula-engine probe (zero product code modified on this branch).

---

## 1. Part A — Fork History & License Classification

### 1.1 Exact Changes Since Fork (`129c2f0e83e9bdc46fb06c1f61e492a113a9c9d8`)
| Change Group | Files / Areas Changed | Summary | Impact on Agent Capability |
|---|---|---|---|
| **Removed / Replaced Skills** | `SKILLs/docx`, `SKILLs/pdf`, `SKILLs/pptx`, `SKILLs/xlsx`, `SKILLs/baidu-drive`, `SKILLs/connector-{dingtalk,feishu,wecom}`, `SKILLs/pkulaw` | Removed Anthropic skills (Step A) and China-only connectors/skills (Phase 4). | **High** for Office creation (`xlsx`/`pptx` guidance removed without replacement until `officeAgentPrompt.ts` update). |
| **Prompt Changes** | `src/shared/office/core/officeAgentPrompt.ts` | Added `buildOfficeFileCreationGuidance()` (single-pass inspection, `exceljs` formulas, `pptxgenjs` layout/shape rules, verify-before-finishing, deterministic metrics). `coworkSystemPrompt.ts` unchanged from fork. | **Positive** — addresses missing Office skill guidance without copying proprietary text. |
| **Tool / Feature Flags / Security** | `src/shared/featureFlags.ts`, `src/main/ipcHandlers/dshHost/handlers.ts`, `src/main/main.ts`, `src/main/computerUse/computerUseRuntime.ts` | Disabled Expert Plaza & online store tabs in release; hardened `openExternalSafely` & CSP; removed `nosdn.127.net` runtime URLs. | **Neutral** on local agent tasks. |
| **Model & Provider Defaults** | `src/shared/providers/constants.ts`, `server/api/proxy/routes.ts` | Removed `LobsteraiServer` and China-only provider presets; added SaaS AI proxy + `/v1/ai/search` (Tavily) + task-kind timeouts & jittered retries. | **High** for Research (no default search key configured locally). |
| **DSH Version, Office Bridge, Limits, Compaction** | `package.json` (`dsh-runtime-0.2.2-rc.1`), `src/main/office/core/officeAgentBridge.ts`, `src/renderer/services/office/sheet/sheetAgentOperations.ts` (`MAX_EDIT_REPLY_CELLS = 200`) | **Unchanged** from upstream fork commit `129c2f0e`. | **None** (not a regression from fork). |
| **Evaluation Harness** | `harness/*`, `RELIABILITY_REPORT*.md`, `EVAL_REPORT.md` | Added 32 DEV + 12 HELD-OUT tasks, Wilson CIs, and `ablation-experiment.mjs`. | Measurement only. |

### 1.2 License Audit of Upstream Files Absent from CactusClaw
| Upstream Skill / Directory | License in `129c2f0e` | Commercial Status | Decision |
|---|---|---|---|
| `SKILLs/docx`, `SKILLs/pdf`, `SKILLs/pptx`, `SKILLs/xlsx` | **© 2025 Anthropic, PBC. All rights reserved** (Anthropic Terms of Service) | **Not MIT / Not redistributable** | **Must NOT copy** into CactusClaw; replace with minimal CactusClaw-authored MIT skills. |
| `SKILLs/baidu-drive` | **Apache-2.0** | Permissive (China-only service) | Keep removed. |
| `SKILLs/connector-dingtalk`, `connector-feishu`, `connector-wecom`, `pkulaw` | No standalone `LICENSE` file in skill dir; China-only third-party CLIs/DB | Unclear / China-only | Keep removed. |

---

## 2. Part B — Hypotheses, Controlled Experiments & Verdicts

Controlled ablation script: [ablation-experiment.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/ablation-experiment.mjs) (`gemini-3.5-flash-lite`, `temperature=0.2`, 10 runs/task/arm) combined with measured DEV runs ([runs.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/results/runs.json)).

| # | Hypothesis | Evidence | Measured Effect (95% Wilson CI) | Verdict |
|---|---|---|---|---|
| **H1** | Free-tier Gemini API keys have 0 quota for `googleSearch` grounding, causing all Research runs to fail at ~60.6s | `runs.json`: 24/24 Research runs threw `Gemini HTTP 429 RESOURCE_EXHAUSTED` across 4 attempts (`3 × 20s` backoff = `60.6s`). | DEV Research: `0/0` valid (`24` infra errors), End-User `0/24 (0.0% [0.0%–13.8%])`; Ablation `heldout-pptx-01`: `10/10` HTTP 429 once daily RPD exhausted. | **Confirmed** |
| **H2** | Removing Anthropic `SKILLs/xlsx` left the agent using SheetJS `aoa_to_sheet()`, which drops/stringifies formulas | `excel-04/run-1`: `B6` stored `{t:'s', v:'=B4*B5'}`; `excel-02/run-1`: `Summary!B3:C8` dropped (`0` formulas). Switching to `exceljs` + `ExcelJS` validation fixed `excel-02..05`. | DEV Excel jumped from `13/29 (44.8% [28.4%–62.5%])` (v1/SheetJS) to `23/27 (85.2% [67.5%–94.1%])` (`exceljs`, End-User `23/29 = 79.3%`). | **Confirmed** |
| **H3** | `gemini-3.5-flash-lite` can write SheetJS direct-cell formulas (`{f:...}`) even without `exceljs`, though less reliably on unseen tasks | `arm1_upstream_fork` (SheetJS only, no `exceljs` guidance) in `ablation_runs.json`: `excel-02` passed `10/10`, `heldout-excel-02` passed `5/7` valid (`5/10` end-user, `2` missed `SUMIF`/`COUNTIF`, `3` HTTP 429). | `arm1` DEV `excel-02`: `100.0% [72.2%–100.0%]`; `arm1` HELD-OUT `heldout-excel-02`: `71.4% [35.9%–91.8%]` valid (`50.0% [23.7%–76.3%]` end-user). | **Confirmed (partial)** |
| **H4** | `pptx-05` failed due to filename mismatch | Inspected `run-2, 6, 7, 8`: **no** `.pptx` output was created; `run-7` wrote `rebuild_deck.cjs` on turn 10 and hit the 10-turn cap before executing it. | DEV `pptx-05`: `4/8 (50.0% [21.5%–78.5%])`. | **Rejected** (real turn-budget exhaustion, not filename bug) |
| **H5** | `pptx-06` failed due to `pptxgenjs` API misuse (`'LAYOUT_169'`, `pres.ShapeType`) & unrequested cover slide | `run-8/generate_presentation.cjs` threw `UNKNOWN-LAYOUT` & `Missing/Invalid shape parameter`. After API hints, `run-2` still added an extra cover slide (`6` vs `5`). | DEV `pptx-06`: `1/2` valid (`50.0%`), `1/3` end-user (`1` HTTP 503). | **Confirmed** |
| **H6** | Live `arm2_cactusclaw_head` vs `arm3_placeholder_skill` ablation | `arm2` hit `HTTP 429` daily RPD exhaustion on run `#1..#5` before completing; `arm3` did not run. | `0/0` valid on `arm2`/`arm3` in `ablation_runs.json`. | **Inconclusive** (quota exhausted) |

---

## 3. Part C — Harness Validity & Failed Transcript Audit

### 3.1 Classification of Failing Tasks (3 Failed Runs Audited per Task)
- **`excel-07-outliers` (`4/8`)**: **Ambiguous task wording + model inconsistency**. `run-1` & `run-5` used sample stddev (`n-1`), `run-4` used population stddev (`n`); prompt did not specify `ddof=0` vs `ddof=1` or exclude trailing summary rows.
- **`pptx-03-qbr-tables` (`0/3`)**: **Grader too strict + rounding**. `run-1` & `run-3` read `53520` from CSV and formatted it as `$53.5K` (failing `xmlText.includes('53520')`); `run-2` rounded/misread `$53.27K`.
- **`pptx-05-retheme-deck` (`4/8`)**: **Turn-budget exhaustion**. Agent spent 8–10 turns writing 4–5 separate inspection `.cjs` scripts before executing rebuild.
- **`pptx-06-sop-deck` (`1/2` valid)**: **Missing `pptxgenjs` API doc (`UNKNOWN-LAYOUT`) + unrequested cover slide (`6` vs `5`)**.
- **`Research` (`0/0` valid, `24` infra errors)**: **Infra/quota error (`HTTP 429` on `googleSearch`)**.

### 3.2 Tool-Path Gap (Real User vs. Harness)
- **Harness**: executes Node scripts via `run_node` (`exceljs`/`xlsx`/`pptxgenjs`).
- **Desktop app**: routes live edits through `OfficeAgentBridge` → `sheetAgentOperations.ts` (UniverJS, `MAX_EDIT_REPLY_CELLS = 200`), **while shell-written `.xlsx` files bypass `OfficeFileStore` and Univer completely**. Therefore, harness script-write results directly measure the shell/file-creation path, not the live Univer editor path.

---

## 4. Ranked Root Causes & General Fixes

1. **Free-tier Search & Model Quota (`HTTP 429`/`503`)** — **Fix**: `TAVILY_API_KEY` via `POST /v1/ai/search` + jittered retry backoff + `provider_unavailable` vs `agent_failed` separation (helps **All 4 categories**).
2. **Missing MIT-Safe Office Creation & Formula Guidance (post-Step A removal of Anthropic skills)** — **Fix**: `buildOfficeFileCreationGuidance()` + `verifyOutputFile` checklist + `exceljs` (helps **Excel, PowerPoint, Ops**).
3. **Multi-Script Inspection Exhausting Turn Budgets** — **Fix**: Single-pass inspection instruction + budget-aware nudges (helps **PowerPoint, Excel**).
4. **Ambiguous Statistical/Formatting Specifications & Strict Literal Graders** — **Fix**: `deterministicAnalysis.ts` explicit definitions + `verifyOutputFile` source-value tracing (helps **Excel, PowerPoint**).

---

## 5. What Could Not Be Tested and Why
- **Full `arm2` & `arm3` live ablation (60 runs)**: Free-tier Gemini `gemini-3.5-flash-lite` daily RPD quota was exhausted during `arm1`/`arm2` (`HTTP 429`).
- **All 24 DEV + 3 HELD-OUT Research tasks**: `googleSearch` grounding returns `HTTP 429` without billing, and `TAVILY_API_KEY` is not yet set.
- **Live Electron `OfficeAgentBridge` UI path**: Requires a running Electron + Univer renderer window and was not driven headlessly.

---

## 6. Pending Excel Recalculation Plan — Required Additions & Univer Probe

1. **Workspace Finalizer Requirement**: Verification **must** run in a post-turn finalizer that snapshots workspace `.xlsx` files before the turn and checks **every** `.xlsx` created or modified during the task (diffing before/after file paths, sizes, and mtimes), because agent scripts can write files directly to disk bypassing `OfficeFileStore` and shell wrappers.
2. **Headless Univer Formula Engine Probe (`@univerjs/core`, `@univerjs/sheets`, `@univerjs/engine-formula`)**:
   - **Observed result**: All three packages load and instantiate `new Univer()` in Node.js without a browser DOM. However, registering `UniverFormulaEnginePlugin` + `UniverSheetsPlugin` and calling `createUnit(...)` left formula cells (`=SUM(A1:B1)`, `=SUMIF(A2:A3,"North",B2:B3)`) **unevaluated** (`{"f":"=SUM(A1:B1)"}` with no computed `v:`) because Univer requires explicit `CalculateFormulaService` / `@univerjs/sheets-formula` execution wiring.
   - **Conclusion**: Do **not** assume Univer works out of the box as a headless LibreOffice fallback; keep LibreOffice (`soffice --headless`) as the primary recalculation engine, and only use Univer if we separately wire and parity-test `CalculateFormulaService`.
