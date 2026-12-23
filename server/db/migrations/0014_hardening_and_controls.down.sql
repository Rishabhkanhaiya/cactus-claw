ALTER TABLE cactusclaw.users
  DROP COLUMN IF EXISTS totp_verified_at,
  DROP COLUMN IF EXISTS totp_enabled,
  DROP COLUMN IF EXISTS totp_secret_encrypted;

DROP INDEX IF EXISTS cactusclaw.idx_admin_sessions_user_idle;
DROP TABLE IF EXISTS cactusclaw.admin_sessions;
DROP TABLE IF EXISTS cactusclaw.system_settings;
