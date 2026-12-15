let whole=false,feed={},loading=false,lastSync=0;
const cities={omsk:'Омск',moskva:'Москва','sankt-peterburg':'Санкт-Петербург'};
const shops=['pyaterochka','magnit-magazin','lenta'];
const cityURL=i=>'https://proshoper.ru/actions/'+shops[i]+'/'+state.city+'/';
function packSize(k,s,i){
 if(!s.pack)return 0;
 const a=offer(k,s,i);
 return a?a.size:packs[k];
}
let seq=0;
async function refreshFeed(force=false){
 const id=++seq,city=state.city;loading=true;
 const pending=fetchRegular(city,force,id);if(page===1)render();
 try{
 const key='rates-'+city;
 let cache;try{cache=JSON.parse(localStorage.getItem(key))}catch{}
 if(cache?.city===city)feed=cache;
 if(force||!cache||Date.now()-cache.saved>3600000){
 const res=await fetch('/api/catalog?city='+city,{signal:AbortSignal.timeout(14000),cache:'no-store'});
 if(!res.ok)throw Error();
 const data=await res.json();
 if(id!==seq||!Array.isArray(data.rows))return;
 data.rows=data.rows.map((r,i)=>Object.keys(r.items||{}).length?r:cache?.rows?.[i]||r);
 feed={...data,saved:Date.now()};
 try{localStorage.setItem(key,JSON.stringify(feed))}catch{}
 }
 }catch{}finally{await pending;if(id===seq){loading=false;savePrices();priceAlerts();render();if($('#offersList'))listOffers()}}
}
function overview(){
 return `<div class="planner"><div class="labels"><span>День</span>${meals.map((m,i)=>`<span class="flex">${icon(['cup','sun','moon'][i])}${m}</span>`).join('')}</div>${dates.map((dt,i)=>{
 const ids=state.plan.slice(3*i,3*i+3);
 return `<section class="weekrow ${i===day?'focusDay':''}"><button class="weekday" onclick="day=${i};viewWeek(false)"><span>${weekday(dt)}</span><small>${date(dates[i])}${state.cal?' · '+sum(dayIds(i),'kcal')+' ккал':''}</small>${state.extras[i]!=null?`<small>+ ${dishes[state.extras[i]].name}</small>`:""}</button>
 ${ids.map((n,j)=>{
 const d=dishes[n],pos=i*3+j,g=group(pos,state);
 if(state.skips.includes(pos))return `<button class="tile" onclick="skipMeal(${pos})">Пропущено · Вернуть</button>`;

 return `<button class="tile" draggable="true" data-slot="${pos}" onclick="details(${n},${pos})">${image(d)}<span><small class="mealLabel">${meals[j]}</small>${state.locked.includes(pos)?icon('lock'):''}${d.name}<small>${state.made.includes(pos)?'Приготовлено':g.find(j=>!state.skips.includes(j))!==pos?'Порция с '+short(g.find(j=>!state.skips.includes(j))):d.time+' мин'+(g.length>1?' · на '+g.length+' дня':'')}${state.cal?' · '+d.kcal+' ккал':''}</small></span></button>`
 }).join('')}</section>`
 }).join('')}</div>`;
}
function instructions(d,n){
 const steps=cookingSteps(d);
 return `<h3 class="how">Приготовление</h3><ol>${steps.map(t=>`<li>${t.replace(/\{(\d+)\}/g,(_,v)=>v*n)}</li>`).join('')}</ol><small>Количество продуктов указано на все порции. Соль и специи учтены в покупках, если указаны в составе. Добавки по вкусу и вода считаются отдельно.</small>`;
}
setInterval(()=>{if(!document.hidden&&!modal.open&&!loading)refreshFeed()},3600000);
