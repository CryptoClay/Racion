#!/bin/sh
# Read-only host + Compose diagnostics. Don't print secrets from .env.
set -eu
cd "$(dirname "$0")/.."
compose_ration() { docker compose -p ration2 "$@"; }
df -h /
compose_ration ps
address=$(compose_ration port web 80 | head -n 1)
case "$address" in
  0.0.0.0:*) address="127.0.0.1:${address##*:}" ;;
  '[::]:'*) address="[::1]:${address##*:}" ;;
  '') echo "web не публикует порт 80"; exit 1 ;;
esac
echo "web $address"
if ! curl --retry 5 --retry-connrefused --connect-timeout 4 --max-time 10 -fsS "http://$address/health"; then
  compose_ration logs --tail=25 web
  exit 1
fi
echo
compose_ration exec -T api python - <<'PY'
import os, urllib.request, json
from src.studio import model
from src.assistant import vision_model
from storage import tx
base=os.environ.get('OLLAMA_URL','').rstrip('/')
if not base:
    raise SystemExit('OLLAMA_URL пуст')
with tx() as q:
    wanted={model(),vision_model(q)}
    boot=q("SELECT status,error FROM ai_queue WHERE owner='@boot' ORDER BY created DESC LIMIT 1").fetchone()
print('Прогрев',boot or 'ожидание')
with urllib.request.urlopen(base+'/api/tags',timeout=10) as r:
    names={m['name'] for m in json.load(r)['models']}
print('Модели',sorted(names))
if wanted-names:
    raise SystemExit('Не найдены '+str(wanted-names))
PY
