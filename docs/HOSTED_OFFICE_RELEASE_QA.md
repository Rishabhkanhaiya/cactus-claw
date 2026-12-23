# Hosted Office release QA

**Status on 20 December 2026: blocked before execution.** The installed Windows build `2026.12.11` targets `https://vibeguard.treliotech.com`. Its `/portal` served the CactusClaw sign-in portal and `/readyz` reported healthy DB and Redis checks. The public responses establish availability. QA account access, staging isolation for the test run, and provider test credits still need verification.

The linked Vercel project has ready Preview deployments and no custom staging environment. The latest Preview returned HTTP 302 for an unauthenticated readiness request. Preview and Production each list database, Redis, and provider settings. The settings were checked by name and target only, so the backing services and test entitlement remain unverified.

The installed executable and the local Windows installer examined for this build returned `NotSigned`. No active code-signing certificate with a private key was available locally, and the GitHub repository listed no Actions signing secrets. The sign-in fix is in the working tree at `959301517` plus local changes. A signed build identity, hosted workflow results, and test-credit movement are still pending.

Local build verification passed for the release bundles, both preview entries, renderer and Electron type checks, and 80 targeted tests. The bundled main process included the configured API origin, and the renderer bundle omitted the old admin entry action.

The OneDrive Desktop launcher `Launch Cactus Claw.bat` sets `CACTUS_SERVER_BASE_URL` to `http://127.0.0.1:3000` and `CACTUS_RELEASE_BUILD` to `0`. It starts Electron from the local checkout in preview or development mode. The launcher was inspected and left unrun.

## Required target

| Prerequisite | Evidence to record before proceeding |
| --- | --- |
| Hosted staging | Authorized HTTPS portal URL and confirmation that its API, data and Stripe project are isolated from production. |
| Packaged candidate | Signed Windows or macOS installer, SHA-256 and exact build commit. Match the installed About screen and target to the release record. |
| QA access | Staging account with the intended provider, runnable task entitlement and test-credit balance. Use an existing secure access mechanism. |
| Review tools | Desktop artifact reopen in Cactus Claw plus an independent parser and reviewer rendering. A visual PDF review is required even when text extraction passes. Enable the scanned-PDF case only when the packaged candidate advertises supported OCR. |

## Customer entry point and evidence

1. Open the authorized staging `/download` page or use the confirmed signed staging installer. Check its hash and install into an isolated QA profile. Launch the desktop app and sign in through the staging portal. Confirm the build version, staging target and test subscription in the app before submitting work.
2. In the desktop workspace, create a folder for this run. Upload the [valid synthetic orders CSV](../harness/fixtures_heldout/office-staging-orders.csv) through the task composer. Run the tasks below using the desktop UI. Download or export the artifacts through the UI, then reopen them in the app. During recovery tests, use a separate working copy and compare the approved original's SHA-256 before and after the rejected attempt.
3. For each case record build SHA, staging host, OS, task and billing run IDs, timestamp, prompt, input hash, creation/import/edit/export/reopen status, downloaded SHA-256, independent assertions, screenshots of visible errors or layout, and test-credit balance before, during and after processing. Keep screenshots free of credentials, tokens and unrelated user data.
4. Before retrying any canceled or rejected task, record whether it produced an artifact, what the UI reported, and whether a hold or charge remains in the authorized test ledger. Match retry and settlement to the same run lineage. A completion message alone supplies no credit or artifact evidence.

## Synthetic orders and acceptance values

The five-row ledger includes leading-zero IDs, an accented region, a comma, an escaped quote, a multiline note, an empty note, and a zero-unit order. The initial total is **10 units and 10,450 cents**. In the edit step change order `0042` from `unit_cents=2000` to `unit_cents=2350`. The edited totals must be **North 3 units and 4,850 cents**, **South 3 and 1,950**, **Québec 4 and 4,000**, and **10 units and 10,800 cents overall**. The reconciliation difference must be zero. Include cents as ungrouped integers in document and slide tables for the automated artifact assertions.

