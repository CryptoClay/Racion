"""Persistent per-account Ollama jobs. No open proxy or public model port."""
import asyncio
import time
import base64
import hashlib
import io
import json
import logging
import os
import re
import secrets
from contextlib import suppress
from typing import Literal

import httpx
from fastapi import Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, Field
from src import studio, chef
from src.accounts import auth
from storage import now, tx

log = logging.getLogger(__name__)
dump = lambda x: json.dumps(x, ensure_ascii=False, sort_keys=True, allow_nan=False)
base = lambda: os.getenv("OLLAMA_URL", "").rstrip("/")
LEASE = 90000
ACTIVE = "status IN ('waiting','running')"


class Task(BaseModel):
    kind: Literal['chat', 'week', 'recipe', 'describe', 'swap']
    title: str = Field(min_length=1, max_length=1200)
    context: str = Field(default='', max_length=3800)
    draft: studio.Draft | None = None
    options: list[str] = Field(default_factory=list, max_length=30)
    offers: dict[str, tuple[float, float]] = Field(default_factory=dict, max_length=1600)
    style: Literal['short','normal','long'] = 'normal'
    intent: Literal['','name','cook','recipe','question','replace','plan','help'] = ''
    regenerate: bool = False
    brief: chef.Brief | None = None
    parent: str = Field(default='', max_length=40)
    dish: int = Field(default=-1, ge=-1, le=100000)


class Control(BaseModel):
    mode: Literal['warm', 'unload', 'select', 'vision', 'tune', 'auto']
    model: str = Field(min_length=1, max_length=100)


class Invalid(Exception):
    pass


def setup():
    with tx(True) as q:
        q("""CREATE TABLE IF NOT EXISTS ai_queue(
        id TEXT PRIMARY KEY, owner TEXT, kind TEXT, title TEXT, model TEXT,
        body TEXT, cachekey TEXT, status TEXT, created BIGINT, pulse BIGINT,
        started BIGINT DEFAULT 0, answer TEXT DEFAULT '', result TEXT DEFAULT '{}',
        error TEXT DEFAULT '', speed REAL DEFAULT 0, hits INTEGER DEFAULT 0)""")
        chef.schema(q)
        q('CREATE INDEX IF NOT EXISTS ai_flow ON ai_queue(status,created)')
        q('CREATE INDEX IF NOT EXISTS ai_users ON ai_queue(owner,created)')


def vision_model(q):
    row = q("SELECT body FROM studio WHERE k='vision'").fetchone()
    return row[0] if row else os.getenv("VISION_MODEL") or studio.model()


def is_help(text):
    words = ' '.join(re.findall(r'[а-яёa-z0-9]+',text.casefold()))
    return bool(re.fullmatch(
        r'(?:(?:привет|здравствуй|здравствуйте|добрый день|добрый вечер|доброе утро) )?'
        r'(?:что (?:ты )?умеешь|чем (?:ты )?можешь помочь|как пользоваться помощником|помощь)'
        r'|привет|здравствуй|здравствуйте', words))


