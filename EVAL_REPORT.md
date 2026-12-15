# CactusClaw DEV vs HELD-OUT Evaluation Report (`EVAL_REPORT.md`)

**Generated**: 2026-12-15T13:37:35.938Z  
**Total Runs**: 125 (DEV=116, HELD-OUT=9)

## 1. Side-by-Side Category Comparison (95% Wilson CI)

| Category | Split | Valid Unassisted (95% CI) | Infra Errors | End-User Success Rate (95% CI) | Hallucinations | Task Failures | Overfitting Check |
|---|---|---:|---:|---:|---:|---:|---|
| **Excel** | DEV | 23/27 (85.2% [67.5%–94.1%]) | 2 | 23/29 (79.3% [61.6%–90.2%]) | 4 | 0 | No held-out runs yet |
| **Excel** | HELD-OUT | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | No held-out runs yet |
| **PowerPoint** | DEV | 25/33 (75.8% [59.0%–87.2%]) | 1 | 25/34 (73.5% [56.9%–85.4%]) | 3 | 5 | No held-out runs yet |
| **PowerPoint** | HELD-OUT | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | No held-out runs yet |
| **Research** | DEV | 22/24 (91.7% [74.2%–97.7%]) | 0 | 22/24 (91.7% [74.2%–97.7%]) | 2 | 0 | OK |
| **Research** | HELD-OUT | 7/9 (77.8% [45.3%–93.7%]) | 0 | 7/9 (77.8% [45.3%–93.7%]) | 2 | 0 | OK |
| **Computer-Use / Ops** | DEV | 28/28 (100.0% [87.9%–100.0%]) | 1 | 28/29 (96.6% [82.8%–99.4%]) | 0 | 0 | No held-out runs yet |
| **Computer-Use / Ops** | HELD-OUT | 0/0 (N/A) | 0 | 0/0 (N/A) | 0 | 0 | No held-out runs yet |

## 2. Per-Task Breakdown

| Task ID | Split | Category | Valid Pass (95% CI) | Infra | End-User Pass | Hallucinations | Task Failures |
|---|---|---|---:|---:|---:|---:|---:|
| `excel-07-outliers` | DEV | Excel | 4/8 (50.0% [21.5%–78.5%]) | 0 | 4/8 | 4 | 0 |
| `pptx-02-audit-summary` | DEV | PowerPoint | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-03-qbr-tables` | DEV | PowerPoint | 0/3 (0.0% [0.0%–56.2%]) | 0 | 0/3 | 3 | 0 |
| `pptx-04-competitor-table` | DEV | PowerPoint | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-07-extract-outline` | DEV | PowerPoint | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-08-financial-slides` | DEV | PowerPoint | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-01-organize-50-files` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-02-populate-forms` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-03-draft-emails` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-04-parse-logs` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-05-md-to-html` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-06-repo-audit` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-07-inventory-diff` | DEV | Computer-Use / Ops | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `ops-08-validate-configs` | DEV | Computer-Use / Ops | 7/7 (100.0% [64.6%–100.0%]) | 1 | 7/8 | 0 | 0 |
| `pptx-01-client-deck` | DEV | PowerPoint | 8/8 (100.0% [67.6%–100.0%]) | 0 | 8/8 | 0 | 0 |
| `pptx-05-retheme-deck` | DEV | PowerPoint | 4/8 (50.0% [21.5%–78.5%]) | 0 | 4/8 | 0 | 4 |
| `excel-01-clean-sales` | DEV | Excel | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-02-region-pivot` | DEV | Excel | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-03-duplicate-invoices` | DEV | Excel | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-04-three-statement` | DEV | Excel | 2/2 (100.0% [34.2%–100.0%]) | 1 | 2/3 | 0 | 0 |
| `excel-05-saas-kpis` | DEV | Excel | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `excel-06-merge-orphans` | DEV | Excel | 2/2 (100.0% [34.2%–100.0%]) | 1 | 2/3 | 0 | 0 |
| `excel-08-multitab-parity` | DEV | Excel | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `pptx-06-sop-deck` | DEV | PowerPoint | 1/2 (50.0% [9.5%–90.5%]) | 1 | 1/3 | 0 | 1 |
| `research-01-competitors` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-02-eu-ai-act` | DEV | Research | 1/3 (33.3% [6.1%–79.2%]) | 0 | 1/3 | 2 | 0 |
| `research-03-db-pricing` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-04-win-codesign` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-05-mac-notarize` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-06-oss-agents` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-07-fact-check` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `research-08-electron-sec` | DEV | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `heldout-research-01-node-lts` | HELDOUT | Research | 1/3 (33.3% [6.1%–79.2%]) | 0 | 1/3 | 2 | 0 |
| `heldout-research-02-vite-major` | HELDOUT | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
| `heldout-research-03-vitest-docs` | HELDOUT | Research | 3/3 (100.0% [43.8%–100.0%]) | 0 | 3/3 | 0 | 0 |
