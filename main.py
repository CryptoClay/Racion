from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.security import HTTPBasic
from fastapi.responses import Response, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import os,json,re,secrets,subprocess,urllib.request,io,time,threading,sqlite3
from contextlib import closing
from storage import init,tx,now,load,change,insert_item,refresh,dsn
from starlette.concurrency import run_in_threadpool
from PIL import Image,ImageOps

users={"family":os.environ["RATION_PASSWORD"]}
for item in os.getenv("MEMBERS","").split(","):
    if not item:continue
    u,p=item.split(":",1)
    if not re.fullmatch(r"[a-z0-9_-]{1,24}",u) or u in users:raise ValueError("Invalid member")
    users[u]=p
if any(len(p)<14 or not p.isascii() for p in users.values()):raise ValueError("Use 14+ ASCII characters for passwords")
init()
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
with closing(sqlite3.connect("file:catalog/recipes.sqlite?mode=ro",uri=True)) as c:
    foods=set(r[0] for r in c.execute("SELECT DISTINCT product FROM ingredients"))
    count=c.execute("SELECT COUNT(*) FROM recipes").fetchone()[0]
def auth(cred=Depends(HTTPBasic())):
    if not secrets.compare_digest(users.get(cred.username,"").encode(),cred.password.encode()) or cred.username not in users:
        raise HTTPException(401,headers={"WWW-Authenticate":'Basic realm="Ration"'})
    return cred.username
@app.middleware("http")
async def protect(req:Request,next):
    if req.method=="POST":
        if req.headers.get("sec-fetch-site","same-origin")!="same-origin" or req.headers.get("content-type","").split(";")[0] not in ("application/json","application/octet-stream"):
            return Response(status_code=403)
        if int(req.headers.get("content-length","0"))>6000000:return Response(status_code=413)
    r=await next(req)
    if req.url.path.startswith("/api"):r.headers["Cache-Control"]="private, no-store"
    r.headers["X-Content-Type-Options"]="nosniff"
    r.headers["X-Frame-Options"]="DENY"
    return r
@app.get("/health")
def health():
    with tx() as q:q("SELECT 1")
    return {"ok":True,"version":"2.0","recipes":count}
@app.get("/metrics")
def metrics():
    with tx() as q:
        ver=q("SELECT revision FROM home").fetchone()[0]
        feeds=q("SELECT count(*) FROM feeds").fetchone()[0]
    return Response(f"ration_recipes {count}\nration_home_revision {ver}\nration_cached_feeds {feeds}\n",media_type="text/plain")
@app.get("/api/home")
def home(user=Depends(auth)):
    with tx() as q:
        return dict(**load(q),user=user,members=list(users),ai=bool(os.getenv("OLLAMA_URL")),db="PostgreSQL" if dsn else "SQLite",feeds=q("SELECT name,saved FROM feeds ORDER BY name").fetchall())
class Edit(BaseModel):
    action:str
    revision:int
    key:str=Field(default="",max_length=100)
    value:str=Field(default="",max_length=180)
    stock:dict[str,int]={}
@app.post("/api/home")
def edit(e:Edit,user=Depends(auth)):
    with tx(True) as q:
        d=load(q)
        if d["revision"]!=e.revision:raise HTTPException(409)
        k,v=e.key,e.value.strip()
        if e.action=="add" and v:insert_item(d,v,user)
        elif e.action in ("toggle","delete"):
            item=next((x for x in d["items"] if x["id"]==k),None)
            if not item:raise HTTPException(404)
            if e.action=="delete":d["items"].remove(item)
            else:item.update(done=not item["done"],by=user)
        elif e.action=="vote" and k.isdigit() and 0<=int(k)<count:
            a=d["votes"].setdefault(k,[])
            if user in a:a.remove(user)
            else:a.append(user)
            if not a:d["votes"].pop(k)
        elif e.action=="duty" and re.fullmatch(r"\d{4}-\d\d-\d\d",k) and (not v or v in users):
            if v:d["duties"][k]=v
            else:d["duties"].pop(k,None)
        elif e.action=="stock" and all(k in foods and 0<n<=10000000 for k,n in e.stock.items()):d["stock"]=e.stock
        else:raise HTTPException(400)
        return change(q,d,user)
class Backup(BaseModel):
    payload:str=Field(max_length=950000,pattern=r"^v1\.[a-zA-Z0-9+/=]+$")
    version:int=Field(ge=0)
@app.get("/api/sync")
def copies(v:int|None=None,user=Depends(auth)):
    with tx() as q:
        if v is None:return dict(versions=[dict(version=i,created=t) for i,t in q("SELECT version,created FROM copies ORDER BY version DESC LIMIT 5")])
        row=q("SELECT payload FROM copies WHERE version=?",v).fetchone()
        if not row:raise HTTPException(404)
        return dict(payload=row[0])
