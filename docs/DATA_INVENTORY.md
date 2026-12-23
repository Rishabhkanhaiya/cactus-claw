# CactusClaw Data Inventory & Privacy Minimization Matrix

> **Purpose**: Legal & compliance reference (GDPR Art. 30 / CCPA / Enterprise DPA review) documenting every data category stored by CactusClaw, its exact schema location, purpose, legal basis, privacy minimization controls, retention period, and deletion behavior.
> **Related Docs**: [`docs/legal/PRIVACY_POLICY.md`](./legal/PRIVACY_POLICY.md) · [`docs/legal/DPA.md`](./legal/DPA.md) · [`docs/PRODUCTION_POSTGRES_PLAN.md`](./PRODUCTION_POSTGRES_PLAN.md)
> **Notice**: Review with qualified legal counsel before commercial launch.

---

## 1. Strict Zero-Storage Guarantees (Data Never Persisted Server-Side)

CactusClaw is architected so sensitive user workspace data stays local on the user's device:

1. **Zero Prompt, Completion, or Conversation Storage**: The server-side AI proxy (`server/api/proxy/`) forwards inference requests to configured model providers in memory and meters only aggregate token counts, model/provider identifiers, and cost micros (`usage_events`). Prompt text, assistant responses, system prompts, and attachments are **never** written to PostgreSQL, Redis, or server logs.
2. **Zero Local File / Workspace Storage**: Files opened or edited by the desktop agent reside solely on the user's machine.
3. **Zero Raw IP Storage**: Incoming client and admin IP addresses are truncated via `truncateIp()` (`server/shared/privacy.ts`) **before persistence** — IPv4 addresses are zeroed to `/24` (`a.b.c.0`, including IPv4-mapped IPv6 `::ffff:a.b.c.d`) and IPv6 addresses are zeroed beyond `/48` (`xxxx:yyyy:zzzz::`).
4. **Zero Plaintext Auth Tokens or Secrets**: Passwords are hashed with `argon2id`. Session refresh tokens, email verification tokens, and PKCE authorization codes are stored exclusively as **SHA-256 hashes**.
5. **Zero Payment Card Details**: Payment card numbers and bank details are collected directly by Stripe and are never transmitted to or stored on CactusClaw servers.
6. **Zero Unredacted Error Telemetry**: Opt-in error reports pass through `sanitizeErrorMessage()` (`server/shared/privacy.ts`), stripping Bearer/Basic tokens, JWTs, API keys (`sk-*`, `AIza*`, `tvly-*`, `whsec_*`, `gh*`), database/Redis URLs, email addresses, and OS home directory usernames (`C:\Users\<name>`, `/Users/<name>`, `/home/<name>`).

---

## 2. Server-Side PostgreSQL Inventory (`cactusclaw` Schema)

All server tables live exclusively in the dedicated `cactusclaw` schema (`server/db/migrations/0001`–`0013`).

### A. Identity, Authentication & Access Control

