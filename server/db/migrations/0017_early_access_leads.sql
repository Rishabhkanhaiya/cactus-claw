CREATE TABLE cactusclaw.early_access_leads (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL DEFAULT 'early-access',
  name TEXT NOT NULL,
  work_email TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  use_case TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  notes TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_early_access_leads_status_created
  ON cactusclaw.early_access_leads (status, created_at DESC);
