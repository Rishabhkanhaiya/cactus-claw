# ASSETS.md — CactusClaw Website & Portal Assets Inventory

Every image, font, and icon used on the CactusClaw public website (`marketing-site/`) and customer portal (`web/`) is listed below with its origin and licence.

## 1. Removed Upstream Assets
The following assets from the upstream LobsterAI repository were **removed** from `marketing-site/public/`:
- `public/images/logo.png` (upstream red mascot) — replaced with a plain-text `CactusClaw` wordmark.
- `public/images/showcase/*.webp` (10 upstream showcase illustrations) — removed.
- `public/images/home-showcase/*.jpg` (40 upstream showcase thumbnails) — removed.
- `public/brand/og-image.svg` (contained outdated copy and `"Autonomous"` phrasing) — removed.

## 2. Fonts
| Asset | Source | Licence | Where Used |
|---|---|---|---|
| **Inter** (`400`, `500`, `600`, `700`) | Google Fonts via `next/font/google` | SIL Open Font License 1.1 (OFL-1.1) | `marketing-site/src/app/layout.tsx` (`--font-inter`) |
| System sans-serif stack (`Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) | OS / Browser system fonts | System-provided | `web/src/styles.css`, `web/src/auth.css` |

## 3. Icons
| Asset | Source | Licence | Where Used |
|---|---|---|---|
| **Lucide Icons** (`lucide-react`) | `lucide-react` npm package | ISC License | `marketing-site/src/components/*` and `marketing-site/src/app/*` |
| Inline Google `"G"` mark SVG | Standard 4-color Google identity icon (`AuthScreen` / `App.tsx`) | Google Brand Guidelines (used strictly on `"Continue with Google"` sign-in button) | `web/src/App.tsx` |

## 4. Real Product Screenshots Needed
Until real desktop screenshots are captured from the running CactusClaw Windows app, the website renders clearly labelled **`Screenshot coming`** frames. Please capture and provide (or approve capture of) the following 5 screenshots:
1. **Home Hero / App Workspace (`1280×800` PNG/WebP)**: CactusClaw desktop window showing a user prompt and reviewable output.
2. **Spreadsheets Task (`1280×800`)**: CactusClaw generating/reviewing a cleaned Excel workbook (e.g., `Store-sales.xlsx` / regional summary).
3. **Presentations Task (`1280×800`)**: CactusClaw generating/reviewing a 6-slide quarterly review `.pptx` deck.
4. **Research Task (`1280×800`)**: CactusClaw producing a sourced competitor/market research summary with citations.
5. **Everyday Computer Task (`1280×800`)**: CactusClaw organizing local files into client/year folders or drafting from templates for user review.
