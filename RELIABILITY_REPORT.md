# CactusClaw Capability-Reliability Report (`RELIABILITY_REPORT.md`)

**Generated**: 2026-12-15T22:50:30.410Z  
**Total Runs in Canonical Results File**: 169 (DEV=140, HELD-OUT=29; append-only verified)  
**Default Grader Version**: `v2.2`  
**Verdict Rule**: 95% Wilson CI lower bound with minimum 20 valid runs: Not ready if <20 valid runs or Wilson lower bound <70.0%; Sell with human review if >=20 valid runs and lower bound 70.0%–89.9% (or >=90% with hallucinations/pending review); Sell with spot checks if >=20 valid runs, lower bound >=90.0%, 0 hallucinations, and 0 pending human reviews.  
**Cohort & Segment Rule**: Every table shows `Model`, `Grader`, `Commit`, `Date`, and `Split`. Runs are NEVER aggregated across models, grader versions, or commits (4 separate cohort(s)). Segment Readiness tables are computed **only from complete cohorts** (same model, same commit, all tasks in every needed category present); incomplete cohorts are explicitly marked **Incomplete**.

---

## Cohort: `gemini-2.5-flash` · Grader `v2.2` · Commit `287017529` · DSH `0.2.2-rc.5` (2026-12-15, 33 runs, **DEV + HELD-OUT**)

### Category Summary & Verdicts

| Category | Split | Model | Grader | Commit | Date | Tasks Covered | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Avg Latency | Hallucinations | Task Failures | Verdict |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Research** | DEV | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 8/8 | 22/24 (91.7% [74.2%–97.7%]) | 0 | 22/24 (91.7% [74.2%–97.7%]) | 8.9s | 2 | 0 | **Sell with human review** |
| **Research** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | 3/3 | 7/9 (77.8% [45.3%–93.7%]) | 0 | 7/9 (77.8% [45.3%–93.7%]) | 8.5s | 2 | 0 | **Not ready (<20 valid runs)** |

#### Common Failure Modes by Category
- **Research**: expected >=2 real source URLs, got 1 (2x); missing Node LTS version (2x)

### Segment Readiness Mapping (DEV · Commit `287017529`)

| Target Segment | Split | Model | Grader | Commit | Core Categories Needed | Cohort Status / Verdict | Spot-Check Ready | Human-Review Ready | Not Ready |
|---|---|---|---|---|---|---|---|---|---|
| **Small Business Owners** | DEV | `gemini-2.5-flash` | `v2.2` | `287017529` | Computer-Use / Ops, Research | **Incomplete (missing tasks in: Computer-Use / Ops 0/8)** | None | None | None |
| **Marketing Agencies** | DEV | `gemini-2.5-flash` | `v2.2` | `287017529` | Research, Excel | **Incomplete (missing tasks in: Excel 0/8)** | None | None | None |
| **Startup Founders** | DEV | `gemini-2.5-flash` | `v2.2` | `287017529` | Research, PowerPoint | **Incomplete (missing tasks in: PowerPoint 0/8)** | None | None | None |
| **Consultants / Analysts** | DEV | `gemini-2.5-flash` | `v2.2` | `287017529` | Excel, PowerPoint, Research | **Incomplete (missing tasks in: Excel 0/8, PowerPoint 0/8)** | None | None | None |

### Segment Readiness Mapping (HELD-OUT · Commit `287017529`)

| Target Segment | Split | Model | Grader | Commit | Core Categories Needed | Cohort Status / Verdict | Spot-Check Ready | Human-Review Ready | Not Ready |
|---|---|---|---|---|---|---|---|---|---|
| **Small Business Owners** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | Computer-Use / Ops, Research | **Incomplete (missing tasks in: Computer-Use / Ops 0/3)** | None | None | None |
| **Marketing Agencies** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | Research, Excel | **Incomplete (missing tasks in: Excel 0/3)** | None | None | None |
| **Startup Founders** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | Research, PowerPoint | **Incomplete (missing tasks in: PowerPoint 0/5)** | None | None | None |
| **Consultants / Analysts** | HELD-OUT | `gemini-2.5-flash` | `v2.2` | `287017529` | Excel, PowerPoint, Research | **Incomplete (missing tasks in: Excel 0/3, PowerPoint 0/5)** | None | None | None |

### Per-Task Breakdown (Commit `287017529`)

