# Production PostgreSQL Plan (CactusClaw)

> **Status**: Implementation & Operations Standard (Step 6)
> **Owner**: Platform / Backend Engineering
> **Related Docs**: [`docs/DATA_INVENTORY.md`](./DATA_INVENTORY.md) · [`infra/README.md`](../infra/README.md) · [`infra/scripts/`](../infra/scripts/)

---

## 1. Purpose & Core Isolation Rule

CactusClaw **must run on a dedicated PostgreSQL database** isolated exclusively to the `cactusclaw` schema (`CACTUSCLAW_SCHEMA = 'cactusclaw'`).

- **No shared multi-app databases**: Never point `DATABASE_URL` at any shared, legacy, or multi-tenant database containing external tables in `public` or other schemas.
- **Application-enforced isolation** ([`server/shared/db.ts`](../server/shared/db.ts)):
  - `createDedicatedPool()` initializes every connection with `-c search_path=cactusclaw`.
  - `assertDedicatedDatabase(pool)` runs at API, Admin, Worker, and Migrator startup, inspects `information_schema.tables` across `public` and `cactusclaw`, and **refuses to start loudly** if any table/view exists in `public` or if any table outside `CACTUSCLAW_OWNED_TABLES` exists in `cactusclaw`.
- **Database-enforced isolation**: `REVOKE ALL ON SCHEMA public FROM PUBLIC;` ensures even misconfigured tools cannot create or read objects in `public`.

---

## 2. Provider-Neutral Managed PostgreSQL Architecture

This plan is cloud-agnostic and maps directly onto **AWS RDS / Aurora PostgreSQL**, **GCP Cloud SQL**, **Azure Database for PostgreSQL**, **Crunchy Bridge**, or **Neon** (dedicated project/VPC).

| Component | Staging Baseline | Production Baseline |
|---|---|---|
| **Engine** | PostgreSQL 17.x (`17.2+`) | PostgreSQL 17.x (`17.2+`) |
| **Topology** | Single-AZ managed instance (`cactus_staging`) | Multi-AZ HA primary + synchronous/async standby (`cactus_prod`) |
| **Compute / Memory** | 2 vCPU, 4 GB RAM | 4+ vCPU, 16 GB RAM (scale vertically or add read replica for `admin` analytics) |
| **Storage** | Encrypted GP3/SSD, 50 GB, autoscale enabled | Encrypted GP3/NVMe SSD, 200 GB+, autoscale enabled, provisioned IOPS |
| **Network** | Private VPC subnet only; no public IP (`0.0.0.0/0` blocked) | Private VPC subnet only; security-group / firewall allowlist to API/Worker/Admin/Bastion only |
| **Maintenance** | Automated minor upgrades in off-peak UTC window | Automated minor upgrades after staging soak; zero-downtime Multi-AZ failover |

### Dedicated Environment Separation
- **Development**: Local Docker Compose (`infra/docker-compose.dev.yml`, DB `cactus_dev`).
- **Staging**: Dedicated managed PostgreSQL instance or isolated staging Compose (`infra/docker-compose.staging.yml`, DB `cactus_staging`), paired with dedicated Redis and Stripe **test-mode** keys (`PILOT_REPORTS_ENABLED=true` permitted only in `staging`/`test` with `sk_test_`/`rk_test_`).
- **Production**: Dedicated managed PostgreSQL cluster (`cactus_prod`), dedicated Redis cluster, live Stripe keys, and strict startup validation (`loadEnv()` in `server/shared/env.ts`).

---

## 3. Encryption in Transit & at Rest

### Encryption in Transit (TLS)
- **Server policy**: Require SSL/TLS on the managed PostgreSQL parameter group (`rds.force_ssl = 1` / `require_secure_transport = on`), with minimum TLS 1.2 and preferred **TLS 1.3** (`ssl_min_protocol_version = 'TLSv1.3'`). Reject unencrypted connections.
- **Client enforcement**: Every production and staging `DATABASE_URL` must enforce certificate verification:
  ```text
  postgres://<role>:<password>@<private-host>:5432/cactus_prod?sslmode=verify-full&sslrootcert=/etc/ssl/certs/pg-ca-bundle.pem
  ```
