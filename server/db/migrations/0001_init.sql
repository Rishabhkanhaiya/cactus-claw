-- Phase 5 baseline migration: migration tracking table only.
-- Business tables (users, credits, ledger, jobs) are added in later phases.

CREATE TABLE IF NOT EXISTS schema_migrations (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
