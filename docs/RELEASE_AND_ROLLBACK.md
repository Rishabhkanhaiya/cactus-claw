# Release, Staged Rollout & Rollback Runbook

## 1. Prerequisites (GitHub Repository Variables & Secrets)
- **Variables**:
  - `CACTUS_BRAND_DOMAIN`: your production domain (e.g., `cactusclaw.ai`)
  - `CACTUS_RUNTIME_CDN_BASE_URL`: your S3/R2 runtime tarball base URL
  - `CACTUS_UPDATE_FEED_URL`: `https://updates.<domain>`
  - `R2_ENDPOINT` / `R2_BUCKET_URL`: S3-compatible endpoint and `s3://<bucket>` path
- **Secrets**:
  - `CSC_LINK`, `CSC_KEY_PASSWORD` (Windows EV/OV cert & macOS Developer ID Application `.p12`)
  - `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` (macOS notarization)
  - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (S3/R2 upload credentials)

## 2. Tagged Release
1. Bump version in `package.json`.
2. Tag and push:
   ```bash
   git tag v2026.12.20
   git push origin v2026.12.20
   ```
3. `.github/workflows/release.yml` verifies brand/runtime checksums, builds, signs/notarizes macOS & Windows installers, and uploads artifacts to `s3://<bucket>/<platform>/<tag>/`.

## 3. Staged Rollout (`10% -> 50% -> 100%`)
1. Publish `latest.yml` / `latest-mac.yml` with `rolloutPercentage: 10`.
2. Monitor crash/error rate and `/readyz` health for 24h.
3. Raise to `50`, then `100`. (`src/main/updates/updaterConfig.ts` uses deterministic `SHA-256(deviceId) % 100` bucketing.)

## 4. Emergency Rollback
1. Restore the previous version's `latest.yml` / `latest-mac.yml` in S3/R2 (`aws s3 cp s3://<bucket>/<platform>/<prev-tag>/latest.yml s3://<bucket>/<platform>/latest.yml`).
2. Set `rollbackToVersion` in the update manifest if forcing downgrade (`shouldApplyUpdate` bypasses rollout percentage for rollback).
