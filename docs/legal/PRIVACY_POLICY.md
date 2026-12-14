# Privacy Policy (CactusClaw)

*Effective Date: [INSERT DATE] — Review with legal counsel before commercial launch.*

1. **Data We Collect**:
   - **Account Data**: Email address, hashed password (`argon2id`), OAuth provider ID, and active session metadata (device name, IP address, timestamps).
   - **Billing Data**: Stripe customer/subscription IDs and invoice records (payment card details are handled directly by Stripe and never stored on our servers).
   - **Usage Metering**: Per-request token counts, model name, provider, and computed cost (`usage_events`). **We do not store or log prompt or response bodies on our servers.**
   - **Error Telemetry (Opt-In Only)**: Sanitized error name/message, app version, and OS platform—never prompt or file contents.
2. **How We Use Data**: To authenticate your account, meter usage against plan limits, process Stripe billing, prevent abuse, and keep the service reliable.
3. **Your Rights (GDPR / CCPA)**:
   - **Export**: Request a JSON export of your account data via `GET /v1/account/export`.
   - **Delete**: Delete your account and personal data via `DELETE /v1/account` (financial/invoice records required by tax law are retained in anonymized/statutory form).
4. **Contact**: Contact `[SUPPORT EMAIL]` for privacy inquiries.
