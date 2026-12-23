# Admin Console Access, TOTP 2FA & Break-Glass Operations Guide

> **Purpose**: Operator and security runbook for accessing the private `/admin` console, managing TOTP authenticator encryption keys, issuing single-use backup codes, and executing dual-control break-glass 2FA recovery.
> **Code References**: [`server/admin/index.ts`](../server/admin/index.ts) · [`server/admin/routes.ts`](../server/admin/routes.ts) · [`server/shared/totp.ts`](../server/shared/totp.ts) · [`server/shared/env.ts`](../server/shared/env.ts)

---

## 1. TOTP Secret Encryption Key & Zero-Downtime Rotation

### Where the Encryption Key Lives
- Each admin's TOTP shared secret is encrypted at rest in `cactusclaw.users.totp_secret_encrypted` using **AES-256-GCM** (`v1:<iv>:<authTag>:<ciphertext>`).
- The 256-bit AES key is derived via **HKDF-SHA256** (`buildTotpKeyRing()` in `server/shared/totp.ts`) from:
  1. **`ADMIN_TOTP_ENCRYPTION_KEY`** *(≥ 32 characters; **strictly required** in `production` and `staging`)* — dedicated TOTP encryption key. Both `server/shared/env.ts` (`superRefine`) and `buildTotpKeyRing({ requireDedicatedKey: true })` (wired in `server/admin/routes.ts` when `isProduction` is true) **refuse to start** if `ADMIN_TOTP_ENCRYPTION_KEY` is missing or empty, and never fall back to `SESSION_SECRET` in `production` or `staging`.
  2. **`SESSION_SECRET`** *(dev/test-only fallback when `requireDedicatedKey` is `false`)* — allows minimal local development/test runs without configuring a separate key, while keeping production and staging strictly isolated so session signing and 2FA secret encryption always remain separate.
- **Why it stays strictly in server env / secret manager**: It is never stored in PostgreSQL, Redis, client bundles (`admin-web`), or git. Anyone holding the database backup without `ADMIN_TOTP_ENCRYPTION_KEY` cannot decrypt stored admin TOTP seeds.

### Zero-Downtime Key Rotation Procedure (`ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS`)
`decryptTotpSecretWithRotation()` and `rotateTotpSecretEncryption()` (`server/shared/totp.ts`) support seamless online rotation using `ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS`:

1. **Generate a new key** (≥ 32 random bytes / 64 hex chars) in your secret manager without printing it to logs or chat.
2. **Shift the current key to `_PREVIOUS`**:
   - Set `ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS` to the **currently active** `ADMIN_TOTP_ENCRYPTION_KEY`.
   - Set `ADMIN_TOTP_ENCRYPTION_KEY` to the **new** key.
3. **Restart / rolling-deploy** the `admin` service (`server/admin/index.ts`).
   - In `production`/`staging` (`requireDedicatedKey: true`), `buildTotpKeyRing()` tries `ADMIN_TOTP_ENCRYPTION_KEY` first, then `ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS` (and **never** falls back to `SESSION_SECRET`).
   - Whenever an admin signs in (`POST /admin/auth/login`) and decrypts via `ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS`, the server **automatically re-encrypts** `totp_secret_encrypted` under the new `ADMIN_TOTP_ENCRYPTION_KEY` and writes an `admin.auth.totp_key_rotated` audit entry.
4. **Retire the old key**: Once every active admin has logged in at least once (or remaining dormant admins are verified/re-enrolled), remove `ADMIN_TOTP_ENCRYPTION_KEY_PREVIOUS` from the secret manager and restart the `admin` service.

---

## 2. Admin 2FA Enrollment & Single-Use Backup Codes

### Initial 2FA Enrollment
- In `production` and `staging`, `ADMIN_TOTP_REQUIRED` defaults to `'true'` (`server/shared/env.ts` rejects `ADMIN_TOTP_REQUIRED=false` in prod/staging), and `super_admin` accounts always require 2FA.
- Flow:
  1. Admin signs in with email + password at `POST /admin/auth/login`. If 2FA is required and not yet enabled, the session is marked `requires2faSetup: true` and cannot access operational endpoints until enrollment completes.
  2. Call `POST /admin/auth/2fa/setup` to generate a 20-byte Base32 TOTP secret (`otpauth://totp/CactusClaw%20Ops:...`), encrypted with `ADMIN_TOTP_ENCRYPTION_KEY`.
  3. Scan the QR code / URI in an authenticator app and submit the 6-digit code to `POST /admin/auth/2fa/enable`.
  4. On success, the server enables TOTP, promotes the session (`totpVerified: true`), and generates **8 single-use backup codes** (`XXXX-XXXX`).

