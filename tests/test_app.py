import json, os, tempfile, unittest, secrets, time
from types import SimpleNamespace
from unittest.mock import patch
from fastapi.testclient import TestClient
folder=tempfile.TemporaryDirectory()
pwd=secrets.token_hex(18)
os.environ.update(RATION_PASSWORD=pwd,DATA_DIR=folder.name,DATABASE_URL="",MEMBERS="alex:"+pwd,OLLAMA_URL="")
from main import app
from bot import receive
from storage import refresh
class TestApp(unittest.TestCase):
    def setUp(self):
        self.api=TestClient(app)
        self.assertEqual(self.api.post("/api/login",json=dict(name="family",password=pwd)).status_code,200)
    def test_auth(self):
        self.assertEqual(TestClient(app).get('/api/home').status_code,401)
        self.assertEqual(TestClient(app).get('/api/sync').status_code,401)
        self.assertEqual(self.api.get('/health').json()['recipes'],3115)
        self.assertIn('Рацион 3.2',self.api.get('/').text)
        self.assertIn(self.api.get('/api/ask').status_code,(404,405))
        self.assertEqual(self.api.post('/api/ask',json={'question':'test','menu':''}).status_code,503)
    def test_copies(self):
        for i in range(7):
            self.assertEqual(self.api.post('/api/sync',json={'version':i,'payload':'v1.test'}).status_code,200)
        self.assertEqual(self.api.post('/api/sync',json={'version':3,'payload':'v1.test'}).status_code,409)
        self.assertEqual(self.api.get('/api/sync?v=1').status_code,404)
        self.assertEqual(self.api.get('/api/sync?v=7').json()['payload'],'v1.test')
        self.assertEqual(len(self.api.get('/api/sync').json()['versions']),5)
    def test_household(self):
        d=self.api.get('/api/home').json()
        def edit(action,key='',value='',stock={}):
            r=self.api.post('/api/home',json=dict(action=action,revision=d['revision'],key=key,value=value,stock=stock))
            self.assertEqual(r.status_code,200,r.text)
            d.update(r.json())
        rev=d['revision']
        edit('add',value='Крупа')
        self.assertEqual(self.api.post('/api/login',json=dict(name='alex',password=pwd)).status_code,200)
        self.assertEqual(self.api.post('/api/home',json=dict(action='add',revision=rev,value='late')).status_code,409)
        self.assertEqual(self.api.post('/api/admin/refresh',json={}).status_code,403)
        k=d['items'][0]['id'];edit('toggle',key=k)
        self.assertTrue(d['items'][0]['done'])
        edit('delete',key=k)
        edit('vote','3')
        self.assertEqual(d['votes']['3'],['alex'])
        edit('duty','2026-12-14','family')
        edit('stock',stock={'Яйца':3})
        self.assertEqual(self.api.get('/api/home').json()['stock'],{'Яйца':3})
    def test_telegram(self):
        msg={'update_id':5,'message':{'chat':{'id':4,'type':'private'},'text':'/add Тыква'}}
        self.assertIsNone(receive(msg,'3'))
        msg['update_id']=6
        self.assertEqual(receive(msg,'4'),'Добавлено')
        self.assertIsNone(receive(msg,'4'))
    def test_feed_and_history(self):
        self.assertEqual(self.api.get('/api/omsk?group=no').status_code,400)
        sample={'products':[dict(k='Рис',i=0,rate=135),dict(k='Рис',i=0,rate=99)]}
        with patch("storage.subprocess.run",return_value=SimpleNamespace(stdout=json.dumps(sample))) as proc:
            for i in range(2):self.assertEqual(self.api.get('/api/omsk?group=0').json(),sample)
            self.assertEqual(proc.call_count,1)
        self.assertEqual(self.api.get('/api/history?product=Рис').json()[0][2],99)
    def test_ocr(self):
        r=self.api.post('/api/ocr',headers={'Content-Type':'application/octet-stream'},content=b'not an image')
        self.assertEqual(r.status_code,422)
    def test_origin(self):
        self.assertEqual(self.api.post('/api/home',headers={'sec-fetch-site':'cross-site'},json={}).status_code,403)

    def test_accounts(self):
        anon=TestClient(app)
        self.assertEqual(anon.get('/',follow_redirects=False).status_code,303)
        for url in ['/api/me','/api/catalog','/recipes.sqlite','/index.html/','/app.js']:
            self.assertEqual(anon.get(url).status_code,401)
        self.assertEqual(anon.post('/api/login',json=dict(name='family',password='wrong')).status_code,401)
        self.assertEqual(anon.post('/api/login',headers={'origin':'https://other.invalid'},json=dict(name='family',password=pwd)).status_code,403)
        payload=dict(name='testuser',password=pwd,action='create')
        self.assertEqual(self.api.post('/api/accounts',json=payload).status_code,200)
        for c in [anon,second:=TestClient(app)]:
            r=c.post('/api/login',json=payload)
            self.assertIn('HttpOnly',r.headers['set-cookie'])
            self.assertEqual(c.get('/api/accounts').status_code,403)
        v={'revision':0,'data':{'plan':[1,2,3],'custom':[]}}
        self.assertEqual(anon.post('/api/me',json=v).status_code,200)
        self.assertEqual(second.post('/api/me',json=v).status_code,409)
        self.assertEqual(second.get('/api/me').json()['data'],v['data'])
        self.assertIsNone(self.api.get('/api/me').json()['data'])
        self.assertEqual(self.api.post('/api/me',headers={'X-Ration-User':'testuser'},json=v).status_code,401)
        self.assertEqual(anon.post('/api/password',json=dict(current=pwd,password=pwd+'abc')).status_code,200)
        self.assertEqual(second.get('/api/me').status_code,401)
        self.assertEqual(anon.post('/api/login',json=dict(name='testuser',password=pwd+'abc')).status_code,200)
        self.assertEqual(self.api.post('/api/accounts',json=dict(name='testuser',action='disable')).status_code,200)
        self.assertEqual(anon.get('/api/me').status_code,401)
        self.assertEqual(self.api.post('/api/logout',json={}).status_code,200)
        self.assertEqual(self.api.get('/api/me').status_code,401)
    def test_domain_and_throttle(self):
        domain=TestClient(app,base_url='https://racion.qqsky.ru')
        headers={'Origin':'https://racion.qqsky.ru','Sec-Fetch-Site':'same-origin'}
        r=domain.post('/api/login',json=dict(name='family',password=pwd,remember=True),headers=headers)
        self.assertIn('Secure',r.headers['set-cookie'])
        self.assertIn('Max-Age=2592000',r.headers['set-cookie'])
        self.assertEqual(domain.get('/api/me').status_code,200)
        for i in range(8):
            self.assertEqual(domain.post('/api/login',json=dict(name='unknown',password='wrong')).status_code,401)
        self.assertEqual(domain.post('/api/login',json=dict(name='unknown',password='wrong')).status_code,429)

    def test_studio(self):
        self.assertEqual(self.api.get('/admin').status_code,200)
        invite=self.api.post('/api/invite',json={}).json()['token']
        other=TestClient(app)
        profile=dict(name='guest3',password=pwd,token=invite)
        self.assertEqual(other.post('/api/join',json=profile).status_code,200)
        self.assertEqual(other.post('/api/join',json=dict(profile,name='another')).status_code,403)
        self.assertEqual(other.post('/api/login',json=profile).status_code,200)
        self.assertEqual(other.get('/admin').status_code,403)
        self.assertEqual(other.post('/api/invite',json={}).status_code,403)
        rev=self.api.get('/api/studio').json()['rev']
        args=dict(kind='goods',key='Сыр пробный',rev=rev,value=dict(aisle='Сыры',p=21,f=24,c=0,kcal=300,price=600,pack=120,diet=1))
        self.assertEqual(other.post('/api/studio',json=args).status_code,403)
        self.assertEqual(self.api.post('/api/studio',json=args).status_code,200)
        self.assertEqual(self.api.post('/api/studio',json=args).status_code,409)
        self.assertIn('Сыр пробный',other.get('/api/studio').json()['goods'])
        self.assertEqual(other.post('/api/push',json={'endpoint':'http://localhost/'}).status_code,422)
        self.assertEqual(other.get('/api/admin/system').status_code,403)
        self.assertEqual(self.api.get('/api/admin/system').status_code,200)
        self.assertEqual(other.post('/api/draft',json=dict(foods={'Рис':2},minutes=25,gear=['pot'],question='рис')).status_code,503)
        self.assertEqual(other.get('/offline.html').status_code,200)
        self.assertEqual(self.api.get('/icon512.png').status_code,200)

    def test_draft_validation(self):
        body=dict(foods={'Рис':90},minutes=25,gear=['pot'],question='рис')
        with patch.dict(os.environ,{'OLLAMA_URL':'http://local.invalid'}),patch('urllib.request.urlopen') as contact:
            def ask(items):
                data=json.dumps(dict(items=items,name='Каша',steps=['Вскипятить воду','Сварить рис'],time=20,breakfast=True,tools=['pot']))
                contact.return_value.__enter__.return_value.read.return_value=json.dumps({'response':data})
                return self.api.post('/api/draft',json=body).status_code
            self.assertEqual(ask({'Рис':65}),200)
            self.assertEqual(ask({'Картофель':40}),502)
            self.assertEqual(ask({'Рис':-1}),502)

