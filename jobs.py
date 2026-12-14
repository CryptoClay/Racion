import os
from celery import Celery
from storage import refresh
app=Celery("ration",broker=os.getenv("REDIS_URL","redis://redis:6379/0"))
app.conf.update(timezone="Asia/Omsk",task_ignore_result=True,beat_schedule={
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