- **Admin & Proxy ingress**: External HTTP traffic is terminated via TLS 1.3 behind Cloudflare (Full Strict) / Caddy (`infra/Caddyfile`); internal DB connections remain TLS-encrypted inside the private VPC.

### Encryption at Rest (AES-256 KMS)
- **Primary & Replica storage**: AES-256 volume encryption using a customer-managed KMS key (CMK) with automatic annual key rotation.
- **WAL & Automated Snapshots**: Encrypted under the same KMS CMK; manual/off-site exports encrypted client-side before upload to private object storage.
- **Application-level cryptographic hashing**: Passwords use `argon2id`; session refresh tokens, verification tokens, and PKCE codes are stored exclusively as **SHA-256 hashes** (never plaintext).

---

## 4. Least-Privilege Database Roles

Never run the API, Admin, or Worker as the PostgreSQL superuser (`postgres` / `rds_superuser`). Provision three dedicated roles with `search_path` pinned to `cactusclaw`:

```sql
-- 1. Lock down public schema and database defaults
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE cactus_prod FROM PUBLIC;

-- 2. Create dedicated schema owned by migrator
CREATE ROLE cactus_migrator WITH LOGIN PASSWORD '<ROTATED_FROM_SECRET_MANAGER>';
CREATE ROLE cactus_api_rw   WITH LOGIN PASSWORD '<ROTATED_FROM_SECRET_MANAGER>';
CREATE ROLE cactus_admin_ro WITH LOGIN PASSWORD '<ROTATED_FROM_SECRET_MANAGER>';

CREATE SCHEMA IF NOT EXISTS cactusclaw AUTHORIZATION cactus_migrator;

-- Pin search_path at the role level (survives transaction-mode PgBouncer pooling)
ALTER ROLE cactus_migrator SET search_path = cactusclaw;
ALTER ROLE cactus_api_rw   SET search_path = cactusclaw;
ALTER ROLE cactus_admin_ro SET search_path = cactusclaw;

GRANT CONNECT ON DATABASE cactus_prod TO cactus_migrator, cactus_api_rw, cactus_admin_ro;
GRANT USAGE ON SCHEMA cactusclaw TO cactus_api_rw, cactus_admin_ro;

-- 3. Runtime API & Worker role (least-privilege DML; no DDL, no schema changes)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA cactusclaw TO cactus_api_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA cactusclaw TO cactus_api_rw;

-- Prevent runtime mutation of append-only audit/billing records (GDPR account deletion
-- uses targeted DELETE on user_id via a scoped procedure or explicit table grant where required)
REVOKE UPDATE ON cactusclaw.stripe_webhook_events FROM cactus_api_rw;
REVOKE UPDATE, DELETE ON cactusclaw.schema_migrations FROM cactus_api_rw;

ALTER DEFAULT PRIVILEGES FOR ROLE cactus_migrator IN SCHEMA cactusclaw
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cactus_api_rw;
ALTER DEFAULT PRIVILEGES FOR ROLE cactus_migrator IN SCHEMA cactusclaw
  GRANT USAGE, SELECT ON SEQUENCES TO cactus_api_rw;

-- 4. Read-only Admin / Analyst reporting role (for analyst queries & read replicas)
GRANT SELECT ON ALL TABLES IN SCHEMA cactusclaw TO cactus_admin_ro;
ALTER DEFAULT PRIVILEGES FOR ROLE cactus_migrator IN SCHEMA cactusclaw
  GRANT SELECT ON TABLES TO cactus_admin_ro;
```

> **Note on Admin Mutations**: The `admin` service (`server/admin/`) performs RBAC-checked operational writes (`admin_audit_logs`, `users.status` suspend/reactivate, `sessions` revocation, `client_releases`, `credit_ledger` adjustments, `user_plans`). Bind the admin service either to a dedicated `cactus_admin_rw` role restricted to those specific tables (never `DROP`/`ALTER`/`TRUNCATE`), or to `cactus_api_rw` while keeping BI/analyst read replicas strictly on `cactus_admin_ro`.
> **Migration Role Separation**: `cactus_migrator` is injected **only** during the CI/CD release migration step (`node dist/db/migrate.js`) and is never present in runtime API, Admin, or Worker containers.

---

## 5. Connection Pooling & Resource Limits

