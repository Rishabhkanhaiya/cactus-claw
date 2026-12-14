# License Audit

Baseline commit: `129c2f0e83e9bdc46fb06c1f61e492a113a9c9d8` (`baseline-upstream`)

## 1. Pinned Agent Runtimes

| Component | Package / Source | Pinned Version | License | Decision |
|---|---|---|---|---|
| OpenClaw | `openclaw` (`resources/openclaw-bootstrap/manifest.json`) | `2026.2.23` | `MIT` | Keep |
| DeepSeek Harness (DSH) | `@deepseek-ai/dsh` (`package.json` -> `dsh`) | `0.2.2-rc.5` | `MIT` | Keep |
| Host & Channel Bundles | `dsh-bundles/lobsterai-host`, `dsh-bundles/lobsterai-channels` | `1.0.0` | MIT (repo root) | Keep (channels trimmed in Phase 4) |

---

## 2. Flagged Non-Permissive / Dual / Unknown Dependencies

### Direct Dependencies Flagged
| Package | Scope | Version | License | Risk & Decision |
|---|---|---|---|---|
| `dompurify` | `devDependencies` | `3.4.17` | `(MPL-2.0 OR Apache-2.0)` | **Keep (Elect Apache-2.0)**: Permissive under Apache-2.0 option. |
| `jszip` | `devDependencies` | `3.10.2` | `(MIT OR GPL-3.0-or-later)` | **Keep (Elect MIT)**: Permissive under MIT option. |

### Transitive Dependencies Flagged (from `package-lock.json`, 1,798 total packages)
| Package | Version | License | Risk & Decision |
|---|---|---|---|
| `khroma` | `2.1.0` | `UNKNOWN` | **Review / Verify**: Check upstream repo license before commercial release (likely MIT). |
| `qrcode-terminal` (nested under `npm`) | `0.12.0` | `UNKNOWN` | **Keep / Dev-only**: Nested inside `npm`; verify if bundled in production `app.asar`. |
| `spawn-command` | `0.0.2` | `UNKNOWN` | **Review / Verify**: Check upstream repo license (typically MIT). |
| 12 transitive packages | various | `MPL-2.0` | **Keep**: Weak file-level copyleft; compliant if unmodified. |
| 1 transitive package | various | `EPL-2.0` | **Keep**: Weak copyleft; compliant if unmodified. |

---

## 3. All Direct Dependencies (152 total)

