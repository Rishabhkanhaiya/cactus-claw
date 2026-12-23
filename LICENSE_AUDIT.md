# Whole-App Open-Source License Inventory & Audit (`LICENSE_AUDIT.md`)

> **STATUS: DRAFT — FOR LEGAL REVIEW ONLY.** Generated directly from `resources/licenses/manifest.json` and `resources/licenses/sbom.json` (`scripts/generate-license-bundle.cjs`). Have legal counsel review before commercial release.

## 1. Scope & Totals
- **App Version**: `2026.12.11`
- **Embedded DSH Runtime**: `@deepseek-ai/dsh@0.2.2-rc.5` (pinned, MIT)
- **Bundled Package Manager**: `pnpm@11.28.5` (pinned, MIT)
- **Machine-Readable SBOM**: [`resources/licenses/sbom.json`](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/resources/licenses/sbom.json) (CycloneDX 1.5, shipped in installer)
- **Packaged Notices**: [`resources/licenses/THIRD_PARTY_LICENSES.txt`](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/resources/licenses/THIRD_PARTY_LICENSES.txt), [`THIRD_PARTY_LICENSES.md`](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/THIRD_PARTY_LICENSES.md), and [`NOTICE.md`](file:///C:/Users/Rishabh_Joshi/Downloads/CACTUS%20CLAW/cactus-claw/NOTICE.md) (displayed in **Settings -> About -> Open Source Licenses**)
- **License Preservation**: `electron-builder.json` no longer strips `LICENSE`, `LICENSE.md`, `LICENSE.txt`, or `NOTICE` files from the app, DSH runtime, or bundled skills.

| Surface | Resolved Components | Shipped in Desktop Installer? |
|---|---:|---|
| Desktop App (`package-lock.json`, prod) | 328 | Yes (`app.asar`) |
| Embedded DSH Runtime (`vendor/dsh-runtime/current/node_modules`) | 596 | Yes (`app.asar` + `app.asar.unpacked`) |
| Bundled Skills (`SKILLs/imap-smtp-email`) | 0 (installed at `npm run build:skills`) | Yes (`resources/SKILLs`) |
| **Total Shipped Desktop + Runtime** | **924** | **Yes** |
| Backend Server (`server/package-lock.json`) | 193 | Server-side only (not distributed to end users) |
| Customer Web Portal (`web/package-lock.json`) | 121 | Server/web hosted |
| Desktop Dev Dependencies (`package-lock.json`, dev) | 1,550 | No (build/test only) |
| **Total Repository Components in SBOM** | **2,788** | — |

## 2. Shipped Desktop + DSH Runtime License Breakdown (924 Components)

| SPDX License Expression | Count | Commercial Risk / Action |
|---|---:|---|
| `MIT` | 696 | Permissive — preserve copyright & license notices (preserved in build + `THIRD_PARTY_LICENSES.txt`). |
| `ISC` | 92 | Permissive — preserve notices. |
| `Apache-2.0` | 63 | Permissive — preserve notices & `NOTICE` files. |
| `BSD-3-Clause` | 29 | Permissive — preserve notices. |
| `BSD-2-Clause` | 17 | Permissive — preserve notices. |
| `BlueOak-1.0.0` | 12 | Permissive — preserve notices. |
| `0BSD` | 4 | Permissive. |
| `(BSD-2-Clause AND MIT)` | 1 | Permissive. |
| `(MIT AND Zlib)` | 1 | Permissive. |
| `(MIT OR CC0-1.0)` | 1 | Permissive (select MIT or CC0). |
| `Artistic-2.0` | 1 | Permissive / weak reciprocal; preserve notice. |
| `CC-BY-3.0` | 1 | Attribution required — preserved in notices. |
| `CC0-1.0` | 1 | Public domain dedication. |
| `Python-2.0` | 1 | Permissive — preserve notice. |
| `(MIT OR GPL-3.0-or-later)` (`jszip@3.10.2`) | 1 | Dual-licensed — CactusClaw elects **MIT**. |
| `Apache-2.0 AND LGPL-3.0-or-later` (`@img/sharp-win32-x64@0.35.5`) | 1 | **Weak copyleft (LGPLv3)** — see Section 3 below. |
| `MPL-2.0` (`@deepseek-ai/libreoffice-kit@0.2.3`) | 1 | **File-level copyleft (MPL-2.0)** — see Section 4 below. |
| `UNKNOWN` (`qrcode-terminal@0.12.0`) | 1 | Upstream package is Apache-2.0 (missing SPDX field in `package.json`); confirm removal or verify notice with counsel (IM channels using QR terminals are stripped from release builds). |

**Pure GPL / AGPL / SSPL shipped components**: **0**.

## 3. LGPL-3.0-or-later Compliance Report: `@img/sharp` / `libvips` (Draft)
- **Package**: `@img/sharp-win32-x64@0.35.5` (and target equivalent on macOS), inside `vendor/dsh-runtime/current/node_modules/@img/`.
- **Are binaries separate, replaceable files?** **Yes.** `electron-builder.json` explicitly unpacks `dsh-runtime/node_modules/@img/**` into `resources/app.asar.unpacked/dsh-runtime/node_modules/@img/` rather than statically linking libvips into the Electron executable.
- **Verified files on disk (`win-x64`)**:
  - `vendor/dsh-runtime/current/node_modules/@img/sharp-win32-x64/lib/libvips-42.dll` (19,018,240 bytes)
  - `vendor/dsh-runtime/current/node_modules/@img/sharp-win32-x64/lib/libvips-cpp-8.18.7.dll` (333,312 bytes)
  - `vendor/dsh-runtime/current/node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64-0.35.5.node` (443,904 bytes)
  - `vendor/dsh-runtime/current/node_modules/@img/sharp-win32-x64/LICENSE` (10,464 bytes — preserved)
- **Draft obligations & counsel review items**:
  1. Ship LGPLv3 notice + upstream source URLs (`libvips` and `sharp`) in `THIRD_PARTY_LICENSES.txt`, `NOTICE.md`, and the About screen (done in draft).
  2. Keep `@img/**` unpacked in `app.asar.unpacked` so the shared libraries remain replaceable on disk (verified).
  3. **Counsel check**: Review interaction between LGPLv3 Section 4(d) library replaceability and OS-level code signing (macOS Hardened Runtime / library validation & Windows Authenticode) before commercial release.

## 4. MPL-2.0 Compliance Report: `@deepseek-ai/libreoffice-kit` Wrapper (Draft)
- **Package**: `@deepseek-ai/libreoffice-kit@0.2.3` inside `vendor/dsh-runtime/current/node_modules/@deepseek-ai/libreoffice-kit/`.
- **Native LibreOffice binaries bundled?** **No.** `scripts/build-dsh-runtime.cjs` prunes `@deepseek-ai/libreoffice-kit-win32-x64`, `@deepseek-ai/libreoffice-kit-wasm`, and macOS native variants (verified in `runtime-build-info.json` and `dsh:upgrade-check`).
- **Are files separate, replaceable files?** **Yes** — 54 separate JS/notice files remain under `dsh-runtime/node_modules/@deepseek-ai/libreoffice-kit/` (including original `NOTICE` and MIT `frame-forwarding/LICENSE`), with **zero CactusClaw modifications** to MPL-2.0 files.
- **Draft obligations**: Preserve original `NOTICE` / `LICENSE` files (done), state MPL-2.0 coverage and upstream source URL in `THIRD_PARTY_LICENSES.txt` / `NOTICE.md` / About screen (done in draft). If CactusClaw ever modifies an MPL-2.0 file in this wrapper, publish the modified file under MPL-2.0.

## 5. Upstream Attribution & Removed Restricted Skills
- **LobsterAI (MIT, NetEase Youdao)** and **DeepSeek Harness (`@deepseek-ai/dsh`, MIT, DeepSeek AI)** attributions are preserved in `NOTICE.md`, `THIRD_PARTY_LICENSES.md`, `resources/licenses/THIRD_PARTY_LICENSES.txt`, and `AboutOpenSource.tsx`.
- **Anthropic source-available skills** (removed in earlier clean-room cleanup) remain excluded from CactusClaw; all retained skills (`docx`, `xlsx`, `pptx-deck`, `imap-smtp-email`, etc.) are clean-room or MIT.
