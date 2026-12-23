-- Phase 5 baseline migration: isolated cactusclaw schema and migration tracking table.
-- Business tables are added in later migrations.

CREATE SCHEMA IF NOT EXISTS cactusclaw;

CREATE TABLE IF NOT EXISTS cactusclaw.schema_migrations (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
