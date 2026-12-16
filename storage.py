"""Storage shared by the API, Telegram receiver and cost crawler."""
import json, os, re, secrets, sqlite3, subprocess, time, threading
from contextlib import contextmanager, closing
from pathlib import Path
from functools import lru_cache

dsn=os.getenv("DATABASE_URL","")
data=Path(os.getenv("DATA_DIR","data"))
data.mkdir(exist_ok=True)
class SQL:
    def __init__(self,c): self.c=c
    def __call__(self,q,*args):
        return self.c.execute(q.replace("?","%s") if dsn else q,args)
@contextmanager
def tx(write=False):
    if dsn:
        import psycopg
        conn=psycopg.connect(dsn,connect_timeout=6)
    else: conn=sqlite3.connect(data/"household.sqlite",timeout=10)
    with closing(conn) as c:
        sql=SQL(c)
        try:
            if write:
                if dsn: sql("SELECT pg_advisory_xact_lock(229812)")
                else: sql("BEGIN IMMEDIATE")
            yield sql
            c.commit()
        except BaseException:
            c.rollback()
            raise
def init():
    with tx(True) as q:
        for s in Path('migrations/001.sql').read_text().split(';'):
            if s.strip():q(s)
def now():return int(time.time()*1000)
def load(q):
    version,raw=q("SELECT revision,body FROM home WHERE id=1").fetchone()
    return dict(revision=version,**json.loads(raw))
def change(q,doc,user):
    version=doc.pop("revision")+1
    doc["changedBy"]=user
    q("UPDATE home SET revision=?,body=? WHERE id=1",version,json.dumps(doc,ensure_ascii=False))
    return dict(revision=version,**doc)
def insert_item(doc,text,user):
    doc["items"].insert(0,dict(id=secrets.token_hex(8),title=text,done=False,by=user))
    doc["items"]=doc["items"][:300]
@lru_cache(maxsize=24)
def lock(key):return threading.Lock()
def read_cache(key):
    with tx() as q:return q("SELECT saved,body FROM feeds WHERE name=?",key).fetchone()
def refresh(kind,value,force=False):
    key=kind+":"+value
    from src.studio import settings
    if settings().get(kind) is False:raise ValueError("Источник отключён")
    with lock(key):
        old=read_cache(key)
        if old and not force and now()-old[0]<(3600000 if kind=="catalog" else 21600000):
            return json.loads(old[1])
        try:
            res=subprocess.run(["node","worker/load.mjs",kind,value],capture_output=True,timeout=80,check=True)
            blob=json.loads(res.stdout)
            if kind=="omsk" and not blob.get("products"):raise ValueError()
            if kind=="catalog" and not any(r.get("items") for r in blob["rows"]):raise ValueError()
            with tx(True) as q:
                q("DELETE FROM failures WHERE k=?",key)
                q("INSERT INTO feeds(name,saved,body) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET saved=excluded.saved,body=excluded.body",key,now(),json.dumps(blob,ensure_ascii=False))
                stamp=time.strftime("%Y-%m-%d")
                best={}
                for p in blob.get("products",[]):
                    k=p.get("k")
                    if k and p.get("rate",0)>0:
                        pair=(p["i"],k)
                        best[pair]=min(best.get(pair,p["rate"]),p["rate"])
                for (i,k),price in best.items():
                    q("INSERT INTO points(day,shop,product,price) VALUES(?,?,?,?) ON CONFLICT(day,shop,product) DO UPDATE SET price=excluded.price",stamp,i,k,price)
                q("DELETE FROM points WHERE day<?",time.strftime("%Y-%m-%d",time.localtime(time.time()-90*86400)))
            return blob
        except (ValueError, KeyError, OSError, subprocess.SubprocessError) as err:
            with tx(True) as q:q("INSERT INTO failures VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET stamp=excluded.stamp,reason=excluded.reason",key,now(),type(err).__name__)
            if old:return json.loads(old[1])
            raise ValueError("Нет данных") from None
