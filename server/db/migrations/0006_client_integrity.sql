-- Step H: Published client release hashes and tamper abuse audit log

CREATE TABLE IF NOT EXISTS client_releases (
  id UUID PRIMARY KEY,
  version TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'all',
  build_hash TEXT NOT NULL,
  asar_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deprecated', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (version, platform, build_hash, asar_hash)
);

CREATE INDEX IF NOT EXISTS idx_client_releases_lookup
  ON client_releases(version, build_hash, asar_hash);

CREATE TABLE IF NOT EXISTS tamper_audit_logs (
  id UUID PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  device_id TEXT NOT NULL DEFAULT '',
  client_version TEXT NOT NULL DEFAULT '',
  build_hash TEXT NOT NULL DEFAULT '',
  asar_hash TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tamper_audit_logs_created_at
  ON tamper_audit_logs(created_at DESC);
