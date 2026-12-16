const fs=require('node:fs'),assert=require('node:assert/strict');
const stub={addEventListener(){}},document={querySelector:q=>stub,documentElement:{dataset:{}}},setInterval=()=>{};
const localStorage={getItem:k=>null};
const code=['catalog','data','engine','extras','week','period','app','market','exclude','priceInput','stock','recipe','planner','life','dash','today','features','import','camera','studio','sync'].map(f=>fs.readFileSync('client/'+f+'.js','utf8')).join('\n').replace(/^startPlanner\(\);.*$/m,'').replace(/^if\(location\.hash.*$/m,'').replace(/^if\('serviceWorker'.*$/m,'');
const account={initial:{catalogSize:1235,custom:[{id:1235,name:'Старый',type:0,items:{Рис:80},time:20,breakfast:false}],notes:{1235:'OK'},plan:[0,1235,2],extras:{0:1235},likes:[1235]}}
eval(code+'\n('+test.toString()+')()')
function test(){
 assert.equal(state.plan[1],3115)
 assert.deepEqual(parseTicket3('Куриная грудка 0,45 кг 225,20'),{k:'Куриная грудка',qty:450,cost:225.2})
 assert.equal(state.notes[3115],'OK')
 const k='Колбаса Омский бекон'
 const v={p:15,f:20,c:2,kcal:248,price:420,pack:350,base:'Варёная колбаса',aisle:'Колбасы и деликатесы',diet:3}
 assert.ok(registerFood(k,v))
 assert.ok(!registerFood('bad"tag',v))
 state.goods={[k]:v}
 assert.ok(alternatives(v.base).includes(k))
 const d=substitute(dishes[1187],v.base,k)
 assert.equal(d.items[k],70)
 assert.ok(excludesFood(d,v.base))
 const mix={items:{[k]:100}};calculate(mix,state)
 assert.equal(mix.kcal,248);assert.equal(mix.cost,42)
 assert.equal(bill(state,{[k]:360}).buy[k],700)
 state.stock[k]=480
 moveLot(state,k,180,false,'2020-01-01')
 moveLot(state,k,200,false,'2099-01-01')
 moveLot(state,k,100,false,'2098-01-01')
 reconcileLots(state)
 assert.equal(usable(k,state),300)
 moveLot(state,k,-130);state.stock[k]-=130;reconcileLots(state)
 assert.equal(usable(k,state),170)
 assert.deepEqual(state.lots[k].map(a=>a.q),[180,170])
 assert.equal(bill(state,{[k]:200}).buy[k],350)
 assert.equal(usable(k,{...state,lots:{},expiry:{}}),350)
 assert.ok(validCopy(state))
 assert.equal(sauceBook.filter(d=>d.name.startsWith('Маринад')).length,60)
 assert.ok(summaryReport().includes('Прогноз'))
 assert.ok(catalog().includes('Итальянские мотивы'))
 console.log('Studio OK')
}