def enqueue(owner, kind, title, payload, model=None):
    help_only = kind=='chat' and 'previous' not in payload and is_help(title)
    if help_only:
        payload = {}
        model = 'Справка Рациона'

    if not help_only and not base():
        raise HTTPException(503, 'Включите OLLAMA_URL на сервере')
    model = model or (studio.model() if kind != 'photo' else None)
    stamp = now()
    with tx(True) as q:
        model = model or vision_model(q)
        if kind == 'week':
            payload['revision'] = q("SELECT revision FROM accounts WHERE name=?", owner).fetchone()[0]
            payload['shared'] = studio.catalog(q)['rev']
        key = hashlib.sha256(dump([kind, model, title, payload]).encode()).hexdigest()
        row = q("""SELECT id,status FROM ai_queue WHERE owner=? AND cachekey=?
                 AND (status IN ('waiting','running') OR
                 (status='done' AND pulse>? AND kind NOT IN ('warm','unload')))
                 ORDER BY created DESC LIMIT 1""", owner, key, stamp-86400000).fetchone()
        if row:
            q("UPDATE ai_queue SET hits=hits+1 WHERE id=?", row[0])
            return dict(id=row[0], cached=row[1]=='done')
        if q(f"SELECT count(*) FROM ai_queue WHERE {ACTIVE} AND owner=?", owner).fetchone()[0] >= 3 or \
           q(f"SELECT count(*) FROM ai_queue WHERE {ACTIVE}").fetchone()[0] >= 20:
            raise HTTPException(429, 'Очередь заполнена. Дождитесь ответа или отмените запрос.')
        uid = secrets.token_hex(12)
        q("""INSERT INTO ai_queue(id,owner,kind,title,model,body,cachekey,status,created,pulse)
          VALUES(?,?,?,?,?,?,?,'waiting',?,?)""", uid, owner, kind, title, model, dump(payload), key, stamp, stamp)
        chef.link(q,uid,owner,payload)
        if help_only:
            answer = ('Привет! Могу составить меню на неделю, придумать блюдо из запасов, '
                      'разобрать фото продуктов или подобрать замену ингредиенту. '
                      'Выбери действие сверху или спроси «Что приготовить из фарша за 20 минут?».')
            q("UPDATE ai_queue SET status='done', started=?, answer=? WHERE id=?",stamp,answer,uid)
        q(f"""DELETE FROM ai_queue WHERE owner=? AND NOT ({ACTIVE}) AND id NOT IN
           (SELECT id FROM ai_queue WHERE owner=? ORDER BY created DESC LIMIT 30)""", owner, owner)
        q("DELETE FROM ai_turns WHERE NOT EXISTS (SELECT 1 FROM ai_queue a WHERE a.id=ai_turns.id)")
        return dict(id=uid, cached=False)


def claim():
    with tx(True) as q:
        stamp = now()
        q("UPDATE ai_queue SET status='waiting',answer='' WHERE status='running' AND pulse<?", stamp-LEASE)
        if q("SELECT 1 FROM ai_queue WHERE status='running'").fetchone():
            return
        row = q("""SELECT id,owner,kind,title,model,body FROM ai_queue
                 WHERE status='waiting' ORDER BY created,id LIMIT 1""").fetchone()
        if row:
            q("UPDATE ai_queue SET status='running',started=?,pulse=? WHERE id=?", stamp, stamp, row[0])
            return (*row, stamp)


def report(uid, stamp, text, status='running', result=None, error='', speed=0):
    with tx(True) as q:
        changed=q("""UPDATE ai_queue SET pulse=?,answer=?,status=?,result=?,error=?,speed=?,
              body=CASE WHEN ?='running' THEN body ELSE '{}' END
              WHERE id=? AND started=? AND status='running'""",
                 now(), text, status, dump(result or {}), error, speed, status, uid, stamp).rowcount
        if changed and status=='done':
            model,kind=q("SELECT model,kind FROM ai_queue WHERE id=?",uid).fetchone()
            chef.finish(q,uid,model,kind,stamp,speed,result or {})
        return changed


def plans_input(owner, data):
    with tx() as q:
        row = q("SELECT doc,revision FROM accounts WHERE name=? AND enabled=1", owner).fetchone()
        shared = studio.catalog(q)
    if not row or not row[0] or row[1] != data['revision'] or shared['rev'] != data['shared']:
        raise Invalid("Настройки изменились или ещё не сохранены. Повторите после синхронизации.")
    return dump(dict(initial=json.loads(row[0]), shared=shared, offers=data['offers'])).encode()


async def plans(owner, data):
    raw = await asyncio.to_thread(plans_input, owner, data)
    proc = await asyncio.create_subprocess_exec('node','--max-old-space-size=256','scripts/aiweek.cjs',
        stdin=-1, stdout=-1, stderr=asyncio.subprocess.DEVNULL)
    try:
        out, _ = await asyncio.wait_for(proc.communicate(raw), 90)
    finally:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()
    if proc.returncode or not (choices := json.loads(out)):
        raise Invalid("Не удалось собрать неделю. Проверьте ограничения, время и технику.")
    return choices


