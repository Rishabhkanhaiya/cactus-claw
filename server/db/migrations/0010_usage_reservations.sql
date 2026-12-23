CREATE TABLE cactusclaw.usage_reservations (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  estimated_micros BIGINT NOT NULL CHECK (estimated_micros > 0),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '10 minutes'
);

CREATE INDEX idx_usage_reservations_user ON cactusclaw.usage_reservations(user_id);