| Package | Scope | Requested | Resolved | License | Status |
|---|---|---|---|---|---|
| `@modelcontextprotocol/sdk` | dependencies | `^1.27.1` | `1.32.2` | `MIT` | OK |
| `better-sqlite3` | dependencies | `^13.0.3` | `13.1.1` | `MIT` | OK |
| `bufferutil` | dependencies | `^4.1.0` | `4.2.0` | `MIT` | OK |
| `cheerio` | dependencies | `^1.2.0` | `1.2.0` | `MIT` | OK |
| `koffi` | dependencies | `^3.3.2` | `3.3.7` | `MIT` | OK |
| `npm` | dependencies | `^11.11.0` | `11.21.2` | `Artistic-2.0` | OK |
| `playwright-core` | dependencies | `1.65.1` | `1.65.1` | `Apache-2.0` | OK |
| `pptx-preview` | dependencies | `^1.0.7` | `1.0.7` | `ISC` | OK |
| `protobufjs` | dependencies | `^7.2.6` | `7.6.6` | `BSD-3-Clause` | OK |
| `react` | dependencies | `^18.2.0` | `18.3.1` | `MIT` | OK |
| `react-dom` | dependencies | `^18.2.0` | `18.3.1` | `MIT` | OK |
| `selection-hook` | dependencies | `2.1.2` | `2.1.2` | `MIT` | OK |
| `utf-8-validate` | dependencies | `^6.0.6` | `6.0.6` | `MIT` | OK |
| `zod` | dependencies | `^4.3.6` | `4.6.7` | `MIT` | OK |
| `@codemirror/commands` | devDependencies | `^6.10.3` | `6.11.1` | `MIT` | OK |
| `@codemirror/lang-css` | devDependencies | `^6.3.1` | `6.3.1` | `MIT` | OK |
| `@codemirror/lang-html` | devDependencies | `^6.4.11` | `6.4.12` | `MIT` | OK |
| `@codemirror/lang-javascript` | devDependencies | `^6.2.5` | `6.2.5` | `MIT` | OK |
| `@codemirror/lang-json` | devDependencies | `^6.0.2` | `6.0.2` | `MIT` | OK |
| `@codemirror/lang-markdown` | devDependencies | `^6.5.0` | `6.5.2` | `MIT` | OK |
| `@codemirror/lang-xml` | devDependencies | `^6.1.0` | `6.1.0` | `MIT` | OK |
| `@codemirror/language` | devDependencies | `^6.12.3` | `6.13.1` | `MIT` | OK |
| `@codemirror/language-data` | devDependencies | `^6.5.2` | `6.5.2` | `MIT` | OK |
| `@codemirror/merge` | devDependencies | `^6.12.1` | `6.12.3` | `MIT` | OK |
| `@codemirror/search` | devDependencies | `^6.7.0` | `6.7.2` | `MIT` | OK |
| `@codemirror/state` | devDependencies | `^6.6.0` | `6.7.6` | `MIT` | OK |
| `@codemirror/theme-one-dark` | devDependencies | `^6.1.3` | `6.1.3` | `MIT` | OK |
| `@codemirror/view` | devDependencies | `^6.42.1` | `6.43.15` | `MIT` | OK |
| `@commitlint/cli` | devDependencies | `^20.5.0` | `20.5.3` | `MIT` | OK |
| `@commitlint/config-conventional` | devDependencies | `^20.5.0` | `20.5.3` | `MIT` | OK |
| `@dnd-kit/core` | devDependencies | `^6.3.1` | `6.3.1` | `MIT` | OK |
| `@dnd-kit/sortable` | devDependencies | `^10.0.0` | `10.0.0` | `MIT` | OK |
| `@docx-editor.dev/core` | devDependencies | `2.22.0` | `2.22.0` | `Apache-2.0` | OK |
| `@docx-editor.dev/i18n` | devDependencies | `2.22.0` | `2.22.0` | `Apache-2.0` | OK |
| `@heroicons/react` | devDependencies | `^2.1.1` | `2.2.0` | `MIT` | OK |
| `@larksuiteoapi/node-sdk` | devDependencies | `^1.58.0` | `1.76.0` | `MIT` | OK |
| `@lezer/common` | devDependencies | `^1.5.2` | `1.5.5` | `MIT` | OK |
| `@lezer/highlight` | devDependencies | `^1.2.3` | `1.2.5` | `MIT` | OK |
| `@lezer/markdown` | devDependencies | `^1.6.3` | `1.8.1` | `MIT` | OK |
| `@nodesecure/js-x-ray` | devDependencies | `^14.2.0` | `14.3.0` | `MIT` | OK |
| `@reduxjs/toolkit` | devDependencies | `^2.2.1` | `2.14.0` | `MIT` | OK |
| `@replit/codemirror-indentation-markers` | devDependencies | `^6.5.3` | `6.5.3` | `MIT` | OK |
| `@sinclair/typebox` | devDependencies | `0.34.49` | `0.34.49` | `MIT` | OK |
| `@tailwindcss/typography` | devDependencies | `^0.5.16` | `0.5.20` | `MIT` | OK |
| `@tanstack/react-virtual` | devDependencies | `^3.13.24` | `3.14.26` | `MIT` | OK |
| `@types/better-sqlite3` | devDependencies | `^9.6.0` | `9.6.0` | `MIT` | OK |
| `@types/js-yaml` | devDependencies | `^4.0.9` | `4.0.9` | `MIT` | OK |
| `@types/node` | devDependencies | `^24.0.0` | `24.19.2` | `MIT` | OK |
| `@types/react` | devDependencies | `^18.2.0` | `18.3.31` | `MIT` | OK |
| `@types/react-dom` | devDependencies | `^18.2.0` | `18.3.7` | `MIT` | OK |
| `@types/sql.js` | devDependencies | `^1.4.9` | `1.4.11` | `MIT` | OK |
| `@types/yazl` | devDependencies | `^3.3.0` | `3.3.1` | `MIT` | OK |
| `@typescript-eslint/eslint-plugin` | devDependencies | `^8.57.1` | `8.72.2` | `MIT` | OK |
| `@typescript-eslint/parser` | devDependencies | `^8.57.1` | `8.72.2` | `MIT` | OK |
| `@uiw/react-codemirror` | devDependencies | `^4.25.9` | `4.25.12` | `MIT` | OK |
| `@univerjs/core` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/data-validation` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/design` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/docs` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/docs-drawing` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/docs-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/drawing` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/drawing-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/engine-formula` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/engine-render` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/find-replace` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/rpc` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-conditional-formatting` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-conditional-formatting-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-data-validation` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-data-validation-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-drawing` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-drawing-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-filter` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-filter-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-find-replace` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-formula` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-formula-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-hyper-link` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-hyper-link-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-note` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-note-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-numfmt` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-numfmt-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-sort` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-sort-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/sheets-ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@univerjs/ui` | devDependencies | `1.0.2` | `1.0.2` | `Apache-2.0` | OK |
| `@vitejs/plugin-react` | devDependencies | `^4.2.1` | `4.7.0` | `MIT` | OK |
| `@wecom/wecom-aibot-sdk` | devDependencies | `^0.1.0` | `0.1.0` | `MIT` | OK |
| `@xmldom/xmldom` | devDependencies | `^0.9.10` | `0.9.12` | `MIT` | OK |
| `7zip-bin` | devDependencies | `^5.2.0` | `5.2.0` | `MIT` | OK |
| `autoprefixer` | devDependencies | `^10.4.17` | `10.6.2` | `MIT` | OK |
| `concurrently` | devDependencies | `^8.2.2` | `8.2.2` | `MIT` | OK |
| `cronstrue` | devDependencies | `^3.14.0` | `3.39.0` | `MIT` | OK |
| `cross-env` | devDependencies | `^7.0.3` | `7.0.3` | `MIT` | OK |
| `docx-preview` | devDependencies | `^0.3.7` | `0.3.7` | `Apache-2.0` | OK |
| `dompurify` | devDependencies | `^3.3.1` | `3.4.17` | `(MPL-2.0 OR Apache-2.0)` | FLAG |
| `echarts` | devDependencies | `5.6.0` | `5.6.0` | `Apache-2.0` | OK |
| `electron` | devDependencies | `43.5.0` | `43.5.0` | `MIT` | OK |
| `electron-builder` | devDependencies | `^24.12.0` | `24.13.3` | `MIT` | OK |
| `electron-log` | devDependencies | `^5.4.3` | `5.4.4` | `MIT` | OK |
| `esbuild` | devDependencies | `^0.21.5` | `0.21.5` | `MIT` | OK |
| `eslint` | devDependencies | `^9.39.4` | `9.39.5` | `MIT` | OK |
| `eslint-config-prettier` | devDependencies | `^10.1.8` | `10.1.8` | `MIT` | OK |
| `eslint-plugin-react-hooks` | devDependencies | `^5.2.0` | `5.2.0` | `MIT` | OK |
| `eslint-plugin-react-refresh` | devDependencies | `^0.4.26` | `0.4.26` | `MIT` | OK |
| `eslint-plugin-simple-import-sort` | devDependencies | `^12.1.1` | `12.1.1` | `MIT` | OK |
| `extract-zip` | devDependencies | `^2.0.1` | `2.0.1` | `BSD-2-Clause` | OK |
| `fast-xml-parser` | devDependencies | `5.11.1` | `5.11.1` | `MIT` | OK |
| `fflate` | devDependencies | `0.8.3` | `0.8.3` | `MIT` | OK |
| `globals` | devDependencies | `^17.4.0` | `17.14.0` | `MIT` | OK |
| `happy-dom` | devDependencies | `21.0.4` | `21.0.4` | `MIT` | OK |
| `husky` | devDependencies | `^9.1.7` | `9.1.7` | `MIT` | OK |
| `js-yaml` | devDependencies | `^4.1.1` | `4.3.2` | `MIT` | OK |
| `json5` | devDependencies | `^2.2.3` | `2.2.3` | `MIT` | OK |
| `jszip` | devDependencies | `^3.10.1` | `3.10.2` | `(MIT OR GPL-3.0-or-later)` | FLAG |
| `katex` | devDependencies | `^0.16.21` | `0.16.47` | `MIT` | OK |
| `lottie-react` | devDependencies | `^2.4.1` | `2.4.2` | `MIT` | OK |
| `mermaid` | devDependencies | `^10.9.5` | `10.9.8` | `MIT` | OK |
| `micromark-util-normalize-identifier` | devDependencies | `^1.1.0` | `1.1.0` | `MIT` | OK |
| `mpg123-decoder` | devDependencies | `^1.0.3` | `1.0.3` | `MIT` | OK |
| `opus-decoder` | devDependencies | `^0.7.12` | `0.7.12` | `MIT` | OK |
| `patch-package` | devDependencies | `^8.0.1` | `8.0.1` | `MIT` | OK |
| `pdfjs-dist` | devDependencies | `^4.10.38` | `4.10.38` | `Apache-2.0` | OK |
| `plist` | devDependencies | `^3.1.0` | `3.1.1` | `MIT` | OK |
| `postcss` | devDependencies | `^8.4.35` | `8.5.32` | `MIT` | OK |
| `prettier` | devDependencies | `^3.8.1` | `3.10.1` | `MIT` | OK |
| `qrcode.react` | devDependencies | `^4.2.0` | `4.2.0` | `ISC` | OK |
| `react-markdown` | devDependencies | `^10.0.0` | `10.1.0` | `MIT` | OK |
| `react-redux` | devDependencies | `^9.1.0` | `9.3.1` | `MIT` | OK |
| `rehype-katex` | devDependencies | `^7.0.1` | `7.0.1` | `MIT` | OK |
| `remark-gfm` | devDependencies | `^4.0.1` | `4.0.1` | `MIT` | OK |
| `remark-math` | devDependencies | `^6.0.0` | `6.0.0` | `MIT` | OK |
| `remark-parse` | devDependencies | `^11.0.0` | `11.0.0` | `MIT` | OK |
| `rimraf` | devDependencies | `^5.0.5` | `5.0.10` | `ISC` | OK |
| `rxjs` | devDependencies | `7.8.2` | `7.8.2` | `Apache-2.0` | OK |
| `silk-wasm` | devDependencies | `^3.7.1` | `3.7.1` | `MIT` | OK |
| `sql.js` | devDependencies | `^1.14.1` | `1.16.0` | `MIT` | OK |
| `tailwindcss` | devDependencies | `^3.4.1` | `3.4.19` | `MIT` | OK |
| `tar` | devDependencies | `^7.5.11` | `7.5.23` | `BlueOak-1.0.0` | OK |
| `typescript` | devDependencies | `^5.7.3` | `5.9.3` | `Apache-2.0` | OK |
| `unified` | devDependencies | `^11.0.0` | `11.0.5` | `MIT` | OK |
| `uuid` | devDependencies | `^11.1.0` | `11.1.1` | `MIT` | OK |
| `vite` | devDependencies | `^5.1.4` | `5.4.21` | `MIT` | OK |
| `vite-plugin-electron` | devDependencies | `^0.28.0` | `0.28.8` | `MIT` | OK |
| `vite-plugin-electron-renderer` | devDependencies | `^0.14.5` | `0.14.7` | `MIT` | OK |
| `vitest` | devDependencies | `^4.1.0` | `4.1.12` | `MIT` | OK |
| `wait-on` | devDependencies | `^7.2.0` | `7.2.0` | `MIT` | OK |
| `xlsx` | devDependencies | `^0.18.5` | `0.18.5` | `Apache-2.0` | OK |
| `yazl` | devDependencies | `^3.3.1` | `3.3.1` | `MIT` | OK |