def question(kind, title, d):
    if kind == 'recipe':
        draft = d['draft']
        names = list(draft['foods'])
        schema = studio.Recipe.model_json_schema()
        fields = schema['properties']
        fields['items'] = dict(type="object", properties={k:dict(type="integer", minimum=1, maximum=5000)
                                for k in names}, additionalProperties=False, minProperties=1)
        fields['tools']['items']['enum'] = draft['gear']
        if d.get('brief'):
            return chef.recipe_request(d,schema)
        return ('Рецепт на 1 порцию. JSON name, items (название: целое количество), time в минутах, '
                'breakfast boolean, steps (5 подробных шагов), tools (коды приборов). '
                'Бери только из запасов, не превышай остатки и время. ' + dump(draft) + d['context'], schema)
    if kind == 'photo':
        return ('Перечисли видимые продукты по-русски в единственном числе без количества, '
                'только уверенные совпадения. JSON items.', dict(type='object', required=['items'],
                properties=dict(items=dict(type='array', maxItems=25, items=dict(type='string')))))
    if kind == 'swap':
        return ('Выбери одну замену по вкусу, цене и наличию. Укажи номер и причину. '+title+
                d['context']+dump(dict(enumerate(d['options'],1))), selection(len(d['options'])))
    if kind == 'describe':
        return ('Опиши вкус и подачу в 2 предложениях. Не добавляй ингредиенты. '+title+d['context'], None)
    hint={'name':'Предложи 5 выразительных названий, каждое с идеей. Не ограничивайся названием ингредиента.',
          'replace':'Подбери замены с пропорцией и объясни изменение вкуса.',
          'plan':'Предложи план. Уточни, что недельный расчёт доступен через кнопку меню.',
          'cook':'Дай состав и пошаговое приготовление.'}.get(d.get('intent'),'')
    return (hint+' Контекст кухни: '+d['context']+'\n'+d.get('previous','')+'\nВопрос: '+title, None)


def selection(n):
    return dict(type='object', required=['number','reason'], properties=dict(
        number=dict(type='integer',enum=list(range(1,n+1))), reason=dict(type='string',maxLength=350)))


def structured(kind, text, d):
    value = json.loads(text)
    if kind == 'recipe':
        r = studio.Recipe.model_validate(value)
        b = d['draft']
        if (not all(0 < qty <= b['foods'].get(k,0) for k,qty in r.items.items())
            or not set(r.tools) <= set(b['gear']) or r.time > b['minutes']
            or any(not s.strip() or len(s)>1000 or re.search('[<>&]',s) for s in [r.name,*r.steps])):
            raise Invalid('Рецепт не прошёл проверку состава, техники или времени. Уточните запрос.')
        if h:=d.get('brief'):
            if not set(h['required'])<=set(r.items) or (h['tool'] and set(r.tools)!={h['tool']}):
                raise Invalid('Модель упустила продукт или прибор. Повторите генерацию.')
            if len(r.steps)<{'short':3,'normal':5,'long':7}[d['style']]:
                raise Invalid('Недостаточно шагов. Повторите генерацию.')
        return r.name, r.model_dump()
    if kind == 'photo':
        names = [s.strip()[:70] for s in value['items'][:25] if isinstance(s,str) and s.strip()]
        return ', '.join(names) or 'Продукты не распознаны', dict(items=names)
    idx = int(value['number'])-1
    options = d['options']
    if not 0 <= idx < len(options):
        raise Invalid('Модель выбрала неизвестный вариант.')
    reason = str(value['reason'])[:500]
    if kind=='week':
        best = options[idx]
        cheap = min(options,key=lambda x:x['cost'])
        if best['cost']>best['budget'] and cheap['cost']<best['cost']:
            return 'Выбран более дешёвый план с учётом бюджета.', cheap
        return reason, best
    return options[idx]+'\n'+reason, dict(dish=d['dish'],choice=options[idx])


