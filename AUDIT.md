# Security & Dependency Audit (`AUDIT.md`)

**Branch**: `phase-02-audit`  
**Baseline**: `129c2f0e83e9bdc46fb06c1f61e492a113a9c9d8` (`baseline-upstream`)  
**Scope**: Read-only security, outbound network, authentication, model configuration, chat channel, skill, storage, Electron security, and packaging audit.

---

## 0. Tamper-Resistance & Server-Side Enforcement Boundary

> **Important**: Client-side controls raise the cost of casual modification; they do **not** make the desktop binary impossible to reverse-engineer or bypass on a user-controlled machine. Every real security, billing, and quota boundary lives on `server/api`.

| Layer | Enforced Where | What It Does | Remaining Gap |
|---|---|---|---|
| **Electron Fuses & ASAR Integrity** | Client (`scripts/fuses.cjs`) | Disables `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, and `--inspect`; forces loading from `app.asar` and verifies the embedded ASAR header SHA-256 at startup. | Attacker with OS-level admin/debugger access can still patch the binary and strip fuses/signatures locally. |
| **OS Code Signing & Notarization** | Build/OS (`scripts/signingGuard.cjs`, `scripts/notarize.js`) | Signs Windows binaries (`CSC_LINK` + RFC 3161 timestamp) and signs + notarizes macOS builds (`notarytool`); fails release builds if missing. | Protects distribution authenticity; does not stop a user from running an unsigned local copy if OS Gatekeeper/SmartScreen is bypassed. |
| **Renderer Hardening** | Client (`src/main/security/devToolsGuard.ts`, `webviewGuard.ts`, `preload.ts`) | Disables DevTools and inspect shortcuts in production (`CACTUS_ENABLE_DEVTOOLS=1` override for maintainer debugging); enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and `contextBridge`-only IPC. | Does not stop external OS-level memory inspection. |
| **Selective Obfuscation** | Build (`scripts/obfuscate-brand.cjs`) | Obfuscates only CactusClaw-added modules (`brand.js`, `auth`, `security`, `updates`, `cactusProxyConfig.js`) while keeping upstream LobsterAI code readable. | Obfuscation only slows static inspection; determined reverse engineers can deobfuscate JS. |
| **Version & Build/ASAR Fingerprint** | **Server** (`server/api/integrity/middleware.ts`, `client_releases`, `tamper_audit_logs`) | Requires `x-cactus-version`, `x-cactus-build-hash`, `x-cactus-asar-hash`, and `x-cactus-device-id` on `/v1/*`; rejects old versions (`426`) and unknown/tampered hashes (`403` + abuse audit log) against server-published `client_releases`. | An attacker who extracts headers from a valid signed release and replays them from a custom script can mimic the fingerprint, which is why per-user auth, rate limits, spend caps, and Stripe billing remain strictly enforced server-side. |

---

## 1. Outbound Network & External Domains

### NetEase / Youdao & Telemetry Endpoints
| Domain | File & Line | Purpose | Decision |
|---|---|---|---|
| `lobsterai-server.youdao.com` / `lobsterai-server.inner.youdao.com` | `src/main/libs/endpoints.ts:33-34` | Auth exchange/refresh, server models, model proxy, HTML share (`getServerApiBaseUrl`) | **Replace** (with our own `api.<domain>` in Phase 4/5/10) |
| `lobsterai-server-dev.inner.youdao.com` / `lobsterai-server-test.youdao.com` | `src/main/remote/remoteTelemetryRuntime.ts:22,24` | Remote telemetry runtime endpoints | **Remove** |
| `api-overmind.youdao.com` | `src/main/libs/endpoints.ts:57-114` | Update check, manual update check, skill store, MCP marketplace, kit store, expert store, image/PPT creation examples | **Replace / Remove** |
| `lobsterai.youdao.com` / `lobsterai.inner.youdao.com` | `src/main/libs/endpoints.ts:69,86-87`, `src/main/i18n.ts:268` | Portal, fallback download list, pricing page | **Replace** |
| `c.youdao.com` | `src/renderer/components/WelcomeDialog.tsx:5`, `src/renderer/components/Settings.tsx:815`, `src/shared/feedback/constants.ts:25` | Terms of service, privacy policy, mobile download page | **Replace** (with our own docs/legal pages in Phase 3) |
| `rlogs.youdao.com` | `src/shared/analytics/constants.ts:2` | Analytics / `rlog.php` telemetry reporting | **Remove** |
| `ydhardwarebusiness.nosdn.127.net` | `src/main/computerUse/computerUseRuntime.ts:74` | NetEase NOS CDN download for Computer Use runtime | **Replace / Remove** |
| `ydhardwarecommon.nosdn.127.net` | `src/main/computerUse/computerUseKit.ts:31` | NetEase NOS CDN image asset | **Replace / Remove** |
| `ydschool-video.nosdn.127.net` | `package.json:16,21,26`, `src/main/computerUse/computerUseRuntime.ts:86` | DSH runtime tarballs & Computer Use macOS runtime zip | **Replace** (self-host on own CDN/R2/S3) |
| `nos.netease.com` | `src/renderer/utils/userMessageDisplay.ts:15` | NetEase NOS object storage reference | **Remove** |
| `yx-web-nosdn.netease.im` | `src/renderer/components/im/constants.ts:9` | NetEase IM icon/asset CDN | **Remove** |
| `open.mail.163.com` / `mail.163.com` / `help.mail.163.com` | `src/shared/neteaseMail/constants.ts:4,114`, `src/renderer/components/skills/emailSkillConfigHelpers.ts:29` | NetEase 163 Mail OAuth & MCP integration | **Remove** |
| `claw.163.com` | `src/main/im/imGatewayManager.ts:3139` | NetEase Mail IM token gateway | **Remove** |
| `open.popo.netease.com` / `f2e.popo.netease.com` / `nws.popo.netease.com:11012` | `src/main/im/imGatewayManager.ts:1822,1824`, `dsh-bundles/lobsterai-channels/plugins/drivers/popo.mjs:8` | NetEase POPO IM polling, H5, STOMP WebSocket | **Remove** |
| `lbs.netease.im` / `doc.yunxin.163.com` | `src/shared/im/nimQrLogin.ts:40`, `src/main/im/types.ts:323` | NetEase IM (NIM) QR login & docs | **Remove** |

### AI Provider & Auth Endpoints
| Domain | File & Line | Purpose | Decision |
|---|---|---|---|
| `api.anthropic.com` / `console.anthropic.com` | `src/main/libs/dsh/dshProviderSync.ts:330`, `src/shared/providers/constants.ts:624,627` | Anthropic Claude API | **Keep** (route through our server proxy in Phase 10+) |
| `api.openai.com` / `platform.openai.com` / `auth.openai.com` / `chatgpt.com` | `src/main/libs/dsh/dshProviderSync.ts:328`, `src/main/libs/openaiCodexAuth.ts:5,33,34`, `src/main/libs/modelAuthProxy.ts:46` | OpenAI API & Codex OAuth | **Keep** (server-proxied for commercial plan) |
| `generativelanguage.googleapis.com` / `aistudio.google.com` | `src/main/libs/coworkModelApi.ts:61`, `src/shared/providers/constants.ts:588` | Google Gemini API | **Keep** |
| `api.x.ai` / `auth.x.ai` / `console.x.ai` | `src/main/libs/claudeSettings.ts:1021`, `src/main/libs/xaiAuth.ts:8,42`, `src/shared/providers/constants.ts:605` | xAI Grok API & OAuth | **Keep / Evaluate** |
| `openrouter.ai` | `src/main/libs/dsh/dshProviderSync.ts:343` | OpenRouter API | **Keep (dev flag)** |
| `api.github.com` / `github.com` / `api.githubcopilot.com` / `api.individual.githubcopilot.com` | `src/main/libs/githubCopilotAuth.ts:20,22,24`, `src/main/skills/skillManager.ts:1147` | GitHub Copilot OAuth/API & GitHub skill install | **Keep / Evaluate** |
| Chinese model providers (`api.deepseek.com`, `api.moonshot.cn`, `api.kimi.com`, `api.minimax.io`, `api.minimaxi.com`, `api.stepfun.com`, `api.xiaomimimo.com`, `token-plan-cn.xiaomimimo.com`, `ark.cn-beijing.volces.com`, `dashscope.aliyuncs.com`, `coding.dashscope.aliyuncs.com`, `qianfan.baidubce.com`, `open.bigmodel.cn`, `api.siliconflow.cn`, `openapi.youdao.com`, `ai.youdao.com`, `api.typesafe.ai`, `developer.amd.com.cn`) | `src/shared/providers/constants.ts`, `src/main/libs/dsh/dshProviderSync.ts`, `src/renderer/components/Settings.tsx`, `src/shared/decisionModel/endpoint.ts` | Chinese / vendor model presets | **Remove / Hide behind dev flag** (Phase 4) |

### Chat Channel Endpoints
| Domain | File & Line | Purpose | Decision |
|---|---|---|---|
| `api.telegram.org` | `src/main/im/imGatewayManager.ts:1132`, `dsh-bundles/lobsterai-channels/plugins/drivers/telegram.mjs:15` | Telegram Bot API | **Keep (if supported)** |
| `discord.com` / `gateway.discord.gg` | `src/main/im/imGatewayManager.ts:1207`, `dsh-bundles/lobsterai-channels/plugins/drivers/discord.mjs:178` | Discord REST & WebSocket gateway | **Keep (if supported)** |
| `open.feishu.cn` / `accounts.feishu*.cn` / `open.larksuite.com` / `accounts.larksuite*.com` | `src/main/im/feishuInstallAuth.ts:9-17,46`, `dsh-bundles/lobsterai-channels/plugins/drivers/feishu.mjs:204` | Feishu / Lark IM | **Remove** (Phase 4) |
| `api.dingtalk.com` / `oapi.dingtalk.com` | `src/main/im/imGatewayManager.ts:1372,2327`, `dsh-bundles/lobsterai-channels/plugins/drivers/dingtalk.mjs:15` | DingTalk IM | **Remove** (Phase 4) |
| `qyapi.weixin.qq.com` / `openws.work.weixin.qq.com` | `dsh-bundles/lobsterai-channels/plugins/drivers/wecom.mjs:7-8` | WeCom (Enterprise WeChat) | **Remove** (Phase 4) |
| `ilinkai.weixin.qq.com` / `novac2c.cdn.weixin.qq.com` | `src/shared/im/weixin.ts:9`, `dsh-bundles/lobsterai-channels/plugins/drivers/weixin.mjs:8` | WeChat personal IM | **Remove** (Phase 4) |
| `bots.qq.com` / `api.sgroup.qq.com` | `src/main/im/imGatewayManager.ts:2034`, `dsh-bundles/lobsterai-channels/plugins/drivers/qq.mjs:12` | QQ Bot IM | **Remove** (Phase 4) |

### Search, Marketplace, Package Registries & Build Scripts
| Domain | File & Line | Purpose | Decision |
|---|---|---|---|
| `www.google.com` / `www.bing.com` / `www.baidu.com` | `src/main/libs/webSearchHost.ts:177,182`, `src/shared/browserWebAccess/constants.ts:68` | In-app web search fallback | **Keep Google/Bing; Remove Baidu** |
| `registry.npmmirror.com` / `registry.npmjs.org` | `src/main/ipcHandlers/dshHost/handlers.ts:440`, `src/renderer/assets/office-fonts/sources.json:25` | DSH plugin install registry | **Replace `npmmirror` with `registry.npmjs.org`** |
| `agent.qcc.com` / `apim-gateway.pkulaw.com` / `cas.pkulaw.com` / `auth.tdx.com.cn` / `txmcp.tdx.com.cn:3001` | `src/main/mcp/qichachaMcpAuth.ts:7`, `src/main/mcp/marketplaceOAuth.ts:8-12,152` | China-only MCP marketplace OAuth (Qichacha, Pkulaw, Tongdaxin) | **Remove** (Phase 4) |
| `mcp.notion.com` | `src/main/ipcHandlers/mcp/handlers.ts:223` | Notion MCP OAuth | **Keep** |
| `clawhub.ai` | `src/renderer/services/i18n.ts:4080` | Example skill hub URL in i18n copy | **Replace** |
| `cdn.sheetjs.com` / `fonts.googleapis.com` / `fonts.gstatic.com` | `SKILLs/skill-creator/eval-viewer/viewer.html:10`, `eval_review.html:7-8` | External CDN scripts/fonts in `skill-creator` HTML viewer | **Keep / Bundle locally** |
| `www.python.org` / `bootstrap.pypa.io` / `github.com` (PortableGit) | `scripts/setup-python-runtime.js:27-29`, `scripts/setup-mingit.js:24` | Build-time runtime fetchers | **Keep (build-time only)** |

---

## 2. Authentication & Token Storage

- **Login flow**: Browser-based OAuth via `openBrowserLogin` (`src/main/libs/authBrowserLogin.ts:91-153`), which opens the portal login page using `shell.openExternal` and listens for a redirect to a local loopback HTTP callback server (`src/main/libs/authLocalCallbackServer.ts:186`) or falls back to the `lobsterai://` custom URL protocol (`src/main/main.ts:5325-5342`).
- **Server endpoints**: Auth exchange, refresh, and server-hosted models use `getServerApiBaseUrl()` (`src/main/libs/endpoints.ts:31-49`), targeting `https://lobsterai-server.youdao.com` (prod) or `https://lobsterai-server.inner.youdao.com` (test).
- **Token storage**: `saveAuthTokens` (`src/main/main.ts:5896-5901`) stores `{ accessToken, refreshToken }` in SQLite `kv` table under key `'auth_tokens'` as **unencrypted plaintext JSON**.
- **OS-keychain (`safeStorage`) usage**: `safeStorage` is used only in `src/main/mobileRemoteControl.ts:6,101,123`, `src/main/mcp/mcpOAuthManager.ts:7,118`, and `src/main/installationIdentity.ts:130` — **not** for `auth_tokens` or provider API keys.

---

## 3. Model Configuration & Runtime Sync

- **Storage**: Provider configurations, base URLs, and API keys are persisted in SQLite (`cowork_config` / `kv` via `src/main/sqliteStore.ts` and `src/main/coworkStore.ts`), with provider presets defined in `src/shared/providers/constants.ts`.
- **DSH / OpenClaw Runtime Sync**:
  - The primary agent runtime is **DeepSeek Harness (`DSH`)** (`@deepseek-ai/dsh@0.2.2-rc.5` in `package.json:10-30`), managed by `src/main/libs/dsh/dshHostManager.ts` and `src/main/libs/dsh/dshBootstrap.ts`.
  - `src/main/libs/dsh/dshProviderSync.ts:1-896` translates SQLite provider & MCP configs into live in-memory payloads (`syncProviders`, `syncMcpServers`) consumed by `@lobsterai/dsh-bundle` (`dsh-bundles/lobsterai-host`).
  - `src/main/libs/agentEngine/dshRuntimeAdapter.ts` adapts DSH session control and streaming events to Cowork.
  - `dsh-bundles/lobsterai-host/cordis.patch.yml` disables upstream DSH telemetry plugins listed in `DSH_REQUIRED_DISABLED_TELEMETRY_IDS` (`src/shared/dshEngine/hostConstants.ts:91-99`).

---

## 4. Chat Channels & Native Modules

- **Architecture**: Channel config lives in SQLite (`im_config`, `im_session_mappings` via `src/main/im/imStore.ts`) and is bridged to `dsh-bundles/lobsterai-channels/plugins/drivers/*.mjs` via `src/main/im/dshChannelsBridge.ts` and `src/main/im/dshImInboundHandler.ts`.
- **Active platforms (`RetainedImPlatform` in `src/shared/dshEngine/hostConstants.ts:58-79`)**:
  - `feishu` (`@larksuiteoapi/node-sdk` in `package.json:294`, `dsh-bundles/lobsterai-channels/plugins/drivers/feishu.mjs`)
  - `wecom` (`@wecom/wecom-aibot-sdk` in `package.json:349`, `dsh-bundles/lobsterai-channels/plugins/drivers/wecom.mjs`)
  - `dingtalk` (`dsh-bundles/lobsterai-channels/plugins/drivers/dingtalk.mjs`, `dingtalk-card.mjs`)
  - `weixin` (`dsh-bundles/lobsterai-channels/plugins/drivers/weixin.mjs`)
  - `qq` (`dsh-bundles/lobsterai-channels/plugins/drivers/qq.mjs`)
  - `popo` (NetEase POPO: `dsh-bundles/lobsterai-channels/plugins/drivers/popo.mjs`, `popo-protocol.mjs`, `popo-webhook.mjs`)
  - `telegram` (`dsh-bundles/lobsterai-channels/plugins/drivers/telegram.mjs`)
  - `discord` (`dsh-bundles/lobsterai-channels/plugins/drivers/discord.mjs`)
- **Retired platforms**: `nim`, `netease-bee`, `email` (`RetiredImPlatform` in `src/shared/dshEngine/hostConstants.ts:81-86`).
- **Native / Binary Modules (`package.json:95-110`)**:
  - `better-sqlite3@13.0.3` (prebuilt N-API binary, SQLite)
  - `koffi@^3.3.2` (FFI native calls)
  - `selection-hook@2.1.2` (native OS text-selection hook)
  - `bufferutil@^4.1.0`, `utf-8-validate@^6.0.6` (WebSocket native addons)
  - `playwright-core@1.65.1` (browser automation binary)

---

## 5. Bundled Skills (`SKILLs/`) & Permissions

Skills are configured in `SKILLs/skills.config.json` and managed by `src/main/skills/skillManager.ts`:

| Skill | Default Enabled | Access Scope | Notes |
|---|---|---|---|
| `docx`, `pdf`, `pptx`, `xlsx` | `true` (`alwaysEnabled`) | Local filesystem, Python/Node scripts, headless browser (`pptx`) | **CRITICAL (Phase 1)**: Anthropic Proprietary license — must remove/replace |
| `web-search` | `true` (`alwaysEnabled`) | Network / Web search | Keep (audit search endpoint) |
| `lobsterai-image-processing` | `true` (`alwaysEnabled`) | Local filesystem, image processing | Rebrand / Keep |
| `frontend-design` | `true` (`alwaysEnabled`) | Prompt / code generation | Apache-2.0, Keep |
| `imap-smtp-email` | `true` (`alwaysEnabled`) | Network (IMAP/SMTP), credentials | MIT, Keep if email supported |
| `skill-creator` | `true` (`alwaysEnabled`) | Local filesystem, Python eval scripts, CDN in `viewer.html` | Apache-2.0, Keep |
| `connector-feishu`, `connector-dingtalk`, `connector-wecom` | `false` | IM APIs / Network | Remove in Phase 4 |
| `baidu-drive`, `pkulaw` | `false` | China-only cloud/legal APIs, shell install scripts | Remove in Phase 4 |
| `connector-github` | `false` | GitHub API / `gh` CLI | Keep |

---

## 6. Storage & Encryption

- **Database**: `userData/lobsterai.sqlite` (`src/main/sqliteStore.ts:96-100`, `WAL` mode, `synchronous = FULL`), located under `%APPDATA%/LobsterAI` (Windows), `~/Library/Application Support/LobsterAI` (macOS), or `~/.config/LobsterAI` (Linux).
- **Tables** (`src/main/AGENTS.md:104-137`): `kv`, `cowork_sessions`, `cowork_messages`, `cowork_message_edits`, `cowork_message_versions`, `cowork_message_version_switches`, `cowork_session_capsules`, `cowork_config`, `agents`, `user_memories`, `user_memory_sources`, `memory_file_meta`, `im_config`, `im_session_mappings`, `mcp_servers`, `mcp_launch_resolutions`, `user_plugins`, `subagent_runs`, `subagent_messages`, `dsh_subagent_agent_bindings`, `browser_credentials`, `library_*`, `lobster_scheduled_tasks`, `lobster_scheduled_task_runs`, `scheduled_task_meta`.
- **On-disk state**:
  - `userData/dsh-profile/` (isolated DSH home)
  - `userData/workspaces/<agentId>/` (agent workspaces & Markdown memory)
  - `userData/logs/main-YYYY-MM-DD.log` (`electron-log`)
- **Encryption**:
  - `auth_tokens` and provider API keys in `kv` / `cowork_config` are stored as **plaintext JSON** in SQLite.
  - `safeStorage` is used only for mobile remote control, MCP OAuth tokens, and installation identity.

---

## 7. Electron Security & IPC

- **Main Window (`src/main/main.ts:16337-16351`)**:
  - `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, `enableWebSQL: false`, `navigateOnDragDrop: false`.
  - **Gap**: `webviewTag: true` (`src/main/main.ts:16346`) is enabled on `mainWindow`.
- **Auxiliary Windows**: `companionWindow.ts:174-177`, `agentBrowserHost.ts:906-910`, `webSearchHost.ts:504-508`, `htmlOffscreenRenderer.ts:97-101`, `libraryThumbnailRenderer.ts:413-416`, `wordPanel/handlers.ts:44`, `appQuitDialog.ts:167-169`, `restoreProgressWindow.ts:161-163` all enforce `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`.
- **Content Security Policy (`src/main/main.ts:16272-16285`)**:
  - `default-src 'self'`
  - `script-src 'self'` (prod; `'unsafe-inline'` in dev only; `'wasm-unsafe-eval'` for Word panel)
  - `style-src 'self' 'unsafe-inline' https:`
  - `connect-src *` (`src/main/main.ts:16280`) — **allows connections to any domain**
  - `frame-src 'self' file: http://127.0.0.1:*` (`src/main/main.ts:16284`)
- **Preload (`src/main/preload.ts`)**: Uses `contextBridge.exposeInMainWorld` (2,218 lines; newer channels use `src/shared/<domain>/constants.ts`, older inline channels in `main.ts`/`preload.ts` still use string literals).
- **Protocol Handler**: `app.setAsDefaultProtocolClient('lobsterai', ...)` (`src/main/main.ts:5325,5332`).
- **`shell.openExternal`**: Called in `src/main/main.ts:5833,9128,10856,15594`, `src/main/ipcHandlers/dshHost/handlers.ts:310`, `src/main/ipcHandlers/mcp/handlers.ts:109`, `src/main/libs/openaiCodexAuth.ts:390`, `src/main/libs/xaiAuth.ts:505,595`.

### Prioritized Electron Security Gaps
1. **High — `connect-src *` in CSP (`src/main/main.ts:16280`)**: Allows renderer XHR/fetch/WebSocket connections to any arbitrary origin. Should be locked down to `'self'`, `https://api.<domain>`, and explicitly allowlisted origins.
2. **High — Plaintext `auth_tokens` and API keys in SQLite (`src/main/main.ts:5896-5901`)**: Tokens and keys in `kv`/`cowork_config` are not encrypted with `safeStorage`. (Note: in Phase 10+, AI provider keys move off the client to your server entirely.)
3. **Medium — `webviewTag: true` on `mainWindow` (`src/main/main.ts:16346`)**: `<webview>` increases attack surface if untrusted URLs are loaded; verify `will-attach-webview` validation or replace with `WebContentsView`.
4. **Medium — `shell.openExternal` URL validation**: Ensure every `openExternal` call site (especially IPC-triggered ones in `main.ts:5833,15594` and `dshHost/handlers.ts:310`) strictly validates `https:`/`http:` schemes and rejects `file:`, `javascript:`, `smb:`, etc.
5. **Low — `style-src 'unsafe-inline' https:` & `frame-src ... file:` (`src/main/main.ts:16277,16284`)**: Broad `https:` styles and `file:` frames should be narrowed where feasible.

---

## 8. Packaging & Update Feed

- **Config**: `electron-builder.json` + `scripts/electron-builder-config.cjs`.
- **App Identity (`electron-builder.json:2-4`)**:
  - `appId`: `com.lobsterai.app`
  - `productName`: `LobsterAI`
  - `executableName`: `LobsterAI`
- **Signing (`scripts/electron-builder-config.cjs:111-120`)**:
  - macOS: `scripts/notarize.js` (`appstoreconnect.apple.com`) + `scripts/mac-webauthn-entitlements.cjs`.
  - Windows: Internal Youdao signing hook (`YD_SIGN_*` env vars; skips with warning if absent).
- **Update Feed**:
  - App update checks call `api-overmind.youdao.com` (`src/main/libs/endpoints.ts:55-65`).
  - Optional web installer (`LOBSTERAI_WEB_INSTALLER=1`) embeds `LOBSTERAI_WEB_PKG_URL` or `LOBSTERAI_WEB_PKG_BASE_URL` (`scripts/electron-builder-config.cjs:43-70`).
