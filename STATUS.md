# STATUS.md — CactusClaw Website & Portal Restructure

## Done
- **Step 1 (Audit)**: Inventoried `marketing-site/`, `web/`, `docs/`, and `server/`, captured 28 responsive screenshots in `design/audit/`, and wrote `SITE_AUDIT.md`.
- **Step 2 (Structure, Copy & Design System)**: Produced `SITE_CONTENT.md` and `CLAIMS_REGISTER.md`.
- **Checkpoint (a) — Shared Config, Design System, Home & Pricing**:
  - Created `shared/plans.json` used by `server/api/proxy/plans.ts`, `marketing-site/src/lib/plans.ts`, and `web/src/App.tsx` (server caps preserved untouched).
  - Updated `scripts/check-plan-margins.mjs` (`npm run check:margins`) to fail on published prices without verified caps, fail on margin breaches (`> 50%`), and support `--measured-cost` from harness results; wired `plan-margins` and Docker build + plan-load smoke check into `.github/workflows/ci.yml` and `server/Dockerfile`.
  - Disabled BharatRouter by default (`ENABLE_BHARATROUTER=false` in `server/shared/env.ts`, `app.ts`, `plans.ts`) and added unit test in `server/tests/proxy.test.ts` verifying it cannot be reached in default release configuration.
  - Desktop branding cleanup: set default UI language to English (`src/renderer/config.ts`), restricted Windows installer locales to `en-US` (`electron-builder.json`), replaced user-visible `LobsterAI` strings in `scripts/nsis-installer.nsh` with `CactusClaw`, and defaulted `src/brand.ts` domain to `cactusclaw.example`.
  - Removed upstream LobsterAI mascot/showcase images from `marketing-site/public/`, switched `BrandMark.tsx` to a plain-text wordmark, and wrote `ASSETS.md`.
  - Rebuilt Home (`HeroSection.tsx`, `ProductShowcaseSection.tsx`, `FaqAccordion.tsx`, `app/page.tsx`) and Pricing (`PricingClient.tsx`).
- **Checkpoint (b) — Remaining Pages, Early-Access Lead Flow & Customer Portal**:
  - Built `/product`, `/security` (customer features vs internal controls, 3-step data flow, data inventory, configured subprocessors without BharatRouter, `"What we do not have yet"`, collapsible `"Technical details"`, downloadable `/security-summary.txt`), `/download` (Windows only + unsigned/SmartScreen note), in-site `/docs` + 11 `/docs/[slug]` guides with sidebar and search, `/releases`, `/contact`, `/legal/terms`, `/legal/privacy`, `/legal/acceptable-use`, `/legal/subprocessors`, `/legal/dpa` (on-request form), custom `404` (`not-found.tsx`) and `500` (`error.tsx`), `sitemap.ts`, and `robots.ts`. Removed unused `/solutions` and `/status` stubs.
  - Added early-access lead capture (`0017_early_access_leads.sql`, `server/shared/leadStore.ts`, `POST /v1/public/leads` with honeypot + Redis rate limiting + optional email notify), admin endpoints (`GET /admin/leads`, `PATCH /admin/leads/:id`), `admin-web` **Early Access Leads** tab, and `server/tests/leads.test.ts`.
  - Restyled Customer Portal (`web/`) to share the marketing site header, footer, `1200px` container, buttons, and cards; replaced `AI requests` with credits; removed `(Primary Admin)` suffix and `PilotReports` panel; added Overview, Devices, Usage history, Team (coming soon), Billing (billing opens soon), and Account & privacy tabs.
  - Verified static export (`30/30` pages), `0` forbidden domain/claim hits, `0` broken internal links, and captured 44 responsive screenshots (`11` pages × `4` widths) in `design/checkpoint-b/`.

## Not Done
- Live deployment to production (stopped at Checkpoint (b) for user review before deploying).
- Automated Lighthouse and axe-core runs against a live/deployed URL (can be run once deployed or approved).
- Rebuilding the Windows desktop installer (`npm run dist:win`) and capturing the 5 real `1280×800` desktop screenshots on a clean profile.

## Unverified / Waiting on User Input
- **Final production domain**: Currently using placeholder `cactusclaw.example`.
- **Pricing & Margin Formula**:
  - Formula: `worstCaseTotal = aiCap + (0.03 * price + 0.30) <= 0.50 * price`, so `minPrice = (aiCap + 0.30) / 0.47`.
  - Exact breakevens for current server caps: Pro (`$25.00/mo` cap) = `$53.83/mo` minimum (recommended `$55/mo`); Team (`$100.00/mo` cap) = `$213.40/seat/mo` minimum (recommended `$215/seat/mo`). Earlier `$51.85` / `$203.10` note omitted the `$0.30` fixed fee term.
- **Desktop screenshots (`ASSETS.md`)**: `release/win-unpacked` predates the `language: 'en'` fix and requires an authenticated session without a mock AI provider, so the 5 `1280×800` screenshots need a clean Windows build + test account capture (or user-provided captures).
- **Subprocessors & Mailboxes**: Confirm whether hosting/database/email vendor names should be added to `/legal/subprocessors` and confirm mailboxes before publishing any email addresses.