| Task ID | Split | Category | Model | Grader | Commit | Date | Turn Cap | Valid Pass (95% CI) | Infra | Avg Time | Failure / Notes |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `research-01-competitors` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 7.9s | All valid runs passed |
| `research-02-eu-ai-act` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 1/3 (33.3% [6.1%–79.2%]) | 0 | 13.3s | expected >=2 real source URLs, got 1 |
| `research-03-db-pricing` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 7.9s | All valid runs passed |
| `research-04-win-codesign` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 12.2s | All valid runs passed |
| `research-05-mac-notarize` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 5.1s | All valid runs passed |
| `research-06-oss-agents` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 6.7s | All valid runs passed |
| `research-07-fact-check` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 10.8s | All valid runs passed |
| `research-08-electron-sec` | DEV | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 7.4s | All valid runs passed |
| `heldout-research-01-node-lts` | HELD-OUT | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 1/3 (33.3% [6.1%–79.2%]) | 0 | 10.6s | missing Node LTS version |
| `heldout-research-02-vite-major` | HELD-OUT | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 6.8s | All valid runs passed |
| `heldout-research-03-vitest-docs` | HELD-OUT | Research | `gemini-2.5-flash` | `v2.2` | `287017529` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 8.1s | All valid runs passed |

---

## Cohort: `gemini-2.5-flash` · Grader `v2.3` · Commit `83eaab6ac` · DSH `0.2.2-rc.5` (2026-12-15, 76 runs, **DEV-only**)

### Category Summary & Verdicts

| Category | Split | Model | Grader | Commit | Date | Tasks Covered | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Avg Latency | Hallucinations | Task Failures | Verdict |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Excel** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 1/8 | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 (100.0% [43.8%–100.0%]) | 25.3s | 0 | 0 | **Not ready (<20 valid runs)** |
| **PowerPoint** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 7/8 | 24/25 (96.0% [80.5%–99.3%]) | 0 | 24/25 (96.0% [80.5%–99.3%]) | 32.8s | 0 | 1 | **Sell with human review** |
| **Research** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 | 0/0 (N/A) | 24 | 0/24 (0.0% [0.0%–13.8%]) | 60.7s | 0 | 0 | **Invalid (infra/quota error)** |
| **Computer-Use / Ops** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 | 23/23 (100.0% [85.7%–100.0%]) | 1 | 23/24 (95.8% [79.8%–99.3%]) | 25.0s | 0 | 0 | **Sell with human review** |

#### Common Failure Modes by Category
- **Excel**: None observed
- **PowerPoint**: missing output .pptx (normalized_deck.pptx) (1x)
- **Computer-Use / Ops**: None observed

### Segment Readiness Mapping (DEV · Commit `83eaab6ac`)

| Target Segment | Split | Model | Grader | Commit | Core Categories Needed | Cohort Status / Verdict | Spot-Check Ready | Human-Review Ready | Not Ready |
|---|---|---|---|---|---|---|---|---|---|
| **Small Business Owners** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | Computer-Use / Ops, Research | **Not ready** | None | Computer-Use / Ops | Research |
| **Marketing Agencies** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | Research, Excel | **Incomplete (missing tasks in: Excel 1/8)** | None | None | None |
| **Startup Founders** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | Research, PowerPoint | **Incomplete (missing tasks in: PowerPoint 7/8)** | None | None | None |
| **Consultants / Analysts** | DEV | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | Excel, PowerPoint, Research | **Incomplete (missing tasks in: Excel 1/8, PowerPoint 7/8)** | None | None | None |

### Per-Task Breakdown (Commit `83eaab6ac`)

| Task ID | Split | Category | Model | Grader | Commit | Date | Turn Cap | Valid Pass (95% CI) | Infra | Avg Time | Failure / Notes |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `excel-07-outliers` | DEV | Excel | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 25.3s | All valid runs passed |
| `pptx-02-audit-summary` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 19.0s | All valid runs passed |
| `pptx-03-qbr-tables` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 34.8s | All valid runs passed |
| `pptx-04-competitor-table` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 14.6s | All valid runs passed |
| `pptx-07-extract-outline` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 24.9s | All valid runs passed |
| `pptx-08-financial-slides` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 38.7s | All valid runs passed |
| `research-01-competitors` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.7s | 3x infra error |
| `research-02-eu-ai-act` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.8s | 3x infra error |
| `research-03-db-pricing` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.6s | 3x infra error |
| `research-04-win-codesign` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.8s | 3x infra error |
| `research-05-mac-notarize` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.6s | 3x infra error |
| `research-06-oss-agents` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.6s | 3x infra error |
| `research-07-fact-check` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.6s | 3x infra error |
| `research-08-electron-sec` | DEV | Research | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 0/0 (N/A) | 3 | 60.6s | 3x infra error |
| `ops-01-organize-50-files` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 20.6s | All valid runs passed |
| `ops-02-populate-forms` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 22.3s | All valid runs passed |
| `ops-03-draft-emails` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 35.7s | All valid runs passed |
| `ops-04-parse-logs` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 12.7s | All valid runs passed |
| `ops-05-md-to-html` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 26.3s | All valid runs passed |
| `ops-06-repo-audit` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 29.3s | All valid runs passed |
| `ops-07-inventory-diff` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 22.8s | All valid runs passed |
| `ops-08-validate-configs` | DEV | Computer-Use / Ops | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 2/2 (100.0% [34.2%–100.0%]) | 1 | 30.3s | 1x infra error |
| `pptx-01-client-deck` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 8/8 (100.0% [67.6%–100.0%]) | 0 | 41.5s | All valid runs passed |
| `pptx-05-retheme-deck` | DEV | PowerPoint | `gemini-2.5-flash` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 1/2 (50.0% [9.5%–90.5%]) | 0 | 45.5s | missing output .pptx (normalized_deck.pptx) |

