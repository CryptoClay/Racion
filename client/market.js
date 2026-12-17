let wideSearch=false;
const productsByName=[new Map(),new Map(),new Map()];
function indexPrices(i){
 const map=productsByName[i];
 map.clear();
 for(const a of shelfRows.concat(moreRows[i]))if(a.i===i&&!map.has(signature(a)))map.set(signature(a),a);
}
let shelfRows=[],lookup=[{},{},{}],filterBuy=0,refreshMiss=0;
const signature=a=>[a.name,a.size,a.store].join('|');
const baseName=u=>u==='г'?'кг':u==='мл'?'л':'шт.';
function offer(k,s,i){
 if(s.rates[i][k]!=null)return;
 const enabled=typeof account!=='undefined'?account.shared?.settings:null;const now=Date.now(),pricesForKey=enabled?.omsk===false?undefined:s.city==='omsk'?lookup[i][k]:undefined,saved=s.city==='omsk'&&s.picks?.[i+'-'+k];
 const specific=saved&&(productsByName[i].get(saved)||s.chosenGoods?.[i+'-'+k]);
 if(specific?.until>now&&specific.unitName===unitName(k))return specific;
 const normal=pricesForKey?.find(a=>a.until>now);
 const promo=enabled?.catalog!==false&&feed.city===s.city&&feed.rows?.[i]?.items?.[k];
 return s.discounts!==false&&promo?.until>now&&(!normal||promo.rate<normal.rate)?promo:normal;
}
async function fetchRegular(city,force,id){
 if(city!=='omsk')return;
 let missed=0;
 const groups=await Promise.all([0,1,2,'veg'].map(async group=>{
 const key='omsk-v8-'+group;
 let cached;
 try{cached=JSON.parse(localStorage.getItem(key))}catch{}
 if(!force&&cached?.at>Date.now()-21600000)return cached.products;
 try{
 const r=await fetch('/api/omsk?group='+group,{cache:'no-store',signal:AbortSignal.timeout(42000)});
 const data=await r.json();
 if(!r.ok||!data.products?.length)throw Error();
 try{localStorage.setItem(key,JSON.stringify(data))}catch{}
 return data.products;
 }catch{missed++;return cached?.products||[]}
 }));
 if(seq!==id)return;
 refreshMiss=missed;

 lookup=[{},{},{}];
 const seen=new Set();
 shelfRows=groups.flat().filter(a=>a.until>Date.now()).sort((a,b)=>a.rate-b.rate).filter(a=>{
 const id=a.i+signature(a);
 if(seen.has(id))return false;
 seen.add(id);
 if(keys.includes(a.k)&&a.unitName===unitName(a.k))(lookup[a.i][a.k]??=[]).push(a);
 return true;
 });
 stores.forEach((_,i)=>indexPrices(i));



}
const source=(k,i)=>state.rates[i][k]!=null||state.goods?.[k]?2:offer(k,state,i)?.cat?0:offer(k,state,i)?1:3;
const labelsPrice=['Каталог','Акции','Свои цены','Оценка'];
const coverage=(items,i)=>items.filter(k=>source(k,i)<2).length;
const available=()=>state.city==='omsk'?shelfRows.filter(a=>a.i===state.store&&a.until>Date.now()):[];
const roundSum=(k,buy)=>Math.round(buy[k]*rate(k,state)*100)/100;
let shopQuery='',foldedAisles=new Set()
function shopping(){
 const {buy,use,cost}=bill(state),items=Object.keys(buy),i=state.store,n=items.length,done=items.filter(k=>state.checked.includes(k)).length
 const buckets=labelsPrice.map((_,j)=>items.filter(k=>source(k,i)===j))
 const diff=state.budget-cost
 const paid=items.filter(k=>state.checked.includes(k)).reduce((s,k)=>s+roundSum(k,buy),0)
 const tools=`<select aria-label="Город" onchange="state.city=this.value;feed={};refreshFeed(true)">${Object.entries(cities).map(([v,t])=>`<option value="${v}" ${v===state.city?'selected':''}>${t}</option>`).join('')}</select>
 <button title="Обновить цены" aria-label="Обновить цены" onclick="refreshFeed(true)" ${loading?'disabled':''}>${icon('swap')}</button>
 <button class="primary" onclick="bigShop()">${icon('cart')}В магазине</button>`
 return `<div class="rx">
 ${screenTitle('Список покупок',tools)}
 ${Object.keys(state.sauces||{}).length?'<button class="tint" onclick="saucesPanel()">Домашние соусы · '+Object.keys(state.sauces).length+'</button>':''}
 <div class="rxTrio rxShops">${stores.map((t,j)=>`<button class="rxBox rxStore" aria-pressed="${i===j}" onclick="change({...state,store:${j}})"><span class="rxBrand"><i>${['5','М','Л'][j]}</i>${t}<span class="rxRadio">${i===j?icon('check'):''}</span></span><b>${rub(bill(state,needs(state),j).cost)}</b><small>Цены магазинов · ${coverage(items,j)} из ${n}</small></button>`).join('')}</div>
 <div class="rxBar"><div class="rxHint">${icon('bag')}${loading?'Обновляем цены…':state.city==='omsk'?(available().length+moreRows[i].length).toLocaleString('ru')+' позиций · '+stores[i]+(refreshMiss?' · часть данных недоступна':''):'Для города доступны только акции'}</div>
 <div class="rxActions">${state.city==='omsk'?`<button onclick="browse()">${icon('search')}Каталог цен</button>`:''}<button class="tint" onclick="compareStores()">${icon('chart')}Сравнить корзины</button><button onclick="basketTools()">${icon('sliders')}Ещё</button></div></div>
 ${typeof chefAI==='undefined'?'':chefAI.shopping()}<div class="rxGrid rxShopping">
 <div class="rxStack"><section class="rxBox rxItems">
 <div class="rxLine rxFilters"><div class="rxTabs">${['Все','Осталось','Оценки'].map((t,j)=>`<button aria-pressed="${filterBuy===j}" onclick="filterBuy=${j};render()">${t} <b>${[n,n-done,buckets[3].length][j]}</b></button>`).join('')}</div><label class="rxSearch">${icon('search')}<input id="shopSearch" aria-label="Найти продукт" type="search" placeholder="Найти продукт" oninput="shopQuery=this.value;refreshList()"></label></div>
 <div id="groceries">${groupedList()}</div>
 </section>${Object.keys(use).length?inventory(true):''}</div>
 <div class="rxStack rxBill">
 <section class="rxBox"><div class="rxLine"><h3>${state.pack?'К покупке':'По рецептам'}</h3>${icon('wallet')}</div>
 <div class="rxAmount">${rub(cost)}</div>
 <small class="${diff<0?'rxWarn':''}">${diff<0?'Сверх бюджета на '+rub(-diff):'В пределах бюджета · ещё '+rub(diff)}</small>
 <div class="rxSplit">${buckets.map((a,j)=>a.length?`<span class="rxSource${j}" style="flex:${a.reduce((s,k)=>s+roundSum(k,buy),0)}"></span>`:'').join('')}</div>
 ${buckets.map((a,j)=>a.length?`<div class="rxExpense"><i class="rxSource${j}"></i>${labelsPrice[j]} · ${a.length}<b>${rub(a.reduce((s,k)=>s+roundSum(k,buy),0))}</b></div>`:'').join('')}
 <div class="rxProgress"><div class="rxLine"><strong>Куплено ${done} из ${n}</strong><button class="rxMore" onclick="state.checked=[];render()" ${done?'':'disabled'}>Сбросить</button></div>
 <div class="rxSplit"><span class="rxSource0" style="width:${100*done/(n||1)}%"></span></div>
 <small>Осталось на ${rub(Math.max(0,cost-paid))}</small></div>
 <div class="rxActions"><button class="primary" onclick="transfer()" ${done?'':'disabled'}>${icon('home')}В запасы · ${done}</button><button onclick="receipt()">${icon('plus')}Чек</button></div></section>
 <section class="rxBox"><div class="rxLine"><h3>Расчёт</h3><button class="rxMore" onclick="editStock(${i})">Свои цены ${icon('right')}</button></div>
 ${[['pack','Целые упаковки'],['discounts','Учитывать акции']].map(([key,t])=>`<label class="rxPref">${t}<input class="rxSwitch" type="checkbox" onchange="change({...state,${key}:this.checked})" ${state[key]!==false?'checked':''}></label>`).join('')}
 <small>${state.pack?'При отсутствии данных магазина используем примерную фасовку.':'Сумма за нужное количество без округления до упаковок.'}</small></section>
 <details class="rxInfo"><summary>Как считаются цены?</summary>Нажмите на продукт, чтобы выбрать марку. Оценка применяется, когда нет подтверждённой цены. Стоимость зависит от филиала и карты. Источники · ${state.city==='omsk'?'<a target="_blank" rel="noopener" href="https://omsk.shopoclick.ru/">Шопоклик</a> · ':''}<a target="_blank" rel="noopener" href="${cityURL(i)}">Прошопер</a>.</details>
 </div></div></div>`
}
function refreshList(){$('#groceries').innerHTML=groupedList()}
function groupedList(){
 const {buy,extra}=bill(state),i=state.store,groups=new Map()
 const norm=t=>t.toLowerCase().replaceAll('ё','е').trim()
 const term=norm(shopQuery)
 for(const k of Object.keys(buy).sort((a,b)=>aisle(a).localeCompare(aisle(b),'ru')||a.localeCompare(b,'ru'))){
 if(filterBuy===1&&state.checked.includes(k)||filterBuy===2&&source(k,i)!==3)continue
 if(term&&!norm([k,aisle(k),offer(k,state,i)?.name||''].join(' ')).includes(term))continue
 if(!groups.has(aisle(k)))groups.set(aisle(k),[])
 groups.get(aisle(k)).push(k)
 }
 return Array.from(groups,([title,foods])=>`<details class="rxGroup" ${term||!foldedAisles.has(title)?'open':''} ontoggle="if(this.isConnected&&!shopQuery)(this.open?foldedAisles.delete('${title}'):foldedAisles.add('${title}'))">
 <summary>${icon('right')}${title}<span class="rxCount">${foods.length}</span><b>${rub(foods.reduce((s,k)=>s+roundSum(k,buy),0))}</b></summary>
 ${foods.map(k=>{
 const a=offer(k,state,i),sz=packSize(k,state,i),checked=state.checked.includes(k),src=source(k,i)
 return `<div class="rxFood ${checked?'rxDone':''}"><label><input type="checkbox" aria-label="Куплено — ${k}" onchange="toggle('checked','${k}')" ${checked?'checked':''}><span>${icon('check')}</span></label>
 <button onclick="browse('${k}')"><span><strong>${k}</strong><small>${rub(rate(k,state,i)*unit(k))} / ${baseName(unitName(k))} · ${sz?buy[k]/sz+' × '+amount(k,sz):amount(k,buy[k])}${extra[k]?' · остаток '+amount(k,extra[k])+(extra[k]>buy[k]/2?' · более половины пачки':''):''}</small>${a?`<small class="rxSku">${escapeText(a.name)}</small>`:''}</span>
 <span><b>${rub(roundSum(k,buy))}</b><small class="rxBadge rxSource${src}">${['Каталог','Акция','Своя цена','Оценка'][src]}</small></span>${icon('right')}</button></div>`
 }).join('')}</details>`).join('')||`<div class="rxEmpty">${mark('checkList')}<p>${term?'Совпадений нет. Измените запрос.':!Object.keys(buy).length?'Всё есть дома':filterBuy===1?'Все покупки отмечены':'Нет товаров с оценочной ценой'}</p></div>`
}
function basketTools(){
 dialog('Инструменты покупок',`<div class="rx rxMenu">${[
 ['family','Семейный список','go(7)'],['tune','Свои цены','editStock('+state.store+')'],['wallet','Карты и доставка','discountPanel()'],['bell','Следить за ценой','watchPrices()'],['history','История цен','priceChart()'],['checkList','Внести чек','receipt()']
 ].map(([k,t,f])=>linkRow(k,t,'modal.close();'+f)).join('')}</div>`)
}
const moreRows=[[],[],[]],moreBusy=[],moreLoaded=[];
async function getMore(i){
 if(moreBusy[i]||moreLoaded[i]>Date.now()-21600000)return;
 moreBusy[i]=true;
 const parts=await Promise.all([0,1].map(async j=>{
 try{
 const r=await fetch('/api/omsk?group=more'+i+j,{signal:AbortSignal.timeout(49000)});
 if(r.ok)return (await r.json()).products;
 }catch{}
 return [];
 }));
 moreBusy[i]=false;
 if(parts.every(v=>v.length))moreLoaded[i]=Date.now();
 moreRows[i]=parts.flat();
 indexPrices(i);
 if(state.store===i&&page===1)render();
 if($('#offersList')&&state.store===i&&(!priceKey||wideSearch))listOffers();
}
let priceKey='',shown=[],limitRows=35;
function browse(k=''){
 priceKey=k;limitRows=35;wideSearch=false;
 if(!k)getMore(state.store);
 const a=k&&offer(k,state,state.store);
 dialog(k||'Каталог цен',`<p class="sub">${cities[state.city]} · ${stores[state.store]}</p>
 ${k?`<div class="current"><b>${rub(rate(k,state)*unit(k))} / ${baseName(unitName(k))}</b><p>${a?escapeText(a.name):source(k,state.store)===2?'Своя цена':'Примерная цена'}${a&&!a.cat?` · <a target="_blank" rel="noopener" href="${cityURL(state.store)}">Акция до ${date(new Date(a.until-1))}</a>`:''}</p>
 <div class="flex"><button onclick="pickPrice(-1)">Автовыбор</button><button onclick="editStock(state.store,'${k}')">Своя цена</button></div><small style="margin-top:12px">Автовыбор сбрасывает ручную цену и выбирает минимальную цену за ${baseName(unitName(k))}.</small></div>`:''}
 ${k&&state.city==='omsk'?`<label class="flex"><input type="checkbox" onchange="wideSearch=this.checked;limitRows=35;if(wideSearch)getMore(state.store);listOffers()">Искать во всём каталоге · ${baseName(unitName(k))}</label>`:''}
 <input id="skuQuery" aria-label="Поиск товара" type="search" placeholder="Поиск по названию или марке" oninput="limitRows=35;listOffers()">
 <div id="offersList"></div>`);
 listOffers()
}
function listOffers(){
 const k=priceKey,q=$('#skuQuery').value.toLowerCase().trim().replaceAll('ё','е');
 if(k&&wideSearch&&!q){$('#offersList').innerHTML='<p class="sub">Введите название товара. Проверьте состав и фасовку перед заменой.</p>';return}
 shown=available().concat(k&&!wideSearch?[]:moreRows[state.store].filter(a=>a.until>Date.now())).filter(a=>(!k||(wideSearch?a.unitName===unitName(k):a.k===k||signature(a)===state.picks?.[state.store+'-'+k]))&&(!q||[a.name,a.k].join(' ').toLowerCase().replaceAll('ё','е').includes(q))).sort((a,b)=>a.unitName.localeCompare(b.unitName)||a.rate-b.rate);
 $('#offersList').innerHTML=`<p class="sub">${loading||((!k||wideSearch)&&moreBusy[state.store])?'Загружаем разделы… · '+shown.length:shown.length?'Найдено · '+shown.length+' · по цене за единицу':'Подходящих товаров в каталоге нет'}</p>`+shown.slice(0,limitRows).map((a,j)=>`<div class="sku"><div><b>${escapeText(a.name)}</b><small>${a.size?amountFrom(a)+' · ':''}${rub(a.rate)} / ${baseName(a.unitName)}</small><small><a target="_blank" rel="noopener" href="${/^https:\/\/omsk\.shopoclick\.ru\/[a-z0-9_/-]+$/i.test(a.url)?a.url:'https://omsk.shopoclick.ru/'}">${escapeText(a.store||'Шопоклик')} ↗</a> ${a.dated?'от':'загружено'} ${date(new Date(a.stamp))}</small></div>
 <div><b>${rub(a.price)}${a.size?'':' / кг'}</b>${k?`<button class="tint" onclick="pickPrice(${j})">${signature(a)===state.picks?.[state.store+'-'+k]?'Выбрано':'Выбрать'}</button>`:keys.includes(a.k)?`<button onclick="browse('${a.k}')">${a.k}</button>`:''}</div></div>`).join('')+(shown.length>limitRows?'<button onclick="limitRows+=35;listOffers()">Показать ещё</button>':'')
}
function amountFrom(a){return (a.k==='Масло растительное'&&/мл| л/i.test(a.name)?'≈ ':'')+a.size+' '+a.unitName}
function pickPrice(j){
 const i=state.store,k=priceKey,picks={...state.picks},chosenGoods={...state.chosenGoods},rates=state.rates.map(v=>({...v}));
 delete rates[i][k];
 const code=i+'-'+k;
 if(j===-1){delete picks[code];delete chosenGoods[code]}
 else{picks[code]=signature(shown[j]);chosenGoods[code]=shown[j]}
 modal.close();change({...state,picks,rates,chosenGoods})
}
