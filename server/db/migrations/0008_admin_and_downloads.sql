-- Step I: Release download metadata and admin operations support

ALTER TABLE cactusclaw.client_releases ADD COLUMN download_url TEXT NOT NULL DEFAULT '';
ALTER TABLE cactusclaw.client_releases ADD COLUMN sha256 TEXT NOT NULL DEFAULT '';
ALTER TABLE cactusclaw.client_releases ADD COLUMN release_notes TEXT NOT NULL DEFAULT '';