---

## Cohort: `gemini-3.5-flash-lite` · Grader `v2.2` · Commit `959301517` · DSH `0.2.2-rc.5` (2026-12-15, 20 runs, **HELD-OUT**)

### Category Summary & Verdicts

| Category | Split | Model | Grader | Commit | Date | Tasks Covered | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Avg Latency | Hallucinations | Task Failures | Verdict |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| **PowerPoint** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | 2026-12-15 | 2/5 | 19/19 (100.0% [83.2%–100.0%]) | 1 | 19/20 (95.0% [76.4%–99.1%]) | 55.5s | 0 | 0 | **Not ready (<20 valid runs)** |

#### Common Failure Modes by Category
- **PowerPoint**: None observed

### Segment Readiness Mapping (HELD-OUT · Commit `959301517`)

| Target Segment | Split | Model | Grader | Commit | Core Categories Needed | Cohort Status / Verdict | Spot-Check Ready | Human-Review Ready | Not Ready |
|---|---|---|---|---|---|---|---|---|---|
| **Small Business Owners** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | Computer-Use / Ops, Research | **Incomplete (missing tasks in: Computer-Use / Ops 0/3, Research 0/3)** | None | None | None |
| **Marketing Agencies** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | Research, Excel | **Incomplete (missing tasks in: Research 0/3, Excel 0/3)** | None | None | None |
| **Startup Founders** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | Research, PowerPoint | **Incomplete (missing tasks in: Research 0/3, PowerPoint 2/5)** | None | None | None |
| **Consultants / Analysts** | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | Excel, PowerPoint, Research | **Incomplete (missing tasks in: Excel 0/3, PowerPoint 2/5, Research 0/3)** | None | None | None |

### Per-Task Breakdown (Commit `959301517`)

| Task ID | Split | Category | Model | Grader | Commit | Date | Turn Cap | Valid Pass (95% CI) | Infra | Avg Time | Failure / Notes |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `heldout-pptx-04-retheme-playbook` | HELD-OUT | PowerPoint | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | 2026-12-15 | 256 | 10/10 (100.0% [72.2%–100.0%]) | 0 | 64.0s | All valid runs passed |
| `heldout-pptx-05-incident-runbook` | HELD-OUT | PowerPoint | `gemini-3.5-flash-lite` | `v2.2` | `959301517` | 2026-12-15 | 256 | 9/9 (100.0% [70.1%–100.0%]) | 1 | 47.1s | 1x infra error |

---

## Cohort: `gemini-3.5-flash-lite` · Grader `v2.3` · Commit `83eaab6ac` · DSH `0.2.2-rc.5` (2026-12-15, 40 runs, **DEV-only**)

### Category Summary & Verdicts

| Category | Split | Model | Grader | Commit | Date | Tasks Covered | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Rate (95% CI) | Avg Latency | Hallucinations | Task Failures | Verdict |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| **Excel** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 8/8 | 24/24 (100.0% [86.2%–100.0%]) | 2 | 24/26 (92.3% [75.9%–97.9%]) | 27.7s | 0 | 0 | **Sell with human review** |
| **PowerPoint** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 2/8 | 4/8 (50.0% [21.5%–78.5%]) | 1 | 4/9 (44.4% [18.9%–73.3%]) | 47.4s | 0 | 4 | **Not ready (<20 valid runs)** |
| **Computer-Use / Ops** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | 1/8 | 5/5 (100.0% [56.6%–100.0%]) | 0 | 5/5 (100.0% [56.6%–100.0%]) | 28.0s | 0 | 0 | **Not ready (<20 valid runs)** |

