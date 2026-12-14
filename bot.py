"""Only accept messages from one explicitly configured private Telegram chat."""
import time,os,json,urllib.request
from storage import init,tx,load,change,insert_item
def request(method,**params):
    url="https://api.telegram.org/bot"+os.environ["BOT_TOKEN"]+"/"+method
    with urllib.request.urlopen(urllib.request.Request(url,json.dumps(params).encode(),{"Content-Type":"application/json"}),timeout=45) as r:
        return json.load(r)["result"]
def receive(update,chat):
    with tx(True) as q:
        if q("SELECT last_id FROM bot_state").fetchone()[0]>=update["update_id"]:return
        q("UPDATE bot_state SET last_id=?",update["update_id"])
        m=update.get("message",{})
        if m.get("chat",{}).get("type")!="private" or str(m["chat"]["id"])!=chat:return
        cmd=m.get("text","").strip()
        d=load(q)
        if cmd=="/list":return "\n".join(i["title"] for i in d["items"] if not i["done"])[:3800] or "Список пуст"
        if cmd.startswith("/add ") or cmd.startswith("/buy "):
            name=cmd[5:].strip()[:150]
            if name:
                insert_item(d,name,"Telegram")
                if cmd.startswith("/buy "):d["items"][0]["done"]=True
                change(q,d,"Telegram")
                return "Покупка отмечена. Уточните количество и цену в чеке на сайте." if cmd.startswith("/buy ") else "Добавлено"
        return "/add молоко — добавить\n/buy молоко 1 л 95 ₽ — отметить покупку\n/list — список"
if __name__=="__main__":
    chat=os.environ.get("BOT_CHAT_ID","")
    if not chat.isdigit() or not os.getenv("BOT_TOKEN"):raise SystemExit("Set BOT_TOKEN and private BOT_CHAT_ID")
    init()
    while True:
        try:
            with tx() as q:offset=q("SELECT last_id FROM bot_state").fetchone()[0]+1
            for update in request("getUpdates",offset=offset,timeout=30,allowed_updates=["message"]):
                text=receive(update,chat)
                if text:request("sendMessage",chat_id=chat,text=text)
        except Exception:
            print("Telegram unavailable. Retrying in 15 seconds.",flush=True)
            time.sleep(15)
