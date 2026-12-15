const fs=require('node:fs'),assert=require('node:assert/strict');
const stub={addEventListener(){}},document={querySelector:q=>stub,documentElement:{dataset:{}}},setInterval=()=>{};
const localStorage={getItem:k=>null};
const code=['catalog','data','engine','extras','week','period','app','market','exclude','priceInput','stock','recipe','planner','life','dash','today','features','import','camera','sync'].map(f=>fs.readFileSync('client/'+f+'.js','utf8')).join('\n').replace(/^startPlanner\(\);.*$/m,'').replace(/^if\(location\.hash.*$/m,'').replace(/^if\('serviceWorker'.*$/m,'');
const account={initial:{catalogSize:1148,custom:[{id:1148,name:'Личный',type:0,items:{Рис:80},time:20,breakfast:false}],notes:{1148:'OK'},plan:[0,1148,2],extras:{0:1148},likes:[1148]}}
eval(code+'\n('+test.toString()+')()')
function test(){
 assert.equal(builtInCount,1235)
 assert.equal(keys.length,228)
 assert.equal(sauceBook.length,12)
 assert.deepEqual(Object.values(foodCategories()).flat().sort(),keys)
 for(const k of keys)assert.ok([...dishes.slice(0,builtInCount),...sauceBook].some(d=>k in d.items),k)
 for(const d of [...dishes,...sauceBook]){
  calculate(d,state)
  assert.ok(d.kcal>0&&Number.isFinite(d.cost),d.name)
  if(d.id>=1148&&d.remote){
   assert.ok(d.tools.every(k=>equipment[k]),d.name)
   for(const k of Object.keys(d.items))assert.ok(d.type>=(kitchenGoods[k]?.diet??(['Курица','Говядина','Индейка'].includes(k)?3:0)),d.name)
  }
 }
 assert.equal(state.plan[1],builtInCount)
 assert.equal(state.extras[0],builtInCount)
 assert.equal(state.notes[builtInCount],'OK')
 assert.ok(findFood('Тёртые томаты','томаты тертые'))
 assert.ok(findFood('Куриная грудка','куриное филе'))
 assert.equal(ingredientStep('Соль'),1)
 assert.equal(fitsTools(dishes[1173],state),false)
 assert.ok(fitsTools(dishes[1173],{gear:['air']}))
 assert.ok(!fitsTools(dishes[2],{noOven:true}))
 assert.ok(!pool(1,{...state,avoid:['Курица']}).includes(dishes[1148]))
 const s={...state,stock:{'Куриный фарш':180},plan:[1148],extras:{},pack:false}
 assert.equal(bill(s).use['Куриный фарш'],180)
 assert.equal(stockMatch(dishes[1],s).ratio,0)
 assert.ok(stockMatch(dishes[1148],s).ratio>0)
 assert.equal(stockMatch(dishes[1148],{...s,expiry:{'Куриный фарш':'2001-01-01'}}).ratio,0)
 assert.equal(stockMatch(dishes[1148],{...s,reserve:{'Куриный фарш':180}}).ratio,0)
 const mix={...s,sauces:{0:200},stock:{Сметана:100}}
 assert.equal(needs(mix).Сметана,170)
 assert.equal(bill(mix).buy.Сметана,70)
 assert.equal(needs(mix).Чеснок,14)
 assert.ok(catalog().includes('Домашние соусы'))
 console.log('Kitchen OK')
}
