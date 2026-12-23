CREATE TABLE cactusclaw.pilot_report_jobs (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  request_key UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'completed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  estimate_micros BIGINT NOT NULL CHECK (estimate_micros > 0),
  report_csv TEXT,
  report_hash CHAR(64),
  failure_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, request_key),
  CHECK ((status = 'completed') = (report_csv IS NOT NULL AND report_hash IS NOT NULL)),
  CHECK ((status = 'failed') = (failure_code IS NOT NULL))
);

CREATE INDEX pilot_report_jobs_queue ON cactusclaw.pilot_report_jobs (created_at, id) WHERE status = 'queued';
CREATE INDEX pilot_report_jobs_user ON cactusclaw.pilot_report_jobs (user_id, created_at DESC);

CREATE TABLE cactusclaw.pilot_report_attempts (
  job_id UUID NOT NULL REFERENCES cactusclaw.pilot_report_jobs(id) ON DELETE CASCADE,
  attempt INTEGER NOT NULL CHECK (attempt BETWEEN 1 AND 3),
  failure_code TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (job_id, attempt)
);

CREATE TABLE cactusclaw.pilot_report_worker_health (
  service TEXT PRIMARY KEY CHECK (service = 'pilot-reports'),
  heartbeat_at TIMESTAMPTZ NOT NULL
);