| Table | Columns | Purpose | Legal Basis (GDPR) / Category | Minimization Applied | Retention & Deletion (`DELETE /v1/account` + Worker) |
|---|---|---|---|---|---|
| `cactusclaw.users` | `id`, `email`, `password_hash`, `name`, `role`, `plan`, `email_verified_at`, `status`, `suspended_at`, `suspended_reason`, `admin_role`, `created_at`, `updated_at` | Account identity, login credentials, account suspension status, and admin RBAC role | Contract performance (Art. 6(1)(b)); Security/RBAC (Art. 6(1)(f)) | `argon2id` password hash; no phone, DOB, or physical address collected | Retained while account active; **hard-deleted immediately** on `DELETE /v1/account` |
| `cactusclaw.oauth_accounts` | `id`, `user_id`, `provider`, `provider_user_id`, `created_at` | Link external OAuth login provider IDs to user account | Contract performance (Art. 6(1)(b)) | Stores only provider name + opaque provider subject ID; no OAuth provider access/refresh tokens persisted | Cascade-deleted **immediately** when `users` row is deleted |
| `cactusclaw.sessions` | `id`, `user_id`, `refresh_token_hash`, `device_name`, `device_id`, `user_agent`, `ip_address`, `last_seen_at`, `expires_at`, `revoked_at`, `created_at` | Active session lifecycle, token rotation, and user session management | Contract performance (Art. 6(1)(b)); Security (Art. 6(1)(f)) | `refresh_token_hash` is SHA-256; `ip_address` is `/24` or `/48` truncated; `user_agent` is coarsened (`coarsenUserAgent()`) | Deleted **immediately** on `DELETE /v1/account`; expired/revoked sessions purged after **30 days** (`RETENTION_DAYS_SESSIONS`) |
| `cactusclaw.verification_tokens` | `id`, `user_id`, `purpose`, `token_hash`, `expires_at`, `used_at`, `created_at` | One-time email verification and password reset flows | Contract performance (Art. 6(1)(b)) | SHA-256 `token_hash` only; single-use | Cascade-deleted **immediately** on account deletion; purged **7 days** post-expiry |
| `cactusclaw.pkce_codes` | `code_hash`, `user_id`, `code_challenge`, `redirect_uri`, `expires_at`, `used_at`, `created_at` | OAuth2 PKCE desktop sign-in code exchange | Contract performance (Art. 6(1)(b)) | SHA-256 `code_hash` only; short-lived | Cascade-deleted **immediately** on account deletion; purged **1 day** post-expiry |
| `cactusclaw.organizations` | `id`, `name`, `slug`, `plan_id`, `seat_limit`, `created_at` | Personal/team workspace entitlement & seat quota | Contract performance (Art. 6(1)(b)) | Minimal org slug/plan metadata | Solo/owned orgs deleted **immediately** on `DELETE /v1/account` |
| `cactusclaw.organization_members` | `org_id`, `user_id`, `seat_role`, `created_at` | Maps users to organization seats (`owner`/`admin`/`member`) | Contract performance (Art. 6(1)(b)) | Role enum only | Membership rows cascade-deleted **immediately** on `DELETE /v1/account` |

### B. Desktop Device, Download, Install & Sign-In Telemetry

| Table | Columns | Purpose | Legal Basis (GDPR) / Category | Minimization Applied | Retention & Deletion (`DELETE /v1/account` + Worker) |
|---|---|---|---|---|---|
| `cactusclaw.devices` | `id`, `device_id`, `user_id`, `os`, `os_version`, `arch`, `app_version`, `build_hash`, `asar_hash`, `first_seen_at`, `last_seen_at` | Desktop installation binding, OS/arch diagnostics, and build integrity verification | Contract performance & Security / anti-tamper (Art. 6(1)(b), Art. 6(1)(f)) | Random app-generated UUID (`device_id`) — no MAC address, hardware serial, or machine hostname stored | `user_id` unlinked (`SET NULL`) **immediately** on `DELETE /v1/account` |
| `cactusclaw.sign_in_events` | `id`, `user_id`, `email_attempted`, `method`, `success`, `failure_reason`, `device_id`, `ip_truncated`, `user_agent_coarse`, `created_at` | Brute-force/abuse detection, account security log, and sign-in diagnostics | Legitimate interest — security & fraud prevention (Art. 6(1)(f)) | `ip_truncated` (`/24` / `/48`); `user_agent_coarse` (OS + browser/Electron + major app version) | Deleted **immediately** on `DELETE /v1/account`; auto-purged after **90 days** (`RETENTION_DAYS_SIGN_IN`) |
| `cactusclaw.download_events` | `id`, `release_id`, `download_token`, `version`, `platform`, `referrer`, `campaign`, `ip_truncated`, `user_agent_coarse`, `linked_user_id`, `created_at` | Aggregate installer download counts and campaign attribution via `/download/:platform` | Legitimate interest — product distribution metrics (Art. 6(1)(f)) | `ip_truncated` (`/24` / `/48`); `user_agent_coarse`; `referrer` stripped of query/fragment secrets via `sanitizeReferrer()`; note: direct external links bypassing `/download/:platform` are not tracked | `linked_user_id` set `NULL` **immediately** on `DELETE /v1/account`; auto-purged after **90 days** (`RETENTION_DAYS_DOWNLOADS`) |
| `cactusclaw.install_events` | `id`, `device_id`, `user_id`, `download_event_id`, `download_token`, `os`, `app_version`, `campaign`, `ip_truncated`, `created_at` | First-launch install confirmation and download-to-install funnel metrics | Legitimate interest — product stability & distribution metrics (Art. 6(1)(f)) | Random `device_id`, coarse `os`/`app_version`, `ip_truncated` (`/24` / `/48`), optional opaque `download_token`; no hardware IDs | `user_id` set `NULL` **immediately** on `DELETE /v1/account`; auto-purged after **90 days** (`RETENTION_DAYS_INSTALLS`) |

