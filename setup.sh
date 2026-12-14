#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
if [ ! -f .env ]; then
  key(){ od -An -N24 -tx1 /dev/urandom | tr -d ' \n'; }
  sed -e "s/^RATION_PASSWORD=$/RATION_PASSWORD=$(key)/" -e "s/^PG_PASSWORD=$/PG_PASSWORD=$(key)/" -e "s/^GRAFANA_PASSWORD=$/GRAFANA_PASSWORD=$(key)/" .env.example > .env
fi
docker compose config -q
docker compose build api
docker compose up -d --no-build --wait --wait-timeout 180
echo 'Рацион запущен. Пользователь family. Начальный пароль в .env (RATION_PASSWORD).'
grep -E '^(BIND_IP|PORT)=' .env
