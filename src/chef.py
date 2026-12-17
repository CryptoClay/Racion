"""Conversation context, recipe constraints and opt-in CPU calibration."""
import json
import os
from statistics import median
import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field
from storage import tx, now

STYLE = {
    'short': ('Кратко, по делу, без вступления. До 4 предложений.', 230),
    'normal': ('Дай конкретное решение и полезные детали. Структурируй списками.', 700),
    'long': ('Подробно объясни приёмы, текстуру, признаки готовности и возможные ошибки.', 1250),
}
SYSTEM = ('Ты шеф-повар приложения «Рацион». Отвечай по-русски. Учитывай технику, '
          'ограничения и точный вид продуктов. Не заменяй фарш филе. Не придумывай '
          'цены, наличие, КБЖУ или действия в приложении. Если данных мало, уточни. '
          'Для названий предложи несколько разных аппетитных вариантов с короткой идеей. '
          'Форматируй ответ Markdown без HTML. ')


class Brief(BaseModel):
    # All quantities are per recipe batch except the generated per-serving items.
    days: int = Field(default=1, ge=1, le=7)
    servings: float = Field(default=1, ge=.5, le=200)
    budget: int | None = Field(default=None, ge=0, le=1000000)
    onhand: dict[str, int] = Field(default_factory=dict, max_length=40)
    required: list[str] = Field(default_factory=list, max_length=16)
    tool: str = Field(default='', max_length=20)


def schema(q):
    q("""CREATE TABLE IF NOT EXISTS ai_turns(
         id TEXT PRIMARY KEY REFERENCES ai_queue(id) ON DELETE CASCADE,
         root TEXT, parent TEXT, style TEXT, intent TEXT, brief TEXT)""")
    q("""CREATE TABLE IF NOT EXISTS ai_samples(
         id TEXT PRIMARY KEY, created BIGINT, model TEXT, kind TEXT, seconds REAL,
         first_token REAL, speed REAL, threads INTEGER)""")
    q("CREATE INDEX IF NOT EXISTS ai_samples_time ON ai_samples(created)")


def parent_context(owner, parent):
    with tx() as q:
        seen=set()
        convo=[]
        while parent and len(seen)<10 and parent not in seen:
            row=q("""SELECT a.title,a.answer,a.result,t.parent,a.kind
                     FROM ai_queue a LEFT JOIN ai_turns t ON a.id=t.id
                     WHERE a.id=? AND a.owner=? AND a.status='done'""",parent,owner).fetchone()
            if not row:
                if not seen:
                    raise HTTPException(422,'Выберите завершённый ответ своего аккаунта.')
                break
            seen.add(parent)
            title,answer,result,parent,kind=row
            if kind=='recipe':
                r=json.loads(result)
                answer+=' '+json.dumps(r.get('items'),ensure_ascii=False)+' '+' '.join(r.get('steps',[]))
            convo.append('Пользователь: '+title[:480]+'\nПовар: '+answer[:1100])
    return '\n'.join(reversed(convo))[-2900:]


def link(q, uid, owner, d):
    parent=d.get('parent','')
    root=uid
    if parent:
        row=q("""SELECT coalesce(t.root,a.id) FROM ai_queue a LEFT JOIN ai_turns t ON t.id=a.id
                 WHERE a.id=? AND a.owner=? AND a.status='done'""",parent,owner).fetchone()
        if not row:
            raise HTTPException(422,'Родительское сообщение удалено')
        root=row[0]
    q("INSERT INTO ai_turns VALUES(?,?,?,?,?,?)",uid,root,parent,d.get('style','normal'),
      d.get('intent',''),json.dumps(d.get('brief') or {},ensure_ascii=False))


def validate(b):
    h=b.brief
    if not h:
        return
    draft=b.draft
    if (b.kind!='recipe' or not draft or not set(h.required)<=draft.foods.keys()
        or not set(h.onhand)<=set(h.required) or any(v<0 or v>100000 for v in h.onhand.values())
        or h.tool and h.tool not in draft.gear
        or any(n<1 or n>10000 for n in draft.foods.values())):
        raise HTTPException(422,'Проверьте продукты, прибор и количество на порцию.')


