#!/bin/sh
# Use when no other AI jobs are running. No package or model downloads.
set -eu
cd "$(dirname "$0")/.."
LC_ALL=C lscpu | grep 'Model name' || true
grep -m1 '^flags' /proc/cpuinfo | grep -owE 'avx|avx2|fma|avx512f' || true
free -h
docker compose -p ration2 exec -T api python - <<'PY'
import os,json,time,urllib.request
from src.studio import model
from storage import tx
base=os.environ['OLLAMA_URL'].rstrip('/')
def test(label, prompt, limit):
    with tx() as q:
        if q("SELECT 1 FROM ai_queue WHERE status IN ('waiting','running')").fetchone():
            raise SystemExit('Дождитесь освобождения очереди ИИ')
    body=dict(model=model(),prompt=prompt,stream=True,keep_alive='30m',
              options=dict(num_ctx=4096,num_predict=limit,temperature=0,seed=12))
    req=urllib.request.Request(base+'/api/generate',json.dumps(body).encode(),{'Content-Type':'application/json'})
    started=time.monotonic()
    first=None
    with urllib.request.urlopen(req,timeout=360) as r:
        for line in r:
            x=json.loads(line)
            if x.get('error'):
                raise SystemExit(x['error'])
            if first is None and x.get('response','').strip():
                first=time.monotonic()-started
            if x.get('done'):
                break
        else:
            raise SystemExit('Ответ оборвался')
    if first is None:
        raise SystemExit('Пустой ответ')
    print(label,body['model'],'| первый текст %.2f с | загрузка %.2f с | вход %d ток. за %.2f с | выход %d ток. · %.2f ток/с' %
        (first,x.get('load_duration',0)/1e9,x['prompt_eval_count'],x['prompt_eval_duration']/1e9,
         x['eval_count'],x['eval_count']*1e9/max(1,x['eval_duration'])),flush=True)
test('Прогрев','Скажи привет.',4)
test('Замер','Перечисли десять блюд из риса. Укажи название и основные ингредиенты каждого блюда.',64)
PY