class TestAssistant(unittest.TestCase):
    def setUp(self):
        import httpx
        from storage import tx
        from src import assistant
        self.ai=assistant
        with tx(True) as q:
            q("DELETE FROM ai_queue")
        self.api=TestClient(app)
        self.other=TestClient(app)
        for c,name in [(self.api,'family'),(self.other,'alex')]:
            self.assertEqual(c.post('/api/login',json=dict(name=name,password=pwd)).status_code,200)
        self.enterContext(patch.dict(os.environ,dict(OLLAMA_URL='http://ollama',OLLAMA_MODEL='gemma3:4b')))
        self.calls=[]
        self.answer='Готово'
        def respond(req):
            if req.url.path in ('/api/tags','/api/ps'):
                return httpx.Response(200,json={'models':[dict(name='gemma3:4b',size=3000)]})
            self.calls.append(json.loads(req.content))
            if self.calls[-1].get('stream') is False and 'num_thread' in self.calls[-1].get('options',{}):
                n=self.calls[-1]['options']['num_thread']
                return httpx.Response(200,json=dict(eval_count=48,eval_duration={4:6,6:4,8:5}[n]*10**9))
            lines=[dict(response=self.answer[:2]),dict(response=self.answer[2:]),dict(done=True,eval_count=4,eval_duration=10**9)]
            return httpx.Response(200,text='\n'.join(map(json.dumps,lines)))
        client=httpx.AsyncClient
        self.enterContext(patch.object(httpx,'AsyncClient',lambda **kw:client(transport=httpx.MockTransport(respond),**kw)))

    def submit(self,kind='chat',**data):
        x=self.api.post('/api/ai',json=dict(kind=kind,title='Вопрос',**data))
        self.assertEqual(x.status_code,200,x.text)
        return x.json()

    def process(self):
        import asyncio
        row=self.ai.claim()
        self.assertIsNotNone(row)
        self.assertIsNone(self.ai.claim())
        asyncio.run(self.ai.run(row))
        return next(v for v in self.ai.history(row[1]) if v['id']==row[0])

    def test_dialog(self):
        root=self.submit(style='short')['id']
        self.answer='Куриные котлеты'
        self.process()
        self.assertNotEqual(self.other.post('/api/ai',json=dict(kind='chat',title='Как?',parent=root)).status_code,200)
        self.submit(parent=root,style='long',regenerate=True)
        child=self.process()
        self.assertEqual(child['root'],root)
        self.assertIn(self.answer,self.calls[-1]['prompt'])
        self.assertGreater(self.calls[-1]['options']['seed'],0)
        self.assertGreater(self.calls[-1]['options']['num_predict'],self.calls[-2]['options']['num_predict'])

    def test_air_recipe(self):
        items={'Куриный фарш':250,'Российский сыр':30,'Ананас':50}
        brief=dict(days=2,budget=300,servings=2,tool='air',required=list(items),onhand={'Куриный фарш':500})
        draft=dict(question='На два дня',foods=items,gear=['air'],minutes=40)
        self.submit('recipe',draft=draft,brief=brief)
        recipe=dict(items=items,name='Котлеты',steps=['Смешать','Слепить','Запечь','Проверить','Подать'],time=30,breakfast=False,tools=['air'])
        self.answer=json.dumps(recipe)
        self.assertEqual(self.process()['result']['items'],items)
        self.assertEqual(self.calls[-1]['format']['properties']['items']['required'],list(items))
        self.submit('recipe',draft=draft,brief=brief,regenerate=True)
        self.answer=json.dumps(dict(recipe,items={'Ананас':50}))
        self.assertEqual(self.process()['status'],'failed')

    def test_tuning(self):
        data=dict(model='gemma3:4b',mode='tune')
        self.assertNotEqual(self.other.post('/api/admin/ai',json=data).status_code,200)
        with patch('src.chef.capacity',return_value=8):
            self.assertEqual(self.api.post('/api/admin/ai',json=data).status_code,200)
            self.assertEqual(self.process()['result']['chosen'],6)
        self.submit()
        self.process()
        self.assertEqual(self.calls[-1]['options']['num_thread'],6)
        self.assertTrue(self.api.get('/api/admin/ai').json()['samples'])
        self.assertEqual(self.api.post('/api/admin/ai',json=dict(data,mode='auto')).status_code,200)

    def test_fast_chat(self):
        uid=self.api.post('/api/ai',json=dict(kind='chat',title='привет, что умеешь?')).json()['id']
        self.assertEqual(self.ai.history('family')[0]['status'],'done')
        self.assertIsNone(self.ai.claim())
        self.assertFalse(self.ai.is_help('Привет, что умеешь приготовить из риса?'))
        self.submit(parent=uid)
        item=self.process()
        self.assertEqual(len(self.calls),1)
        self.assertIsNotNone(item['result']['metrics']['first'])
        self.assertEqual(item['result']['metrics']['generate'],1)

    def test_owner_cache_lease_cancel(self):
        from storage import tx
        uid=self.submit()['id']
        self.assertEqual(self.submit()['id'],uid)
        self.assertEqual(self.other.get('/api/ai').json()['jobs'],[])
        self.assertEqual(self.other.get('/api/ai/stream/'+uid).status_code,404)
        self.other.post('/api/ai/remove/'+uid,json={})
        self.assertEqual(self.other.get('/api/admin/ai').status_code,403)
        self.assertEqual(self.other.post('/api/admin/ai',json=dict(mode='warm',model='gemma3:4b')).status_code,403)
        self.ai.claim()
        with tx(True) as q:
            q("UPDATE ai_queue SET pulse=0")
        item=self.process()
        self.assertEqual(item['answer'],'Готово')
        self.assertEqual(item['speed'],4)
        self.assertTrue(self.submit()['cached'])
        self.assertEqual(self.api.get('/api/ai/stream/'+uid).json()['status'],'done')
        self.assertEqual(len(self.calls),1)
        self.submit(parent=uid)
        row=self.ai.claim()
        self.api.post('/api/ai/remove/'+row[0],json={})
        self.assertFalse(self.ai.report(row[0],row[-1],'late'))
        self.assertEqual(len(self.ai.history('family')),1)

    def test_actions(self):
        self.submit('describe',dish=1)
        self.assertEqual(self.process()['result']['dish'],1)
        self.submit('swap',options=['Эдам → Гауда'])
        self.answer=json.dumps(dict(number=1,reason='Вкус'))
        self.assertEqual(self.process()['result']['choice'],'Эдам → Гауда')
        draft=dict(question='ужин',foods={'Рис':80},gear=['pot'],minutes=25)
        recipe=dict(items={'Рис':60},name='Каша',steps=['Вскипятить воду','Сварить рис'],time=20,breakfast=True,tools=['pot'])
        self.submit('recipe',draft=draft)
        self.answer=json.dumps(recipe)
        self.assertEqual(self.process()['result'],recipe)
        self.submit('recipe',draft=dict(draft,foods={'Рис':5}))
        self.assertEqual(self.process()['status'],'failed')

    def test_monitor_and_vision(self):
        import io
        from PIL import Image
        from storage import tx
        self.assertEqual(self.api.get('/api/admin/ai').json()['models'],['gemma3:4b'])
        self.assertEqual(self.api.post('/api/admin/ai',json=dict(mode='warm',model='unknown')).status_code,422)
        for mode in ('warm','unload'):
            self.api.post('/api/admin/ai',json=dict(mode=mode,model='gemma3:4b'))
            self.assertEqual(self.process()['status'],'done')
        self.assertEqual(self.calls[-1]['keep_alive'],0)
        f=io.BytesIO()
        Image.new('RGB',(16,16)).save(f,'PNG')
        send=lambda b:self.api.post('/api/ai/photo',content=b,headers={'content-type':'application/octet-stream'})
        self.assertEqual(send(b'bad').status_code,422)
        uid=send(f.getvalue()).json()['id']
        self.answer=json.dumps(dict(items=['Груша']))
        self.assertEqual(self.process()['result']['items'],['Груша'])
        self.assertTrue(self.calls[-1]['images'])
        with tx() as q:
            self.assertEqual(q('SELECT body FROM ai_queue WHERE id=?',uid).fetchone()[0],'{}')

    def test_week(self):
        from storage import tx
        with tx(True) as q:
            q("UPDATE accounts SET doc=? WHERE name='family'",json.dumps(dict(
                budget=30000,time=40,batch=[1,2,3],plan=[0,1,2],custom=[],avoid=['Рис'])))
        self.submit('week',offers={'Гречка':[90,800]})
        self.answer=json.dumps(dict(number=1,reason='Разнообразие'))
        job=self.process()
        self.assertEqual(job['status'],'done',job)
        p=job['result']['plan']
        self.assertEqual(len(p),21)
        self.assertEqual(p[2],p[8])
        self.assertEqual(p[1],p[4])
        self.assertGreater(job['result']['cost'],0)
        self.assertTrue(self.calls[0]['stream'])


    def test_worker_lifecycle(self):
        import asyncio
        # Simulate the pause between tokens on a CPU-only server.
        from unittest.mock import patch
        async def token_stream(row,live):
            if row[2]=='warm':
                return 'warm',{},0
            live[0]='При'
            await asyncio.sleep(1.7)
            return 'Привет',{},4
        with patch.object(self.ai,'execute',token_stream), TestClient(app) as client:
            client.post('/api/login',json=dict(name='family',password=pwd))
            uid=client.post('/api/ai',json=dict(kind='chat',title='Тест очереди')).json()['id']
            for _ in range(60):
                if self.ai.history('family')[0]['answer']:
                    break
                time.sleep(.1)
            lines=client.get('/api/ai/stream/'+uid).text.splitlines()
            self.assertEqual(json.loads(lines[0])['answer'],'При')
            self.assertEqual(json.loads(lines[-1])['answer'],'Привет')
            self.assertEqual(self.ai.history('@boot')[0]['status'],'done')
