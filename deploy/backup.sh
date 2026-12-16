#!/usr/bin/env bash
# Cópia diária do banco do Pé de Mesa, na própria máquina (roda pelo pedemesa-backup.timer).
# Usa o backup do SQLite, que copia o banco certo mesmo com o servidor gravando.
# Guarda 14 dias. A cópia para fora da máquina é puxada por deploy/pull-backups.sh.
set -euo pipefail
umask 077
DB=/opt/pedemesa/data/pedemesa.db
DIR=/opt/pedemesa/backups
[ -f "$DB" ] || exit 0
mkdir -p "$DIR"
day=$(date -u +%F)
tmp="$DIR/.pedemesa-$day.db"
rm -f "$tmp" "$tmp.gz"
sqlite3 "$DB" ".backup '$tmp'"
sqlite3 "$tmp" 'PRAGMA integrity_check;' | grep -qx ok
gzip -f "$tmp"
mv "$tmp.gz" "$DIR/pedemesa-$day.db.gz"
find "$DIR" -name 'pedemesa-*.db.gz' -mtime +14 -delete