### Single-Use Backup Codes
- **Storage**: 8 random `XXXX-XXXX` codes (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789` alphabet) are returned in plaintext **once** and stored exclusively as SHA-256 hashes in `cactusclaw.admin_backup_codes` (`used_at` initially `NULL`).
- **Using a backup code**: On `POST /admin/auth/login`, submit `backupCode` instead of `totpCode`. The server atomically consumes one unused row (`FOR UPDATE SKIP LOCKED`), sets `used_at = NOW()`, and logs `admin.auth.backup_code_used`. Reusing a consumed code fails with `401 invalid_backup_code`.
- **Regenerating codes**: An authenticated, TOTP-enabled admin can call `POST /admin/auth/2fa/backup-codes/regenerate` (or click **Regenerate Backup Codes** in `admin-web`). This invalidates all prior backup codes for that admin, issues 8 fresh codes (shown once), and records `admin.auth.backup_codes.regenerated`.
- **Remaining count**: `GET /admin/auth/me` returns `remainingBackupCodes` so the UI warns when backup codes are running low.

---

## 3. Dual-Control Break-Glass 2FA Recovery & Quorum Rules

### Production Super-Admin Quorum (`>= 2` Active `super_admin`s)
- On startup in `NODE_ENV=production`, `server/admin/index.ts` runs `assertProductionSuperAdminQuorum()` (`server/admin/routes.ts`), querying `cactusclaw.users` for accounts with `role = 'admin'`, `COALESCE(admin_role, 'super_admin') = 'super_admin'`, and `COALESCE(status, 'active') <> 'suspended'`.
- If fewer than **2** active non-suspended `super_admin` accounts exist, the admin server **refuses to start** so dual-control break-glass recovery can never be deadlocked in production.
- Provision at least two active `super_admin` accounts before launching production (`node dist/scripts/create-admin.js <email> <password> "<name>" --role super_admin`).

### Standard Dual-Control Break-Glass 2FA Recovery SOP

If an admin loses **both** their authenticator device **and** all single-use backup codes, **no single admin can bypass 2FA alone**. Recovery requires **two distinct `super_admin` operators**:

1. **Request (`super_admin` A)**:
   - List/check pending requests: `GET /admin/users/2fa/recovery-requests`.
   - Submit a recovery request for the locked-out admin (`targetUserId`):
     ```text
     POST /admin/users/:id/2fa/recovery/request
     Body: { "reason": "Verified out-of-band identity; lost phone and exhausted backup codes" }
     ```
   - Creates a row in `cactusclaw.admin_2fa_recovery_requests` with `status = 'pending'`, `expires_at = NOW() + 1 hour`, and audits `admin.auth.break_glass_requested`.
2. **Out-of-band identity check (`super_admin` B)**:
   - A **different** `super_admin` (not the requester and not the target admin) independently verifies the locked-out admin's identity over a trusted internal channel (e.g., video/voice + company SSO).
3. **Approve (`super_admin` B)**:
   - Approve the pending request within 1 hour:
     ```text
     POST /admin/users/:id/2fa/recovery/:requestId/approve
     ```
   - Server enforces **`approver.id !== requestedById && approver.id !== targetUserId`**; any self-approval or single-admin approval is rejected with `403 dual_control_violation` and audited as `admin.rbac.denied`. Non-`super_admin` roles (`support`, `analyst`) are also rejected with `403`.
4. **Effect & Mandatory Re-Enrollment**:
   - Marks the request `approved`, revokes all active `admin_sessions` for the target admin, sets `totp_enabled = FALSE`, clears `totp_secret_encrypted`, deletes all remaining `admin_backup_codes`, and audits `admin.auth.break_glass_approved`.
   - On next login, the target admin is placed in `requires2faSetup: true` and must enroll a new TOTP device before accessing the console.

### Last-Resort Emergency Recovery SOP (`< 2` Active `super_admin`s or Total Lockout)
If `< 2` active `super_admin` accounts remain (blocking production startup via `assertProductionSuperAdminQuorum`) or **all** `super_admin` operators are simultaneously locked out of 2FA:

1. **Declare a scheduled DB maintenance window** with two infrastructure/security approvers verifying the incident out-of-band. Never bypass `ADMIN_ALLOWED_IPS` or `ADMIN_TOTP_REQUIRED`.
2. **If `< 2` active `super_admin`s exist**: Run `node dist/scripts/create-admin.js <second-super-admin-email> <strong-password> "<Name>" --role super_admin` from an authorized host inside the VPC/bastion so at least 2 active non-suspended `super_admin` accounts exist in `cactusclaw.users`, then restart `admin` so `assertProductionSuperAdminQuorum` passes and enroll the new `super_admin`'s TOTP 2FA immediately.
3. **If all `super_admin`s are locked out of 2FA**: Connect via the private DB maintenance role (`PGOPTIONS="-c search_path=cactusclaw"`) and execute a single transaction that:
   - Clears `totp_enabled = FALSE`, `totp_secret_encrypted = NULL`, `totp_verified_at = NULL` for the verified `super_admin` row in `cactusclaw.users`;
   - Deletes their `cactusclaw.admin_backup_codes` and sets `revoked_at = NOW()` on their active `cactusclaw.admin_sessions`;
   - Inserts an immutable `cactusclaw.admin_audit_logs` entry (`action = 'admin.auth.emergency_db_recovery'`, `admin_role = 'super_admin'`, `target_user_id = <uuid>`, `metadata_json` citing the incident ticket and infrastructure operators).
4. **Mandatory re-enrollment**: The recovered `super_admin` logs in over the VPN/SSH tunnel, is forced into `requires2faSetup: true`, enrolls a fresh TOTP authenticator + saves new backup codes, and restores the `>= 2` quorum before closing the incident.

---

## 4. Private Network Access, CIDR Allowlist & Dynamic IP Runbook

### Binding & Network Isolation (`ADMIN_HOST` + `ADMIN_ALLOWED_IPS`)
- **`ADMIN_HOST`**: Defaults to `127.0.0.1` (`server/shared/env.ts`). Both `env.ts` and `server/admin/index.ts` **refuse to start** if `ADMIN_HOST` is `0.0.0.0` or `::` in `production` or `staging`. Keep the admin server off public interfaces.
- **`ADMIN_ALLOWED_IPS`**: Comma-separated exact IPs or IPv4 CIDR ranges (e.g., `127.0.0.1,::1,10.8.0.0/24,100.64.0.0/10`). In `production` and `staging`, `server/shared/env.ts` forbids empty values, `*`, `0.0.0.0/0`, or `::/0`. Malformed CIDR prefixes are safely ignored by `parseAllowedIps()`.

### Recommended Operator Access Paths
1. **Dedicated Vercel Admin Project (`https://cactus-claw-admin.vercel.app/admin`, Any-Laptop Access)**:
   - Deploy `server/admin` + `admin-web` to a separate Vercel project with **no custom domain** (`https://cactus-claw-admin.vercel.app/admin`), while keeping `/admin` absent (`404`) on the public domain.
   - `ssoProtection` can be set to `null` when operators should sign in **directly with CactusClaw's own email + `argon2id` password + mandatory TOTP 2FA** (no shared Vercel account required), or set to `{ "deploymentType": "all" }` if every operator has their own Vercel team seat.
   - `env.ts` permits `ADMIN_ACCESS_MODE=vercel_sso` **only** when `VERCEL=1`, `ADMIN_TOTP_REQUIRED=true`, `ADMIN_TOTP_ENCRYPTION_KEY` is configured, and `ADMIN_SSO_ALLOWED_HOSTS` pins the exact `.vercel.app` host(s). Requests from any custom domain or outside Vercel are rejected with `403`.
2. **Mesh / Private VPN (WireGuard / Tailscale / Corporate VPN)**:
   - Route `/admin` behind an internal reverse proxy (Caddy/Nginx inside the private VPC) reachable only from the VPN subnet (e.g., `10.8.0.0/24` or Tailscale CGNAT `100.64.0.0/10`) and include that static VPN CIDR in `ADMIN_ALLOWED_IPS`.
3. **SSH Port-Forward Tunnel via Bastion**:
   - Keep `ADMIN_HOST=127.0.0.1` and `ADMIN_ALLOWED_IPS=127.0.0.1,::1,::ffff:127.0.0.1`.
   - Operator connects over SSH with key auth / hardware token:
     ```bash
     ssh -N -L 3001:127.0.0.1:3001 ops-bastion@<private-host>
     ```
   - Open `http://127.0.0.1:3001/admin` locally (traffic stays inside the encrypted SSH tunnel and arrives at the admin service from `127.0.0.1`).

### Exact Steps When an Admin's Dynamic IP Changes (Blocked with `403`)
Home/travel ISPs rotate residential IPs frequently, causing `isIpAllowed()` to return `403 Forbidden: IP address not allow-listed`:

1. **Preferred — Connect via Static VPN / Bastion**:
   - Turn on the team VPN (WireGuard / Tailscale) or open an SSH tunnel (`ssh -N -L 3001:127.0.0.1:3001 ...`) so your traffic exits from the already-allowlisted VPN CIDR or `127.0.0.1` without editing server config.
2. **Fallback — Temporary CIDR / IP Update by a Second Operator**:
   - Do **not** open `0.0.0.0/0` or disable `ADMIN_ALLOWED_IPS`.
   - Have a second allowlisted operator (or SSH host operator) confirm the admin's new public IP/32 (or small ISP `/24` only if necessary), update `ADMIN_ALLOWED_IPS` in the server's secret manager / service env file, and reload/restart the `admin` service.
   - Once the session or travel window ends (or after onboarding the admin onto the VPN CIDR), remove the temporary residential IP from `ADMIN_ALLOWED_IPS` and restart the `admin` service.
