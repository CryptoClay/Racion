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
        self.assertEqual(self.api.get('/health').json()['recipes'],1148)
        self.assertIn('Рацион 2.1',self.api.get('/').text)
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
