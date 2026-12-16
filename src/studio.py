from fastapi import Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel,Field
from storage import tx,now,dsn
from src.accounts import auth,encoded,digest
import json,os,urllib.request,secrets,re,base64

def setup():
    with tx(True) as q:
        q("CREATE TABLE IF NOT EXISTS studio(k TEXT PRIMARY KEY, body TEXT)")
        q("CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY, expires BIGINT)")
        q("CREATE TABLE IF NOT EXISTS devices(endpoint TEXT PRIMARY KEY,owner TEXT,sub TEXT)")
        q("CREATE TABLE IF NOT EXISTS failures(k TEXT PRIMARY KEY, stamp BIGINT, reason TEXT)")
        q("INSERT INTO studio VALUES('catalog',?) ON CONFLICT(k) DO NOTHING",json.dumps(dict(rev=0,goods={},recipes={},settings={})))
def catalog(q):
    return json.loads(q("SELECT body FROM studio WHERE k='catalog'").fetchone()[0])
def admin(user=Depends(auth)):
    if user!='family':raise HTTPException(403)
    return user
class Join(BaseModel):
    token:str=Field(max_length=100)
    name:str=Field(pattern='^[a-z0-9_-]{1,24}$')
    password:str=Field(min_length=12,max_length=256)
class Draft(BaseModel):
    question:str=Field(max_length=650)
    foods:dict[str,int]=Field(max_length=100)
    gear:list[str]=Field(max_length=15)
    minutes:int=Field(ge=1,le=600)
class Recipe(BaseModel):
    name:str=Field(min_length=1,max_length=70)
    items:dict[str,int]=Field(min_length=1,max_length=40)
    time:int=Field(ge=1,le=600)
    breakfast:bool
    steps:list[str]=Field(min_length=2,max_length=25)
    tools:list[str]=Field(min_length=1,max_length=10)
class Edit(BaseModel):
    kind:str
    key:str=Field(max_length=80)
    value:dict
    rev:int
def settings():
    with tx() as q:return catalog(q)['settings']
def model():
    return settings().get('model') or os.getenv('OLLAMA_MODEL','qwen2.5:3b')
def vapid():
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives import serialization as s
    def enc(b):return base64.urlsafe_b64encode(b).decode().rstrip('=')
    with tx(True) as q:
        row=q("SELECT body FROM studio WHERE k='vapid'").fetchone()
        if row:return json.loads(row[0])
        key=ec.generate_private_key(ec.SECP256R1())
        pair=[enc(key.public_key().public_bytes(s.Encoding.X962,s.PublicFormat.UncompressedPoint)),enc(key.private_numbers().private_value.to_bytes(32,'big'))]
        q("INSERT INTO studio VALUES('vapid',?)",json.dumps(pair))
        return pair

