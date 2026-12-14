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
| `package.json` | Phase 3 | Rebrand package `name`, `description`, `author` | Uses Cactus Claw placeholder values |
| `electron-builder.json` | Phase 3 | Rebrand `appId`, `productName`, `executableName`, `copyright` | Uses `com.cactusclaw.app` / `Cactus Claw` |
| `tsconfig.json` | Phase 3 | Include `src/brand.ts` in renderer/shared typecheck | — |
| `electron-tsconfig.json` | Phase 3 | Include `src/brand.ts` in main-process typecheck | — |
| `index.html`, `desktop-companion.html`, `companion-composer.html`, `companion-screenshot.html` | Phase 3 | Update `<title>` to `Cactus Claw` | — |
| `src/main/appConstants.ts` | Phase 3 | Source `APP_NAME`, `APP_ID`, `APP_USER_MODEL_ID`, `DB_FILENAME` from `src/brand.ts` | — |
| `src/main/main.ts` | Phase 3 | Use `APP_ID` for custom URL protocol and deep-link checks | Replaces `'lobsterai'` / `'lobsterai://'` |
| `src/main/i18n.ts` | Phase 3 | Rebrand user-visible main-process strings | — |
| `src/shared/feedback/constants.ts` | Phase 3 | Use `BRAND.privacyUrl` for `FEEDBACK_PRIVACY_URL` | — |
| `src/renderer/components/Settings.tsx` | Phase 3 | Use `BRAND` constants for About email, docs, community, terms URLs | — |
| `src/renderer/components/settings/AboutOpenSource.tsx` | Phase 3 | Add in-app Open Source Licenses modal | Credits LobsterAI (MIT, NetEase Youdao), DSH, OpenClaw, and third-party packages |
| `src/renderer/services/i18n.ts` | Phase 3 | Rebrand user-visible renderer i18n strings | — |

## Rules
1. Put new code in new folders (`src/main/<brand>/`, `src/renderer/<brand>/`, `server/`) whenever possible.
2. Edit upstream files only when unavoidable, and keep the diff minimal.
3. Update this file in the same commit/PR as any upstream file modification.
