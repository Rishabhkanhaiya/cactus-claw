-- Step G: Admin audit logs and opt-in sanitized error telemetry

CREATE TABLE cactusclaw.admin_audit_logs (
  id UUID PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_user_id TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_logs_created_at ON cactusclaw.admin_audit_logs(created_at DESC);

CREATE TABLE cactusclaw.error_reports (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES cactusclaw.users(id) ON DELETE SET NULL,
  app_version TEXT NOT NULL,
  platform TEXT NOT NULL,
  error_name TEXT NOT NULL,
  error_message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
