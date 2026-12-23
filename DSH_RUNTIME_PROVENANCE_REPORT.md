# DSH Runtime Provenance Report (`DSH_RUNTIME_PROVENANCE_REPORT.md`)

**Date**: 2026-12-16  
**Scope**: Report only (no fixes applied, and no Windows installer packaging executed).

---

## 1. How the Packaged App Obtains DSH (Empty `package.json` URLs, Build Status, `rc.5` vs `rc.1` Mismatch)

### Where the runtime comes from
- **Packaged runtime (`resources/app.asar/dsh-runtime`)**: [electron-builder.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/electron-builder.json#L9-L63) copies `vendor/dsh-runtime/current` directly into `dsh-runtime` inside `app.asar`. On every pack run, `beforePack` in [electron-builder-hooks.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/electron-builder-hooks.cjs#L79-L161) syncs `vendor/dsh-runtime/<target>` (currently a Windows junction -> `vendor/dsh-runtime/win-x64`) into `vendor/dsh-runtime/current`, asserts required files (`package.json`, `lib/bin.js`, `node_modules`, `runtime-build-info.json`), ensures heavy optional binaries remain pruned, and confirms `dsh-bundles/lobsterai-host` & `dsh-bundles/lobsterai-channels` exist.
- **Runtime resolution (`dshRuntime.ts`)**: At launch, [resolveDshRuntimeCandidates](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/main/libs/dshRuntime.ts#L85-L97) resolves `resources/app.asar/dsh-runtime` (with fallback `resources/dsh-runtime`) in packaged builds and `vendor/dsh-runtime/current` in development. The app **never** downloads DSH from `package.json`'s `dsh.runtimes.*.url` at app runtime even though those empty URL fields remain in [package.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/package.json#L15-L34).

### Does a build succeed today?
- **Application & Electron TypeScript/Vite build**:
  - `npm run compile:electron` (`tsc --project electron-tsconfig.json`): **SUCCEEDS** (`exit 0`).
  - `npm run build` (`prebuild` + `tsc` + `vite build` + `build:previews`): **SUCCEEDS** (`exit 0`, built 6,233 modules in 23.68s).
- **DSH runtime URL verification & CI release pipeline**:
  - `node scripts/verify-dsh-runtime-urls.cjs`: **FAILS (`exit 1`)** with `FAIL mac-arm64|mac-x64|win-x64: no URL configured (set CACTUS_RUNTIME_CDN_BASE_URL or CACTUS_DSH_RUNTIME_*_URL)`.
  - [release.yml](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/.github/workflows/release.yml#L41-L65) runs `node scripts/verify-dsh-runtime-urls.cjs` **before** building installers, so the tag-triggered release workflow **fails** unless those CDN env/var values are configured AND actually serve matching tarballs. Additionally, [`.gitignore`](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/.gitignore#L18) excludes `vendor/dsh-runtime/`, and `release.yml` never runs `npm run dsh:runtime:host` on CI runners before `npm run dist:mac` / `npm run dist:win` (which causes `beforePack` `ensureBundledDshRuntime` to fail on a clean CI checkout).

### What the version mismatch (`0.2.2-rc.5` vs `0.2.2-rc.1`) means in practice
- [package.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/package.json#L11-L34) declares `"version": "0.2.2-rc.5"` (`@deepseek-ai/dsh`), and [runtime-build-info.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/vendor/dsh-runtime/win-x64/runtime-build-info.json) confirms the local Windows runtime was built from `@deepseek-ai/dsh@0.2.2-rc.5` on `2026-12-14T15:44:06.800Z`.
- Meanwhile `package.json` `dsh.runtimes.{mac-arm64,mac-x64,win-x64}` still hold stale `0.2.2-rc.1` descriptors (`filename: "dsh-runtime-0.2.2-rc.1-*.tar.gz"`, `sha256`, `size`).
- **Practical impact**:
  1. **Local ASAR-bundled desktop app**: Unaffected; executes `0.2.2-rc.5` from `vendor/dsh-runtime/current` (`app.asar/dsh-runtime`).
  2. **Archive packing & CDN verification**: [pack-dsh-runtime.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/pack-dsh-runtime.cjs#L50) names output archives `dsh-runtime-0.2.2-rc.5-<target>.tar.gz`. Meanwhile [verify-dsh-runtime-urls.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/verify-dsh-runtime-urls.cjs#L71-L100) constructs `${CACTUS_RUNTIME_CDN_BASE_URL}/${expected.filename}` (`...rc.1...`) and compares downloaded size/SHA-256 against the stale `rc.1` hashes, guaranteeing either HTTP `404` or checksum/size mismatch if pointed at a CDN hosting `0.2.2-rc.5` archives.
  3. **CI syntax check**: [openclaw-check.yml](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/.github/workflows/openclaw-check.yml#L66-L84) only checks format regexes when `url` is `""` (passing `!hasUrl && hasFilename`), so CI does not catch that `dsh.version` (`rc.5`) and `dsh.runtimes.*.filename` (`rc.1`) drifted out of sync.

---

## 2. License & Redistribution Eligibility

### Top-level DSH license
Path: [vendor/dsh-runtime/win-x64/LICENSE](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/vendor/dsh-runtime/win-x64/LICENSE#L1-L21)

> `MIT License`  
> `Copyright (c) 2026 DeepSeek`  
>  
> `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:`  
> `The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.`

**May we redistribute it?** **Yes** for commercial distribution under MIT, provided copyright and permission notices are preserved in distributions.

### Transitive dependency license audit & compliance notice gap
Direct scan of `vendor/dsh-runtime/win-x64/node_modules/*/package.json`:
- **Permissive**: `497` MIT, `49` Apache-2.0, `15` BSD-3-Clause, `11` ISC, `1` BSD-2-Clause, `1` BlueOak-1.0.0, `1` 0BSD, `1` `(BSD-2-Clause AND MIT)` (`@mixmark-io/domino@2.3.0`), `1` `(MIT OR CC0-1.0)` (`type-fest@4.41.0`), `1` Python-2.0 (`argparse@2.0.1`).
- **Weak copyleft / dual-licensed (no GPL/AGPL found)**:
  - `@deepseek-ai/libreoffice-kit@0.2.3`: **`MPL-2.0`** (JavaScript wrapper remains in runtime; native `@deepseek-ai/libreoffice-kit-win32-x64` & `wasm` binaries were pruned).
  - `@img/sharp-win32-x64@0.35.5`: **`Apache-2.0 AND LGPL-3.0-or-later`** (native binary addon bundling libvips; standard notice + replacement/linking terms apply under LGPL).
- **Redistribution notice gap found (report only, no fix yet)**: [electron-builder.json](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/electron-builder.json#L49-L52) filters out `!**/LICENSE`, `!**/LICENSE.md`, and `!**/LICENSE.txt` from `vendor/dsh-runtime/current`, while `prebuild` generates `NOTICE.txt` only for `word` (25 packages) and `sheet` (139 packages) — omitting DSH third-party notices from packaged `extraResources`.

---

## 3. Binary vs. Source Provenance, Checksums, and Verification

- **Build model (hybrid: prebuilt npm packages + source-controlled patches)**:
  - [build-dsh-runtime.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/build-dsh-runtime.cjs) installs upstream prebuilt npm packages (`@deepseek-ai/dsh@0.2.2-rc.5`, `pnpm@11.28.5`, plus native binaries such as `@img/sharp-win32-x64`, `koffi`, `@vscode/ripgrep`, `better-sqlite3`), applies **20 source-controlled patch scripts** in `scripts/dsh-patches/0.2.2-rc.5/` (from `01-app-boot-expose-internals-fallback.cjs` through `17-file-reference-dispose-guard.cjs`), and prunes `@deepseek-ai/libreoffice-kit-wasm`, `@deepseek-ai/libreoffice-kit-win32-x64`, `sherpa-onnx-node`, and `sherpa-onnx-win-x64`.
  - Host runtime size on disk (`vendor/dsh-runtime/win-x64`): **17,766 files**, **239,265,994 bytes** (`~228.2 MiB`).
- **Observed checksums**:
  - `runtime-build-info.json` `patchHash`: `97bd61d1b95598401f011e19f79ab84fd92d772904ebbcf6d6f721b0d2d7f032`
  - `vendor/dsh-runtime/win-x64/lib/bin.js` SHA-256: `36F86742E0C3CC1C3B2DBAA6582EE00B0C37BC4F5A190F7531B5303BF3EFB6D9`
  - `vendor/dsh-runtime/win-x64/package.json` SHA-256: `78001401D2A1D90360819BFA0D5F19ECF98EB4EFD82C81E019A4CCDA8FB17052`
  - Stale `package.json` `dsh.runtimes` archive descriptors (`0.2.2-rc.1`, not yet regenerated for `0.2.2-rc.5`):
    - `win-x64`: `471422a810be20b3a3fd9b048a7d99d4db2e2e1b0118aa70e782aac1878662b3` (`153,313,442` bytes)
    - `mac-arm64`: `82c253329e92061c7b7805e7e0426ddc31f08a1a5539c3fe82371da2ba1266c5` (`159,218,019` bytes)
    - `mac-x64`: `40ab2fd7360bf16c6a717e91b6023a261a8c56f68261d4457e96293d0db39192` (`160,567,308` bytes)
- **Verification chain**:
  - **Build/pack time**: `beforePack` ([electron-builder-hooks.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/electron-builder-hooks.cjs#L103-L161)) checks `target`, required entrypoints, and heavy package pruning; [verify-dsh-runtime.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/verify-dsh-runtime.cjs) verifies Electron-as-Node boot + bundled `pnpm --version`.
  - **Remote URL verification**: [verify-dsh-runtime-urls.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/verify-dsh-runtime-urls.cjs) streams CDN downloads and verifies byte length + SHA-256 (currently failing because URLs are empty).
  - **Packaged launch verification**: Electron Fuses `EnableEmbeddedAsarIntegrityValidation` + `OnlyLoadAppFromAsar` ([fuses.cjs](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/fuses.cjs)) binds `app.asar` (which contains `dsh-runtime`) on signed release builds.

---

## 4. Clean Windows VM Dynamic Capture & Static Outbound Domain Audit

### Dynamic VM network capture — HARD BLOCKER
- **Blocked (not run)**:
  1. `VBoxManage list vms` on this host lists only `"SRU_OS"` (Linux VM); no clean Windows VM exists on the machine.
  2. Windows installer packaging (`electron-builder --win`) is explicitly stopped until you have read this Step 5 report.
  - Therefore, a live packaged session packet/domain capture (login, Excel, PowerPoint, Research, Ops) in a clean Windows VM could not be executed in this step and remains pending VM availability + packaging approval.

### Static outbound domain inventory (inspected across `src/`, `scripts/`, `dsh-bundles/`, `vendor/dsh-runtime/`)

#### A. DSH runtime (`vendor/dsh-runtime/win-x64/node_modules/@deepseek-ai/*`)
- **Explicitly disabled by CactusClaw host config** ([cordis.patch.yml](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/dsh-bundles/lobsterai-host/cordis.patch.yml#L14-L34) and [L91-L95](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/dsh-bundles/lobsterai-host/cordis.patch.yml#L91-L95), plus `DSH_TELEMETRY_DISABLED=1` in [dshRuntime.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/main/libs/dshRuntime.ts#L143)):
  - `session-log-deepseek`, `plugin-package-inventory-deepseek`, `session-telemetry-otel` (`https://dsh-otel-collector.deepseeksvc.com`), `deepseek-account` / `llm-deepseek-account` (`https://harness.deepseek.com`, `https://platform.deepseek.com`), `desktop-product-telemetry`, `product-analytics`, `web-search-deepseek`, `web-deepseek-api`.
- **Remaining outbound URLs referenced inside DSH runtime packages** (reachable only if the corresponding plugin/UI action runs):
  - `https://registry.npmmirror.com` (`dsh-client-ui-plugin-market`) and `https://registry.npmjs.org` (`dsh-client-ui-plugin-manager`)
  - `https://huggingface.co` (`dsh-experimental-client-ui-voice-input`, `dsh-experimental-speech-to-text-sensevoice`)
  - `https://translate.googleapis.com`, `https://edge.microsoft.com` (`dsh-experimental-translator`)
  - `https://api.deepseek.com`, `https://api-docs.deepseek.com` (`dsh-llm-deepseek`, `dsh-client-ui-settings-*`)
  - `https://ai-gateway.vercel.sh` (`dsh-llm-pi-ai`)
  - `https://trtgsjkv6r.feishu.cn` (`dsh-client-ui-settings-account`)
  - `https://github.com` (`dsh-llm`, `dsh-experimental-forge-github`, `dsh-client-ui-file-*`)

#### B. Flagged NetEase / Youdao / Third-Party URLs in `src/`, `scripts/`, `dsh-bundles/` (non-test code)
- **Active NetEase / Youdao analytics & service domains (must audit/remove before commercial release)**:
  - [nsis-uninstall-analytics.nsh](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/nsis-uninstall-analytics.nsh#L6): **`https://rlogs.youdao.com/rlog.php`** (uninstaller analytics ping).
  - [environment.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/shared/remote/environment.ts#L8-L12): `https://lobsterai-server.youdao.com`, `lobsterai-server.inner.youdao.com`, `lobsterai-server-dev.inner.youdao.com`, `lobsterai-server-test.youdao.com`.
  - [decisionModelClient.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/main/libs/decisionModelClient.ts#L13): `https://lobsterai.youdao.com`.
  - [WelcomeDialog.tsx](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/renderer/components/WelcomeDialog.tsx#L5): `https://c.youdao.com/dict/hardware/lobsterai/lobsterai_service.html`.
  - [constants.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/shared/platform/constants.ts#L42-L129): `https://lobsterai.youdao.com/#/docs/...` and `https://ai.youdao.com` / `https://openapi.youdao.com/...` in [src/shared/providers/constants.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/shared/providers/constants.ts#L434-L437).
  - **NetEase Popo / Yunxin / Claw / Mail URLs**: [imGatewayManager.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/main/im/imGatewayManager.ts#L1823-L1827) (`f2e.popo.netease.com`, `open.popo.netease.com`, `claw.163.com`), [constants.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/renderer/components/im/constants.ts#L9-L10) (`yx-web-nosdn.netease.im`), [IMSettings.tsx](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/renderer/components/im/IMSettings.tsx#L772) (`claw.163.com`), [emailSkillConfigHelpers.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/renderer/components/skills/emailSkillConfigHelpers.ts#L29) (`help.mail.163.com`), [nimQrLogin.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/shared/im/nimQrLogin.ts#L40) (`lbs.netease.im`), [userMessageDisplay.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/renderer/utils/userMessageDisplay.ts#L15) (`nos.netease.com`).
  - **Third-party registries & IM gateways**: `https://registry.npmmirror.com/` in [handlers.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/main/ipcHandlers/dshHost/handlers.ts#L441-L456), [pluginViewModel.ts](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/src/renderer/components/dsh/pluginViewModel.ts#L23), and [setup-windows-env.bat](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/scripts/setup-windows-env.bat#L239); `api.dingtalk.com`, `oapi.dingtalk.com`, `open.feishu.cn`, `accounts.feishu*.cn`, `ilinkai.weixin.qq.com`, `clawhub.ai`, `api.deepseek.com`.
