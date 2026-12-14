# Upstream Patches Log

Every modification to an upstream file from `netease-youdao/LobsterAI` must be recorded here with its reason, per Master Rule #3.

## Upstream Baseline
- **Upstream Remote**: `https://github.com/netease-youdao/LobsterAI.git`
- **Baseline Tag**: `baseline-upstream`
- **Baseline Commit**: `129c2f0e83e9bdc46fb06c1f61e492a113a9c9d8`
- **Date**: 2026-12-14

## Modified Upstream Files

| File Path | Phase | Reason for Modification | Notes |
|---|---|---|---|
| `.husky/pre-commit` | Phase 1 | Add `gitleaks protect --staged` pre-commit secret scan | Falls back to warning if `gitleaks` is not installed locally; CI enforces via `.github/workflows/gitleaks.yml` |

## Rules
1. Put new code in new folders (`src/main/<brand>/`, `src/renderer/<brand>/`, `server/`) whenever possible.
2. Edit upstream files only when unavoidable, and keep the diff minimal.
3. Update this file in the same commit/PR as any upstream file modification.