1. **Managed Pooler (PgBouncer / RDS Proxy)**:
   - Deploy **PgBouncer** (or cloud-native RDS Proxy / Cloud SQL Auth Proxy pooling) in **`transaction` pooling mode** in front of the primary PostgreSQL instance.
   - Because `ALTER ROLE ... SET search_path = cactusclaw` is applied at the PostgreSQL role level (and `createDedicatedPool` passes `options: '-c search_path=cactusclaw'`), every pooled connection operates inside `cactusclaw`.
   - Advisory locks used by `server/db/migrate.ts` (`pg_advisory_lock`) must connect directly to the primary (bypassing `transaction`-mode pooling or using a dedicated session-mode port) during deployment migrations.
2. **Application Pool Bounds (`server/shared/db.ts`)**:
   - Default `pg.Pool` `max` is `10` connections per Node process (`createDedicatedPool(url, { max: 10 })`).
   - Budget calculation for 4 API instances + 1 Worker + 1 Admin service: `(4 + 1 + 1) × 10 = 60` max client connections, comfortably multiplexed over ~25–40 backend PostgreSQL connections via PgBouncer (`max_connections = 200` on PostgreSQL, reserving headroom for migrations and backup jobs).
3. **Query & Idle Safeguards**:
   - Set `statement_timeout = '15s'` and `idle_in_transaction_session_timeout = '30s'` on `cactus_api_rw` and `cactus_admin_ro` to prevent stuck transactions from exhausting pool slots.

---

## 6. Secrets Management

- **Zero secrets in repository or images**: `.env` files are git-ignored; `infra/.env.example` contains only placeholder strings.
- **Secret Manager Injection**: All production credentials (`DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `INTERNAL_API_SECRET`, `ADMIN_API_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, AI provider keys) are stored in the platform secret manager (AWS Secrets Manager / GCP Secret Manager / HashiCorp Vault) and injected at runtime as environment variables.
- **Startup Fail-Closed Validation**: `loadEnv()` (`server/shared/env.ts`) enforces valid URLs and minimum 32-character lengths for `SESSION_SECRET`, `INTERNAL_API_SECRET`, and `ADMIN_API_SECRET`, aborting startup immediately if any secret is missing or malformed.
- **Rotation Cadence**: Rotate database passwords and internal API secrets every 90 days using dual-password/dual-role cutover with zero downtime.

---

## 7. Daily Backups & Tested Restore Procedure

### Automated Backup Policy
- **Daily Full Snapshots**: Managed automated daily snapshots taken during low-traffic UTC window, retained for **30 days** (encrypted via KMS CMK).
- **Continuous PITR (WAL Archiving)**: Write-Ahead Logs archived continuously to encrypted object storage enabling **Point-in-Time Recovery (RPO ≤ 5 minutes)** across the retention window.
- **Cross-Region Copy**: Replicate daily snapshots to a secondary region for disaster recovery.

### Repository Backup & Restore Scripts
The repository provides deterministic scripts under [`infra/scripts/`](../infra/scripts/):
1. **Create compressed logical dump** ([`infra/scripts/backup-postgres.sh`](../infra/scripts/backup-postgres.sh)):
   ```bash
   ./infra/scripts/backup-postgres.sh infra/docker-compose.staging.yml ./backups
   ```
   Runs `pg_dump` and writes timestamped `postgres-YYYYMMDDTHHMMSSZ.sql.gz`.
2. **Restore compressed dump** ([`infra/scripts/restore-postgres.sh`](../infra/scripts/restore-postgres.sh)):
   ```bash
   ./infra/scripts/restore-postgres.sh ./backups/postgres-<TS>.sql.gz infra/docker-compose.staging.yml
   ```
3. **Automated Backup + Restore Verification Drill** ([`infra/scripts/test-backup-restore.sh`](../infra/scripts/test-backup-restore.sh)):
   ```bash
   DATABASE_URL="postgres://..." ./infra/scripts/test-backup-restore.sh
   ```
   Creates a `pg_dump --format=custom` backup, provisions an ephemeral verification database (`cactusclaw_restore_verify_<pid>`), restores via `pg_restore`, and verifies core row counts before cleaning up. *(Ensure the verification query qualifies or inherits `search_path=cactusclaw` for `cactusclaw.users`, `cactusclaw.credit_ledger`, `cactusclaw.usage_events`, and `cactusclaw.admin_audit_logs`.)*

