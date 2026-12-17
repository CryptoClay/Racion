// Isolate two JS clients, replace DOM, catalog downloads and the HTTP transport.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
let db={name:'family',revision:0,data:null}
const html=fs.readFileSync('client/index.html','utf8')
const modules=[...html.matchAll(/<script src="([a-zA-Z]+\.js)"/g)].map(m=>({getAttribute:()=>m[1]}))
function client(legacy=null){
 const storage=new Map(), stub={addEventListener(){},remove(){},querySelectorAll:()=>[],showModal(){this.open=true},close(){this.open=false}}
 const document={documentElement:{dataset:{}},addEventListener(){},getElementById:()=>stub,querySelectorAll:()=>[],querySelector:q=>q==='#modules'?{content:{querySelectorAll:()=>modules}}:['.days','#skuQuery','#offersList','#skuList'].includes(q)?null:stub,
   createElement:()=>({}),body:{appendChild(s){
     if(s.src!=='vue.js')run(fs.readFileSync('client/'+s.src,'utf8'))
     s.onload()
   }}}
 const ctx=vm.createContext({document,confirm:()=>true,console,Headers,navigator:{},structuredClone,AbortSignal,innerWidth:1350,
   setInterval(){},addEventListener(){},setTimeout,clearTimeout,scrollTo(){},location:{reload(){ctx.reloaded=true}},
   Vue:{createApp:()=>({mount(){},unmount(){}})},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},localStorage:{getItem:k=>k==="ration2"?legacy:null,setItem(){}},
   fetch:async(url,opt)=>{
    if(url==='/api/studio')return Response.json({goods:{},recipes:{},rev:0,settings:{}})
    if(!url.startsWith('/api/me'))return Response.json({},{status:503})
    if(opt.method==='POST'){
      const input=JSON.parse(opt.body)
      if(input.revision!==db.revision)return Response.json({},{status:409})
      db.data=input.data;db.revision++
    }
    return Response.json(db)
   }})
 ctx.window=ctx
 const run=code=>vm.runInContext(code,ctx)
 run(fs.readFileSync('client/account.js','utf8').split('\naccount.boot().catch')[0])
 return run
}
async function test(){
 const a=client(JSON.stringify({budget:5200})),b=client()
 await a('account.boot()')
 await new Promise(resolve=>setTimeout(resolve,30))
 assert.equal(db.data.budget,5200);const baseline=db.revision;assert.ok(baseline>=1)
 await b('account.boot()')
 await new Promise(resolve=>setTimeout(resolve,30))
 assert.equal(db.revision,baseline,'unchanged client must not write')
 assert.match(a('profile()'),/Аккаунты/)
 assert.match(a('chefAI.page()'),/Меню на 7 дней/)
 assert.ok(!a('chefAI.page()').includes('undefined'))
 assert.match(a('recipeTools(0,-1,1)'),/Подобрать замену/)
 assert.equal(a('chefAI.chatContext("привет, что умеешь?")'),'')
 assert.doesNotMatch(a('chefAI.chatContext("Чем заменить сливки?")'),/Меню:/)
 assert.match(a('chefAI.chatContext("Разбери меню")'),/Меню:/)
 assert.match(a('tabs[8]'),/ИИ-помощник/)
 const example="У меня есть 500 граммов куриного фарша, сыр и ананасы. Хочу приготовить что-нибудь в аэрогриле на два дня, бюджет на докупку 300 рублей."
 const parsed=a('kitchenChat.parse('+JSON.stringify(example)+')')
 assert.equal(a('kitchenChat.intent('+JSON.stringify(example)+')'),'recipe')
 assert.equal(parsed.days,2)
 assert.equal(parsed.tool,'air')
 assert.equal(parsed.budget,300)
 assert.equal(parsed.rows['Куриный фарш'],500)
 assert.equal(Object.keys(parsed.rows).length,3)
 assert.match(a('kitchenChat.markdown("<img> **Шаг**")'),/&lt;img&gt; <strong>Шаг/)
 assert.match(a('kitchenChat.markdown('+JSON.stringify('|А|Б|\n|--|--|\n|а|б|')+')'),/<table>/)
 const job=a(`({brief:{days:2,budget:0},result:{items:{'Куриный фарш':250,'Ананас':50,'Российский сыр':30},time:20,name:'Котлеты',steps:['Смешать','Запечь'],tools:[],breakfast:false}})`)
 a('var testJob='+JSON.stringify(job))
 const cost=a('chefAI.costCard(testJob)')
 assert.match(a('chefAI.recipeCard(testJob)'),/Котлеты/)
 assert.ok(cost.over&&cost.b.cost>0)
 assert.equal(cost.list['Куриный фарш'],500*a('portions(state)'))
 a('state.budget=5555;account.store(state)')
 await a('account.poll()')
 assert.equal(db.data.budget,5555)
 await b('account.poll()')
 assert.ok(b('reloaded'))
 const c=client();await c('account.boot()')
 assert.equal(c('state.budget'),5555)
 a('state.budget=6123;account.store(state)')
 c('state.budget=6500;account.store(state)')
 await a('account.poll()');await c('account.poll()')
 assert.equal(db.data.budget,6123)
 assert.match(c('account.card()'),/Выберите версию/)
 console.log('Sync across clients and conflict OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
