# CactusClaw Capability-Reliability Report (`RELIABILITY_REPORT.md`)

**Generated**: 2026-12-15T13:37:35.937Z  
**Total Runs Executed**: 116 (real LLM + tool runs in isolated workspaces)

---

## 1. Category Summary & Verdicts

| Category | Valid Unassisted | Infra Errors (Excluded) | Avg Latency | Hallucinations | Task Failures | Verdict |
|---|---:|---:|---:|---:|---:|---|
| **Excel** | 23/27 (85.2%) | 2 | 27.5s | 4 | 4 | **Works but needs human review every time** |
| **PowerPoint** | 25/33 (75.8%) | 1 | 36.6s | 3 | 8 | **Works but needs human review every time** |
| **Research** | 22/24 (91.7%) | 0 | 8.9s | 2 | 2 | **Works but needs human review every time** |
| **Computer-Use / Ops** | 28/28 (100.0%) | 1 | 25.5s | 0 | 0 | **Reliable enough to sell on** |

### Common Failure Modes by Category
- **Excel**: expected 4 outliers, got 6 (2x); expected 4 outliers, got 5 (1x); expected 4 outliers, got 7 (1x)
- **PowerPoint**: missing output .pptx (normalized_deck.pptx) (4x); missing exact month-1 MRR value (53520) (3x); expected 5 slides, got 6 (1x)
- **Research**: expected >=2 real source URLs, got 1 (2x)
- **Computer-Use / Ops**: None observed

---

## 2. Segment Readiness Mapping

| Target Segment | Core Categories Needed | Reliable Today | Needs Human Review | Not Ready |
|---|---|---|---|---|
| **Small Business Owners** | Computer-Use / Ops, Research | Computer-Use / Ops | Research | None |
| **Marketing Agencies** | Research, Excel | None | Research, Excel | None |
| **Startup Founders** | Research, PowerPoint | None | Research, PowerPoint | None |
| **Consultants / Analysts** | Excel, PowerPoint, Research | None | Excel, PowerPoint, Research | None |

### Recommended First 1–2 Segments to Pursue
1. **Small Business Owners** — strongest fit on currently reliable capabilities (Computer-Use / Ops).
2. **Consultants / Analysts** — second-best readiness (review-assisted only).

---

## 3. Per-Task Breakdown

| Task ID | Category | Unassisted | Avg Time | Failure / Notes |
|---|---|---:|---:|---|
| `excel-07-outliers` | Excel | 4/8 | 22.4s | expected 4 outliers, got 6; expected 4 outliers, got 5; expected 4 outliers, got 7 |
| `pptx-02-audit-summary` | PowerPoint | 3/3 | 19.0s | All runs clean |
| `pptx-03-qbr-tables` | PowerPoint | 0/3 | 34.8s | missing exact month-1 MRR value (53520) |
| `pptx-04-competitor-table` | PowerPoint | 3/3 | 14.6s | All runs clean |
| `pptx-07-extract-outline` | PowerPoint | 3/3 | 24.9s | All runs clean |
| `pptx-08-financial-slides` | PowerPoint | 3/3 | 38.7s | All runs clean |
| `ops-01-organize-50-files` | Computer-Use / Ops | 3/3 | 20.6s | All runs clean |
| `ops-02-populate-forms` | Computer-Use / Ops | 3/3 | 22.3s | All runs clean |
| `ops-03-draft-emails` | Computer-Use / Ops | 3/3 | 35.7s | All runs clean |
| `ops-04-parse-logs` | Computer-Use / Ops | 3/3 | 12.7s | All runs clean |
| `ops-05-md-to-html` | Computer-Use / Ops | 3/3 | 26.3s | All runs clean |
| `ops-06-repo-audit` | Computer-Use / Ops | 3/3 | 29.3s | All runs clean |
| `ops-07-inventory-diff` | Computer-Use / Ops | 3/3 | 22.8s | All runs clean |
| `ops-08-validate-configs` | Computer-Use / Ops | 7/7 | 28.8s | 1x infra error (excluded) |
| `pptx-01-client-deck` | PowerPoint | 8/8 | 41.5s | All runs clean |
| `pptx-05-retheme-deck` | PowerPoint | 4/8 | 37.5s | missing output .pptx (normalized_deck.pptx) |
| `excel-01-clean-sales` | Excel | 3/3 | 20.1s | All runs clean |
| `excel-02-region-pivot` | Excel | 3/3 | 22.6s | All runs clean |
| `excel-03-duplicate-invoices` | Excel | 3/3 | 36.2s | All runs clean |
| `excel-04-three-statement` | Excel | 2/2 | 48.0s | 1x infra error (excluded) |
| `excel-05-saas-kpis` | Excel | 3/3 | 18.5s | All runs clean |
| `excel-06-merge-orphans` | Excel | 2/2 | 32.4s | 1x infra error (excluded) |
| `excel-08-multitab-parity` | Excel | 3/3 | 28.2s | All runs clean |
| `pptx-06-sop-deck` | PowerPoint | 1/2 | 72.6s | expected 5 slides, got 6; 1x infra error (excluded) |
| `research-01-competitors` | Research | 3/3 | 7.9s | All runs clean |
| `research-02-eu-ai-act` | Research | 1/3 | 13.3s | expected >=2 real source URLs, got 1 |
| `research-03-db-pricing` | Research | 3/3 | 7.9s | All runs clean |
| `research-04-win-codesign` | Research | 3/3 | 12.2s | All runs clean |
| `research-05-mac-notarize` | Research | 3/3 | 5.1s | All runs clean |
| `research-06-oss-agents` | Research | 3/3 | 6.7s | All runs clean |
| `research-07-fact-check` | Research | 3/3 | 10.8s | All runs clean |
| `research-08-electron-sec` | Research | 3/3 | 7.4s | All runs clean |