async def execute(row, live):
    uid, owner, kind, title, model, body, stamp = row
    d = json.loads(body)
    if kind=='tune':
        return await chef.calibrate(base(),model,live)
    threads=await asyncio.to_thread(chef.threads,model)
    style,limit=chef.STYLE[d.get('style','normal')]
    req = dict(model=model, stream=True, keep_alive='30m')
    schema = None
    if kind in ('warm','unload'):
        req.update(prompt='', keep_alive=0 if kind=='unload' else '30m')
    else:
        if kind == 'week':
            live[0] = 'Проверяю бюджет и составляю варианты…'
            choices = d['options'] = await plans(owner,d)
            live[0] = 'Сравниваю варианты недели…'
            prompt = ('Выбери разнообразное меню в рамках бюджета. Верни номер и короткую причину. '
                      + d['context'] + dump({i:[p['cost'],p['names']] for i,p in enumerate(choices,1)}))
            schema = selection(len(choices))
        else:
            prompt, schema = question(kind,title,d)
        if schema:
            req['format'] = schema
        if kind=='photo':
            req['images'] = [d['image']]
        req.update(system=(chef.SYSTEM+style if kind=='chat' else 'Ты шеф-повар. Отвечай по-русски. Учитывай ограничения.'),
                   prompt=prompt, options=dict(num_ctx=4096,temperature=.25,
                   num_predict={'recipe':1150,'describe':180,'chat':limit}.get(kind,350)))
    if threads:
        req.setdefault('options',{})['num_thread']=threads
    if d.get('variant'):
        req['options'].update(seed=d['variant'],temperature=.68)
    if schema and kind!='week':
        live[0]={'photo':'Распознаю продукты…','recipe':'Составляю рецепт…','swap':'Сравниваю замены…'}.get(kind,'Обработка…')
    text = ''
    first = None
    start = time.monotonic()
    async with httpx.AsyncClient(timeout=httpx.Timeout(360,connect=10),trust_env=False) as client:
        async with client.stream('POST',base()+'/api/generate',json=req) as r:
            r.raise_for_status()
            async for line in r.aiter_lines():
                if not line:
                    continue
                part = json.loads(line)
                if part.get('error'):
                    raise Invalid('Ошибка Ollama. Проверьте модель и поддержку изображений.')
                text += part.get('response','')
                if first is None and text.strip():
                    first = round(time.monotonic()-start,2)
                if schema and kind=='recipe' and text:
                    live[0]='Описываю приготовление…' if '"steps"' in text else 'Подбираю пропорции…'
                if not schema:
                    live[0] = text
                if part.get('done'):
                    break
            else:
                raise Invalid('Ollama прервала ответ. Повторите запрос.')
    speed = round(part.get('eval_count',0)*1e9/(part.get('eval_duration') or 1),2)
    result = {}
    if schema:
        text,result = structured(kind,text,d)
    elif kind in ('warm','unload'):
        text = 'Модель готова' if kind=='warm' else 'Выгружено из памяти'
    elif not text.strip():
        raise Invalid('Пустой ответ модели.')
    elif part.get('done_reason')=='length':
        text += '\n\nДостигнут лимит ответа. Можно попросить продолжение.'
    if kind=='chat' or (kind=='recipe' and d.get('brief')):
        result['metrics'] = dict(first=first,threads=threads, tokens=part.get('prompt_eval_count'),
            load=round((part.get('load_duration') or 0)/1e9,2),
            prompt=round((part.get('prompt_eval_duration') or 0)/1e9,2),
            generate=round((part.get('eval_duration') or 0)/1e9,2))
    if kind=='describe':
        result = dict(dish=d['dish'],name=title)
    return text,result,speed


async def run(row):
    uid, stamp = row[0], row[-1]
    live = ['']
    work = asyncio.create_task(asyncio.wait_for(execute(row,live),900))
    previous, pulse = '', now()
    try:
        while not work.done():
            await asyncio.wait([work],timeout=.45)
            if live[0]!=previous or now()-pulse>2000:
                previous,pulse = live[0],now()
                if not await asyncio.to_thread(report,uid,stamp,previous):
                    return
            elif now()-pulse>900:
                def active():
                    with tx() as q:
                        return q("SELECT 1 FROM ai_queue WHERE id=? AND status='running' AND started=?",uid,stamp).fetchone()
                if not await asyncio.to_thread(active):
                    return
        text,result,speed = work.result()
        await asyncio.to_thread(report,uid,stamp,text,'done',result,'',speed)
    except Exception as exc:
        error = 'Не удалось обработать ответ. Проверьте модель и повторите запрос.'
        if isinstance(exc,Invalid):
            error = str(exc)
        elif isinstance(exc,(TimeoutError,httpx.TimeoutException)):
            error = 'Время ожидания истекло. Попробуйте более короткий запрос.'
        elif isinstance(exc,httpx.HTTPError):
            error = 'Нет ответа Ollama. Проверьте подключение и установленную модель.'
        log.warning("AI %s %s",uid,type(exc).__name__)
        await asyncio.to_thread(report,uid,stamp,live[0],'failed',{},error)
    finally:
        if not work.done():
            work.cancel()
        await asyncio.gather(work,return_exceptions=True)


