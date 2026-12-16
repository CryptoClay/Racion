import os
from celery import Celery
from storage import refresh
app=Celery("ration",broker=os.getenv("REDIS_URL","redis://redis:6379/0"))
app.conf.update(timezone="Asia/Omsk",task_ignore_result=True,beat_schedule={
 "alerts":{"task":"alerts","schedule":90.0},
 "goods":{"task":"refresh_all","schedule":21600.0},
 "promos":{"task":"promos","schedule":3600.0}
})
@app.task(name="refresh_all")
def refresh_all():
    for value in ["0","1","2","veg"]:
        try:refresh("omsk",value,True)
        except ValueError:print("No offers",value,flush=True)
@app.task(name="promos")
def promos():
    try:refresh("catalog","omsk",True)
    except ValueError:print("No promo feed",flush=True)

@app.task(name='alerts')
def alerts():
    import json,datetime
    from storage import tx,now,load
    from src.studio import vapid
    with tx(True) as q:
        q("INSERT INTO studio VALUES('worker',?) ON CONFLICT(k) DO UPDATE SET body=excluded.body",str(now()))
        devices=q("SELECT endpoint,owner,sub,doc FROM devices JOIN accounts ON owner=name WHERE enabled=1").fetchall()
        home=load(q)
    if not devices:return
    from pywebpush import webpush,WebPushException
    private=vapid()[1]
    today=datetime.date.today()
    for endpoint,name,sub,doc in devices:
        try:
            s=json.loads(doc or '{}')
            due=any(str(today)<=d<=str(today+datetime.timedelta(days=2)) for d in (s.get('expiry') or {}).values() if isinstance(d,str))
            with tx() as q:
                key='seen:'+endpoint
                row=q('SELECT body FROM studio WHERE k=?',key).fetchone()
            prev=json.loads(row[0]) if row else {}
            done=[i['id'] for i in home['items'] if i['done']]
            bought=[i for i in home['items'] if i['done'] and i['by']!=name and i['id'] not in prev.get('done',done)]
            text=[]
            if bought:text.append('В семье отметили покупки')
            if due and prev.get('date')!=str(today):text.append('Проверьте сроки продуктов')
            if text:webpush(subscription_info=json.loads(sub),data=' · '.join(text),vapid_private_key=private,vapid_claims={'sub':'https://racion.qqsky.ru'},timeout=8,ttl=1800)
            with tx(True) as q:q('INSERT INTO studio VALUES(?,?) ON CONFLICT(k) DO UPDATE SET body=excluded.body',key,json.dumps(dict(done=done,date=str(today) if due else prev.get('date'))))
        except WebPushException as ex:
            if getattr(ex.response,'status_code',0) in (404,410):
                with tx(True) as q:q('DELETE FROM devices WHERE endpoint=?',endpoint)
            else:print('Push failed',flush=True)
        except Exception as e:print('Push error',type(e).__name__,flush=True)
