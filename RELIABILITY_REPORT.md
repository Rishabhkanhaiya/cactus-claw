# CactusClaw Capability-Reliability Report (`RELIABILITY_REPORT.md`)

**Generated**: 2026-12-15T09:31:58.889Z  
**Total Runs Executed**: 121 (real LLM + tool runs in isolated workspaces)

---

## 1. Category Summary & Verdicts

| Category | Valid Unassisted | Infra Errors (Excluded) | Avg Latency | Hallucinations | Task Failures | Verdict |
|---|---:|---:|---:|---:|---:|---|
| **Excel** | 13/29 (44.8%) | 0 | 24.9s | 4 | 16 | **Not ready** |
| **PowerPoint** | 30/39 (76.9%) | 0 | 31.2s | 3 | 9 | **Works but needs human review every time** |
| **Research** | 0/0 (N/A) | 24 | 60.7s | 0 | 0 | **Invalid (infra/quota error)** |
| **Computer-Use / Ops** | 28/28 (100.0%) | 1 | 25.5s | 0 | 0 | **Reliable enough to sell on** |

### Common Failure Modes by Category
- **Excel**: missing Excel SUMIF/COUNTIF formulas (3x); too few formulas (0) (3x); expected >=24 formulas, got 0 (3x); expected >=100 formula cells, got 85 (2x)
- **PowerPoint**: missing output .pptx (normalized_deck.pptx) (4x); missing exact month-1 MRR value (53520) (3x); missing onboarding_sop.pptx (1x); missing output .pptx (onboarding_sop.pptx) (1x)
- **Research**: None observed
- **Computer-Use / Ops**: None observed

---

## 2. Segment Readiness Mapping

| Target Segment | Core Categories Needed | Reliable Today | Needs Human Review | Not Ready |
|---|---|---|---|---|
| **Small Business Owners** | Computer-Use / Ops, Research | Computer-Use / Ops | None | None |
| **Marketing Agencies** | Research, Excel | None | None | Excel |
| **Startup Founders** | Research, PowerPoint | None | PowerPoint | None |
| **Consultants / Analysts** | Excel, PowerPoint, Research | None | PowerPoint | Excel |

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
| `excel-07-outliers` | Excel | 4/8 | 22.4s | expected 4 outliers, got 6; expected 4 outliers, got 5; expected 4 outliers, got 7 |
| `excel-08-multitab-parity` | Excel | 3/3 | 25.1s | All runs clean |
| `pptx-02-audit-summary` | PowerPoint | 3/3 | 19.0s | All runs clean |
| `pptx-03-qbr-tables` | PowerPoint | 0/3 | 34.8s | missing exact month-1 MRR value (53520) |
| `pptx-04-competitor-table` | PowerPoint | 3/3 | 14.6s | All runs clean |
| `pptx-06-sop-deck` | PowerPoint | 6/8 | 23.4s | missing onboarding_sop.pptx; missing output .pptx (onboarding_sop.pptx) |
| `pptx-07-extract-outline` | PowerPoint | 3/3 | 24.9s | All runs clean |
| `pptx-08-financial-slides` | PowerPoint | 3/3 | 38.7s | All runs clean |
| `research-01-competitors` | Research | 0/0 | 60.7s | 3x infra error (excluded) |
| `research-02-eu-ai-act` | Research | 0/0 | 60.8s | 3x infra error (excluded) |
| `research-03-db-pricing` | Research | 0/0 | 60.6s | 3x infra error (excluded) |
| `research-04-win-codesign` | Research | 0/0 | 60.8s | 3x infra error (excluded) |
| `research-05-mac-notarize` | Research | 0/0 | 60.6s | 3x infra error (excluded) |
| `research-06-oss-agents` | Research | 0/0 | 60.6s | 3x infra error (excluded) |
| `research-07-fact-check` | Research | 0/0 | 60.6s | 3x infra error (excluded) |
| `research-08-electron-sec` | Research | 0/0 | 60.6s | 3x infra error (excluded) |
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
