DROP INDEX IF EXISTS cactusclaw.idx_admin_2fa_recovery_target_status;
DROP INDEX IF EXISTS cactusclaw.idx_admin_backup_codes_user_id;
DROP INDEX IF EXISTS cactusclaw.idx_invite_redemptions_invite_code_id;

DROP TABLE IF EXISTS cactusclaw.admin_2fa_recovery_requests;
DROP TABLE IF EXISTS cactusclaw.admin_backup_codes;
DROP TABLE IF EXISTS cactusclaw.invite_redemptions;
DROP TABLE IF EXISTS cactusclaw.invite_codes;