---

## 4. Bundled Skills (`SKILLs/`)

| Skill | License File / Source | License | Flag / Decision |
|---|---|---|---|
| `baidu-drive` | `SKILLs/baidu-drive/LICENSE` | `Apache-2.0` | **OK** (evaluate removal in Phase 4 if China-only) |
| `frontend-design` | `SKILLs/frontend-design/LICENSE.txt` | `Apache-2.0` | **OK** (Keep) |
| `skill-creator` | `SKILLs/skill-creator/LICENSE.txt` | `Apache-2.0` | **OK** (Keep) |
| `imap-smtp-email` | `SKILLs/imap-smtp-email/package.json` | `MIT` | **OK** (Keep if email supported) |
| `docx` | `SKILLs/docx/LICENSE.txt` | **Anthropic Proprietary (All rights reserved)** | **CRITICAL FLAG — REMOVE OR REPLACE**: Prohibits redistribution, copying, and derivative works outside Anthropic Services. |
| `pdf` | `SKILLs/pdf/LICENSE.txt` | **Anthropic Proprietary (All rights reserved)** | **CRITICAL FLAG — REMOVE OR REPLACE**: Prohibits redistribution, copying, and derivative works outside Anthropic Services. |
| `pptx` | `SKILLs/pptx/LICENSE.txt` | **Anthropic Proprietary (All rights reserved)** | **CRITICAL FLAG — REMOVE OR REPLACE**: Prohibits redistribution, copying, and derivative works outside Anthropic Services; also check `playwright`/`pptxgenjs`/`sharp` in `SKILLs/pptx/package.json`. |
| `xlsx` | `SKILLs/xlsx/LICENSE.txt` | **Anthropic Proprietary (All rights reserved)** | **CRITICAL FLAG — REMOVE OR REPLACE**: Prohibits redistribution, copying, and derivative works outside Anthropic Services. |
| `connector-dingtalk` | No skill-level LICENSE | Repo `MIT` | **OK** (remove in Phase 4 if China-only) |
| `connector-feishu` | No skill-level LICENSE | Repo `MIT` | **OK** (remove in Phase 4 if China-only) |
| `connector-wecom` | No skill-level LICENSE | Repo `MIT` | **OK** (remove in Phase 4 if China-only) |
| `connector-github` | No skill-level LICENSE | Repo `MIT` | **OK** (Keep) |
| `lobsterai-image-processing` | No skill-level LICENSE | Repo `MIT` | **OK** (Rebrand / Keep) |
| `pkulaw` | No skill-level LICENSE | Repo `MIT` | **OK** (evaluate removal in Phase 4 if China-only) |
| `web-search` | No skill-level LICENSE | Repo `MIT` | **OK** (audit endpoint in Phase 2/4) |

