"""Personal state, password hashes and revocable browser sessions."""
import hashlib, json, re, secrets, time
from urllib.parse import urlsplit
from fastapi import HTTPException, Request, Response
from fastapi.responses import RedirectResponse, JSONResponse, FileResponse
from pydantic import BaseModel, Field
from storage import tx
from starlette.concurrency import run_in_threadpool

def encoded(password, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + ':' + hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 600000).hex()

def matches(password, stored):
    return secrets.compare_digest(encoded(password, stored.split(':')[0]), stored)

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def members(q):
    return [r[0] for r in q("SELECT name FROM accounts WHERE enabled=1 ORDER BY name")]

def auth(request: Request):
    return request.state.person

class Login(BaseModel):
    name: str = Field(max_length=24)
    password: str = Field(max_length=256)
    remember: bool = False

class Password(BaseModel):
    current: str = Field(max_length=256)
    password: str = Field(min_length=12, max_length=256)

class Manage(BaseModel):
    name: str = Field(pattern=r'^[a-z0-9_-]{1,24}$')
    action: str = Field(pattern='^(create|reset|disable|enable)$')
    password: str = Field(default='', max_length=256)

class Plan(BaseModel):
    revision: int = Field(ge=0, le=2147483646)
    data: dict

def person(token):
    if not token: return None
    with tx() as q:
        row=q("SELECT name FROM logins WHERE token=? AND expires>?", digest(token), int(time.time())).fetchone()
        return row[0] if row else None

