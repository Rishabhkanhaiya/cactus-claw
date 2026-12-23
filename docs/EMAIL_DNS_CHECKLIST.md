# Transactional Email & DNS Setup Checklist (Resend)

> **Purpose**: Production readiness checklist for CactusClaw transactional emails (email verification and password reset) powered by **Resend**.
> **Code References**: [`server/api/auth/mailer.ts`](../server/api/auth/mailer.ts) · [`server/shared/env.ts`](../server/shared/env.ts) · [`server/api/index.ts`](../server/api/index.ts)

---

## 1. Recommended Sender Subdomain

Use a dedicated subdomain for transactional mail (for example **`mail.<domain>`**, such as `mail.cactusclaw.ai`) rather than the apex domain:

- Isolates sender reputation from corporate/support email (`@<domain>`).
- Allows Resend to manage return-path (`SPF`) and `DKIM` cleanly on the subdomain without interfering with existing root MX/SPF records.
- Example sender address: `EMAIL_FROM="CactusClaw <no-reply@mail.<domain>>"`.

---

## 2. DNS Records Checklist (Resend Domain Verification)

Add the exact records provided in the **Resend Dashboard → Domains → Add Domain (`mail.<domain>`)** to your DNS provider (e.g., Cloudflare DNS):

| Record Type | Host / Name | Purpose | Notes |
|---|---|---|---|
| **TXT** (`DKIM`) | `resend._domainkey.mail.<domain>` (exact selector shown by Resend) | Cryptographically signs every outgoing email to prove authenticity and prevent spoofing | Copy exact `p=...` public key value from Resend; **DNS-only** (not proxied) |
| **MX** (`SPF` / Return-Path) | `send.mail.<domain>` (exact bounce subdomain shown by Resend) | Routes bounces/complaints to Resend (`feedback-smtp.<region>.amazonses.com`, priority `10`) | Required for SPF alignment on the return-path domain |
| **TXT** (`SPF`) | `send.mail.<domain>` (or `mail.<domain>` per Resend prompt) | Authorizes Amazon SES / Resend mail servers (`v=spf1 include:amazonses.com ~all`) | Ensure only **one** `v=spf1` TXT record exists per hostname |
| **TXT** (`DMARC`) | `_dmarc.mail.<domain>` (and `_dmarc.<domain>` if not already set) | Instructs receiving mail servers how to handle SPF/DKIM failures and where to send aggregate reports | Start with `v=DMARC1; p=none; rua=mailto:dmarc@<domain>; fo=1`, then tighten to `p=quarantine` -> `p=reject` once verified |

> Wait until Resend shows **Verified** on all SPF and DKIM records before setting `EMAIL_DOMAIN_VERIFIED=true`.

---

## 3. Environment Variables (`server/shared/env.ts`)

Store secrets exclusively in the deployment secret manager / runtime environment variables (never in git):

| Variable | Allowed / Example Value | Default | Purpose |
|---|---|---|---|
| `EMAIL_PROVIDER` | `'resend'` or `'disabled'` | Auto `'resend'` when both `EMAIL_API_KEY` and `EMAIL_FROM` are set; otherwise `'disabled'` | Selects `ResendMailer` vs disabled no-op/log mailer |
| `EMAIL_FROM` | `no-reply@mail.<domain>` or `CactusClaw <no-reply@mail.<domain>>` | *(unset)* | Verified `From` address used in Resend API payloads |
| `EMAIL_API_KEY` | `re_...` *(secret manager only)* | *(unset)* | Resend API key sent as `Authorization: Bearer <key>` to `https://api.resend.com/emails` |
| `EMAIL_SANDBOX_MODE` | `'true'` or `'false'` | `'true'` | **Safety switch**: keeps outgoing mail in local/staging sandbox suppression until ready for live send |
| `EMAIL_DOMAIN_VERIFIED` | `'true'` or `'false'` | `'false'` | **DNS verification gate**: must only be set `'true'` after Resend confirms SPF + DKIM verification |
| `PUBLIC_WEB_ORIGIN` | `https://app.<domain>` | *(unset)* | Base origin used to build email verification (`/portal?verify_token=...`) and password reset (`/portal?reset_token=...`) links |

---

## 4. Safety Gate: Sandbox Testing vs. Go-Live Toggle

`ResendMailer` (`server/api/auth/mailer.ts`) enforces a fail-safe two-flag gate before making any outbound request to `https://api.resend.com/emails`:

- **Sandbox / Safe Mode (default)**: Whenever `EMAIL_SANDBOX_MODE !== 'false'` **OR** `EMAIL_DOMAIN_VERIFIED !== 'true'`, `ResendMailer` **suppresses all live network requests** to Resend and emits a structured log without PII or tokens:
  ```json
  {
    "event": "email_sandbox_suppressed",
    "provider": "resend",
    "sandboxMode": true,
    "domainVerified": false,
    "sandboxReason": "...",
    "subject": "...",
    "recipientDomain": "***@example.com"
  }
  ```
- **Go-Live Toggle**: Only when **both** conditions are true (`EMAIL_SANDBOX_MODE=false` **AND** `EMAIL_DOMAIN_VERIFIED=true`) does `ResendMailer` POST live emails to `https://api.resend.com/emails`.

### Pre-Flight Verification Steps Before Go-Live
1. Verify all DNS records (`DKIM`, `SPF`, `DMARC`) show **Verified** in Resend.
2. Confirm `PUBLIC_WEB_ORIGIN` matches the production HTTPS web origin (no trailing slash mismatch, not `localhost`).
3. Verify `EMAIL_FROM` domain matches the verified Resend domain (`mail.<domain>`).
4. Set `EMAIL_DOMAIN_VERIFIED=true` and `EMAIL_SANDBOX_MODE=false` in the production secret manager / env config and restart the API service.
5. Run a live signup + verification + password-reset smoke test against a controlled test inbox and confirm delivery, SPF/DKIM pass headers, and working `/portal?verify_token=...` / `/portal?reset_token=...` links.

---

## 5. Retries, Bounce & Failure Monitoring

`ResendMailer` handles transient delivery issues and hard bounces as follows (recipient local-parts are always redacted as `***@domain`, and API keys/tokens are never logged):

- **Automatic Retries**: Retries HTTP `429` (honoring `Retry-After` up to 5 seconds), `5xx` responses, and transient network errors with exponential backoff (`maxRetries = 2`, 3 attempts total).
- **Non-Retryable Bounce / Rejection (`4xx`, e.g., `422`)**: Throws `ResendDeliveryError` without retrying and logs:
  ```json
  {
    "event": "email_bounce_or_rejected",
    "provider": "resend",
    "status": 422,
    "retryable": false,
    "recipientDomain": "***@example.com",
    "detail": "..."
  }
  ```
- **Exhausted Retries (`429` / `5xx`)**: Throws `ResendDeliveryError` after 3 attempts and logs:
  ```json
  {
    "event": "email_delivery_exhausted",
    "provider": "resend",
    "status": 503,
    "attempts": 3,
    "retryable": true,
    "recipientDomain": "***@example.com",
    "detail": "..."
  }
  ```
- **Operations Alerting**: Alert on spikes in `email_bounce_or_rejected` or `email_delivery_exhausted` in structured API logs, and configure Resend webhooks/notifications for domain reputation warnings.