### C. AI Proxy Metering, Plans & Billing

| Table | Columns | Purpose | Legal Basis (GDPR) / Category | Minimization Applied | Retention & Deletion (`DELETE /v1/account` + Worker) |
|---|---|---|---|---|---|
| `cactusclaw.user_plans` | `user_id`, `plan_id`, `monthly_spend_cap_micros`, `max_request_cost_micros`, `updated_at` | Active plan tier and spend cap enforcement | Contract performance (Art. 6(1)(b)) | Numeric caps and plan tier ID only | Cascade-deleted **immediately** on `DELETE /v1/account` |
| `cactusclaw.usage_events` | `id`, `user_id`, `plan_id`, `provider`, `model`, `input_tokens`, `output_tokens`, `cost_micros`, `estimated`, `aborted`, `created_at` | Token & cost accounting for AI proxy requests | Contract performance / billing metering (Art. 6(1)(b)) | **Zero prompt or response content**; stores only token integers, model/provider name, and cost micros | Deleted **immediately** on `DELETE /v1/account` |
| `cactusclaw.usage_reservations` | `id`, `user_id`, `estimated_micros`, `expires_at` | Short-lived in-flight budget reservation to prevent concurrent overspend | Contract performance (Art. 6(1)(b)) | Ephemeral integer hold | Deleted **immediately** on `DELETE /v1/account`; expired holds purged after **1 day** |
| `cactusclaw.billing_customers` | `user_id`, `stripe_customer_id`, `created_at` | Maps user to Stripe customer object | Contract performance (Art. 6(1)(b)) | Opaque Stripe ID only; no card/bank PII | Cascade-deleted on `DELETE /v1/account` (Stripe retains statutory tax records per Stripe DPA) |
| `cactusclaw.subscriptions` | `id`, `user_id`, `stripe_subscription_id`, `plan_id`, `status`, `current_period_end`, `updated_at` | Tracks active/past-due/canceled Stripe subscription state | Contract performance (Art. 6(1)(b)) | Stripe subscription ID & status enum only | Cascade-deleted on `DELETE /v1/account` |
| `cactusclaw.credit_ledger` | `id`, `user_id`, `delta_micros`, `reason`, `idempotency_key`, `reference_id`, `created_at` | Immutable credit grants, top-ups, and deductions | Contract performance & accounting integrity (Art. 6(1)(b)/(c)) | Append-only delta amounts & reason codes | Deleted/purged on `DELETE /v1/account` (except where statutory accounting retention applies) |
| `cactusclaw.billing_invoices` | `id`, `user_id`, `stripe_invoice_id`, `amount_paid_cents`, `currency`, `status`, `hosted_invoice_url`, `created_at` | Invoice history and hosted Stripe invoice links | Legal obligation — tax/accounting compliance (Art. 6(1)(c)) | Amount, currency, status, and Stripe URL only | Retained in anonymized/statutory form only as required by applicable tax law |
| `cactusclaw.stripe_webhook_events` | `event_id`, `event_type`, `processed_at` | Webhook deduplication / replay protection | Legitimate interest — billing integrity (Art. 6(1)(f)) | Stripe event ID & type only (no payload PII stored) | Operational idempotency log |
| `cactusclaw.pilot_report_jobs` & `cactusclaw.pilot_report_attempts` | `id`, `user_id`, `request_key`, `status`, `attempts`, `estimate_micros`, `report_csv`, `report_hash`, `failure_code`, `created_at`, `updated_at` | Synthetic report job queue & retry tracking | Contract performance (Art. 6(1)(b)) | Synthetic report metadata and hash | Cascade-deleted **immediately** on `DELETE /v1/account` |
| `cactusclaw.pilot_report_worker_health` | `service`, `heartbeat_at` | Internal worker liveness timestamp | System operations (Non-personal data) | No user data | Overwritten in place |

### D. Integrity, Opt-In Error Telemetry & Admin Audit

