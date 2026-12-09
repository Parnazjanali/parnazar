#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/home/pjanali/backups/parnazar"
PB_DATA_DIR="/home/pjanali/site/backend/pb_data"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M-%S)"
ARCHIVE_PATH="${BACKUP_DIR}/pb_data_${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

tar -czf "${ARCHIVE_PATH}" -C "/home/pjanali/site/backend" "pb_data"
chmod 600 "${ARCHIVE_PATH}"

# Keep only the last 14 days of backups
find "${BACKUP_DIR}" -name "pb_data_*.tar.gz" -type f -mtime +14 -delete

echo "Backup created: ${ARCHIVE_PATH}"
