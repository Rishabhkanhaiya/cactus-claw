-- Phase 2 hardening: system settings (starter credits policy), admin TOTP 2FA, and server-side admin sessions

CREATE TABLE cactusclaw.system_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.admin_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  admin_email TEXT NOT NULL,
  admin_role TEXT NOT NULL,
  ip_truncated TEXT NOT NULL DEFAULT '',
  totp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  idle_expires_at TIMESTAMPTZ NOT NULL,
  absolute_expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_sessions_user_idle ON cactusclaw.admin_sessions(user_id, idle_expires_at);

ALTER TABLE cactusclaw.users
  ADD COLUMN totp_secret_encrypted TEXT,
  ADD COLUMN totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN totp_verified_at TIMESTAMPTZ;