def recipe_request(d, schema):
    h=d['brief']
    draft=d['draft']
    fields=schema['properties']
    fields['items']['required']=h['required']
    for k,item in fields['items']['properties'].items():
        item['maximum']=min(draft['foods'][k],5000)
    fields['time']['maximum']=draft['minutes']
    if h['tool']:
        fields['tools']['items']['enum']=[h['tool']]
        fields['tools']['maxItems']=1
    fields['steps']['minItems']={'short':3,'normal':5,'long':7}[d['style']]
    fields['steps']['maxItems']=10
    prompt=('Создай рецепт. JSON. Пиши количества продуктов в поле items строго на ОДНУ порцию, '
            'целыми числами в единицах каталога. Для всей готовки будет '+str(h['servings'])+
            ' порций. Обязательные продукты: '+', '.join(h['required'])+
            '. Максимум на одну порцию по каждому продукту: '+json.dumps(draft['foods'],ensure_ascii=False)+
            '. Необязательные продукты только по необходимости. Не выдумывай цены. '
            'Приборы (коды для tools): '+','.join(draft['gear'])+'. Время до '+str(draft['minutes'])+
            ' мин. steps — конкретные шаги без повторения граммовок. Укажи режим прибора, время и признаки готовности. '
            'Дай выразительное название. '+STYLE[d['style']][0]+'\n'+d['context'][:1000]+
            '\n'+d.get('previous','')[-1300:]+'\nЗадача: '+draft['question'])
    return prompt,schema


def threads(model):
    with tx() as q:
        row=q("SELECT body FROM studio WHERE k=?", 'cpu:'+model).fetchone()
    return int(row[0]) if row else 0


def capacity():
    count=len(os.sched_getaffinity(0)) if hasattr(os,'sched_getaffinity') else os.cpu_count() or 1
    return max(1,min(8,count))


async def calibrate(base,model,live):
    limit=capacity()
    options=sorted({min(n,limit) for n in (4,6,8)})
    results=[]
    async with httpx.AsyncClient(timeout=120,trust_env=False) as client:
        for i,n in enumerate(options):
            rates=[]
            for rep in range(3):
                live[0]=f'Замер {i+1}/{len(options)} · {n} потоков · '+('прогрев' if rep==0 else f'проба {rep}/2')
                req=dict(model=model,keep_alive='30m',stream=False,
                         prompt=f'Опыт {rep}. Составь длинный список из 40 разных овощных блюд по порядку.',
                         options=dict(num_thread=n,num_ctx=4096,temperature=0,seed=12,num_predict=4 if not rep else 48))
                response=await client.post(base+'/api/generate',json=req)
                data=response.raise_for_status().json()
                if not rep:
                    continue
                count=data.get('eval_count',0)
                duration=data.get('eval_duration',0)
                if count<16 or not duration:
                    raise ValueError('Недостаточно данных')
                rates.append(round(count*1e9/duration,2))
            results.append(dict(threads=n,rate=round(median(rates),2)))
    best=max(x['rate'] for x in results)
    chosen=min(x['threads'] for x in results if x['rate']>=best*.97)
    text='\n'.join(f"- {x['threads']} пот. · {x['rate']} ток/с" for x in results)
    return f'**Выбрано потоков — {chosen}**\n'+text,dict(trials=results,chosen=chosen),0


def finish(q,uid,model,kind,stamp,speed,result):
    if kind=='tune':
        q("INSERT INTO studio VALUES(?,?) ON CONFLICT(k) DO UPDATE SET body=excluded.body",
          'cpu:'+model,str(result['chosen']))
    elif speed and kind not in ('warm','unload'):
        m=result.get('metrics',{})
        q("INSERT INTO ai_samples VALUES(?,?,?,?,?,?,?,?)",uid,now(),model,kind,
          (now()-stamp)/1000,m.get('first'),speed,m.get('threads',0))
        q("DELETE FROM ai_samples WHERE id NOT IN (SELECT id FROM ai_samples ORDER BY created DESC LIMIT 200)")


def monitor(q,model):
    rows=q("""SELECT created,kind,seconds,first_token,speed,threads FROM ai_samples
              WHERE model=? ORDER BY created DESC LIMIT 40""",model).fetchall()
    trials=q("""SELECT result FROM ai_queue WHERE owner='family' AND kind='tune'
                AND status='done' AND model=? ORDER BY created DESC LIMIT 1""",model).fetchone()
    return dict(samples=rows,trials=json.loads(trials[0]) if trials else {},capacity=capacity())
