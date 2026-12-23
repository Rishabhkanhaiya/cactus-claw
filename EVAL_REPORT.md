# CactusClaw DEV vs HELD-OUT Evaluation Report (`EVAL_REPORT.md`)

**Generated**: 2026-12-15T22:50:30.415Z  
**Total Runs**: 169 (DEV=140, HELD-OUT=29)  
**Verdict Rule**: 95% Wilson CI lower bound with minimum 20 valid runs: Not ready if <20 valid runs or Wilson lower bound <70.0%; Sell with human review if >=20 valid runs and lower bound 70.0%–89.9% (or >=90% with hallucinations/pending review); Sell with spot checks if >=20 valid runs, lower bound >=90.0%, 0 hallucinations, and 0 pending human reviews.  
**Cohort Rule**: Tables below never mix models, grader versions, or git commits (4 separate cohort(s) from [runs.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/results/runs.json)).

## 1. Side-by-Side Category Comparison (95% Wilson CI, Separated by Model, Grader & Commit)

### Cohort: `gemini-2.5-flash` · Grader `v2.2` · Commit `287017529` · DSH `0.2.2-rc.5` (2026-12-15, 33 runs, **DEV + HELD-OUT**)

| Category | Split | Model | Grader | Commit | Date(s) | Coverage | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Hallucinations | Task Failures | Verdict | Overfitting Check |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| **Excel** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | undated | 0/3 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **PowerPoint** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | undated | 0/5 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **Research** | DEV | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 8/8 | 22/24 (91.7% [74.2%–97.7%]) | 0 | 22/24 (91.7% [74.2%–97.7%]) | 2 | 0 | **Sell with human review** | OK |
| **Research** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 | 7/9 (77.8% [45.3%–93.7%]) | 0 | 7/9 (77.8% [45.3%–93.7%]) | 2 | 0 | **Not ready (<20 valid runs)** | OK |
| **Computer-Use / Ops** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | undated | 0/3 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |

### Cohort: `gemini-2.5-flash` · Grader `v2.3` · Commit `83eaab6ac` · DSH `0.2.2-rc.5` (2026-12-15, 76 runs, **DEV-only**)

| Category | Split | Model | Grader | Commit | Date(s) | Coverage | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Hallucinations | Task Failures | Verdict | Overfitting Check |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| **Excel** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 1/8 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **PowerPoint** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 7/8 | 24/25 (96.0% [80.5%–99.3%]) | 0 | 24/25 (96.0% [80.5%–99.3%]) | 0 | 1 | **Sell with human review** | No held-out runs in this commit cohort |
| **Research** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 | 0/0 (N/A) | 24 | 0/24 (0.0% [0.0%–13.8%]) | 0 | 0 | **Invalid (infra/quota error)** | No held-out runs in this commit cohort |
| **Computer-Use / Ops** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 | 23/23 (100.0% [85.7%–100.0%]) | 1 | 23/24 (95.8% [79.8%–99.3%]) | 0 | 0 | **Sell with human review** | No held-out runs in this commit cohort |

### Cohort: `gemini-3.5-flash-lite` · Grader `v2.2` · Commit `959301517` · DSH `0.2.2-rc.5` (2026-12-15, 20 runs, **HELD-OUT**)

| Category | Split | Model | Grader | Commit | Date(s) | Coverage | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Hallucinations | Task Failures | Verdict | Overfitting Check |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| **Excel** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | undated | 0/3 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **PowerPoint** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | 2026-12-15 | 2/5 | 19/19 (100.0% [83.2%–100.0%]) | 1 | 19/20 (95.0% [76.4%–99.1%]) | 0 | 0 | **Not ready (<20 valid runs)** | OK |
| **Research** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | undated | 0/3 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **Computer-Use / Ops** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | undated | 0/3 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |

