// Ingredients from SQLite. Prices per kilogram and B/F/C per 100 g are estimates.
for(const [k,v] of Object.entries(kitchenGoods)){
 prices[k]=v.price;nutrients[k]=[v.p,v.f,v.c];if(v.pack)packs[k]=v.pack
}
const equipment={pan:'Сковорода',pot:'Кастрюля',air:'Аэрогриль',oven:'Духовка',multi:'Мультиварка',micro:'Микроволновка',grill:'Электрогриль',blend:'Блендер',waffle:'Вафельница',mill:'Кофемолка',cold:'Без нагрева'}
const toolCache=new WeakMap()
function toolsFor(d){
 if(d.tools?.length)return d.tools
 if(toolCache.has(d))return toolCache.get(d)
 const text=(d.steps||[d.recipe||'']).join(' ').toLowerCase()
 const found=[]
 for(const [key,re] of Object.entries({
  air:/аэрогрил/,pan:/сковород|обжар|подрумян|пассер|жарьте|пожар|прожар/,
  pot:/кастрюл|сотейник|отварите|сварите|варите|вскипят|закипания|кипящей воде/,
  multi:/мультивар/,micro:/микроволн|свч/,grill:/электрогрил/,
  blend:/блендер|измельчител/,waffle:/вафельниц/,mill:/кофемол/
 }))if(re.test(text))found.push(key)
 if(/духовк|духовог|духовом/.test(text)||!/аэрогрил|вафельниц|микроволн/.test(text)&&/запек|запеч|выпекайте в форме/.test(text))found.push('oven')
 if(!found.some(t=>['pot','pan','air','oven','grill','multi','waffle','micro'].includes(t))){
 if(/тушите|обжар|прогрейте|разогрейте масло/.test(text))found.push('pan')
 else found.push('cold')
 }
 toolCache.set(d,found);return found
}
const availableTool=(k,s)=>k==='cold'||(Array.isArray(s.gear)?s.gear.includes(k):k==='oven'?!s.noOven:!['air','multi','micro','grill'].includes(k))
const fitsTools=(d,s)=>activeTools(d,s).every(k=>availableTool(k,s))
const foodText=k=>[k,kitchenGoods[k]?.alias||'',kitchenGoods[k]?.aisle==='Сыры'||['Фета','Пармезан'].includes(k)?'сыр':''].join(' ').toLowerCase().replaceAll('ё','е')
const findFood=(k,q)=>q.toLowerCase().trim().replaceAll('ё','е').split(/\s+/).every(w=>foodText(k).includes(w))
function foodFamily(k){
 if(kitchenGoods[k]?.base)return kitchenGoods[k].base; if(/^(Кефир|Молоко|Творог|Сметана|Сливки|Ряженка|Йогурт) [0-9]/.test(k))return k.split(" ")[0]; if(k.includes(" · "))return k.split(" · ")[0];
 if(/^(Курин|Копчёная курица)/.test(k))return 'Курица'
 if(['Говяжий фарш','Тушёнка говяжья'].includes(k))return 'Говядина'
 if(['Фарш из индейки','Ветчина из индейки'].includes(k))return 'Индейка'
 if(/^(Свин|Тушёнка свиная)/.test(k))return 'Свинина'
 if(/^(Тёртые томаты|Томатная паста|Томаты в|Солёные помидоры)/.test(k))return 'Помидоры'
 if(/^(Маринованные|Солёные) огурцы/.test(k))return 'Огурцы'
 if(k==='Квашеная капуста')return 'Капуста'
 if(k==='Сушёный чеснок')return 'Чеснок'
 return k
}
function excludesFood(d,k){
 return k in d.items||Object.keys(d.items).some(p=>Object.hasOwn(kitchenGoods[p]?.ingredients||{},k)||foodFamily(p)===k||p==='Фарш домашний'&&['Говядина','Свинина'].includes(k))
}
const collections3={'Выпечка и вафли':/вафл|печень[ея]|пирог|маффин|запеканк|лепёшк/i,'Напитки':/смузи|коктейл/i,'Десерты':/десерт|пудинг|крем с маскарпоне/i,'Закуски':/бутерброд|тост|сэндвич|хот-дог|ролл/i,'Итальянские мотивы':/пицц|паста|спагетти|фузилли|пенне|песто/i,'Азиатские мотивы':/соба|терияки|фунчоз|удон|вок|карри/i,'Домашняя кухня':/борщ|сырник|греч|тефтел|котлет|оливье|винегрет/i,'Мексиканские мотивы':/кесадиль|чили с|тортиль/i}
function stockMatch(d,s){
 let full=0,all=0,missing=0
 for(const [k,q] of Object.entries(d.items)){
 const n=Math.ceil(q*portions(s)),home=Math.max(0,usable(k,s)-(s.reserve?.[k]||0))
 if(home<n)missing++
 if(kitchenGoods[k]?.aisle==='Специи'||k==='Масло растительное')continue
 all+=n;full+=Math.min(n,home)
 }
 return {ratio:full/Math.max(1,all),missing}
}

