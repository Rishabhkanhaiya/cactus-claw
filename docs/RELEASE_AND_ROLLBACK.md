# Release, Staged Rollout & Rollback Runbook

## 1. Prerequisites (GitHub Repository Variables & Secrets)
- **Variables**:
  - `CACTUS_BRAND_DOMAIN`: your production domain (e.g., `cactusclaw.ai`)
  - `CACTUS_SERVER_BASE_URL`: the HTTPS origin of the intended API, baked into desktop installers
  - `CACTUS_RUNTIME_CDN_BASE_URL`: your S3/R2 runtime tarball base URL
  - `CACTUS_UPDATE_FEED_URL`: `https://updates.<domain>`
  - `R2_ENDPOINT` / `R2_BUCKET_URL`: S3-compatible endpoint and `s3://<bucket>` path
- **Secrets**:
  - `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD` (Windows signing)
  - `CSC_LINK`, `CSC_KEY_PASSWORD` (macOS Developer ID Application signing)
  - `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` (macOS notarization)
  - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (S3/R2 upload credentials)

## 2. Staging checks

- Run the [deployment procedure](../infra/README.md) with the same immutable image tag for migration and rollout. Verify `/readyz`, customer sign-in from the desktop app, account export, and the admin overview.
- Set `PUBLIC_WEB_ORIGIN` to the exact customer web origin. Configure Stripe test prices and the Customer Portal. Exercise checkout, paid invoice delivery, repeated delivery, renewal, payment failure, refund and cancellation before using live keys. Subscribe the webhook to `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted` and `charge.refunded`.
- Exercise the intended AI providers with paid test capacity and verify admission near the monthly limit, including concurrent requests. A reservation is based on an estimated maximum. Reconcile usage against provider billing before setting commercial credit limits.
- Run signed installers on clean Windows and macOS machines. Verify desktop sign-in, an in-place update and the rollback procedure against the staging feed.
- Run fresh held-out tasks on the packaged candidate and retain the artifacts and search evidence. Use end-to-end failures, including timeouts, when deciding which workflows to open to customers.

## 3. Tagged Release
1. Bump version in `package.json`.
2. Tag and push:
   ```bash
   git tag v2026.12.20
   git push origin v2026.12.20
   ```
3. `.github/workflows/release.yml` verifies brand/runtime checksums, builds, signs/notarizes macOS & Windows installers, and uploads artifacts to `s3://<bucket>/<platform>/<tag>/`.

## 4. Staged Rollout (`10% -> 50% -> 100%`)
1. Publish `latest.yml` / `latest-mac.yml` with `rolloutPercentage: 10`.
2. Monitor crash/error rate and `/readyz` health for 24h.
3. Raise to `50`, then `100`. (`src/main/updates/updaterConfig.ts` uses deterministic `SHA-256(deviceId) % 100` bucketing.)

## 5. Emergency Rollback
1. Restore the previous version's `latest.yml` / `latest-mac.yml` in S3/R2 (`aws s3 cp s3://<bucket>/<platform>/<prev-tag>/latest.yml s3://<bucket>/<platform>/latest.yml`).
2. Set `rollbackToVersion` in the update manifest if forcing downgrade (`shouldApplyUpdate` bypasses rollout percentage for rollback).