@app.post("/api/sync")
def save(b:Backup,user=Depends(auth)):
    with tx(True) as q:
        if q("SELECT coalesce(max(version),0) FROM copies").fetchone()[0]!=b.version:raise HTTPException(409)
        q("INSERT INTO copies VALUES(?,?,?)",b.version+1,now(),b.payload)
        q("DELETE FROM copies WHERE version<=?",b.version-4)
        return dict(version=b.version+1)
@app.get("/api/history")
def history(product:str,days:int=30):
    with tx() as q:
        return q("SELECT day,shop,price FROM points WHERE product=? AND day>=? ORDER BY day",product,time.strftime("%Y-%m-%d",time.localtime(time.time()-(max(1,min(90,days))-1)*86400))).fetchall()
@app.get("/api/omsk")
def regular(group:str):
    if not re.fullmatch(r"[012]|veg|more[012][01]",group):raise HTTPException(400)
    try:return refresh("omsk",group)
    except ValueError:raise HTTPException(503)
@app.get("/api/catalog")
def sale(city:str):
    if city not in ["omsk","moskva","sankt-peterburg"]:raise HTTPException(400)
    try:return refresh("catalog",city)
    except ValueError:raise HTTPException(503)
class Prompt(BaseModel):
    question:str=Field(max_length=650)
    menu:str=Field(max_length=5500)
@app.post("/api/ask")
def ask(p:Prompt,user=Depends(auth)):
    base=os.getenv("OLLAMA_URL")
    if not base:raise HTTPException(503)
    data={"model":os.getenv("OLLAMA_MODEL","qwen2.5:3b"),"stream":False,"options":{"num_predict":500},"messages":[{"role":"system","content":"Ты помощник по меню. Отвечай кратко на русском, учитывай только переданные блюда и ограничения. Изменять данные нельзя."},{"role":"user","content":p.question+"\n"+p.menu}]}
    try:
        req=urllib.request.Request(base.rstrip("/")+"/api/chat",json.dumps(data).encode(),{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=100) as r:return {"text":json.load(r)["message"]["content"]}
    except Exception:raise HTTPException(502)
ocr_lock=threading.Semaphore(1)
def recognize(raw):
    with ocr_lock,Image.open(io.BytesIO(raw)) as im:
        if im.width*im.height>20000000:raise ValueError()
        gray=ImageOps.exif_transpose(im).convert("L")
        gray.thumbnail((2000,3200));buf=io.BytesIO()
        ImageOps.autocontrast(gray).save(buf,"PNG")
        return subprocess.run(["tesseract","stdin","stdout","-l","rus+eng","--psm","6"],input=buf.getvalue(),capture_output=True,timeout=35,check=True).stdout.decode()[:6000]
@app.post("/api/ocr")
async def ocr(request:Request,user=Depends(auth)):
    try:return {"text":await run_in_threadpool(recognize,await request.body())}
    except Exception:raise HTTPException(422)
def vision(raw):
    import base64
    base=os.getenv("OLLAMA_URL")
    model=os.getenv("VISION_MODEL")
    if not base or not model:raise HTTPException(503)
    try:
        with Image.open(io.BytesIO(raw)) as im:
            if im.width*im.height>20000000:raise ValueError()
            im=ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((1200,1200))
            b=io.BytesIO()
            im.save(b,"JPEG",quality=84)
        payload={"model":model,"format":"json","stream":False,"images":[base64.b64encode(b.getvalue()).decode()],
                "prompt":'List only food visible in the photo. Choose exact Russian product names from this list: '+', '.join(sorted(foods))+'. Return JSON {"items":["Рис"]}. Use empty array for unknown.'}
        req=urllib.request.Request(base.rstrip("/")+"/api/generate",json.dumps(payload).encode(),{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=100) as r:
            values=json.loads(json.load(r)["response"])["items"]
            return {"items":sorted(set(values)&foods)}
    except Exception:raise HTTPException(422)
@app.post("/api/vision")
async def scan_food(request:Request,user=Depends(auth)):
    return await run_in_threadpool(vision,await request.body())


@app.post("/api/admin/refresh")
def admin_refresh(user=Depends(auth)):
    if user!="family":raise HTTPException(403)
    if not os.getenv("REDIS_URL"):raise HTTPException(503)
    from jobs import refresh_all,promos
    refresh_all.delay()
    promos.delay()
    return {"queued":True}
@app.get("/recipes.sqlite")
def recipes():return FileResponse("catalog/recipes.sqlite",filename="recipes.sqlite")
app.mount("/",StaticFiles(directory="client",html=True),name="client")
