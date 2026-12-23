# Turn-Limit Alignment & Held-Out Variant Report (`TURN_LIMIT_REPORT.md`)

**Date**: 2026-12-16  
**Model**: `gemini-3.5-flash-lite` (no models mixed)  
**Grader**: `v2.2` (default for new runs)  
**Split**: `HELD-OUT` (`heldout-pptx-04-retheme-playbook` and `heldout-pptx-05-incident-runbook`)

## 1. Where Turn Caps Live: Product vs. Harness

| Layer | File & Line | Turn Limit / Mechanism | Notes |
|---|---|---|---|
| **Product Core Agent Loop** | [index.js](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/vendor/dsh-runtime/win-x64/node_modules/@deepseek-ai/dsh-agent-loop/lib/index.js#L665-L760) | **Unbounded** (`while (await this.turn());` and `while (true)`) | Runs until the model stops requesting tools, user aborts, or `preStep` rejects. No turn cap exists in `src/main/**`. |
| **Product Ralph Loop** | [index.js](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/vendor/dsh-runtime/win-x64/node_modules/@deepseek-ai/dsh-tool-ralph/lib/index.js#L20) | `maxRounds: z.number()...default(256)` | Highest bounded loop ceiling in `@deepseek-ai/dsh`. |
| **Harness (Prior)** | `harness/runner.mjs` (pre-Step 3/4) | `20` workspace (`HARNESS_MAX_TURNS \|\| 20`), `6` search, `10` in earliest v1 runs | Lower than the real product; artificially truncated multi-step decks that take >10–20 turns. |
| **Harness (Aligned Now)** | [telemetry.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/telemetry.mjs#L5), [runner.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/runner.mjs#L291-L360) | `DEFAULT_APP_MAX_TURNS = 256` (configurable via `--max-turns=<N>` / `HARNESS_MAX_TURNS`) | Matches `@deepseek-ai/dsh-tool-ralph` 256-round ceiling and persists per-run `telemetry.json` (`turnCount`, `turnLimit`, `toolCalls`, `tokenUsage`, `finalStatus`). |

## 2. Held-Out Variant Results (`gemini-3.5-flash-lite`, Grader `v2.2`)

Variants are brand-new held-out tasks added to [heldoutTasks.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/heldoutTasks.mjs#L155-L191) using fresh Meridian Logistics fixtures generated in [generate-heldout-fixtures.mjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/generate-heldout-fixtures.mjs#L86-L130):
- `heldout-pptx-04-retheme-playbook` (`pptx-05`-class retheme of a 4-slide uneven-font deck + speaker notes)
- `heldout-pptx-05-incident-runbook` (`pptx-06`-class 6-step runbook converted to an exact 6-slide playbook)

Raw run records are stored in [turn_limit_experiment.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/harness/results/turn_limit_experiment.json) with full per-run `telemetry.json` artifacts under `harness/runs/<taskId>/cap-<limit>/run-<N>/telemetry.json`.

| Task ID | Split | Model | Grader | Date | Turn Limit | Valid Unassisted (95% Wilson CI) | Infra Errors | End-User Success (95% Wilson CI) | Observed Valid Turns Used | Observed Total Tokens Range |
|---|---|---|---|---|---:|---|---:|---|---|---|
| `heldout-pptx-04-retheme-playbook` | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | 2026-12-15 | `256` (aligned app limit) | **10/10** (`100.0% [72.2%–100.0%]`) | 0 | **10/10** (`100.0% [72.2%–100.0%]`) | `25, 17, 19, 13, 14, 23, 13, 15, 11, 17` (`min=11, median=16, max=25`) | `41,319–212,020` |
| `heldout-pptx-05-incident-runbook` | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | 2026-12-15 | `256` (aligned app limit) | **9/9** (`100.0% [70.1%–100.0%]`) | 1 (`HTTP 503` on `#5`, turn 3) | **9/10** (`90.0% [59.6%–98.2%]`) | `7, 7, 5, 7, 7, 5, 7, 5, 7` (`min=5, median=7, max=7`) | `8,165–30,171` |
| `heldout-pptx-04-retheme-playbook` | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | 2026-12-15 | `512` (higher than app limit) | **4/4** (`100.0% [51.0%–100.0%]`) | 1 (`HTTP 429` RPD hit on `#5`, turn 3) | **4/5** (`80.0% [37.6%–96.4%]`) | `23, 20, 14, 15` (`min=14, max=23`) | `63,180–214,192` |
| `heldout-pptx-05-incident-runbook` | HELD-OUT | `gemini-3.5-flash-lite` | `v2.2` | 2026-12-15 | `512` (higher than app limit) | **0/0 (N/A)** — blocked by daily quota | 7 attempted, canceled | **0/0 (excluded — RPD exhausted)** | N/A | N/A |

## 3. Daily Quota Block Note & Key Finding

- **Daily Quota Exhaustion During `cap=512` (`heldout-pptx-05`)**: Direct probe on the same key returned HTTP `429 RESOURCE_EXHAUSTED` for metric `generativelanguage.googleapis.com/generate_content_free_tier_requests` (`quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier`, `limit: 500`, `retryDelay: 38211s`). Rather than mixing a different model into this table, `heldout-pptx-05` at `512` is recorded honestly as quota-blocked (`256` already ran `N=10` cleanly for both variants).
- **Root-Cause Conclusion Backed by Persisted Telemetry**:
  - Across all **14 valid completions** of `heldout-pptx-04-retheme-playbook` (`10` at `256` + `4` at `512`), every run finished between **11 and 25 turns** (`0%` finished within `10` turns; `3/14 = 21.4%` exceeded `20` turns — `#1=25`, `#6=23` at `cap=256`, and `#1=23` at `cap=512`).
  - Therefore, the earlier harness turn caps (`10` / `20`) directly truncated valid multi-step retheme executions, whereas aligning the harness to the real app's `256` ceiling removes artificial turn exhaustion (`10/10` valid on `heldout-pptx-04`, `9/9` valid on `heldout-pptx-05`), and raising further (`256 -> 512`) is identical in task capability because no valid run needed more than `25` turns.