async def consume():
    # The HTTP service stays available while Ollama is starting.
    attempt,boot=0,None
    while True:
        try:
            if attempt<3:
                def boot_pending():
                    if not boot:
                        return True
                    with tx() as q:
                        row=q("SELECT status FROM ai_queue WHERE id=?",boot).fetchone()
                    return row and row[0]=='failed'
                if await asyncio.to_thread(boot_pending):
                    if attempt:
                        await asyncio.sleep(4)
                    boot=(await asyncio.to_thread(enqueue,'@boot','warm','Прогрев',dict(attempt=attempt)))['id']
                    attempt+=1
                else:
                    attempt=3
            row = await asyncio.to_thread(claim)
            if row:
                await run(row)
                continue
        except Exception as exc:
            log.warning('AI consumer %s',type(exc).__name__)
            attempt+=1
        await asyncio.sleep(1)


def photo(raw):
    try:
        with Image.open(io.BytesIO(raw)) as im:
            if im.width*im.height>25000000:
                raise ValueError()
            im.thumbnail((896,896))
            buf = io.BytesIO()
            ImageOps.exif_transpose(im).convert('RGB').save(buf,'JPEG',quality=84)
            return base64.b64encode(buf.getvalue()).decode()
    except Exception:
        raise HTTPException(422,'Выберите корректное фото до 25 Мп')


def history(owner):
    with tx() as q:
        queue = [r[0] for r in q(f"SELECT id FROM ai_queue WHERE {ACTIVE} ORDER BY created,id")]
        fields = 'id,kind,title,model,status,created,started,answer,error,speed,hits,result'
        jobs=[]
        for row in q("SELECT "+','.join('a.'+k for k in fields.split(','))+
                     ",t.root,t.parent,t.style,t.intent,t.brief FROM ai_queue a LEFT JOIN ai_turns t ON a.id=t.id "
                     "WHERE a.owner=? ORDER BY a.created DESC LIMIT 30",owner):
            item=dict(zip(fields.split(','),row))
            item.update(root=row[-5] or row[0],parent=row[-4] or '',style=row[-3] or 'normal',
                        intent=row[-2] or '',brief=json.loads(row[-1] or '{}'),
                        result=json.loads(item['result']),position=queue.index(row[0])+1 if row[0] in queue else 0)
            jobs.append(item)
        return jobs


async def inspect():
    if not base():
        raise HTTPException(503,'OLLAMA_URL не задан')
    async with httpx.AsyncClient(timeout=6,trust_env=False) as client:
        try:
            tags,ps = await asyncio.gather(*(client.get(base()+'/api/'+k) for k in ('tags','ps')))
            return [x['name'] for x in tags.raise_for_status().json()['models']], [
                {k:x.get(k) for k in ('name','size','size_vram','expires_at')}
                for x in ps.raise_for_status().json()['models']]
        except Exception:
            raise HTTPException(503,'Ollama недоступна')


