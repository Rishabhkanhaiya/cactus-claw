-- Step I: Release download metadata and admin operations support

ALTER TABLE client_releases ADD COLUMN IF NOT EXISTS download_url TEXT NOT NULL DEFAULT '';
ALTER TABLE client_releases ADD COLUMN IF NOT EXISTS sha256 TEXT NOT NULL DEFAULT '';
ALTER TABLE client_releases ADD COLUMN IF NOT EXISTS release_notes TEXT NOT NULL DEFAULT '';