// Порции и запасы считаются в граммах, миллилитрах или штуках.
const keys=Object.keys(prices).sort(), unit=k=>k==='Яйца'?1:1000;
const rate=(k,s,store=s.store)=>(s.rates[store][k]??offer(k,s,store)?.rate??prices[k])/unit(k);
function calculate(d,s){
 let macros=[0,0,0],cost=0;
 for(const [k,q] of Object.entries(d.items)){
  cost+=q*rate(k,s);
  nutrients[k].forEach((v,j)=>macros[j]+=v*q/(k==='Яйца'?1:100));
 }
 d.kcal=Math.round(Object.entries(d.items).reduce((a,[k,q])=>a+q*energy(k)/(k==="Яйца"?1:100),0));
 d.macros=macros;d.cost=cost;
}
function portions(s){
 if(!s.house||s.house.length!==s.people)return s.people;
 return s.house.reduce((sum,m)=>sum+([.5,1,1.5,2].includes(+m.servings)?+m.servings:1),0)
}
function add(list,d,n){
 for(const [k,v] of Object.entries(d.items))list[k]=(list[k]||0)+Math.ceil(v*n);
 return list;
}
function usable(k,s){
 if(s.lots?.[k]?.length)return s.lots[k].reduce((n,b)=>n+(!b.date||b.date>=localISO()?b.q:0),0);
 return s.expiry?.[k]&&s.expiry[k]<localISO()?0:s.stock[k]||0
}
function needs(s){
 const list=sauceNeeds(s);
 for(const item of Object.values(s.aiBasket||{}))for(const [k,q] of Object.entries(item.list||{})){
  if(keys.includes(k)&&Number.isSafeInteger(q)&&q>0)list[k]=(list[k]||0)+q
 }
 s.plan.forEach((id,i)=>{if(!s.skips?.includes(i)&&!s.made?.includes(i))add(list,dishes[id],portions(s))});
 for(const id of Object.values(s.extras||{}))if(dishes[id])add(list,dishes[id],portions(s));
 for(const [k,q] of Object.entries(s.reserve||{}))list[k]=(list[k]||0)+q;
 return list;
}
function bill(s,list=needs(s),shop=s.store){
 let buy={},use={},extra={},cost=0,waste=0,used=0;
 for(const [k,q] of Object.entries(list)){
  const r=rate(k,s,shop),home=Math.min(usable(k,s),q),lack=q-home;
  const consumed=Math.min(home,Math.max(0,q-(s.reserve?.[k]||0)));if(consumed){use[k]=consumed;used+=consumed*r}
  const size=packSize(k,s,shop)||1;
  if(lack){
   const b=Math.ceil(lack/size)*size;buy[k]=b;cost+=Math.round(b*r*100);
   if(b>lack){extra[k]=b-lack;waste+=(b-lack)*r}
  }
 }
 return {buy,use,extra,cost:cost/100,waste,used};
}
function group(i,s){
 const n=s.batch[i%3],offset=Math.floor(i/3)%n,start=i-offset*3;
 return Array.from({length:Math.min(n,(s.length||7)-Math.floor(start/3))},(_,j)=>start+3*j);
}
function pool(i,s){
 return dishes.filter(d=>!s.banned?.includes(d.id)&&fitsTools(d,s)&&d.breakfast===(i%3===0)&&d.time<=s.time&&d.type<=s.diet&&Object.keys(d.items).every(k=>(kitchenGoods[k]?.diet||0)<=s.diet)&&!s.avoid.some(k=>excludesFood(d,k))&&!s.house?.some(m=>m.avoid.some(k=>excludesFood(d,k))));
}
// Локальная двухслойная сеть ранжирования. Обучающие примеры строятся
// из каталога, оценок пользователя и текущих запасов, без сетевых запросов.
function train(s){
 const liked=s.likes.map(id=>dishes[id]);
 const fav=new Set(liked.flatMap(d=>Object.keys(d.items)));
 const cols=new Map(keys.map((k,j)=>[k,j+4]));const samples=dishes.map(d=>{
  const food=Object.keys(d.items);
  const x=[[0,1],[1,d.time/60],[2,d.kcal/700],[3,d.type/3],...food.map(k=>[cols.get(k),1])];
  const home=s.useStock===false?0:food.reduce((v,k)=>v+Math.min(1,usable(k,s)/d.items[k]),0)/food.length;
  const overlap=food.filter(k=>fav.has(k)).length/food.length;
  const y=.1+.42*Number(liked.includes(d))+.2*overlap+.18*home+.1*(1-Math.min(1,d.time/s.time));
  return {x,y};
 });
 const init=()=>Math.random()*.4-.2;
 const W=Array.from({length:12},()=>Array.from({length:keys.length+4},init)),V=W.map(init);
 const dot=(a,b)=>b.reduce((t,[i,v])=>t+v*a[i],0);
 function predict({x,y},learn){
  const h=W.map(w=>Math.tanh(dot(w,x))),p=1/(1+Math.exp(-h.reduce((t,v,i)=>t+v*V[i],0)));
  if(learn){
   const delta=.08*(y-p);
   h.forEach((v,i)=>{
    const g=delta*V[i]*(1-v*v);
    x.forEach(([j,a])=>W[i][j]+=g*a);
    V[i]+=delta*v;
   });
  }
  return p;
 }
 for(let epoch=0;epoch<10;epoch++)for(const row of samples)predict(row,true);
 return samples.map(row=>predict(row,false));
}
// Comparable staples, regardless of garnish or title.
function staple(d){
 const a=d.items,n=d.name.toLowerCase();
 if(d.id>=234&&d.remote)return Object.keys(a)[0];
 if(/драники|картофельн/.test(n))return 'Картофель';
 if(/оладьи|панкейки|блинчики|лепёшка/.test(n))return 'Мука';
 if(/омлет|яичница|фриттата|яичный блин/.test(n))return 'Яйца';
 if(/салат из капусты/.test(n))return 'Капуста';
 if(/зелёный салат/.test(n))return 'Салат';
 if(/сэндвич|тост|брускетта|гренки|бутерброд/.test(n))return 'Хлеб';
 return ['Гречка','Пшено','Рис','Спагетти','Овсянка','Чечевица','Гранола','Творог','Йогурт','Картофель','Хлеб','Яйца','Мука'].find(k=>a[k]&&(k!=='Картофель'||a[k]>=150)&&(k!=='Спагетти'||a[k]>=55)&&(k!=='Йогурт'||a[k]>=100))||Object.keys(a)[0]
}
function solve(s){
 const total=(s.length||7)*3;
 const recent=new Set((s.history||[]).filter(h=>Math.abs(new Date(h.start)-new Date(s.start))<=(s.lookback??30)*86400000&&(s.lookback??30)>0).flatMap(h=>h.plan));
 const balance=(s.balance??60)/60;
 const loved=new Set((s.house||[]).flatMap(m=>m.prefer));const priority=dishes.map(d=>Object.keys(d.items).filter(k=>loved.has(k)).length*.85+((s.scores?.[d.id]||3)-3)*1.5-(recent.has(d.id)?1.4*balance:0)+Object.keys(d.items).reduce((a,k)=>a+(s.stock[k]&&s.expiry?.[k]&&s.expiry[k]>=s.start&&(new Date(s.expiry[k])-new Date(s.start))<4*86400000?1.7:0),0));

 const blocks=Array.from({length:total},(_,i)=>group(i,s)).filter((g,i)=>g[0]===i);
 const pools=[pool(0,s).filter(d=>d.style!=="Десерты"),pool(1,s)];pools.push(pools[1]);
 if(pools.some(a=>!a.length))return {error:'Нет подходящих блюд для полного дня. Проверьте технику в профиле, время и исключения.'};
 const fixed=new Map();
 function fits(d,i){
 const dt=atDay(s.start,Math.floor(i/3)),limit=[0,6].includes(dt.getDay())?s.weekendLimit:s.weekLimit;
 return !limit||d.time<=limit;
 }
 for(const g of blocks){
 const ids=new Set(g.filter(i=>s.locked.includes(i)).map(i=>s.plan[i]));
 if(ids.size>1||ids.size&&!pools[g[0]%3].includes(dishes[[...ids][0]]))return {error:'Закреплённые блюда несовместимы с новыми настройками. Снимите закрепление или измените ограничения.'};
 if(ids.size)fixed.set(g[0],dishes[[...ids][0]]);
 }
 blocks.sort((a,b)=>Number(fixed.has(b[0]))-Number(fixed.has(a[0])));
 const scores=s.ai?train(s):dishes.map(()=>0),base=dishes.map(staple);
 const options=pools.map(pool=>new Set(pool.map(d=>base[d.id])).size);
 const protein=dishes.map(d=>['Курица','Говядина','Индейка','Треска','Лосось','Яйца'].find(k=>Object.keys(d.items).some(p=>foodFamily(p)===k)&&(k!=='Яйца'||d.items[k]>=2)));
 const filling=dishes.map(d=>d.name.toLowerCase().split(/ с | со /).slice(1).join(' '));
 const data=dishes.map(d=>Object.entries(d.items)),liked=new Set(s.likes),old=new Set(s.plan);
 const rates={},sizes={};
 for(const k of keys){rates[k]=rate(k,s);sizes[k]=packSize(k,s,s.store)||1}
 function delta(k,q){
 const shortage=Math.max(0,q+(s.reserve?.[k]||0)-usable(k,s)),buy=Math.ceil(shortage/sizes[k])*sizes[k];
 return Math.round(buy*rates[k]*100)/100+(s.eco?.45*(buy-q)*rates[k]:0)
 }
 function conflicts(plan,g,d){
 if(s.variety===false&&!s.maxBase)return false;
 const key=base[d.id],i=g[0],slot=i%3;let occurrences=0;
 if(s.maxBase){
 const same=plan.filter((id,j)=>!g.includes(j)&&j%3===slot&&Math.abs(j-i)<21&&base[id]===key&&group(j,s)[0]===j);
 if(same.length>=s.maxBase)return true;
 }
 if(s.variety===false)return false;
 for(let j=Math.max(0,i-slot-18);j<Math.min(total,i-slot+21);j++){
 const id=plan[j];if(id==null||g.includes(j))continue;
 if(id===d.id)return true;
 if(filling[d.id]&&filling[id]===filling[d.id]&&(j%3===slot||g.some(p=>Math.floor(p/3)===Math.floor(j/3))))return true;
 if(protein[d.id]&&protein[id]===protein[d.id]){
 if(g.some(p=>Math.floor(p/3)===Math.floor(j/3)))return true;
 if(j%3===slot&&(s.batch[slot]>1||g.some(p=>Math.abs(p-j)===3)))return true;
 }
 if(base[id]!==key)continue;
 if(g.some(p=>Math.floor(p/3)===Math.floor(j/3)))return true;
 if(j%3===slot&&(s.batch[slot]>1||Math.abs(j-i)===3||(options[slot]>=4&&++occurrences>=2)))return true;
 }
 return false
 }
 let best=null,low=Infinity,proposal;
 const useful=new Set(dishes.filter(d=>d.id>=1148&&d.id<1235||s.useStock!==false&&stockMatch(d,s).ratio>.65).map(d=>d.id))
 function sample(pool){
 if(pool.length<=110)return pool;
 const offset=Math.floor(Math.random()*pool.length);
 const stride=Math.floor(pool.length/95);
 const result=Array.from({length:95},(_,i)=>pool[(offset+i*stride)%pool.length]);
 for(const d of pool)if(liked.has(d.id)||s.scores?.[d.id]>=4||useful.has(d.id)&&result.length<245)result.push(d);
 return result
 }
 for(let trial=0;trial<(total>42?10:18);trial++){
 const plan=[],used=new Map(),freq=new Map(),list=sauceNeeds(s),slots=[new Map(),new Map(),new Map()];
 const pressure=(s.eco?1.8:.2)+Math.max(0,1-balance)*3+Math.pow(trial/(total>42?9:17),5)*85;
 let value=0;
 for(const g of blocks){
 const i=g[0],slot=i%3,n=g.length*portions(s);
 let pick,top=-Infinity;
 for(const d of fixed.has(i)?[fixed.get(i)]:sample(pools[slot])){
 if(!fixed.has(i)&&(!fits(d,i)||conflicts(plan,g,d)))continue;
 const key=base[d.id],same=slots[slot].get(key)||0;
 let cost=0,fromHome=0,weight=0
 for(const [k,q] of data[d.id]){
 const v=list[k]||0;cost+=delta(k,v+q*n)-delta(k,v)
 if(s.useStock!==false&&s.stock[k]&&kitchenGoods[k]?.aisle!=='Специи'&&k!=='Масло растительное'){
 const left=usable(k,s)-v-(s.reserve?.[k]||0)
 fromHome+=Math.min(q*n,Math.max(0,left))
 }
 weight+=q*n
 }
 const appeal=fromHome/Math.max(1,weight)*6+(s.votes?.[d.id]||0)+priority[d.id]+scores[d.id]*4+(liked.has(d.id)?1:0)+Math.random()*2.5-(used.get(d.id)||0)*3*balance-(old.has(d.id)?.8:0)-(freq.get(key)||0)*.65*balance-same*2.7*balance;
 const deviation=s.cal&&s.target?g.reduce((acc,j)=>{
 const offset=j-j%3;let energy=d.kcal,remaining=0;
 for(let p=offset;p<offset+3;p++)if(p!==j){if(plan[p]!=null)energy+=dishes[plan[p]].kcal;else remaining++}
 return acc+Math.abs(energy-s.target*(1-remaining/3))/(remaining?240:95);
 },0)/g.length:0;
 const rank=appeal-pressure*cost/(100*n)-deviation;
 if(rank>top){top=rank;pick={d,appeal}}
 }
 if(!pick)break;
 const {d,appeal}=pick,key=base[d.id];
 add(list,d,n);value+=appeal;
 used.set(d.id,(used.get(d.id)||0)+1);freq.set(key,(freq.get(key)||0)+1);
 slots[slot].set(key,(slots[slot].get(key)||0)+1);
 for(const j of g)plan[j]=d.id
 }
 if(plan.filter(id=>id!=null).length!==total)continue;
 const prev=bill({...s,plan});
 if(prev.cost<low){low=prev.cost;proposal=plan}
 if(s.target&&s.cal)for(let k=0;k<total;k+=3)value-=Math.abs(sum(plan.slice(k,k+3),'kcal')-s.target)/50;
 if(s.eco)value-=(prev.cost+prev.waste-prev.used*.3)/35;
 if(prev.cost<=s.budget&&(!best||value>best.value))best={plan,value}
 }
 if(!proposal)return {error:'Не удалось составить меню без повторов. Проверьте рабочий график, увеличьте время готовки, выберите готовку на несколько дней или отключите «Разные блюда».'};
 if(best&&s.cal&&s.target){
 for(let pass=0;pass<2;pass++)for(const g of blocks){
 const i=g[0];if(fixed.has(i))continue;
 const distance=plan=>g.reduce((v,j)=>{const a=j-j%3;return v+Math.abs(sum(plan.slice(a,a+3),'kcal')-s.target)},0);
 const start=best.plan;
 let score=distance(start);
 for(const d of sample(pools[i%3])){
 if(d.id===start[i]||!fits(d,i)||conflicts(start,g,d))continue;
 const plan=start.slice();g.forEach(j=>plan[j]=d.id);
 const repeat=start.some((id,j)=>!g.includes(j)&&j%3===i%3&&base[id]===base[d.id]);
 const loss=distance(plan)+(repeat?100:0)+(liked.has(start[i])?25:0)+(old.has(d.id)?30:0);
 if(loss>=score)continue;
 const cost=bill({...s,plan}).cost;
 if(cost<=s.budget&&(!s.eco||cost<=bill({...s,plan:start}).cost)){best.plan=plan;score=loss}
 }
 }
 }
 return best||{proposal,low,error:'Не удалось уложиться в бюджет. Самый дешёвый найденный вариант — '+rub(low)+'. Измените ограничения или проверьте запасы.'}
}
// Alternative methods are explicit, not temperature conversions.
const otherMethods={
 1151:{grill:['Разрежьте грудку на пласты толщиной до 2 см и обсушите.','Смешайте масло, соль, паприку и чеснок, смажьте филе.','Разогрейте контактный электрогриль на режиме для птицы. Разложите филе без нахлёста.','Закройте гриль, начните проверку через 6 минут. Продолжайте готовить до 74 °C внутри самого толстого куска.']},
 1155:{multi:['Нашинкуйте капусту и лук. Включите режим «Жарка» без крышки.','Обжарьте говяжий фарш с луком 7–9 минут, разбивая комочки.','Перемешайте с пастой, солью и кориандром. Добавьте капусту и воду по инструкции прибора.','Выберите «Тушение» без давления на 20 минут. При необходимости продолжайте до мягкости капусты и температуры фарша не ниже 71 °C.']},
 1165:{multi:['Промойте гречку и переложите в чашу.','Добавьте воду по меткам для крупы и включите программу «Гречка» или «Крупы».','Пока идёт программа, слейте маринад с грибов, измельчите лук и укроп.','После сигнала разрыхлите гречку, добавьте грибы, масло, лук и укроп.']},
 1170:{grill:['Обсушите нарезанные огурцы и нарежьте гауду.','Соберите сэндвич из хлеба, сыра, ветчины и огурцов.','Смажьте хлеб снаружи сливочным маслом, разогрейте электрогриль.','Готовьте на режиме для сэндвичей примерно 3–5 минут до расплавления сыра.'],micro:['Нарежьте огурцы и обсушите их.','Смажьте хлеб маслом и выложите ветчину, огурцы и гауду.','Положите открытые бутерброды на тарелку для СВЧ без металлического декора.','Прогревайте при 600 Вт отрезками по 20 секунд, пока не расплавится сыр. Корочка при таком способе не образуется.']}
}
function methodOptions(d){
 const primary=toolsFor(d)
 return [primary,...Object.keys(otherMethods[d.id]||{}).map(k=>[k])]
}
function activeTools(d,s){
 const opts=methodOptions(d)
 return opts.find(t=>t[0]===s.methods?.[d.id]&&t.every(k=>availableTool(k,s)))||opts.find(t=>t.every(k=>availableTool(k,s)))||opts[0]
}
function cookingSteps(d){
 return otherMethods[d.id]?.[activeTools(d,state)[0]]||d.steps||[d.recipe]
}
function variants(d,i){
 if(!otherMethods[d.id])return ''
 const active=activeTools(d,state)[0]
 return `<div class="kitchenTools">${methodOptions(d).map(([k])=>`<button class="${active===k?'tint':'plain'}" ${!availableTool(k,state)?'disabled':''} onclick="state.methods={...state.methods,[${d.id}]:'${k}'};render();details(${d.id},${i})">${equipment[k]}</button>`).join('')}</div><small>Включить прибор можно в профиле. Время ориентировочное и зависит от режима.</small>`
}

