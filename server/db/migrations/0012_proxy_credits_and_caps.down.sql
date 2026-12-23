ALTER TABLE cactusclaw.usage_events
  DROP COLUMN IF EXISTS aborted,
  DROP COLUMN IF EXISTS estimated;

ALTER TABLE cactusclaw.user_plans
  DROP COLUMN IF EXISTS max_request_cost_micros;
