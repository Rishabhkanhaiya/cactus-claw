# Held-out benchmark ladder · 15 December 2026

The local run passed **800/800 trials**, with **3,600 passing assertions** across **2,200 verified artifacts**. All 30 server tests also passed against disposable PostgreSQL. The benchmark exposed a queue expiration defect in the pilot, and the regression now passes.

## Method

The [frozen synthetic cases](../harness/fixtures_heldout/benchmark-ladder.mjs) cover five different datasets and UTC weeks, with expected totals and issue IDs specified in the fixture. Each case ran 20 times in each mode at each of four levels. Execution order alternated within each serial/parallel pair. The test inputs, transforms, and validators were identical across both modes. Only the schedule of independent roles varied. The first two levels have no parallel branch and serve as controls. All source URLs are reserved fixture addresses. The runner makes no external requests and uses no model.

Fixture SHA-256 `9984b47d16914c3c8841bbfb415400f473b58a1f92781b7427e274ac812c67a3`. Recorded on Windows with Node 24.24.0 starting at 17:30 UTC. Sample size is 100 trials per table cell. The p95 values describe these repeated fixtures on one machine and provide no service latency guarantee. CPU milliseconds per verified artifact include the measured work for all attempts. External model and tool fees were **$0**. The host CPU was measured but unpriced, and live cost per verified deliverable remains unavailable.

| Level | Serial pass | Parallel pass | Serial median / p95 | Parallel median / p95 | Host CPU ms per verified artifact, serial / parallel |
| --- | ---: | ---: | ---: | ---: | ---: |
| Single deliverable | 100/100 | 100/100 | 1.69 / 2.34 ms | 1.75 / 2.42 ms | 1.72 / 0.63 |
| Research to formatted workbook | 100/100 | 100/100 | 8.91 / 19.96 ms | 8.92 / 20.31 ms | 8.59 / 11.87 |
| Bounded specialist fixtures | 100/100 | 100/100 | 57.81 / 73.18 ms | 28.17 / 37.66 ms | 6.68 / 7.24 |
| Cross-tool response fixtures | 100/100 | 100/100 | 27.03 / 36.33 ms | 20.63 / 25.73 ms | 4.38 / 6.32 |

The bounded rung used the real DSH admission helper with three fixture role executions and recorded peak activation counts of 1 and 3. The cross-tool rung passed the synthetic Notion and GitHub response objects through the existing document generation adapters. The workbook verifier reopened the files, checked formula expressions and formatting, and reconciled cached values independently from fixture inputs. Recalculation through Excel or LibreOffice, packaged DSH activity, and live source and connector access remain unverified.

## Paired production-path assertions

| Guard | Failing path | Successful path |
| --- | --- | --- |
| Tenant isolation | An account cannot cancel or download another account’s report. A non-admin cannot see the admin queue. | The owning account can download a verified result. An authorized admin can read the queue. |
| Webhook idempotence | A repeated signed event does not grant credit twice. A failing webhook transaction rolls back its receipt and ledger change. | The first signed test invoice funds the account once, and an event rolled back on failure can be reapplied. |
| Budget exhaustion | One of two competing requests is refused when the wallet funds only one report. A request below the estimate is refused. | The admitted request gets one hold. Replaying its request key returns the same job. |
| Timeout and cancellation | An expired queued job never invokes its generator. A canceled job cannot be retried. Both release their holds without a usage debit. | A fresh, audited retry can claim released credit and settle a verified output once. The DSH deadline unit test separately disposes a fixture activation. |
| Retry and reconciliation | Invalid output receives no debit. Competing admin retries admit one retry, and exhausted retries leave funds available. | A verified output, attempt history and one ledger debit commit together. |

The new test set a queued job’s timestamp to one hour earlier. Before the fix, it observed one generator invocation where zero were expected. The [pilot store](../server/shared/pilotReportStore.ts) now expires queued work after five minutes. It records the failed attempt and releases the hold atomically. An already claimed row retains its hold, and the worker rechecks the deadline before invoking the generator. Concurrent workers cannot record the same timeout twice. This is a queue deadline. An execution deadline for long-running pilot providers remains outside the current synchronous synthetic report workflow. [PostgreSQL assertions](../server/tests/postgres.test.ts)

## Reproduction and evidence

Run the following commands in PowerShell from the repository root. Use a fresh JSON path on each fixture benchmark invocation. Set `CACTUS_TEST_DATABASE_URL` to a disposable PostgreSQL instance before running the server commands. The recorded server runs used local isolated PostgreSQL and signed fixture events.

```powershell
$scratch = 'D:/cactus-claw-release-checks'
$env:TEMP = $scratch
$env:TMP = $scratch
$node = "$scratch/node24.exe"

Push-Location harness
& $node heldout-benchmark.mjs --repetitions 20 --output "$scratch/heldout-ladder-replay.json"
& $node --test eval.test.mjs gradersV2_1.test.mjs workflow-fixtures.test.mjs
Pop-Location

Push-Location server
& $node node_modules/typescript/bin/tsc --noEmit
& $node node_modules/vitest/vitest.mjs run --configLoader runner --reporter=default --reporter=json --outputFile.json="$scratch/heldout-pilot-replay.json"
Pop-Location

& $node node_modules/vitest/vitest.mjs run --configLoader native tests/dshAgentDelegation.test.ts
```

Saved locally on D: `heldout-ladder-2026-12-15.json` contains every artifact check and timing sample. `heldout-pilot-assertions-final.json` and `heldout-delegation-assertions.json` contain the per-test results. No external messages, live charges, or deployment actions occurred.

**Best next local step.** Run the same five inputs through the packaged DSH entry point using an approved fixture backend. Carry a job ID across the parent, child and tool usage records so the serial/parallel comparison can verify the actual runtime trace and reconcile usage to each deliverable before enabling a paid staging provider.
