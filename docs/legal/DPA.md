# Data Processing Addendum (DPA) — CactusClaw

*Template for B2B / Team customers — Review with legal counsel before signing.*

1. **Scope & Roles**: Customer is the Data Controller; [LEGAL ENTITY NAME] is the Data Processor for account, session, and API proxy metadata.
2. **Zero Prompt Retention**: CactusClaw's server-side AI proxy forwards requests to selected AI sub-processors in memory and **does not persist or log prompt or completion text**.
3. **Authorized Sub-Processors**:
   - **Anthropic, PBC** (Claude API — commercial zero-data-retention / non-training terms)
   - **OpenAI, LLC** (OpenAI API — commercial non-training terms)
   - **Google LLC** (Gemini API — paid/commercial non-training terms)
   - **Stripe, Inc.** (Subscription billing & invoicing)
   - **Cloudflare, Inc.** (DNS, TLS, WAF, DDoS protection)
4. **Security Measures**: TLS in transit, `argon2id` password hashing, OS-keychain token storage on desktop, encrypted PostgreSQL backups, IP-restricted admin panel with append-only audit logs.
5. **Data Subject Requests & Deletion**: Supported via `GET /v1/account/export` and `DELETE /v1/account`.