#### Common Failure Modes by Category
- **Excel**: None observed
- **PowerPoint**: missing output .pptx (normalized_deck.pptx) (3x); expected 5 slides, got 6 (1x)
- **Computer-Use / Ops**: None observed

### Segment Readiness Mapping (DEV · Commit `83eaab6ac`)

| Target Segment | Split | Model | Grader | Commit | Core Categories Needed | Cohort Status / Verdict | Spot-Check Ready | Human-Review Ready | Not Ready |
|---|---|---|---|---|---|---|---|---|---|
| **Small Business Owners** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | Computer-Use / Ops, Research | **Incomplete (missing tasks in: Computer-Use / Ops 1/8, Research 0/8)** | None | None | None |
| **Marketing Agencies** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | Research, Excel | **Incomplete (missing tasks in: Research 0/8)** | None | None | None |
| **Startup Founders** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | Research, PowerPoint | **Incomplete (missing tasks in: Research 0/8, PowerPoint 2/8)** | None | None | None |
| **Consultants / Analysts** | DEV | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | Excel, PowerPoint, Research | **Incomplete (missing tasks in: PowerPoint 2/8, Research 0/8)** | None | None | None |

### Per-Task Breakdown (Commit `83eaab6ac`)

| Task ID | Split | Category | Model | Grader | Commit | Date | Turn Cap | Valid Pass (95% CI) | Infra | Avg Time | Failure / Notes |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `pptx-05-retheme-deck` | DEV | PowerPoint | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/6 (50.0% [18.8%–81.2%]) | 0 | 34.8s | missing output .pptx (normalized_deck.pptx) |
| `excel-07-outliers` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 5/5 (100.0% [56.6%–100.0%]) | 0 | 20.6s | All valid runs passed |
| `ops-08-validate-configs` | DEV | Computer-Use / Ops | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 5/5 (100.0% [56.6%–100.0%]) | 0 | 28.0s | All valid runs passed |
| `excel-01-clean-sales` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 20.1s | All valid runs passed |
| `excel-02-region-pivot` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 22.6s | All valid runs passed |
| `excel-03-duplicate-invoices` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 36.2s | All valid runs passed |
| `excel-04-three-statement` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 2/2 (100.0% [34.2%–100.0%]) | 1 | 48.0s | 1x infra error |
| `excel-05-saas-kpis` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 18.5s | All valid runs passed |
| `excel-06-merge-orphans` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 2/2 (100.0% [34.2%–100.0%]) | 1 | 32.4s | 1x infra error |
| `excel-08-multitab-parity` | DEV | Excel | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 3/3 (100.0% [43.8%–100.0%]) | 0 | 28.2s | All valid runs passed |
| `pptx-06-sop-deck` | DEV | PowerPoint | `gemini-3.5-flash-lite` | `v2.3` | `83eaab6ac` | 2026-12-15 | unrecorded | 1/2 (50.0% [9.5%–90.5%]) | 1 | 72.6s | expected 5 slides, got 6; 1x infra error |

---

## Analysis: Why Historical DEV `pptx-05` (3/6) Differed from Held-Out Retheme (`heldout-pptx-04`, 10/10)

Comparing the commit provenance, turn cap, and skill/prompt state explains the gap cleanly without guessing:

| Dimension | Historical DEV `pptx-05-retheme-deck` (3/6) | Held-Out `heldout-pptx-04-retheme-playbook` (10/10) |
|---|---|---|
| **Commit SHA** | `83eaab6ac` (2026-12-15) | Current commit (`7c6b772` / HEAD, 2026-12-15) |
| **Turn Limit** | Harness hardcoded `maxTurns = 10` (exhausted before writing output on failing runs) | Harness aligned to real app Ralph ceiling `DEFAULT_APP_MAX_TURNS = 256` (actual turns used: 11–25) |
| **Real App Turn Cap** | Core DSH loop (`@deepseek-ai/dsh-agent-loop/lib/index.js`) is unbounded; Ralph subagent (`@deepseek-ai/dsh-tool-ralph/lib/index.js:20`) caps `maxRounds = 256` | Same (`256`) |
| **Prompt & Skills** | Pre-fix `officeAgentPrompt.ts`, no `SKILLs/pptx-deck/SKILL.md` | Updated `officeAgentPrompt.ts` + `SKILLs/pptx-deck/SKILL.md` |

> **Interpretation Guardrail**: The earlier DEV `pptx-05` 3/6 result ran under an outdated 10-turn harness cap and pre-fix commit `83eaab6ac`. Do **not** classify it as a current product failure until `DEV pptx-05` and `DEV pptx-06` are re-run on the current commit at `maxTurns = 256` (matching the real app) with paid API keys.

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

