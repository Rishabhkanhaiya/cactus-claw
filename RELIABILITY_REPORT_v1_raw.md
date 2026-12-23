# CactusClaw Capability-Reliability Report (`RELIABILITY_REPORT.md`)

> **v2.2 Erratum (DEV-only, historical raw baseline preserved below)**: The `3` PowerPoint hallucinations recorded here (`pptx-03-qbr-tables`, `0/3`, lines 13/19/64) were false positives caused by a transposed `53520` constant in the `v1` grader (`quarterly_kpis.csv:2` actually has `53270`). Under `grader v2.2`, `pptx-03` is `3/3 PASS` with `0` PowerPoint hallucinations, leaving `1` `v1`-flagged Excel outlier count mismatch (`excel-07` in the initial batch) pending Step 4 review. See [GRADER_CHANGELOG_V2_2.md](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/GRADER_CHANGELOG_V2_2.md).

**Generated**: 2026-12-15T08:53:39.832Z  
**Total Runs Executed**: 96 (real LLM + tool runs in isolated workspaces, `gemini-2.5-flash` DEV-only)

---

## 1. Category Summary & Verdicts

| Category | Unassisted Completion | Avg Latency | Hallucinations | Crashes/Errors | Verdict |
|---|---:|---:|---:|---:|---|
| **Excel** | 11/24 (45.8%) | 25.7s | 1 | 0 | **Not ready** |
| **PowerPoint** | 17/24 (70.8%) | 29.8s | 3 | 0 | **Works but needs human review every time** |
| **Research** | 0/24 (0.0%) | 60.7s | 0 | 24 | **Not ready** |
| **Computer-Use / Ops** | 23/24 (95.8%) | 25.0s | 0 | 1 | **Reliable enough to sell on** |

### Common Failure Modes by Category
- **Excel**: missing Excel SUMIF/COUNTIF formulas (3x); too few formulas (0) (3x); expected >=24 formulas, got 0 (3x); expected >=100 formula cells, got 85 (2x)
- **PowerPoint**: missing exact month-1 MRR value (53520) (3x); missing normalized_deck.pptx (2x); missing client_proposal.pptx (1x); missing onboarding_sop.pptx (1x)
- **Research**: Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do (24x)
- **Computer-Use / Ops**: Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 (1x)

---

## 2. Segment Readiness Mapping

| Target Segment | Core Categories Needed | Reliable Today | Needs Human Review | Not Ready |
|---|---|---|---|---|
| **Small Business Owners** | Computer-Use / Ops, Research | Computer-Use / Ops | None | Research |
| **Marketing Agencies** | Research, Excel | None | None | Research, Excel |
| **Startup Founders** | Research, PowerPoint | None | PowerPoint | Research |
| **Consultants / Analysts** | Excel, PowerPoint, Research | None | PowerPoint | Excel, Research |

### Recommended First 1–2 Segments to Pursue
1. **Small Business Owners** — strongest fit on currently reliable capabilities (Computer-Use / Ops).
2. **Startup Founders** — second-best readiness (review-assisted only).

---

## 3. Per-Task Breakdown

| Task ID | Category | Unassisted | Avg Time | Failure / Notes |
|---|---|---:|---:|---|
| `excel-01-clean-sales` | Excel | 3/3 | 14.9s | All runs clean |
| `excel-02-region-pivot` | Excel | 0/3 | 23.2s | missing Excel SUMIF/COUNTIF formulas |
| `excel-03-duplicate-invoices` | Excel | 0/3 | 27.7s | expected >=100 formula cells, got 0; expected >=100 formula cells, got 85 |
| `excel-04-three-statement` | Excel | 0/3 | 39.7s | too few formulas (0) |
| `excel-05-saas-kpis` | Excel | 0/3 | 21.0s | expected >=24 formulas, got 0 |
| `excel-06-merge-orphans` | Excel | 3/3 | 29.1s | All runs clean |
| `excel-07-outliers` | Excel | 2/3 | 25.3s | expected 4 outliers, got 6 |
| `excel-08-multitab-parity` | Excel | 3/3 | 25.1s | All runs clean |
| `pptx-01-client-deck` | PowerPoint | 2/3 | 48.4s | missing client_proposal.pptx |
| `pptx-02-audit-summary` | PowerPoint | 3/3 | 19.0s | All runs clean |
| `pptx-03-qbr-tables` | PowerPoint | 0/3 | 34.8s | missing exact month-1 MRR value (53520) |
| `pptx-04-competitor-table` | PowerPoint | 3/3 | 14.6s | All runs clean |
| `pptx-05-retheme-deck` | PowerPoint | 1/3 | 34.7s | missing normalized_deck.pptx |
| `pptx-06-sop-deck` | PowerPoint | 2/3 | 23.7s | missing onboarding_sop.pptx |
| `pptx-07-extract-outline` | PowerPoint | 3/3 | 24.9s | All runs clean |
| `pptx-08-financial-slides` | PowerPoint | 3/3 | 38.7s | All runs clean |
| `research-01-competitors` | Research | 0/3 | 60.7s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-02-eu-ai-act` | Research | 0/3 | 60.8s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-03-db-pricing` | Research | 0/3 | 60.6s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-04-win-codesign` | Research | 0/3 | 60.8s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-05-mac-notarize` | Research | 0/3 | 60.6s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-06-oss-agents` | Research | 0/3 | 60.6s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-07-fact-check` | Research | 0/3 | 60.6s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `research-08-electron-sec` | Research | 0/3 | 60.6s | Gemini HTTP 429: {
  "error": {
    "code": 429,
    "message": "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/do |
| `ops-01-organize-50-files` | Computer-Use / Ops | 3/3 | 20.6s | All runs clean |
| `ops-02-populate-forms` | Computer-Use / Ops | 3/3 | 22.3s | All runs clean |
| `ops-03-draft-emails` | Computer-Use / Ops | 3/3 | 35.7s | All runs clean |
| `ops-04-parse-logs` | Computer-Use / Ops | 3/3 | 12.7s | All runs clean |
| `ops-05-md-to-html` | Computer-Use / Ops | 3/3 | 26.3s | All runs clean |
| `ops-06-repo-audit` | Computer-Use / Ops | 3/3 | 29.3s | All runs clean |
| `ops-07-inventory-diff` | Computer-Use / Ops | 3/3 | 22.8s | All runs clean |
| `ops-08-validate-configs` | Computer-Use / Ops | 2/3 | 30.3s | Gemini HTTP 503: {
  "error": {
    "code": 503,
    "message": "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    "status": "UNAVAILABLE"
  }
}
 |
