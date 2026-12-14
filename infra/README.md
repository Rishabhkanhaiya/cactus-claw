# Infrastructure & Operations Guide

## Environments
- **dev**: Local Docker Compose (`infra/docker-compose.dev.yml`)
- **staging**: Small dedicated/virtual server (`infra/docker-compose.staging.yml`)
- **production**: Dedicated server (4 vCPU, 8 GB RAM, SSD, US East) behind Cloudflare

## Local Development (One Command)
1. Copy `infra/.env.example` to `infra/.env` and set secrets (32+ chars for `SESSION_SECRET` and `INTERNAL_API_SECRET`).
2. Start the full stack:
   ```bash
   docker compose -f infra/docker-compose.dev.yml up --build
   ```
3. Verify:
   - `curl http://localhost/healthz` -> `{"status":"ok","service":"api"}`
   - `curl http://localhost/readyz` -> `{"status":"ready","service":"api","checks":{"db":"ok","redis":"ok"}}`

## Build & Deploy (Staging / Production)
1. Build and push the server image tagged with the release SHA:
   ```bash
   docker build -t cactus-claw-server:<TAG> ./server
   ```
2. Run database migrations before starting the new release:
   ```bash
   docker compose -f infra/docker-compose.staging.yml run --rm api node dist/db/migrate.js
   ```
3. Deploy the new tag:
   ```bash
   IMAGE_TAG=<TAG> docker compose -f infra/docker-compose.staging.yml up -d
   ```
4. Verify `/readyz` returns `200`.

## Rollback
1. Re-deploy the previous known-good image tag:
   ```bash
   IMAGE_TAG=<PREVIOUS_TAG> docker compose -f infra/docker-compose.staging.yml up -d
   ```
2. Verify `/readyz` returns `200`. (Migrations are forward-only; never drop tables on production.)

## Backup & Restore
- **Backup**: `./infra/scripts/backup-postgres.sh infra/docker-compose.staging.yml ./backups`
- **Restore**: `./infra/scripts/restore-postgres.sh ./backups/postgres-<TS>.sql.gz infra/docker-compose.staging.yml`

## Cloudflare & Firewall (Staging / Production)
- Proxy `api.<domain>` and `admin.<domain>` through Cloudflare (Full Strict TLS, WAF, DDoS).
- Restrict server firewall ports `80` and `443` to Cloudflare IP ranges only.
