# SITE_AUDIT.md — CactusClaw Public Website & Customer Portal

## Scope & Methodology
- **Target audited**: Live deployment at `https://vibeguard.treliotech.com` (staging/production domain mismatch noted below) and source code in `marketing-site/`, `web/`, `docs/`, and `server/`.
- **No source edits were made** during this audit.
- **Responsive screenshots captured** in `design/audit/` at `1440×900`, `1024×768`, `768×1024`, and `390×844` for:
  - `home` (`/`): `home-1440.png`, `home-1024.png`, `home-768.png`, `home-390.png`
  - `product` (`/product`): `product-1440.png`, `product-1024.png`, `product-768.png`, `product-390.png`
  - `pricing` (`/pricing`): `pricing-1440.png`, `pricing-1024.png`, `pricing-768.png`, `pricing-390.png`
  - `security` (`/security`): `security-1440.png`, `security-1024.png`, `security-768.png`, `security-390.png`
  - `docs` (`/docs`): `docs-1440.png`, `docs-1024.png`, `docs-768.png`, `docs-390.png`
  - `download` (`/download`): `download-1440.png`, `download-1024.png`, `download-768.png`, `download-390.png`
  - `portal` (`/portal#/login`): `portal-1440.png`, `portal-1024.png`, `portal-768.png`, `portal-390.png`

---

## 1. Inventory of Pages & Components

### `marketing-site/` (Next.js 15 App Router)
- **App routes (`src/app/`)**:
  - `/` (`page.tsx`) — Home page
  - `/product` (`product/page.tsx`) — Product overview
  - `/pricing` (`pricing/page.tsx`) — Pricing page (`PricingClient.tsx`)
  - `/security` (`security/page.tsx`) — Security & Trust page
  - `/docs` (`docs/page.tsx`) — Documentation stub linking to external `docs.vibeguard.treliotech.com`
  - `/download` (`download/page.tsx`) — Download page (`DownloadClient.tsx`)
  - `/solutions` (`solutions/page.tsx`) — **Unused/orphaned route** (not in Navbar or Footer; uses old `font-mono` / `max-w-7xl` / `"Product screenshot — pending"` placeholders)
  - `/status` (`status/page.tsx`) — Status stub linking to external `status.vibeguard.treliotech.com`
  - `/legal/terms`, `/legal/privacy`, `/legal/dpa`, `/legal/notice` — Legal document views (`LegalDocView.tsx`)
- **Components (`src/components/`)**: `Navbar.tsx`, `Footer.tsx`, `HeroSection.tsx`, `ShowcaseCarousel.tsx`, `ProductShowcaseSection.tsx`, `ComparisonSection.tsx`, `FaqAccordion.tsx`, `PricingClient.tsx`, `DownloadClient.tsx`, `LegalDocView.tsx`, `BrandMark.tsx`, `CheckBadge.tsx`, `ScreenshotFrame.tsx` (used only on `/solutions`).
- **Config & Tokens**: `src/app/layout.tsx`, `src/app/tokens.css`, `src/app/globals.css`, `src/lib/siteConfig.ts`.

### `web/` (Vite + React SPA served at `/portal`)
- **Files (`web/src/`)**: `App.tsx`, `AuthScreen.tsx`, `PilotReports.tsx`, `auth.css`, `styles.css`, `main.tsx`.
- **Views**:
  - Unauthenticated: `#/login`, `#/register`, Forgot Password, Reset Password, Verify Email, Desktop PKCE handoff (`source=electron&redirect_uri=...`).
  - Authenticated: Account overview (`Your Account` / `Subscription & Usage` / `PilotReports` / `Account & Privacy`), plus `Export My Data (JSON)` and `Delete Account`.

### `docs/`
- Repository `docs/` contains internal engineering/integration specs (`docs/server-integration/*.md`, etc.), **not** a public customer-facing documentation site. `docs.vibeguard.treliotech.com` is an external link target with no in-site docs pages yet.

---

## 2. Visual, Layout & Consistency Measurements