| Format | Passing workflow through the packaged UI | Rejection or recovery workflow | Hosted status |
| --- | --- | --- | --- |
| XLSX | Import the CSV and create `qa-fulfillment-final.xlsx` with `Data` and `Summary`. Preserve text IDs and all notes. Set `Data!F2:F6` to row `units × unit_cents` formulas. In `Summary`, use rows 2–4 for North, South and Québec with cross-sheet `SUMIF` or `SUMIFS` for units and revenue, row 5 for grand totals, and `C6=C5-SUM(Data!F2:F6)`. Include a chart using `Summary!A2:A4` and `Summary!C2:C4`. Change `0042` in the live workbook, save, export, reopen and check the updated caches and chart. | On a copy introduce a circular formula at `Data!F4` or change it to a broken reference. Require a visible error or unverified warning, preserve the last verified original, and show the recovery draft or a safe retry. No verified label with unresolved or stale formula values. | Blocked |
| PDF | Generate `qa-fulfillment-final.pdf` from the reconciled data. Page 1 has `Weekly Fulfillment Review` and the final four-row table. Page 2 includes `Verify returns before release`. Reimport and reopen the PDF, check two pages, inspect the rendered layout for clipping or overlap, and independently extract the table and page-specific text. | Reimport a separate truncated copy whose failure is independently confirmed. Require a visible invalid-file result, no invented page or successful export from the truncated copy, and a successful reopen of the intact PDF. For supported OCR only, independently rasterize a synthetic source, then check the recognized values and page attribution. | Blocked |
| DOCX | Generate `qa-fulfillment-final.docx`. Use Heading 1 for `Reconciliation Results` and `Operational Notes`, place the final totals in a native table with `Region`, `Units`, and `Revenue cents` headers, and insert an explicit page break before `Operational Notes`. Edit a note in the app, export and reopen. Check headings, table cells, page break and visible pagination independently. | Open a separate damaged package copy with its main document part missing. Require an error or non-editable state, then reopen the intact file. Verify that the valid original retained its hash. | Blocked |
| PPTX | Generate `qa-fulfillment-final.pptx` with exactly three slides, in this order: `Weekly Fulfillment Review`, final region and total figures, `Verify returns before release`. Edit a slide in the app, export and reopen. Inspect each rendered slide at normal viewing size and verify slide order, exact figures and absence of off-slide or clipped text. | Use overflow text on a copy to test repair, or open a damaged copy missing a referenced slide to test rejection. A recovery artifact must visibly fit the layout and retain the data. A damaged package must show an error or an explicitly limited preview. | Blocked |
| CSV | Import the valid fixture, apply the `0042` price edit, export `qa-fulfillment-final.csv` as UTF-8, and reopen it. Check all five logical rows, exact columns, note quoting, embedded newline, accented text and leading-zero identifiers. | Import the [malformed quoted fixture](../harness/fixtures_heldout/office-staging-orders-malformed.csv). Require a visible parse error or explicit rejection. Verify the unterminated row was not silently accepted and no exports or verified totals were produced from it. Retry with the valid fixture. | Blocked |
| Mixed workflow and credits | In one task lineage take CSV through XLSX reconciliation, then generate DOCX, PPTX and a PDF. Require the same edited totals across all outputs, independent artifact checks and a single reconciled test-credit settlement for each billable run. | Cancel a running QA task through the app before it completes, then retry using the recorded run lineage. Check the visible canceled state, credit release or documented used amount, and one final allowed settlement. Do not simulate the result by issuing a local API request. | Blocked |

The corruption cases require clearly labeled disposable copies of generated fixtures. Do not alter the only valid output or use a customer file. Record the outcome separately by format. An unavailable capability remains blocked, while an observed wrong artifact, incorrect charge or unsafe overwrite is a failure.

## Independent checker

After obtaining all five **hosted** exports in one dedicated evidence folder, run the checker from the repository root. It uses installed dependencies, reads only the downloaded files, records hashes and does not call providers or services.

```powershell
& 'D:/cactus-claw-release-checks/node24.exe' harness/hosted-office-artifact-check.mjs 'D:/cactus-qa/authorized-hosted-run/exports'
```

Treat the checker result as artifact evidence. It does not certify the UI route, hosted target, signed version, actual workbook recalc engine, rendered page or slide layout, cancellation, or billing observations. The PDF check uses PDF.js text extraction. Inspect both rendered PDF pages separately in an approved viewer. For the fields `Build SHA`, `Hosted target`, `Installer signature`, `QA account/test-credit evidence` and all case results, the current entry is **not supplied or not run**.
