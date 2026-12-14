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
| `src/main/libs/endpoints.ts` | Phase 4 | Remove NetEase/Youdao server, update, store, and portal URLs | Uses `CACTUS_SERVER_BASE_URL` env or `BRAND.websiteUrl` |
| `src/renderer/services/endpoints.ts` | Phase 4 | Remove `api-overmind.youdao.com`, `lobsterai.youdao.com`, `c.youdao.com` URLs | Uses `BRAND.websiteUrl` or disabled |
| `src/shared/analytics/constants.ts` | Phase 4 | Disable `rlogs.youdao.com` analytics endpoint | Set to `''` |
| `src/main/libs/mainLogReporter.ts` | Phase 4 | Disable analytics reporting when endpoint is empty | — |
| `src/main/remote/remoteTelemetryRuntime.ts` | Phase 4 | Remove `lobsterai-server*.youdao.com` environment map | — |
| `src/shared/neteaseMail/constants.ts` | Phase 4 | Disable `open.mail.163.com` and `mail.163.com` OAuth endpoints | — |
| `src/shared/providers/constants.ts` | Phase 4 | Remove Chinese-only presets and `lobsterai-server` from locale lists; gate `custom` behind dev flag | — |
| `src/shared/dshEngine/hostConstants.ts` | Phase 4 | Restrict `RETAINED_IM_PLATFORM_LIST` to `telegram` and `discord` | — |
| `dsh-bundles/lobsterai-channels/plugins/channel-registry.mjs` | Phase 4 | Remove Feishu, Weixin, DingTalk, WeCom, QQ, POPO drivers | Deleted corresponding `drivers/*.mjs` files |
| `package.json` | Phase 4 | Remove `@larksuiteoapi/node-sdk` and `@wecom/wecom-aibot-sdk` | — |
| `SKILLs/skills.config.json` | Phase 4 | Remove China-only skills (`baidu-drive`, `pkulaw`, `connector-*`) | Deleted corresponding `SKILLs/` directories |
| `src/renderer/services/wecomBotAuthorization.ts` | Phase 4 | Stub removed WeCom SDK call | Removed `@wecom/wecom-aibot-sdk` import |
| `src/main/im/imGatewayManager.ts` | Phase 4 | Stub removed Feishu SDK dynamic imports | Removed `@larksuiteoapi/node-sdk` imports |
| `src/main/libs/sanitizeForLog.ts` | Phase 4 | Guard `ANALYTICS_ENDPOINT` when `LogReporterEndpoint.YoudaoAnalyzer` is empty | Prevents startup `Invalid URL` error |
| `src/main/main.ts` | Phase 4 | Bypass NetEase first-run login gate when `CACTUS_SERVER_BASE_URL` is unset | Re-enabled in Phase 10 |
| `src/renderer/App.tsx`, `src/renderer/components/login/FirstRunLoginIntroduction.tsx` | Phase 4 | Add "Enter as Admin (Local Mode)" bypass and `BRAND` name/terms URL | — |
| `src/renderer/components/window/WindowsAppTitleBar.tsx`, `src/renderer/components/cowork/ChatLoginExperienceModal.tsx` | Phase 3 | Replace remaining `LobsterAI` UI strings with `BRAND.name` (`CactusClaw`) | — |
| `public/logo.png`, `build/icons/**`, `resources/tray/**` | Phase 3 | Replace LobsterAI icons with transparent CactusClaw mascot logo (PNG, ICO, ICNS, tray) | — |
| `SKILLs/skills.config.json` | Step A | Remove Anthropic-licensed skills (`docx`, `pdf`, `pptx`, `xlsx`) | Deleted corresponding `SKILLs/` directories |
| `package.json`, `scripts/verify-dsh-runtime-urls.cjs`, `src/main/computerUse/computerUseRuntime.ts`, `computerUseKit.ts`, `src/shared/computerUse/constants.ts`, `src/main/skills/marketplaceTrust.ts`, `src/shared/agent/expertAssets.ts`, `presetAvatar.ts`, `src/shared/imageCreation/constants.ts`, `src/shared/pptCreation/constants.ts`, `src/shared/skin/kit.ts` | Step A | Remove all `*.nosdn.127.net` and `shared.ydstatic.com` URLs; make runtime tarballs & SHA-256 env-configurable | Uses `CACTUS_RUNTIME_CDN_BASE_URL` and `CACTUS_ASSET_CDN_HOST` |
| `public/*` | Step A | Delete unused NetEase/China-only channel & connector images | — |
| `src/shared/featureFlags.ts`, `src/renderer/components/skills/SkillsManager.tsx`, `src/renderer/components/kits/KitsManager.tsx` | Step A | Disable `ENABLE_EXPERT_PLAZA_UI` and `ENABLE_ONLINE_MARKETPLACE` in release | Keeps local skills working without store errors |
| `src/brand.ts`, `package.json` | Step A | Env-driven brand domain/URLs + `scripts/verify-release-brand.cjs` release guard | Fails release build (`CACTUS_RELEASE_BUILD=1`) if `example.com` remains |
| `.github/workflows/openclaw-check.yml` | Step A | Accept `dsh.runtimes[target].filename` when `url` is env-driven via `CACTUS_RUNTIME_CDN_BASE_URL` | Fixes CI check after removing `nosdn.127.net` URLs |
| `src/main/main.ts`, `src/main/ipcHandlers/dshHost/handlers.ts` | Step B | Replace `connect-src *` with `buildCspDirectives`; validate `shell.openExternal` via `openExternalSafely`; enforce `will-attach-webview` via `sanitizeWebviewPreferences` | Implemented in `src/main/security/` |
| `src/main/main.ts` | Step C | Encrypt `auth_tokens` via Electron `safeStorage` (`src/main/auth/secureTokenStore.ts`) instead of plaintext SQLite `kv` | — |
| `scripts/electron-builder-config.cjs` | Step F | Rename installer `artifactName` to `CactusClaw-*` and configure generic `publish` feed for `updates.<domain>` | — |
| `package.json`, `scripts/electron-builder-config.cjs`, `scripts/electron-builder-hooks.cjs`, `scripts/notarize.js`, `src/main/main.ts`, `AUDIT.md` | Step H | Add Electron Fuses + ASAR integrity, standard `CSC_LINK` signing/notarization guards, production DevTools lock, selective obfuscation, and client fingerprint headers | Implemented in `scripts/fuses.cjs`, `signingGuard.cjs`, `obfuscate-brand.cjs`, `generate-build-fingerprint.cjs`, `src/main/security/` |

## Rules
1. Put new code in new folders (`src/main/<brand>/`, `src/renderer/<brand>/`, `server/`) whenever possible.
2. Edit upstream files only when unavoidable, and keep the diff minimal.
3. Update this file in the same commit/PR as any upstream file modification.
