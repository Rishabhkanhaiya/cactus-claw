# SITE_CONTENT.md — Structure, Design System & Copy Deck (For Review)

> **Status**: Step 2 deliverable for user review before any code changes (Steps 3–12).
> Statements requiring final confirmation or implementation during Steps 3–11 are marked `[VERIFY]`.

---

## 1. Sitemap

1. **Home** (`/`)
2. **Product** (`/product`)
3. **Pricing** (`/pricing`)
4. **Security & Privacy** (`/security`)
5. **Docs (In-Site)** (`/docs` + `/docs/[slug]`: Getting started, Install and sign in, Your first task, Spreadsheets, Presentations, Research, Everyday tasks, Credits and limits, Troubleshooting, FAQ, Release notes)
6. **Download** (`/download`)
7. **Sign In & Sign Up** (`/portal#/login`, `/portal#/register`)
8. **Customer Portal** (`/portal`: Overview, Devices, Usage history, Team *(when Team plan)*, Billing, Account & Privacy)
9. **Contact & Support** (`/contact`)
10. **Legal & Compliance** (`/legal/terms`, `/legal/privacy`, `/legal/acceptable-use`, `/legal/subprocessors`) — all marked **DRAFT — For Legal Review**
11. **Release Notes** (`/releases`)
12. **Error Pages** (`404` Not Found, `500` Server Error)

*(Removed/retired: `/solutions`, `/status` external stub, `/legal/dpa` & `/legal/notice` merged or linked cleanly in footer/legal nav.)*

---

## 2. Design System

- **Single Shared Header** (used on every public page AND `/portal`):
  - Left: Original CactusClaw logo mark + wordmark (`height: 76px`, sticky, `max-w-[1200px]`, `px-5 md:px-8`).
  - Center/Right Nav: `Product`, `Pricing`, `Security`, `Docs`, `Sign in`.
  - Primary CTA button (right): `Request early access` (or `Download` once invite/access is granted). Mobile hamburger drawer (`48×48px` touch targets).
- **Single Shared Footer** (every page including `/portal`):
  - 4 columns inside `max-w-[1200px]`: Brand + Support Email (`support@<PRODUCTION_DOMAIN>`), Product (`Product`, `Pricing`, `Download`, `Release Notes`), Resources (`Docs`, `Security & Privacy`, `Contact & Support`), Legal (`Terms`, `Privacy Policy`, `Acceptable Use`, `Subprocessors`).
- **Layout & Spacing**:
  - Container: `max-w-[1200px]`, horizontal padding `20px` mobile / `32px` desktop.
  - 8-point spacing scale: `8, 16, 24, 32, 48, 56, 64, 96`.
  - Section rhythm: Hero `min-h-[640px] max-h-[820px]` (`calc(100vh - 76px)` clamped between `640px` and `820px`) so the next section starts cleanly below the fold. Every section uses equal vertical padding (`96px` desktop, `56px` mobile) and a clear heading.
- **Type Scale (6 sizes max)**:
  1. `H1`: `48px` desktop / `34px` mobile (`line-height: 1.12`, weight `700`)
  2. `H2`: `36px` desktop / `26px` mobile (`line-height: 1.2`, weight `700`)
  3. `H3`: `20px` (`line-height: 1.3`, weight `600`)
  4. `Body Large`: `18px` (`line-height: 1.65`, max `60ch`)
  5. `Body`: `15px` (`line-height: 1.6`)
  6. `Caption / Eyebrow`: `13px` (`line-height: 1.4`, uppercase `0.08em` for eyebrows)
- **Colors (WCAG AA)**:
  - Primary: `#2F6FED` (hover `#2459C7`, soft `#EAF2FF`)
  - Accent: `#2CC5B4` (soft `#E6F8F4`)
  - Ink: `#0F1B33`, Body: `#44506A`, Muted: `#64748B` (upgraded from `#7A869C` for stronger AA contrast on white)
  - Surfaces: `#FFFFFF` & `#F5F8FD`, Border: `#E3E9F3`
- **Buttons, Cards, Icons & Motion**:
  - Primary button: `h-[48px] px-6 rounded-[12px] bg-[#2F6FED] text-white font-semibold`.
  - Secondary button: `h-[48px] px-6 rounded-[12px] border border-[#2F6FED] bg-white text-[#2F6FED] font-semibold`.
  - Cards: `rounded-[16px] border border-[#E3E9F3] bg-white p-8 shadow-[0_8px_24px_rgba(15,27,51,0.05)]`.
  - Icons: Lucide (`20px–24px`, `strokeWidth={1.75}`).
  - No auto-rotating carousels — visitor-controlled tabs only, with `prefers-reduced-motion` support and visible `2px` `#2F6FED` focus rings.