def routes(app,foods,count):
    setup()
    @app.get('/admin')
    def panel(user=Depends(admin)):return FileResponse('client/index.html')
    @app.post('/api/invite')
    def invite(user=Depends(admin)):
        token=secrets.token_urlsafe(32)
        with tx(True) as q:
            q('DELETE FROM invites WHERE expires<?',now())
            q('INSERT INTO invites VALUES(?,?)',digest(token),now()+86400000)
        return {'token':token}
    @app.post('/api/join')
    def join(b:Join):
        with tx(True) as q:
            if not q('DELETE FROM invites WHERE expires>? AND token=?',now(),digest(b.token)).rowcount:raise HTTPException(403)
            if q('SELECT name FROM accounts WHERE name=?',b.name).fetchone():raise HTTPException(409)
            q('INSERT INTO accounts(name,secret) VALUES(?,?)',b.name,encoded(b.password))
        return {'ok':True}
    @app.get('/api/studio')
    def read(user=Depends(auth)):
        with tx() as q:return catalog(q)
    @app.post('/api/studio')
    def edit(b:Edit,user=Depends(admin)):
        v,k=b.value,b.key
        with tx(True) as q:
            data=catalog(q)
            if data['rev']!=b.rev:raise HTTPException(409)
            if b.kind=='settings':
                if not re.fullmatch(r'[\w.:\-/]{0,80}',v.get('model','')):raise HTTPException(422)
                data['settings']={'model':v.get('model',''),'omsk':bool(v.get('omsk')),'catalog':bool(v.get('catalog'))}
            elif b.kind=='goods':
                if not re.fullmatch(r'[а-яёa-z0-9][а-яёa-z0-9 .,%()«»·+–-]{0,79}',k,re.I) or k in ('constructor','prototype','toString'):raise HTTPException(422)
                if not all(type(v.get(i)) in (int,float) and 0<=v[i]<=10000000 for i in ['kcal','p','f','c','pack','price','diet']):raise HTTPException(422)
                if not re.fullmatch('[а-яёА-ЯЁ ]+',v.get('aisle','')) or v.get('base') and v['base'] not in foods:raise HTTPException(422)
                if v.get('photo') and not re.fullmatch('data:image/jpeg;base64,[a-zA-Z0-9+/=]{1,100000}',v['photo']):raise HTTPException(422)
                data['goods'][k]={a:v.get(a,'') for a in ('p','f','c','kcal','pack','price','diet','photo','base','aisle')}
            elif b.kind=='recipes':
                if not k.isdigit() or not 0<=int(k)<count:raise HTTPException(422)
                if not all(isinstance(s,str) and 0<len(s)<=2000 and not re.search('[<>&]',s) for s in [v.get('name'),*v.get('steps',[])]) or not 1<=len(v.get('steps',[]))<=30:raise HTTPException(422)
                if v.get('photo') and not re.fullmatch('data:image/jpeg;base64,[a-zA-Z0-9+/=]{1,100000}',v['photo']):raise HTTPException(422)
                if not 1<=int(v.get('time',0))<=600:raise HTTPException(422)
                data['recipes'][k]=dict(name=v['name'][:80],steps=v['steps'],time=int(v['time']),cover=v.get('photo',''))
            else:raise HTTPException(422)
            data['rev']+=1
            q("UPDATE studio SET body=? WHERE k='catalog'",json.dumps(data,ensure_ascii=False))
        return {'ok':True}
    @app.get('/api/admin/system')
    def system(user=Depends(admin)):
        with tx() as q:
            errors=q('SELECT k,stamp,reason FROM failures ORDER BY stamp DESC LIMIT 10').fetchall()
            stamp=q("SELECT body FROM studio WHERE k='worker'").fetchone()
        redis_ok=False
        if os.getenv('REDIS_URL'):
            try:
                from redis import Redis
                redis_ok=bool(Redis.from_url(os.environ['REDIS_URL'],socket_timeout=1,socket_connect_timeout=1).ping())
            except Exception:pass
        return dict(db='PostgreSQL' if dsn else 'SQLite',redis=redis_ok,worker=int(stamp[0]) if stamp else 0,model=model(),ai=bool(os.getenv('OLLAMA_URL')),errors=errors)
    @app.post('/api/draft')
    def draft(b:Draft,user=Depends(auth)):
        url=os.getenv('OLLAMA_URL')
        if not url:raise HTTPException(503)
        body=dict(model=model(),format=Recipe.model_json_schema(),stream=False,prompt='Создай рецепт по-русски на 1 порцию. Только точные ключи foods, количества в граммах, молоко и сливки в мл, яйца в штуках. Нулевой запас допускает докупку. Укажи все приборы кодами из gear. Соблюдай лимит времени. '+b.model_dump_json())
        try:
            req=urllib.request.Request(url.rstrip('/')+'/api/generate',json.dumps(body).encode(),{'Content-Type':'application/json'})
            with urllib.request.urlopen(req,timeout=100) as r:d=Recipe.model_validate_json(json.load(r)['response'])
            if not set(d.items)<=set(b.foods) or not set(d.tools)<=set(b.gear) or d.time>b.minutes or not all(0<n<=10000 for n in d.items.values()):raise ValueError()
            return d
        except Exception:raise HTTPException(502)
    @app.get('/api/push')
    def key(user=Depends(auth)):return {'key':vapid()[0]}
    @app.post('/api/push')
    def save(sub:dict,user=Depends(auth)):
        endpoint=sub.get('endpoint','')
        if not re.fullmatch(r'https://(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[a-zA-Z0-9/_:?.=&%-]{5,1500}',endpoint):raise HTTPException(422)
        with tx(True) as q:
            if sub.get('remove'):q("DELETE FROM devices WHERE endpoint=? AND owner=?",endpoint,user)
            else:
                if not all(re.fullmatch('[a-zA-Z0-9_=-]{10,180}',sub.get('keys',{}).get(k,'')) for k in ('auth','p256dh')):raise HTTPException(422)
                q("INSERT INTO devices VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET owner=excluded.owner, sub=excluded.sub",endpoint,user,json.dumps({'endpoint':endpoint,'keys':sub['keys']}))
        return {'ok':True}
