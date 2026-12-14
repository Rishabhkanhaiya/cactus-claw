#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${1:-infra/docker-compose.staging.yml}"
BACKUP_DIR="${2:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/postgres-${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-cactus}" "${POSTGRES_DB:-cactus_staging}" | gzip > "${OUT_FILE}"

echo "Backup written to ${OUT_FILE}"