---

## 5. Bundled Assets, Fonts, Media & Runtimes

| Asset Category | Location | Apparent License | Flag / Decision |
|---|---|---|---|
| **App & Tray Icons** | `build/icons/*`, `resources/tray/*`, `public/*.png`, `public/*.svg` | NetEase Youdao (`MIT` code, brand trademarks) | **Replace in Phase 3** (Rebrand icons & remove third-party/NetEase brand marks like `netease-bee.png`, `nim.png`, `popo.png`, etc.). |
| **Office Fonts** | `src/renderer/assets/office-fonts/` (Caladea, Carlito, Liberation, NotoSansSC) | SIL OFL 1.1 / Apache-2.0 (see `resources/word-licenses/NOTICE.txt`) | **Keep** (preserve notices). |
| **KaTeX Fonts** | `apps/android/.../fonts/KaTeX_*`, `apps/ios/.../fonts/KaTeX_*` | MIT / OFL (bundled with KaTeX) | **Keep**. |
| **Custom Serif Font** | `src/renderer/assets/fonts/LobsterHomeSerif-Medium.woff2`, `apps/android/.../home_heading_sc_bold.otf` | Unclear / Brand-named | **FLAG — Verify or Replace** in Phase 3. |
| **Sample Media** | `apps/android/app/src/androidTest/assets/portrait-preview.mp4`, `specs/features/artifacts/generated-video-share-web-demo/demo-video.mp4` | Repo `MIT` (internal demo/test assets) | **Review / Remove** if unused in desktop app. |
| **Bundled Node Runtime** | `resources/node-runtime/` | Placeholders (`.keep`); downloaded/populated at build | **OK** (Node.js MIT). |
| **Bundled Python Runtime** | `scripts/setup-python-runtime.js` | Python Embeddable `3.11.9` (PSF License) | **OK** (permissive). |
| **Bundled MinGit** | `scripts/setup-mingit.js` | PortableGit `2.47.1` (GPL-2.0) | **FLAG — Review**: Distributed as separate executable/tool (`resources/mingit`), not linked into Electron app; verify GPL-2.0 notice/source-offer compliance if shipped in Windows installer. |