---

## 3. Wireframe & Copy Deck by Page

### Home (`/`)
1. **Hero** (`640px–820px`):
   - Eyebrow: `Desktop AI Assistant`
   - H1: `Your AI assistant for everyday office work.`
   - Subhead: `Describe the task. CactusClaw builds the spreadsheet, the slide deck or the research summary on your own computer, and you review it before it goes anywhere.`
   - Primary CTA: `Request early access` (`/portal#/register`)
   - Secondary CTA: `See how it works` (`#how-it-works`)
   - Right visual: Visitor-controlled 4-tab preview of real desktop screenshots `[VERIFY: capture real screenshots in Step 3+]` (Spreadsheets, Presentations, Research, Everyday tasks).
2. **What it does** (4 cards, each with Example Request, Real Result Thumbnail, and "How to check it"):
   - **Spreadsheets**: *"Turn raw data into clean workbooks with working formulas, summaries and checks."* | Example: *"Clean this sales file and summarize revenue by region."* | Check: *"Open the formula bar and totals tab to verify every calculation."*
   - **Presentations**: *"Build client-ready decks from your data and notes."* | Example: *"Make a six-slide quarterly review from this KPI file."* | Check: *"Review slide numbers, charts, and speaker notes before sharing."*
   - **Research**: *"Get sourced summaries of markets, competitors and regulations."* | Example: *"Compare our three main competitors' pricing, with sources."* | Check: *"Click the cited source links alongside each claim."*
   - **Everyday tasks**: *"Organize files, fill forms, draft emails from templates, convert documents."* | Example: *"Sort these 50 files into folders by client and year."* | Check: *"Preview the folder tree or draft before sending."*
3. **How it works** (`#how-it-works`, 3 steps):
   - `1. Describe the task in plain language.`
   - `2. CactusClaw works with the files on your computer.`
   - `3. You review, edit and approve the result.`
4. **You stay in control** (verified controls only):
   - `You review every result before anything leaves your computer.`
   - `Usage limits you can see and cap in credits.`
   - `Clear data handling: files stay local; task text goes through our server to the AI provider to run your request; our servers store usage counts and billing records, not prompt bodies.` `[VERIFY]`
   - `Export or delete your account and data any time from your portal.` `[VERIFY: verified in server/api/account/routes.ts]`
5. **Who it is for** (4 concise examples):
   - **Consultants & Analysts**: Clean client CSVs and draft KPI decks in minutes.
   - **Agencies**: Turn campaign metrics into formatted client review slides.
   - **Operations & Finance Teams**: Reconcile spreadsheets and standardize recurring folders.
   - **Founders**: Research competitors with source links and draft board updates.
6. **Pricing Teaser**: Plan names (`Free Trial`, `Pro`, `Team`, `Custom Workflows`) pulled from shared config, linking to `/pricing`.
7. **FAQ** (6–8 plain-English Q&As covering data flow, models, credits, review requirement, Windows support, early access, and refunds).
8. **Final CTA**: *"Ready to try CactusClaw on your own files?"* → `Request early access`.

### Product (`/product`)
- Plain-English intro + 4 capability sections (**Spreadsheets**, **Presentations**, **Research**, **Everyday tasks**), each with:
  - 2–3 concrete examples
  - Real screenshot `[VERIFY: capture real app screenshots]`
  - **"What to check before you use the result"** box
  - Explicit notice: *"All outputs are drafts created for your review. Always verify numbers, citations, and formatting before sharing."*

### Pricing (`/pricing`)
- Heading: `Simple plans with usage limits you control.`
- Subhead: `Early access is open by invite. All plans measure usage in credits so you always know where you stand.`
- **4 Cards** (values read from shared plan config `[VERIFY: wire shared config in Step 3]`):
  1. **Free Trial**: Small starter credit grant after email verification. CTA: `Request early access` (`/portal#/register?plan=free`).
  2. **Pro**: Individual plan with monthly credits and optional top-up packs. CTA: `Request upgrade` (`/contact?topic=pro` or portal request form).
  3. **Team**: Per-seat plan with shared organization credit pool (`Seat management: coming soon` `[VERIFY]`). CTA: `Request upgrade`.
  4. **Custom Workflows**: *"We build the workflow for your business."* CTA: `Contact us` (`/contact?topic=custom`).
