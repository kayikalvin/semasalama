#!/bin/bash
# Sema-Salama PostgreSQL backup script
# Usage: ./backup.sh [output_dir]
set -euo pipefail

OUTPUT_DIR="${1:-./backups}"
mkdir -p "$OUTPUT_DIR"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
FILENAME="semasalama_db_${TIMESTAMP}.sql.gz"

echo "Backing up database to ${OUTPUT_DIR}/${FILENAME}..."

docker compose exec -T datastore pg_dump -U "${DB_USER:-semasalama}" "${DB_NAME:-semasalama_db}" | gzip > "${OUTPUT_DIR}/${FILENAME}"

echo "Done. Backup saved: ${OUTPUT_DIR}/${FILENAME}"
echo "Size: $(du -h "${OUTPUT_DIR}/${FILENAME}" | cut -f1)"

# Keep only last 7 daily backups
find "$OUTPUT_DIR" -name 'semasalama_db_*.sql.gz' -mtime +7 -delete
echo "Cleaned up backups older than 7 days."
