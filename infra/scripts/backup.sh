#!/bin/bash
# Script de Backup Diário do PostgreSQL (Chumer Jukebox)
# Retenção de 7 dias

set -e

BACKUP_DIR="/var/lib/postgresql/backups"
DB_USER=${POSTGRES_USER:-musicbot}
DB_NAME=${POSTGRES_DB:-musicbot}
DATE=$(date +%Y-%m-%d_%H-%M-%S)
FILE_NAME="${DB_NAME}_backup_${DATE}.sql.gz"
RETENTION_DAYS=7

mkdir -p "$BACKUP_DIR"

echo "Iniciando backup do banco '${DB_NAME}'..."
pg_dump -U "$DB_USER" "$DB_NAME" | gzip > "$BACKUP_DIR/$FILE_NAME"
echo "Backup salvo em: $BACKUP_DIR/$FILE_NAME"

echo "Limpando backups mais antigos que $RETENTION_DAYS dias..."
find "$BACKUP_DIR" -type f -name "${DB_NAME}_backup_*.sql.gz" -mtime +$RETENTION_DAYS -exec rm {} \;

echo "Backup concluído com sucesso."
