DROP INDEX IF EXISTS cactusclaw.idx_error_reports_created_at;
DROP INDEX IF EXISTS cactusclaw.idx_sessions_active;
DROP INDEX IF EXISTS cactusclaw.idx_usage_events_created_at;
DROP INDEX IF EXISTS cactusclaw.idx_install_events_download_event_id;
DROP INDEX IF EXISTS cactusclaw.idx_install_events_user_id;
DROP INDEX IF EXISTS cactusclaw.idx_install_events_device_id;
DROP INDEX IF EXISTS cactusclaw.idx_install_events_created_at;
DROP INDEX IF EXISTS cactusclaw.idx_download_events_linked_user;
DROP INDEX IF EXISTS cactusclaw.idx_download_events_platform_created;
DROP INDEX IF EXISTS cactusclaw.idx_download_events_token;
DROP INDEX IF EXISTS cactusclaw.idx_download_events_created_at;
DROP INDEX IF EXISTS cactusclaw.idx_sign_in_events_success_created;
DROP INDEX IF EXISTS cactusclaw.idx_sign_in_events_user_id;
DROP INDEX IF EXISTS cactusclaw.idx_sign_in_events_created_at;
DROP INDEX IF EXISTS cactusclaw.idx_devices_last_seen_at;
DROP INDEX IF EXISTS cactusclaw.idx_devices_os_version;
DROP INDEX IF EXISTS cactusclaw.idx_devices_user_id;
DROP INDEX IF EXISTS cactusclaw.idx_org_members_user_id;
DROP INDEX IF EXISTS cactusclaw.idx_users_status;
DROP INDEX IF EXISTS cactusclaw.idx_users_created_at;

DROP TABLE IF EXISTS cactusclaw.install_events;
DROP TABLE IF EXISTS cactusclaw.download_events;
DROP TABLE IF EXISTS cactusclaw.sign_in_events;
DROP TABLE IF EXISTS cactusclaw.devices;
DROP TABLE IF EXISTS cactusclaw.organization_members;
DROP TABLE IF EXISTS cactusclaw.organizations;

ALTER TABLE cactusclaw.admin_audit_logs
  DROP COLUMN IF EXISTS admin_role;

ALTER TABLE cactusclaw.sessions
  DROP COLUMN IF EXISTS device_id;

ALTER TABLE cactusclaw.users
  DROP COLUMN IF EXISTS admin_role,
  DROP COLUMN IF EXISTS suspended_reason,
  DROP COLUMN IF EXISTS suspended_at,
  DROP COLUMN IF EXISTS status;
