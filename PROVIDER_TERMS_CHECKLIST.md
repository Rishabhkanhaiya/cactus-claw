# Commercial Provider Terms & Compliance Checklist (Founder Action Required)

> **Status**: Draft operational checklist — **not legal advice**. Review each provider's current commercial terms with counsel before launching paid subscriptions.

Because CactusClaw sells a commercial subscription where our backend (`server/`) proxies model and search API calls using our commercial provider keys, each upstream provider's API Terms of Service, Usage Policies, and Data Processing Addendum (DPA) apply to our resale/value-added SaaS offering.

## 1. OpenAI (API Platform)
- [ ] **Commercial / SaaS use**: Confirm your OpenAI API organization is on a paid Business/API tier (not ChatGPT Plus/Pro consumer tokens — never proxy consumer OAuth tokens for multi-tenant resale).
- [ ] **Data privacy & training opt-out**: Verify API data is excluded from model training (default for OpenAI API) and evaluate Zero Data Retention (ZDR) eligibility if selling to regulated enterprises.
- [ ] **DPA & Subprocessor listing**: Execute OpenAI's API DPA (`https://openai.com/policies/data-processing-addendum`) and list OpenAI as a subprocessor in CactusClaw's Privacy Policy / DPA.
- [ ] **Rate limits & spend caps**: Set hard monthly spend caps + alerts in OpenAI Platform dashboard and align `server/` per-account daily/monthly credit caps to prevent runaway spend.
- [ ] **Usage Policy / Abuse**: Confirm CactusClaw's Terms of Service prohibit prohibited use cases under OpenAI Usage Policies and that we can suspend abusive accounts server-side (`POST /api/admin/users/:id/suspend` / credit cap).
- [ ] **No competing model training**: Confirm CactusClaw does not use OpenAI outputs to train competing foundation models.

## 2. Anthropic (Claude API)
- [ ] **Commercial Terms**: Confirm your Anthropic Console organization is under Anthropic's Commercial Terms of Service (paid API billing, not consumer Claude.ai Pro/Max accounts).
- [ ] **Data retention & training**: Confirm API inputs/outputs are not used to train Anthropic models; document standard abuse-monitoring retention window in CactusClaw Privacy Policy (or request ZDR for enterprise tier).
- [ ] **DPA & Subprocessor listing**: Execute Anthropic's DPA and list Anthropic as a subprocessor.
- [ ] **Acceptable Use Policy (AUP)**: Mirror required AUP prohibitions and end-user responsibility terms in CactusClaw Terms of Service.
- [ ] **Spend limits & workspace isolation**: Configure separate API keys/workspaces for `staging` vs `production` and enable monthly spend ceilings in Anthropic Console.

## 3. Google Gemini API (AI Studio / Vertex AI)
- [ ] **Paid API tier mandatory for commercial use**: Free-tier Gemini API keys allow Google to log/use prompts for product improvement and have strict daily/RPM quotas (`0` for Google Search grounding). **Never ship or evaluate commercial customer traffic on a free-tier key.**
- [ ] **Vertex AI vs AI Studio Paid**: Evaluate Vertex AI for enterprise DPA/regional residency (e.g., US/EU data residency) vs AI Studio Paid API (`Pay-as-you-go` billing enabled, no prompt training).
- [ ] **Grounding / Search terms**: If Google Search grounding is ever enabled on Gemini, verify display/attribution requirements (search suggestions/links). Currently CactusClaw uses Tavily for search instead of Gemini grounding.
- [ ] **DPA & Subprocessor listing**: Accept Google Cloud / Gemini Paid API DPA and list Google LLC as a subprocessor.

## 4. Tavily (Web Search API)
- [ ] **Commercial plan**: Confirm paid commercial tier (free tier is 1,000 searches/month for dev/testing; verify commercial resale rights for SaaS agent workflows in Tavily's Terms of Service).
- [ ] **Attribution & caching**: Verify whether Tavily restricts storing/caching raw search snippets and confirm CactusClaw cites fetched source URLs accurately.
- [ ] **Rate limits & fallback**: Configure server-side per-user search quota and monitor Tavily usage so search spend stays bounded per subscription tier.
- [ ] **DPA / Privacy**: Confirm what query metadata is sent to Tavily (only search queries, never full user documents or credentials) and list Tavily as a subprocessor if customer queries pass through it.

## 5. CactusClaw Platform & Legal Prerequisites Before Taking Paid Subscriptions
- [ ] **Privacy Policy, Terms of Service, DPA**: Replace placeholder/stub legal text in `marketing-site/` and `BRAND.termsUrl` / `BRAND.privacyUrl` with counsel-reviewed documents listing all active subprocessors (Supabase/Postgres host, Redis host, OpenAI/Anthropic/Gemini, Tavily, Stripe/Paddle once enabled).
- [ ] **No prompt logging by default**: Keep `server/` usage logging restricted to token counts, model ID, cost, latency, and error codes — never store raw prompts/responses unless a customer explicitly opts in.
- [ ] **Code Signing Certificates**: Obtain EV/OV Windows Authenticode cert (or Azure Trusted Signing) + Apple Developer ID Application cert & notarization credentials before public release.
- [ ] **Open-Source License Review**: Have counsel review the draft `NOTICE.md`, `THIRD_PARTY_LICENSES.md`, `resources/licenses/sbom.json`, and LGPL (`@img/sharp`/`libvips`) + MPL-2.0 (`@deepseek-ai/libreoffice-kit` wrapper) replaceability notices.