- **No annual toggle** until billing supports annual cycles.
- **How credits work** block: what 1 credit represents, what happens when you hit your monthly cap (requests pause cleanly with no surprise overages), how top-ups work, and credit expiry rules.
- **Comparison Table** + **Pricing FAQ**.

### Security & Privacy (`/security`)
- **Plain Summary**: Files stay on your computer. When you run a task, the text needed for that task is sent encrypted through our server to an AI provider to generate the answer. Our database stores your account details and credit usage counts — not your prompt bodies.
- **Simple 3-Step Data Flow Diagram**: `Your Computer (files stay here)` → `CactusClaw Server (checks credits & forwards task)` → `AI Provider (processes task text)`.
- **Data Inventory & Retention**: Exact table of what we store (account profile, credit ledger, usage counts/cost totals, device sign-in records) and what we do not store.
- **Account Export & Deletion**: Download JSON copy or permanently delete your account in `/portal`.
- **Subprocessors List**: AI providers (Anthropic, OpenAI, Google Gemini, BharatRouter `[VERIFY active providers]`), hosting/DB/email providers (Vercel, Neon/PostgreSQL, Redis, Resend, Google OAuth).
- **Verified Admin Controls**: Account status/suspension, invite-code gating, credit caps, and starter-credit global daily caps.
- **What we do not have yet**: *"SOC 2: not yet. ISO 27001: not yet. Customer-facing org audit logs: coming soon."*
- **Vulnerability Reporting**: `security@<PRODUCTION_DOMAIN>`.
- **Collapsible "Technical details" block**: Token hashing, key custody, build-hash headers, and session storage details for IT reviewers.
- **Downloadable 1-Page Security Summary** (`/security-summary.txt` or printable PDF view).

### Docs (`/docs` & `/docs/[slug]`)
- In-site documentation with left sidebar + instant client-side search across 11 guides:
  1. `Getting started`
  2. `Install and sign in`
  3. `Your first task`
  4. `Spreadsheets`
  5. `Presentations`
  6. `Research`
  7. `Everyday tasks`
  8. `Credits and limits`
  9. `Troubleshooting`
  10. `FAQ`
  11. `Release notes`

### Download (`/download`)
- **Windows only** (`Windows 10 / 11 x64`) until macOS/Linux builds exist.
- Displays: Version number, release date, link to `/releases`, system requirements, step-by-step install guide, and SHA-256 checksum (from `/v1/public/releases`).
- **Honest SmartScreen Note**: Plainly states that the Windows installer is currently unsigned during early access, so Windows Defender SmartScreen may show an *"Unknown publisher"* warning, with steps to verify the SHA-256 checksum before running.
- Access follows launch stage (early access sign-in / invite code).

### Sign In, Sign Up & Customer Portal (`/portal`)
- Shares the exact same Header, Footer, `max-w-[1200px]` container, and button/card styles as the marketing site.
- **Sign In / Sign Up**: Email + password, Google Sign-In, invite code field (clear early-access copy).
- **Portal Navigation Tabs**:
  - **Overview**: Current plan, credits remaining, monthly reset date, daily usage chart (in credits), email verification banner (if unverified), Download button.
  - **Devices**: Signed-in devices list `[VERIFY: wire /v1/account/devices or tracking devices endpoint]`.
  - **Usage History**: Usage breakdown in **credits** (never dollars or raw token counts, and never `"Total AI Requests"`).
  - **Team** *(shown on Team plan)*: Seats & invites (`[VERIFY]` / clearly labeled if seat invites are coming soon).
  - **Billing**: Shows clear `"Billing opens soon"` state with a `"Request upgrade"` form/action until live checkout is enabled.
  - **Account & Privacy**: Display clean user name (remove `"(Primary Admin)"` suffix), Export My Data (JSON), Delete Account.

### Contact & Support (`/contact`), Legal (`/legal/*`), Release Notes (`/releases`), Errors (`404` / `500`)
- `/contact`: Support & Custom Workflows / Upgrade request form emailing `support@<PRODUCTION_DOMAIN>` with honeypot spam protection and Redis/IP rate limiting `[VERIFY: add server route /v1/public/contact in Step 3+]`.
- `/legal/terms`, `/legal/privacy`, `/legal/acceptable-use`, `/legal/subprocessors`: All clearly marked **DRAFT — For Legal Review**.
- `/releases`: Changelog of desktop releases pulled from `/v1/public/releases` + release history.
- Custom `not-found.tsx` (`404`) and `error.tsx` (`500`) matching the design system.
