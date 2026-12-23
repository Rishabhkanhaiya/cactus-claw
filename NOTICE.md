# NOTICE (Draft — For Legal Review)

CactusClaw is a commercial desktop AI assistant derived from open-source software.

## Upstream Foundations
- **LobsterAI** — MIT License, Copyright (c) NetEase Youdao, Inc. and contributors (`https://github.com/netease-youdao/LobsterAI`).
- **DeepSeek Harness (`@deepseek-ai/dsh`)** — MIT License, Copyright (c) DeepSeek AI (`https://github.com/deepseek-ai/deepseek-harness`).

## LGPL-3.0-or-later & MPL-2.0 Component Notices (Draft)
- **`@img/sharp` / `libvips` (LGPL-3.0-or-later)**: Bundled as separate unpacked dynamic libraries under `resources/app.asar.unpacked/dsh-runtime/node_modules/@img/` so users may replace the shared libraries independently. See `THIRD_PARTY_LICENSES.md` and `resources/licenses/THIRD_PARTY_LICENSES.txt` for exact files and upstream source URLs.
- **`@deepseek-ai/libreoffice-kit` (MPL-2.0 wrapper; `frame-forwarding` under MIT)**: Native LibreOffice binaries are pruned and not distributed. Wrapper source files and original `NOTICE`/`LICENSE` files are preserved unmodified in `dsh-runtime/node_modules/@deepseek-ai/libreoffice-kit/`.

## Full Inventory & SBOM
- Full third-party license text and component table: `THIRD_PARTY_LICENSES.md` and packaged `resources/licenses/THIRD_PARTY_LICENSES.txt`.
- CycloneDX 1.5 SBOM: `resources/licenses/sbom.json`.