| Surface | Container Width | Header | Type Sizes | Colors | Primary/Secondary Buttons |
|---|---|---|---|---|---|
| `marketing-site` (main pages) | `max-w-[1200px]` (`px-5 md:px-8`), except `/legal/*` & `/status` (`max-w-[900px]`) and `/solutions` (`max-w-7xl` = `1280px`) | Sticky `h-[76px]`, `px-5 md:px-8`, links: `Product`, `Pricing`, `Security`, `Docs`, `Sign in`, `Download` | H1 `36px` / `52px` (`44px` on Pricing), H2 `28px` / `40px`, Body `16–18px`, Eyebrow `13px` uppercase | `#2F6FED` primary, `#2459C7` hover, `#EAF2FF` soft, `#2CC5B4` teal, `#0F1B33` ink, `#44506A` body, `#F5F8FD` alt bg, `#E3E9F3` border | Primary: `h-[52px] rounded-[12px] bg-[#2F6FED] text-white`; Secondary: `border-[#2F6FED] bg-white text-[#2F6FED]` |
| `web` (`/portal` AuthScreen) | Card `min(100%, 460px)` (no 1200px page container) | `auth-header` (`padding: 20px clamp(24px, 5vw, 76px)` — different height/padding/links from marketing Navbar) | `h1` in `AuthScreen` (`auth.css`), `auth-description` | Same palette tokens in `auth.css` (`#2F6FED`, `#0F1B33`, `#44506A`) | `.auth-primary` / `.btn-primary` (`border-radius: 10px` in `styles.css`, different from `12px` in `marketing-site`) |
| `web` (`/portal` Authenticated) | `.portal-main` `min(100%, 760px)` | `auth-header` (`Back to website ↗`, no marketing nav or footer links match) | `20px` h1, `17px` card title, `13.5–14.5px` body | Same blue/slate tokens, `.portal-card` `rounded-[18px]` | `.btn` (`rounded-[10px]`, `padding: 10px 18px` — shorter than `52px` marketing buttons) |

### Key Structural & Visual Findings
1. **Hero Height vs Viewport**:
   - Home (`HeroSection.tsx`), Product, Security, Docs, Download all use `min-h-[calc(100vh-76px)] flex items-center`. At `1440×900`, hero is `824px`, but at `768×1024` or `1024×768` with stacked columns, hero can exceed `820px` or sit awkwardly centered with uneven top/bottom whitespace.
2. **Header / Footer Inconsistency Between Marketing Site & Portal**:
   - `marketing-site` uses `Navbar.tsx` + `Footer.tsx`.
   - `web` (`/portal`) uses a completely separate `auth-header` (`Back to website ↗`) and minimal `auth-footer` (`Terms`, `Privacy` — missing `DPA`, `Notice`, `Product`, `Support`).
3. **Auto-Rotating Carousel (`ShowcaseCarousel.tsx`)**:
   - Auto-advances every `5000ms` via `window.setTimeout` (`SLIDES` has 10 slides). Violates the requirement for visitor-controlled tabs with no auto-rotation.
   - Contains **5** slides referencing unverified/out-of-scope capabilities (`Software & Tools / System-monitor.html`, `Browser Operations`, `Visual Design`, `Scheduled Tasks`, `Study & Notes`).
4. **Unused / Legacy Routes & Components**:
   - `/solutions` (`solutions/page.tsx`) is unlinked from navigation, uses `max-w-7xl` and `font-mono` labels, and renders `ScreenshotFrame` with `"Product screenshot — pending"`.
   - `web/src/PilotReports.tsx` renders `"Staging report pilot"` and `"Requires a paid subscription in Stripe test mode."` for authenticated users if `/v1/pilot/reports` returns data.
   - `web/src/App.tsx` still displays `"Total AI Requests"` / `"AI Requests"` instead of credits.
5. **Domain & Product Name Leak**:
   - `siteConfig.ts` and `layout.tsx` default to `vibeguard.treliotech.com` (staging domain showing a different product name `vibeguard`).
6. **Mascot & Upstream Attribution**:
   - `marketing-site/public/images/logo.png` is the red mascot/boxing-glove/lobster graphic derived from the upstream **LobsterAI** (MIT, NetEase Youdao) project, and `marketing-site/public/images/showcase/*.webp` and `home-showcase/*.jpg` are upstream showcase assets. `electron-builder.json` explicitly notes: `"Based on LobsterAI (MIT, NetEase Youdao)."`.
7. **Broken / Unfinished Destinations**:
   - External links `https://docs.vibeguard.treliotech.com` (on `/docs`) and `https://status.vibeguard.treliotech.com` (on `/status`) are external hosts not served in-site; `/docs` has no in-site documentation pages, sidebar, or search.
   - No `/contact` or `/support`, `/legal/acceptable-use`, `/legal/subprocessors`, `/releases`, or custom `404`/`500` pages exist yet.
8. **Missing / Unverified Claims**:
   - See `CLAIMS_REGISTER.md` for the full claim-by-claim audit (`Authenticode signed`, `macOS Signed & notarized`, `Zero prompt storage`, `Tamper-checked binaries`, `Sandboxed`, `Audit logs`, `SOC 2`, `Autonomous`, hardcoded `$20`/`$49` prices, `Self-serve checkout`, `Software & Tools`).
