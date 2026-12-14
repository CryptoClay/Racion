#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
file=backups/ration-$(date +%Y%m%d-%H%M%S).dump
docker compose exec -T db pg_dump -U ration -d ration -Fc > "$file.tmp"
docker compose exec -T db pg_restore -l < "$file.tmp" >/dev/null
mv "$file.tmp" "$file"
echo "$file"