def routes(app):
    setup()

    @app.on_event('startup')
    async def start():
        if base():
            app.state.consumer=asyncio.create_task(consume())

    @app.on_event('shutdown')
    async def stop():
        task=getattr(app.state,'consumer',None)
        if task:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    @app.get('/api/ai')
    def feed(user=Depends(auth)):
        return dict(jobs=history(user),enabled=bool(base()),model=studio.model())

    @app.get('/api/ai/stream/{uid}')
    async def stream(uid:str,user=Depends(auth)):
        # Short windows survive reverse proxy limits. Reconnection starts with
        # a fresh snapshot so a missed chunk cannot corrupt a Unicode answer.
        def read():
            with tx() as q:
                return q("SELECT answer,status FROM ai_queue WHERE owner=? AND id=?",user,uid).fetchone()
        first=await asyncio.to_thread(read)
        if not first:
            raise HTTPException(404)
        async def chunks():
            prev=None
            row=first
            for _ in range(24):
                if not row:
                    break
                if row!=prev:
                    yield dump(dict(answer=row[0],status=row[1]))+'\n'
                    prev=row
                if row[1]!='running':
                    break
                await asyncio.sleep(.5)
                row=await asyncio.to_thread(read)
        return StreamingResponse(chunks(),media_type='application/x-ndjson',
                                 headers={'X-Accel-Buffering':'no'})

    @app.post('/api/ai')
    def send(b:Task,user=Depends(auth)):
        chef.validate(b)
        d=dict(context=b.context,dish=b.dish,style=b.style,intent=b.intent,parent=b.parent)
        if b.parent:
            d['previous']=chef.parent_context(user,b.parent)
        if b.regenerate:
            d['variant']=secrets.randbelow(2147483646)+1
        if b.brief:
            d['brief']=b.brief.model_dump()
        if b.kind=='week':
            d['offers']=b.offers
        if b.kind=='recipe':
            if not b.draft or not b.draft.foods or not b.draft.gear:
                raise HTTPException(422,'Добавьте запасы и выберите технику.')
            d['draft']=b.draft.model_dump()
        if b.kind=='swap':
            if not b.options:
                raise HTTPException(422,'Нет доступных замен')
            d['options']=b.options
        if len(dump(d))>120000 or any(len(s)>320 for s in b.options):
            raise HTTPException(413,'Слишком большой запрос')
        return enqueue(user,b.kind,b.title,d)

    @app.post('/api/ai/photo')
    async def upload(request:Request,user=Depends(auth)):
        raw=await request.body()
        if len(raw)>5800000:
            raise HTTPException(413,'Фото больше 5,8 МБ')
        return await asyncio.to_thread(enqueue,user,'photo','Что на фотографии?',dict(image=await asyncio.to_thread(photo,raw)))

    @app.post('/api/ai/remove/{uid}')
    def remove(uid:str,user=Depends(auth)):
        with tx(True) as q:
            q("DELETE FROM ai_queue WHERE id=? AND owner=?",uid,user)
            q("DELETE FROM ai_turns WHERE id=? AND NOT EXISTS (SELECT 1 FROM ai_queue WHERE id=?)",uid,uid)
        return {'ok':True}

    @app.get('/api/admin/ai')
    async def stats(user=Depends(studio.admin)):
        models,loaded=await inspect()
        with tx() as q:
            count=q(f"SELECT count(*) FROM ai_queue WHERE {ACTIVE}").fetchone()[0]
            speed=q("SELECT speed FROM ai_queue WHERE speed>0 ORDER BY pulse DESC LIMIT 1").fetchone()
            vision=vision_model(q)
            boot=q("SELECT status,error FROM ai_queue WHERE owner='@boot' ORDER BY created DESC LIMIT 1").fetchone()
            performance=chef.monitor(q,studio.model())
        return dict(**performance,threads=chef.threads(studio.model()),models=models,loaded=loaded,count=count,speed=speed[0] if speed else 0,
                    load=round(os.getloadavg()[0],2) if hasattr(os,'getloadavg') else None,
                    model=studio.model(),vision=vision,boot=boot)

    @app.post('/api/admin/ai')
    async def control(b:Control,user=Depends(studio.admin)):
        models,_=await inspect()
        if b.model not in models or not re.fullmatch(r'[\w.:\-/]{1,100}',b.model):
            raise HTTPException(422,'Выберите установленную модель')
        if b.mode=='tune':
            return enqueue(user,'tune','Подбор потоков CPU',dict(test=secrets.token_hex(8)),b.model)
        if b.mode=='auto':
            with tx(True) as q:
                q('DELETE FROM studio WHERE k=?','cpu:'+b.model)
            return dict(ok=True)
        if b.mode in ('warm','unload'):
            return enqueue(user,b.mode,'Прогрев' if b.mode=='warm' else 'Выгрузка',{},b.model)
        with tx(True) as q:
            if b.mode=='vision':
                q("INSERT INTO studio VALUES('vision',?) ON CONFLICT(k) DO UPDATE SET body=excluded.body",b.model)
            else:
                data=studio.catalog(q)
                data['settings']['model']=b.model
                data['rev']+=1
                q("UPDATE studio SET body=? WHERE k='catalog'",dump(data))
        return {'ok':True}
