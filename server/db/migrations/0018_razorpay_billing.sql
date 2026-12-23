-- Razorpay orders and idempotent webhook event tracking (strictly in cactusclaw schema)

CREATE TABLE cactusclaw.razorpay_orders (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES cactusclaw.users(id) ON DELETE CASCADE,
  razorpay_order_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  plan_id TEXT NOT NULL DEFAULT 'free',
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  credits_micros BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'created',
  razorpay_payment_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX idx_razorpay_orders_user_id ON cactusclaw.razorpay_orders(user_id, created_at DESC);

CREATE TABLE cactusclaw.razorpay_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE cactusclaw.razorpay_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE cactusclaw.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;
