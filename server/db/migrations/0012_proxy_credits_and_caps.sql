-- Per-request spend caps and estimated/aborted metering flags for proxy usage

ALTER TABLE cactusclaw.user_plans
  ADD COLUMN max_request_cost_micros BIGINT;

ALTER TABLE cactusclaw.usage_events
  ADD COLUMN estimated BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN aborted BOOLEAN NOT NULL DEFAULT FALSE;
