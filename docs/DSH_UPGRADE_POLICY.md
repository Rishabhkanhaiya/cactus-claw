# DeepSeek Harness (DSH) Runtime Upgrade Policy

This document governs every version bump, patch update, and CI release of the embedded `@deepseek-ai/dsh` runtime shipped inside CactusClaw.

## 1. Exact Version Pinning (Zero Floating Ranges)
- `package.json` `dsh.version` and `dsh.pnpm` MUST be exact pinned versions (no `^`, `~`, `latest`, or `*` tags).
- `scripts/dsh-runtime-lock.json` records the pinned `@deepseek-ai/dsh` version, exact npm tarball integrity/shasum, expected patch set hash (`patchHash`), and target descriptor policy.
- `package.json` `dsh.runtimes` entries MUST match `dsh.version` in every `filename` (e.g., `dsh-runtime-0.2.2-rc.5-win-x64.tar.gz`). Any version or filename mismatch fails CI (`npm run dsh:upgrade-check` and `node scripts/verify-dsh-runtime-consistency.cjs`).

## 2. Deterministic CI Builds Per Target OS
- Release installers MUST build the DSH runtime from the pinned npm package on the target OS runner (`macos-latest` -> `npm run dsh:runtime:mac-arm64`, `windows-latest` -> `npm run dsh:runtime:win-x64`) rather than pulling unverified third-party archives.
- Every CI build runs:
  1. `node scripts/build-dsh-runtime.cjs <target>` (applies deterministic `scripts/patches/dsh/` patches and prunes heavy optional native packages)
  2. `npm run dsh:runtime:verify`
  3. `npm run dsh:upgrade-check`
  4. `npm run verify:no-banned-domains`
  5. `node scripts/generate-license-bundle.cjs`
- Release notes MUST record:
  - `dsh.version`
  - `patchHash` from `.build-info.json`
  - Archive/installer SHA-256 checksums

## 3. Patch Integrity & Sentinel Testing
- Every patch in `scripts/patches/dsh/` MUST have a corresponding sentinel check in `scripts/dsh-upgrade-check.cjs` verifying that the patched symbols exist in the built runtime and that upstream did not silently rename or bypass them.
- Before bumping `dsh.version`:
  1. Update `dsh.version` in `package.json` and regenerate `scripts/dsh-runtime-lock.json`.
  2. Build the runtime on both macOS and Windows (`npm run dsh:runtime:<target>`).
  3. Run `npm run dsh:upgrade-check` and `npm run dsh:runtime:verify`.
  4. Run the full DSH unit test suite (`src/main/libs/dsh/*.test.ts`, `src/main/libs/dshRuntime.test.ts`, `src/main/ipcHandlers/dshHost/handlers.test.ts`).
  5. Re-run `node scripts/generate-license-bundle.cjs` and inspect any new non-MIT/Apache/BSD/ISC licenses (especially GPL, LGPL, AGPL, MPL, or commercial licenses).

## 4. Mandatory Reliability Regression Run Before Merging Any Bump
- No DSH runtime upgrade may merge to `main` or ship in a release tag until a complete **DEV + HELD-OUT** evaluation cohort (`>= 10` runs per task, same model, same commit SHA) is run on the bumped runtime via `harness/runner.mjs` and compared against the prior pinned baseline in `harness/results/runs.json`.
- Any category whose 95% Wilson CI lower bound drops below the shipping threshold or regresses by >5 percentage points blocks the upgrade until root-caused and resolved.

## 5. Egress & Third-Party Domain Gate
- After rebuilding the DSH runtime for a new version, `npm run verify:no-banned-domains` MUST pass with zero banned domains across `vendor/dsh-runtime/current`, `dist`, `dist-electron`, and packaged `app.asar`.
- Any new outbound host introduced by an upstream DSH version MUST be audited, documented in `security/outbound-allowlist.json`, or stripped before release.
