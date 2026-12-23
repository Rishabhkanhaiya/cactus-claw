-- Ensure CactusClaw user profile/plan/role columns exist inside cactusclaw.users

ALTER TABLE cactusclaw.users ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '';
ALTER TABLE cactusclaw.users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE cactusclaw.users ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free';
