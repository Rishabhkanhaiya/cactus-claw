#!/usr/bin/env bash
set -euo pipefail

# Verified backup & restore smoke test for CactusClaw Postgres database.
# Usage:
#   DATABASE_URL="postgres://..." ./infra/scripts/test-backup-restore.sh

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL must be set." >&2
  exit 1
fi

BACKUP_FILE="$(mktemp /tmp/cactusclaw-backup-XXXXXX.dump)"
TEST_DB="cactusclaw_restore_verify_$$"

cleanup() {
  rm -f "$BACKUP_FILE"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$TEST_DB\";" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[1/4] Creating custom-format backup: $BACKUP_FILE"
pg_dump --format=custom --no-owner --no-privileges --file="$BACKUP_FILE" "$DATABASE_URL"

echo "[2/4] Creating temporary verification database: $TEST_DB"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$TEST_DB\";"

RESTORE_URL="$(node -e "const u = new URL(process.env.DATABASE_URL); u.pathname = '/' + process.argv[1]; console.log(u.toString());" "$TEST_DB")"

echo "[3/4] Restoring backup into $TEST_DB"
pg_restore --no-owner --no-privileges --dbname="$RESTORE_URL" "$BACKUP_FILE"

echo "[4/4] Verifying core tables in restored database (cactusclaw schema)"
PGOPTIONS="-c search_path=cactusclaw" psql "$RESTORE_URL" -v ON_ERROR_STOP=1 -c "
  SELECT
    (SELECT COUNT(*) FROM cactusclaw.users) AS users_count,
    (SELECT COUNT(*) FROM cactusclaw.credit_ledger) AS ledger_count,
    (SELECT COUNT(*) FROM cactusclaw.usage_events) AS usage_count,
    (SELECT COUNT(*) FROM cactusclaw.admin_audit_logs) AS audit_count,
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public') AS public_tables_count;
"

echo "SUCCESS: Backup and restore verification passed."
