-- Dedicated schema tracking, account suspension, admin RBAC, organizations, devices, sign-in/download/install events

ALTER TABLE cactusclaw.users
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  ADD COLUMN suspended_at TIMESTAMPTZ,
  ADD COLUMN suspended_reason TEXT,
  ADD COLUMN admin_role TEXT CHECK (admin_role IS NULL OR admin_role IN ('super_admin', 'support', 'analyst'));

ALTER TABLE cactusclaw.sessions
  ADD COLUMN device_id TEXT NOT NULL DEFAULT '';

ALTER TABLE cactusclaw.admin_audit_logs
  ADD COLUMN admin_role TEXT NOT NULL DEFAULT 'super_admin';

CREATE TABLE cactusclaw.organizations (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan_id TEXT NOT NULL DEFAULT 'free',
  seat_limit INTEGER NOT NULL DEFAULT 1 CHECK (seat_limit >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.organization_members (
  org_id UUID NOT NULL REFERENCES cactusclaw.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  seat_role TEXT NOT NULL DEFAULT 'owner' CHECK (seat_role IN ('owner', 'admin', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE cactusclaw.devices (
  id UUID PRIMARY KEY,
  device_id TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES cactusclaw.users(id) ON DELETE SET NULL,
  os TEXT NOT NULL DEFAULT '',
  os_version TEXT NOT NULL DEFAULT '',
  arch TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '',
  build_hash TEXT NOT NULL DEFAULT '',
  asar_hash TEXT NOT NULL DEFAULT '',
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.sign_in_events (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  email_attempted TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  failure_reason TEXT,
  device_id TEXT NOT NULL DEFAULT '',
  ip_truncated TEXT NOT NULL DEFAULT '',
  user_agent_coarse TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.download_events (
  id UUID PRIMARY KEY,
  release_id UUID REFERENCES cactusclaw.client_releases(id) ON DELETE SET NULL,
  download_token TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL,
  referrer TEXT NOT NULL DEFAULT '',
  campaign TEXT NOT NULL DEFAULT '',
  ip_truncated TEXT NOT NULL DEFAULT '',
  user_agent_coarse TEXT NOT NULL DEFAULT '',
  linked_user_id UUID REFERENCES cactusclaw.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE cactusclaw.install_events (
  id UUID PRIMARY KEY,
  device_id TEXT NOT NULL,
  user_id UUID REFERENCES cactusclaw.users(id) ON DELETE SET NULL,
  download_event_id UUID REFERENCES cactusclaw.download_events(id) ON DELETE SET NULL,
  download_token TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '',
  campaign TEXT NOT NULL DEFAULT '',
  ip_truncated TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_created_at ON cactusclaw.users(created_at DESC);
CREATE INDEX idx_users_status ON cactusclaw.users(status);
CREATE INDEX idx_org_members_user_id ON cactusclaw.organization_members(user_id);
CREATE INDEX idx_devices_user_id ON cactusclaw.devices(user_id);
CREATE INDEX idx_devices_os_version ON cactusclaw.devices(os, app_version);
CREATE INDEX idx_devices_last_seen_at ON cactusclaw.devices(last_seen_at DESC);
CREATE INDEX idx_sign_in_events_created_at ON cactusclaw.sign_in_events(created_at DESC);
CREATE INDEX idx_sign_in_events_user_id ON cactusclaw.sign_in_events(user_id, created_at DESC);
CREATE INDEX idx_sign_in_events_success_created ON cactusclaw.sign_in_events(success, created_at DESC);
CREATE INDEX idx_download_events_created_at ON cactusclaw.download_events(created_at DESC);
CREATE INDEX idx_download_events_token ON cactusclaw.download_events(download_token) WHERE download_token <> '';
CREATE INDEX idx_download_events_platform_created ON cactusclaw.download_events(platform, created_at DESC);
CREATE INDEX idx_download_events_linked_user ON cactusclaw.download_events(linked_user_id);
CREATE INDEX idx_install_events_created_at ON cactusclaw.install_events(created_at DESC);
CREATE INDEX idx_install_events_device_id ON cactusclaw.install_events(device_id);
CREATE INDEX idx_install_events_user_id ON cactusclaw.install_events(user_id);
CREATE INDEX idx_install_events_download_event_id ON cactusclaw.install_events(download_event_id);
CREATE INDEX idx_usage_events_created_at ON cactusclaw.usage_events(created_at DESC);
CREATE INDEX idx_sessions_active ON cactusclaw.sessions(user_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX idx_error_reports_created_at ON cactusclaw.error_reports(created_at DESC);