def install(app, seeds):
    with tx(True) as q:
        q("CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, secret TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 0, doc TEXT)")
        q("CREATE TABLE IF NOT EXISTS logins(token TEXT PRIMARY KEY, name TEXT NOT NULL, expires BIGINT NOT NULL)")
        q("CREATE TABLE IF NOT EXISTS attempts(name TEXT PRIMARY KEY, started BIGINT NOT NULL, tries INTEGER NOT NULL)")
        for name,password in seeds.items():
            if not q("SELECT 1 FROM accounts WHERE name=?",name).fetchone():
                q("INSERT INTO accounts(name,secret) VALUES(?,?)",name,encoded(password))
    dummy=encoded(secrets.token_hex())
    anonymous={'/offline.html','/manifest.webmanifest','/icon192.png','/icon512.png','/login','/login.css','/icon.svg','/dish0.webp','/dish2.webp','/dish8.webp','/sw.js','/health','/metrics'}

    @app.middleware("http")
    async def gate(req: Request, call_next):
        path=req.url.path
        if req.method not in ('GET','HEAD'):
            origin=req.headers.get('origin')
            if (origin and urlsplit(origin).netloc.lower()!=req.headers.get('host','').lower()) or req.headers.get('sec-fetch-site','same-origin')!='same-origin':
                return Response(status_code=403)
        if path not in anonymous and not (path in ('/api/login','/api/join') and req.method=='POST'):
            name=await run_in_threadpool(person,req.cookies.get('ration_sid'))
            if not name or req.headers.get('x-ration-user',name)!=name:
                if path in ('/','/index.html'):return RedirectResponse('/login',303,headers={'Cache-Control':'no-store'})
                return JSONResponse({'detail':'Войдите в аккаунт'},401,headers={'Cache-Control':'no-store'})
            req.state.person=name
        result=await call_next(req)
        result.headers['Cache-Control']='private, no-store'
        result.headers['Referrer-Policy']='same-origin'
        return result

    @app.get('/login')
    def form():
        return FileResponse('client/login.html')

    @app.post('/api/login')
    def login(body:Login, request:Request, response:Response):
        name=body.name.lower().strip()
        now=int(time.time())
        with tx(True) as q:
            row=q("SELECT secret FROM accounts WHERE name=? AND enabled=1",name).fetchone()
            key=name if row else '*'
            q("DELETE FROM attempts WHERE started<=?",now-300)
            q("DELETE FROM logins WHERE expires<=?",now)
            if q("SELECT 1 FROM attempts WHERE name=? AND tries>=8",key).fetchone():
                raise HTTPException(429,'Попробуйте через 5 минут')
            q("INSERT INTO attempts VALUES(?,?,1) ON CONFLICT(name) DO UPDATE SET tries=attempts.tries+1",key,now)
        if not matches(body.password,row[0] if row else dummy) or not row:
            raise HTTPException(401,'Проверьте логин и пароль')
        token=secrets.token_urlsafe(32)
        life=(30*24 if body.remember else 12)*3600
        with tx(True) as q:
            if not q("SELECT 1 FROM accounts WHERE name=? AND enabled=1 AND secret=?",name,row[0]).fetchone():
                raise HTTPException(401)
            q("DELETE FROM attempts WHERE name=?",key)
            q("DELETE FROM logins WHERE token=?",digest(request.cookies.get('ration_sid','')))
            q("INSERT INTO logins VALUES(?,?,?)",digest(token),name,now+life)
        secure=request.url.hostname not in ('localhost','127.0.0.1','10.20.0.53','testserver') or request.url.scheme=='https'
        response.set_cookie('ration_sid',token,max_age=life if body.remember else None,httponly=True,secure=secure,samesite='lax',path='/')
        return {'name':name}

    @app.post('/api/logout')
    def logout(request:Request,response:Response):
        with tx(True) as q:q("DELETE FROM logins WHERE token=?",digest(request.cookies['ration_sid']))
        response.delete_cookie('ration_sid',path='/')
        return {'ok':True}

    @app.post('/api/password')
    def password(body:Password,request:Request,response:Response):
        user=auth(request)
        with tx() as q:old=q("SELECT secret FROM accounts WHERE name=?",user).fetchone()[0]
        if not matches(body.current,old):raise HTTPException(403,'Текущий пароль неверен')
        new=encoded(body.password)
        with tx(True) as q:
            if not q("UPDATE accounts SET secret=? WHERE name=? AND secret=?",new,user,old).rowcount:raise HTTPException(409)
            q("DELETE FROM logins WHERE name=?",user)
            q("DELETE FROM attempts WHERE name=?",user)
        response.delete_cookie('ration_sid',path='/')
        return {'ok':True}

    @app.get('/api/accounts')
    def accounts(request:Request):
        if auth(request)!='family':raise HTTPException(403)
        with tx() as q:return [dict(name=n,enabled=bool(e)) for n,e in q("SELECT name,enabled FROM accounts ORDER BY name")]

    @app.post('/api/accounts')
    def manage(body:Manage,request:Request):
        if auth(request)!='family' or body.name=='family':raise HTTPException(403)
        n,a=body.name,body.action
        if a in ('create','reset') and len(body.password)<12:raise HTTPException(422,'Минимум 12 символов')
        with tx(True) as q:
            exists=q("SELECT 1 FROM accounts WHERE name=?",n).fetchone()
            if a=='create':
                if exists:raise HTTPException(409,'Логин уже занят')
                q("INSERT INTO accounts(name,secret) VALUES(?,?)",n,encoded(body.password))
            elif not exists:raise HTTPException(404)
            elif a=='reset':q("UPDATE accounts SET secret=? WHERE name=?",encoded(body.password),n)
            else:q("UPDATE accounts SET enabled=? WHERE name=?",int(a=='enable'),n)
            q("DELETE FROM logins WHERE name=?",n)
            q("DELETE FROM attempts WHERE name=?",n)
        return {'ok':True}

    @app.get('/api/me')
    def read(request:Request, since:int=-1):
        name=auth(request)
        with tx() as q:
            rev,raw=q("SELECT revision,CASE WHEN revision=? THEN NULL ELSE doc END FROM accounts WHERE name=?",since,name).fetchone()
        return dict(name=name,revision=rev,data=json.loads(raw) if raw else None)

    @app.post('/api/me')
    def write(body:Plan,request:Request):
        name=auth(request)
        raw=json.dumps(body.data,ensure_ascii=False,allow_nan=False)
        if len(raw.encode())>2000000:raise HTTPException(413)
        if not isinstance(body.data.get('plan'),list) or not isinstance(body.data.get('custom'),list):raise HTTPException(422)
        with tx(True) as q:
            if not q("UPDATE accounts SET revision=revision+1,doc=? WHERE name=? AND revision=? AND enabled=1",raw,name,body.revision).rowcount:
                raise HTTPException(409,'На другом устройстве есть изменения')
        return dict(revision=body.revision+1)
