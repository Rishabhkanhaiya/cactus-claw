#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <backup.sql.gz> [compose-file]" >&2
  exit 1
fi

BACKUP_FILE="$1"
COMPOSE_FILE="${2:-infra/docker-compose.staging.yml}"

if [[ ! -f "${BACKUP_FILE}" ]]; then
  echo "Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

gunzip -c "${BACKUP_FILE}" | docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER:-cactus}" -d "${POSTGRES_DB:-cactus_staging}"

echo "Restore completed from ${BACKUP_FILE}"