| Table | Columns | Purpose | Legal Basis (GDPR) / Category | Minimization Applied | Retention & Deletion (`DELETE /v1/account` + Worker) |
|---|---|---|---|---|---|
| `cactusclaw.client_releases` | `id`, `version`, `platform`, `build_hash`, `asar_hash`, `status`, `download_url`, `sha256`, `release_notes`, `created_at` | Published desktop release manifests and integrity hashes | System operations (Non-personal data) | Public build metadata only | Retained per release lifecycle |
| `cactusclaw.tamper_audit_logs` | `id`, `user_id`, `ip_address`, `device_id`, `client_version`, `build_hash`, `asar_hash`, `reason`, `path`, `created_at` | Records rejected/tampered client build integrity checks | Legitimate interest — service security & anti-abuse (Art. 6(1)(f)) | `ip_address` truncated (`/24` / `/48`) | Anonymized (`user_id='[deleted]'`, `ip_address=''`, `device_id=''`) **immediately** on `DELETE /v1/account`; auto-purged after **90 days** (`RETENTION_DAYS_TAMPER`) |
| `cactusclaw.error_reports` | `id`, `user_id`, `app_version`, `platform`, `error_name`, `error_message`, `created_at` | Opt-in client crash/error diagnostics | Consent — Opt-in only (Art. 6(1)(a)) | `sanitizeErrorMessage()` scrubs Bearer/API keys, JWTs, DB URLs, emails, and OS home paths | Scrubbed/deleted **immediately** on `DELETE /v1/account`; auto-purged after **90 days** (`RETENTION_DAYS_ERRORS`) |
| `cactusclaw.admin_audit_logs` | `id`, `admin_email`, `admin_role`, `action`, `target_user_id`, `ip_address`, `metadata_json`, `created_at` | Immutable trail of every admin read view, mutation, and 403 permission denial | Legal obligation / Security accountability (Art. 6(1)(f)) | Admin `ip_address` truncated (`/24` / `/48`); structured action metadata | On `DELETE /v1/account`, `target_user_id` set to `'[deleted]'` and target email/PII in `metadata_json` scrubbed **immediately** |
| `cactusclaw.schema_migrations` | `id`, `filename`, `applied_at` | Tracks applied SQL migrations | System operations (Non-personal data) | Filenames and timestamps only | Permanent schema metadata |

---

## 3. Ephemeral Redis State (`REDIS_URL`)

| Key Pattern | Purpose | Legal Basis | Minimization | Retention |
|---|---|---|---|---|
| `rl:auth:*`, `rl:proxy:*`, `@fastify/rate-limit` keys | Distributed per-user / per-truncated-IP rate limiting across API instances | Legitimate interest — DDoS & abuse prevention (Art. 6(1)(f)) | User ID or truncated IP key only; no payloads | Auto-expired by Redis TTL (typically **1–15 minutes**) |

---

## 4. Desktop Client Local Storage (User Machine Only)

Data stored locally on the user's computer never leaves the device except as explicitly sent to authenticated API endpoints or user-configured AI/MCP tools:

- **Encrypted Credential Store**: OAuth/JWT access & refresh tokens encrypted via OS keychain (`Electron safeStorage`). Cleared on sign-out or account deletion.
- **Local SQLite Database (`userData`)**: Conversation history, agent tasks, local settings, and customer outbound allowlist (`customer-outbound-allowlist.json`).
- **Device & Install Markers (`userData`)**:
  - `.cactus-device-id`: Random UUIDv4 generated locally for device binding and deterministic staged rollout bucketing (`SHA-256(deviceId) % 100`).
  - `.cactus-install-reported`: Local timestamp/version flag ensuring `/v1/telemetry/install` fires once after acknowledgment.
  - `.cactus-download-token` *(optional)*: Campaign/attribution token if written by an installer; never required and never blocks launch if absent.
- **Egress Audit Log (`userData/logs/egress-audit.jsonl`)**: Local-only record of outbound host classifications (`sanitizeUrlForLog` strips URL query parameters, usernames, and passwords before logging).

---

## 5. Data Subject Rights & Enforcement Endpoints

- **Right of Access / Portability (`GET /v1/account/export`)**: Returns a structured JSON export of the user's profile, organization memberships/seats, active sessions (coarse UA & truncated IP only; zero token hashes), linked devices, sign-in events, credit balance, and aggregate usage summary.
- **Right to Erasure (`DELETE /v1/account`)**: Executes an atomic database transaction that deletes the user, OAuth links, sessions, verification/PKCE tokens, solo organizations & memberships, sign-in events, usage events & reservations, and error reports; unlinks `devices.user_id`, `install_events.user_id`, and `download_events.linked_user_id`; and anonymizes `tamper_audit_logs` and `admin_audit_logs` references immediately.