### Cohort: `gemini-3.5-flash-lite` · Grader `v2.3` · Commit `83eaab6ac` · DSH `0.2.2-rc.5` (2026-12-15, 40 runs, **DEV-only**)

| Category | Split | Model | Grader | Commit | Date(s) | Coverage | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Hallucinations | Task Failures | Verdict | Overfitting Check |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|---|
| **Excel** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 | 24/24 (100.0% [86.2%–100.0%]) | 2 | 24/26 (92.3% [75.9%–97.9%]) | 0 | 0 | **Sell with human review** | No held-out runs in this commit cohort |
| **PowerPoint** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 2/8 | 4/8 (50.0% [21.5%–78.5%]) | 1 | 4/9 (44.4% [18.9%–73.3%]) | 0 | 4 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **Research** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | undated | 0/8 | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |
| **Computer-Use / Ops** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 1/8 | 5/5 (100.0% [56.6%–100.0%]) | 0 | 5/5 (100.0% [56.6%–100.0%]) | 0 | 0 | **Not ready (<20 valid runs)** | No held-out runs in this commit cohort |

## 2. Per-Task Breakdown (Separated by Model, Grader & Commit)

### Tasks: `gemini-2.5-flash` · Grader `v2.2` · Commit `287017529` (2026-12-15)

| Task ID | Split | Category | Model | Grader | Commit | Date(s) | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| `research-01-competitors` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-02-eu-ai-act` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 1/3 (33.3% [6.1%–79.2%]) | 0 | 1/3 | 2 | 0 |
| `research-03-db-pricing` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-04-win-codesign` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-05-mac-notarize` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-06-oss-agents` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-07-fact-check` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-08-electron-sec` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `heldout-research-01-node-lts` | HELD-OUT | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 1/3 (33.3% [6.1%–79.2%]) | 0 | 1/3 | 2 | 0 |
| `heldout-research-02-vite-major` | HELD-OUT | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `heldout-research-03-vitest-docs` | HELD-OUT | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |

### Tasks: `gemini-2.5-flash` · Grader `v2.3` · Commit `83eaab6ac` (2026-12-15)

| Task ID | Split | Category | Model | Grader | Commit | Date(s) | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| `excel-07-outliers` | DEV | Excel | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-02-audit-summary` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-03-qbr-tables` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-04-competitor-table` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-07-extract-outline` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-08-financial-slides` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-01-competitors` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-02-eu-ai-act` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-03-db-pricing` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-04-win-codesign` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-05-mac-notarize` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-06-oss-agents` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-07-fact-check` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `research-08-electron-sec` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 0/0 (N/A) | 3 | 0/3 | 0 | 0 |
| `ops-01-organize-50-files` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-02-populate-forms` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-03-draft-emails` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-04-parse-logs` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-05-md-to-html` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-06-repo-audit` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-07-inventory-diff` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-08-validate-configs` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 2/2 (100.0% [34.2%–100.0%]) | 1 | 2/3 | 0 | 0 |
| `pptx-01-client-deck` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 (100.0% [67.6%–100.0%]) | 0 | 8/8 | 0 | 0 |
| `pptx-05-retheme-deck` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 1/2 (50.0% [9.5%–90.5%]) | 0 | 1/2 | 0 | 1 |

### Tasks: `gemini-3.5-flash-lite` · Grader `v2.2` · Commit `959301517` (2026-12-15)

| Task ID | Split | Category | Model | Grader | Commit | Date(s) | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| `heldout-pptx-04-retheme-playbook` | HELD-OUT | PowerPoint | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | 2026-12-15 | 10/10 (100.0% [72.2%–100.0%]) | 0 | 10/10 | 0 | 0 |
| `heldout-pptx-05-incident-runbook` | HELD-OUT | PowerPoint | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | 2026-12-15 | 9/9 (100.0% [70.1%–100.0%]) | 1 | 9/10 | 0 | 0 |

### Tasks: `gemini-3.5-flash-lite` · Grader `v2.3` · Commit `83eaab6ac` (2026-12-15)

| Task ID | Split | Category | Model | Grader | Commit | Date(s) | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| `pptx-05-retheme-deck` | DEV | PowerPoint | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/6 (50.0% [18.8%–81.2%]) | 0 | 3/6 | 0 | 3 |
| `excel-07-outliers` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 5/5 (100.0% [56.6%–100.0%]) | 0 | 5/5 | 0 | 0 |
| `ops-08-validate-configs` | DEV | Computer-Use / Ops | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 5/5 (100.0% [56.6%–100.0%]) | 0 | 5/5 | 0 | 0 |
| `excel-01-clean-sales` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-02-region-pivot` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-03-duplicate-invoices` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-04-three-statement` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 2/2 (100.0% [34.2%–100.0%]) | 1 | 2/3 | 0 | 0 |
| `excel-05-saas-kpis` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-06-merge-orphans` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 2/2 (100.0% [34.2%–100.0%]) | 1 | 2/3 | 0 | 0 |
| `excel-08-multitab-parity` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-06-sop-deck` | DEV | PowerPoint | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 1/2 (50.0% [9.5%–90.5%]) | 1 | 1/3 | 0 | 1 |