// Соусы добавляются в общие покупки отдельно от приёмов пищи.
function sauceItems(d,grams){
 return Object.fromEntries(Object.entries(d.items).map(([k,q])=>[k,Math.max(1,Math.round(q*grams/d.grams))]))
}
function sauceNeeds(s){
 const total={}
 for(const d of sauceBook){
  const grams=s.sauces?.[d.id]
  if(Number.isInteger(grams)&&grams>0&&grams<=2000)add(total,{items:sauceItems(d,grams)},1)
 }
 return total
}

function energy(k){
 const [p,f,c]=nutrients[k]
 return kitchenGoods[k]?.kcal??(4*p+9*f+4*c)
}
function safeFood(k){return typeof k==='string'&&/^[а-яёa-z0-9][а-яёa-z0-9 .,%()«»·+–-]{0,79}$/iu.test(k)&&!(k in Object.prototype)}
function registerFood(k,v){
 if(!safeFood(k)||!v||![v.p,v.f,v.c,v.kcal,v.price,v.pack].every(x=>Number.isFinite(x)&&x>=0)||!safeFood(v.aisle))return false
 if(!keys.includes(k)){keys.push(k);keys.sort((a,b)=>a.localeCompare(b,'ru'))}
 kitchenGoods[k]=v;prices[k]=v.price;nutrients[k]=[v.p,v.f,v.c];packs[k]=v.pack
 return true
}
function moveLot(s,k,delta,waste=false,date='',zone='Холодильник'){
 s.lots??={}
 const a=s.lots[k]??=[]
 if(delta>0)a.push({q:delta,date,zone})
 a.sort((x,y)=>(x.date||'z').localeCompare(y.date||'z'))
 for(const b of a){
  if(delta>=0)break
  if(!waste&&b.date&&b.date<localISO())continue
  const n=Math.min(-delta,b.q);b.q-=n;delta+=n
 }
 s.lots[k]=a.filter(b=>b.q>0)
}
function reconcileLots(s){
 for(const [k,a] of Object.entries(s.lots||{})){
  const q=s.stock[k]||0
  if(!q){delete s.lots[k];delete s.expiry[k];continue}
  const diff=q-a.reduce((v,b)=>v+b.q,0)
  moveLot(s,k,diff,true)
  const rows=s.lots[k]
  s.expiry[k]=rows[0]?.date||''
  s.zones[k]=[...new Set(rows.map(b=>b.zone))].join(' · ')
 }
}
function substitute(d,old,k){
 const items={...d.items};items[k]=items[old];delete items[old]
 const type=Math.max(d.type,kitchenGoods[k]?.diet||0)
 const steps=(d.steps||[d.recipe]).map(t=>t.replace(new RegExp(old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),()=>k))
 if(['Рис','Рис басмати','Рис жасмин','Рис длиннозёрный','Макароны','Пенне','Рожки','Фузилли'].includes(old))steps.unshift('Для нового сорта используйте время варки и объём воды с упаковки.')
 if(['Гауда','Моцарелла','Чеддер','Голландский сыр','Эдам','Маасдам','Российский сыр'].includes(old))steps.unshift('Натрите сыр и добавляйте понемногу, проверяя плавление. Посолите после добавления сыра.')
 steps.unshift('Замена «'+old+'» → «'+k+'». Во всех шагах используйте новый продукт. Проверьте соль и время по упаковке.')
 return {name:d.name.slice(0,42)+' · '+k,time:d.time,items,steps,breakfast:d.breakfast,type,tools:toolsFor(d)}
}
