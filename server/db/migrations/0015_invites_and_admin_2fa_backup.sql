-- Invite-only beta / access codes, admin TOTP backup codes, and dual-control break-glass 2FA recovery

CREATE TABLE cactusclaw.invite_codes (
  id UUID PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  code_prefix TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses >= 1),
  uses_count INTEGER NOT NULL DEFAULT 0,
  starter_credits_micros BIGINT,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.invite_redemptions (
  id UUID PRIMARY KEY,
  invite_code_id UUID NOT NULL REFERENCES cactusclaw.invite_codes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE UNIQUE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.admin_backup_codes (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.admin_2fa_recovery_requests (
  id UUID PRIMARY KEY,
  target_user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  requested_by_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  requested_by_email TEXT NOT NULL,
  approved_by_id UUID REFERENCES cactusclaw.users(id) ON DELETE SET NULL,
  approved_by_email TEXT,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE INDEX idx_invite_redemptions_invite_code_id ON cactusclaw.invite_redemptions(invite_code_id);
CREATE INDEX idx_admin_backup_codes_user_id ON cactusclaw.admin_backup_codes(user_id);
CREATE INDEX idx_admin_2fa_recovery_target_status ON cactusclaw.admin_2fa_recovery_requests(target_user_id, status);