---

## Appendix A. Historical `v1` Baseline Numbers (Pre-Calibration Reference)

Retained strictly for audit traceability; do not combine with calibrated grader cohorts above.

### Historical `v1`: `gemini-2.5-flash` · Commit `83eaab6ac` (2026-12-15, 76 runs, DEV)

| Category | Split | Model | Grader | Commit | Date | Valid Unassisted | Infra Errors | End-User Pass | Hallucinations (v1) | Task Failures (v1) |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| **Excel** | DEV | `gemini-2.5-flash` | `v1` | `83eaab6ac` | 2026-12-15 | 2/3 | 0 | 2/3 | 1 | 0 |
| **PowerPoint** | DEV | `gemini-2.5-flash` | `v1` | `83eaab6ac` | 2026-12-15 | 21/25 | 0 | 21/25 | 3 | 1 |
| **Research** | DEV | `gemini-2.5-flash` | `v1` | `83eaab6ac` | 2026-12-15 | 0/0 | 24 | 0/24 | 0 | 0 |
| **Computer-Use / Ops** | DEV | `gemini-2.5-flash` | `v1` | `83eaab6ac` | 2026-12-15 | 23/23 | 1 | 23/24 | 0 | 0 |

### Historical `v1`: `gemini-3.5-flash-lite` · Commit `83eaab6ac` (2026-12-15, 40 runs, DEV)

| Category | Split | Model | Grader | Commit | Date | Valid Unassisted | Infra Errors | End-User Pass | Hallucinations (v1) | Task Failures (v1) |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| **Excel** | DEV | `gemini-3.5-flash-lite` | `v1` | `83eaab6ac` | 2026-12-15 | 21/24 | 2 | 21/26 | 3 | 0 |
| **PowerPoint** | DEV | `gemini-3.5-flash-lite` | `v1` | `83eaab6ac` | 2026-12-15 | 4/8 | 1 | 4/9 | 0 | 4 |
| **Computer-Use / Ops** | DEV | `gemini-3.5-flash-lite` | `v1` | `83eaab6ac` | 2026-12-15 | 5/5 | 0 | 5/5 | 0 | 0 |

### Historical `v1`: `gemini-3.5-flash-lite` · Commit `959301517` (2026-12-15, 20 runs, HELD-OUT)

| Category | Split | Model | Grader | Commit | Date | Valid Unassisted | Infra Errors | End-User Pass | Hallucinations (v1) | Task Failures (v1) |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| **PowerPoint** | HELD-OUT | `gemini-3.5-flash-lite` | `v1` | `959301517` | 2026-12-15 | 19/19 | 1 | 19/20 | 0 | 0 |