### Recovery Objectives & Drill Cadence
- **RPO**: ≤ 5 minutes (PITR WAL archiving) / ≤ 24 hours (logical/snapshot baseline).
- **RTO**: ≤ 30 minutes (promote standby or restore PITR cluster + repoint DNS/pooler).
- **Drill Schedule**: Execute `test-backup-restore.sh` (or managed PITR clone-and-verify) **monthly** in staging and **before every major schema release**, recording results in the operations log.

---

## 8. Data Retention & Automated Purge Schedule

Retention is enforced automatically by `runRetentionCleanup()` (`server/shared/db.ts`), scheduled by the background worker (`server/worker/index.ts`), and configured via `server/shared/env.ts`:

| Data Category / Table | Env Config Key | Default Retention | Purge / Anonymization Behavior |
|---|---|---|---|
| **Sign-in & Auth Telemetry** (`cactusclaw.sign_in_events`) | `RETENTION_DAYS_SIGN_IN` | **90 days** | Hard-deleted when `created_at < NOW() - 90 days`; deleted immediately on `DELETE /v1/account` |
| **Download Attribution** (`cactusclaw.download_events`) | `RETENTION_DAYS_DOWNLOADS` | **90 days** | Hard-deleted when `created_at < NOW() - 90 days`; `linked_user_id` set `NULL` immediately on `DELETE /v1/account` |
| **Install Attribution** (`cactusclaw.install_events`) | `RETENTION_DAYS_INSTALLS` | **90 days** | Hard-deleted when `created_at < NOW() - 90 days`; `user_id` set `NULL` immediately on `DELETE /v1/account` |
| **Tamper Audit Logs** (`cactusclaw.tamper_audit_logs`) | `RETENTION_DAYS_TAMPER` | **90 days** | Hard-deleted when `created_at < NOW() - 90 days`; `user_id='[deleted]'`, `ip_address=''`, `device_id=''` immediately on `DELETE /v1/account` |
| **Opt-in Error Telemetry** (`cactusclaw.error_reports`) | `RETENTION_DAYS_ERRORS` | **90 days** | Hard-deleted when `created_at < NOW() - 90 days`; deleted/scrubbed immediately on `DELETE /v1/account` |
| **Expired / Revoked Sessions** (`cactusclaw.sessions`) | `RETENTION_DAYS_SESSIONS` | **30 days** (after revoke/expiry) | Hard-deleted 30 days after `revoked_at IS NOT NULL OR expires_at < NOW()`; all user sessions deleted immediately on `DELETE /v1/account` |
| **Verification Tokens** (`cactusclaw.verification_tokens`) | Fixed policy | **7 days** post-expiry | Hard-deleted when `expires_at < NOW() - 7 days` |
| **PKCE Codes & Usage Reservations** (`cactusclaw.pkce_codes`, `cactusclaw.usage_reservations`) | Fixed policy | **1 day** post-expiry | Hard-deleted when `expires_at < NOW() - 1 day` |
| **Account PII (`users`, `oauth_accounts`, `organizations`, `organization_members`, `devices.user_id`)** | User lifecycle | **Until account deletion** | `DELETE /v1/account` immediately deletes account, OAuth links, sessions, solo orgs, sign-in events, usage events/reservations, and unlinks `devices.user_id` |
| **Billing / Statutory Ledger (`billing_invoices`, `billing_customers`, `subscriptions`, `credit_ledger`)** | Tax / Accounting | **7 years (statutory)** or immediate unlink | Financial/invoice records retained only as required by tax/accounting law (anonymized/unlinked on deletion per [`docs/legal/PRIVACY_POLICY.md`](./legal/PRIVACY_POLICY.md)); `credit_ledger` & reservations purged/anonymized per deletion handler |
| **Admin Audit Logs** (`cactusclaw.admin_audit_logs`) | Security / Compliance | **1–3 years** (security audit) | On `DELETE /v1/account`, `target_user_id` is anonymized to `'[deleted]'` and any user email/PII in `metadata_json` is scrubbed immediately |
