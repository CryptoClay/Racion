const paths={
 chef:'M6 14a5 5 0 1 1 1-10 6 6 0 0 1 10 0 5 5 0 1 1 1 10v7H6z M6 17h12',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m5 0h1m-7 3h1',
 cart:'M2 3h3l3 13h11l3-10H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m10 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 heart:'M12 21 3.5 12C-2 5 7 0 12 6c5-6 14-1 8.5 6Z',
 tune:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 spark:'M10 4Q9 12 2 13q7 1 8 9 1-8 8-9-7-1-8-9M19 2v6m-3-3h6',
 wallet:'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12q0 2 2 2h15V8m1 4h-5a2 2 0 0 0 0 4h5Z',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 fire:'M12 22c-8 0-11-9-5-15 0 3 2 4 2 4 4-4 3-9 3-9 12 9 10 20 0 20Zm0 0q-6-2 0-9 6 7 0 9Z',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 cup:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
 moon:'M21 14A10 10 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
 swap:'M4 10A8 8 0 0 1 18 7l2 3m0-5v5h-5M20 14A8 8 0 0 1 6 17l-2-3m0 5v-5h5',
 close:'M6 6l12 12M6 18 18 6'
};
paths.home='M3 10 12 3 21 10v11h-7v-7h-4v7H3z';
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const $=q=>document.querySelector(q), modal=$('dialog');
$('#logo').innerHTML=icon('chef')+'Рацион';
$('#prefs').innerHTML=icon('tune')+'<span>Настройки</span>';
$('#prefs').ariaLabel='Настройки меню';
const days='Понедельник Вторник Среда Четверг Пятница Суббота Воскресенье'.split(' ');
let dates=days.map((_,i)=>{let d=new Date(); d.setDate(d.getDate()-(d.getDay()+6)%7+i);return d});
const date=d=>d.toLocaleDateString('ru',{day:'numeric',month:'long'});
const meals=['Завтрак','Обед','Ужин'], tabs=['Меню','Покупки','Рецепты','Дома'];
let page=6,day=0;
let state={budget:4500,people:1,time:40,diet:3,cal:true,avoid:[],likes:[],checked:[],
 plan:[0,1,2,3,7,8,6,4,10,9,5,11,12,16,22,13,23,19,14,24,27]};
const initial=JSON.parse(JSON.stringify(state));
try{state=account.initial||state}catch{}
state={...initial,variety:true,locked:[],target:0,city:"omsk",stock:{},batch:[1,1,1],rates:[{},{},{}],store:0,pack:true,eco:false,ai:true,custom:[],...state};
// Translate legacy array positions, including any personal recipes interleaved with downloads.
if(typeof account!=='undefined'&&account.shared){
 for(const [k,v] of Object.entries(account.shared.goods||{}))registerFood(k,v)
 for(const [i,d] of Object.entries(account.shared.recipes||{}))if(dishes[i])Object.assign(dishes[i],d)
}
for(const [k,v] of Object.entries(state.goods||{}))registerFood(k,v);
if(!Object.keys(state.goods||{}).every(k=>keys.includes(k)))throw Error('Неверные данные продукта');
const builtInCount=dishes.length;
const legacyCount=state.catalogSize||28;
const personal=[],translated=new Map();
for(const [idx,d] of state.custom.entries()){
 const oldId=legacyCount+idx;
 if(d.remote){
 const found=dishes.find(v=>v.remote===d.remote);
 if(found)translated.set(oldId,found.id);
 }else{
 d.id=builtInCount+personal.length;translated.set(oldId,d.id);personal.push(d)
 }
}
const translateId=id=>translated.get(id)??id;
if(legacyCount!==builtInCount){
 for(const obj of [state,...(state.history||[])]){
 if(obj!==state&&obj.plan)obj.plan=obj.plan.map(translateId)
 if(obj.extras)obj.extras=Object.fromEntries(Object.entries(obj.extras).map(([k,v])=>[k,translateId(v)]))
 }
 if(state.banned)state.banned=state.banned.map(translateId)
 for(const key of ['notes','weight','scores'])if(state[key])state[key]=Object.fromEntries(Object.entries(state[key]).map(([k,v])=>[translateId(+k),v]))
}
state.custom=personal;state.catalogSize=builtInCount;dishes.push(...personal);
if(Array.isArray(state.plan))state.plan=state.plan.map(translateId);
state.likes=state.likes.map(translateId).filter(id=>dishes[id]);
if(!Array.isArray(state.plan)||!state.plan.length||state.plan.length>90||state.plan.length%3!==0||state.plan.some(id=>!dishes[id]))state.plan=initial.plan;
if(!Array.isArray(state.batch)||state.batch.length!==3||state.batch.some(x=>![1,2,3].includes(x)))state.batch=[1,1,1];
state={start:localISO(dates[0]),history:[],scores:{},banned:[],skips:[],made:[],extras:{},expiry:{},zones:{},events:[],house:[],mode:'Обычный',balance:60,theme:'dark',...state};
state.length=state.plan.length/3;
state.checked=state.checked.filter(k=>needs(state)[k]>(state.stock[k]||0));
state.locked=state.locked.filter(i=>i>=0&&i<state.plan.length);
const rub=n=>n.toLocaleString('ru',{maximumFractionDigits:2})+' ₽';
const sum=(arr,key)=>arr.reduce((s,id)=>s+dishes[id][key],0);
const amount=(k,q)=>q+' '+unitName(k);
const image=d=>d.cover?`<img src="${d.cover}" alt="">`:d.id>=1235&&d.remote?`<img loading="lazy" src="dish${d.photo}.webp" alt="Вариант подачи" title="Пример подачи для группы блюд">`:d.style?plateArt(d):!d.remote?`<span class="placeholder">${icon('chef')}Мой рецепт</span>`:`<img src="dish${d.photo??d.id}.webp" alt="">`;
function dialog(title,html){
 for(const child of modal.querySelectorAll('#notice,#clock,#timerDock'))document.body.append(child);
 modal.innerHTML=`<div class="row"><h2>${title}</h2><button class="plain" aria-label="Закрыть" onclick="modal.close()">${icon('close')}</button></div>${html}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function settings(){
 const {budget,people,time,diet,cal,avoid}=state;
 dialog('Настройки меню',`<form onsubmit="return false" id="builder">
 <div class="row"><label>Бюджет на период, ₽<input name="budget" type="number" step="0.01" min="0" max="9999999" required value="${budget}"></label>
 <label>Человек<input name="people" type="number" min="1" max="20" required value="${people}"></label></div>
 ${periodControls()}<label>Тип питания<select name="diet">${['Веганское','Вегетарианское','Без мяса, с рыбой','Ем всё'].map((x,i)=>`<option value="${i}" ${diet===i?'selected':''}>${x}</option>`).join('')}</select></label>
 <label>Минут на одно блюдо<input name="time" type="number" min="1" max="600" required value="${time}"></label>
 <label>Желаемая калорийность на человека в день<input name="target" type="number" placeholder="Без цели" min="1" max="20000" value="${state.target||''}"></label>
 <small>Подбор стремится к цели, если включён показ КБЖУ. Бюджет и исключения имеют приоритет.</small>
 <p class="sectionLabel">На сколько дней готовить</p>
 <div class="row">${meals.map((m,i)=>`<label>${m}<select name="b${i}">${[1,2,3].map(n=>`<option value="${n}" ${state.batch[i]===n?'selected':''}>${n===1?'1 день':n+' дня'}</option>`).join('')}</select></label>`).join('')}</div>
 <label class="flex"><input type="checkbox" name="variety" ${state.variety?'checked':''}>Разные блюда для каждой готовки</label><small>Порции одной готовки повторяются только на выбранные дни. Закреплённые блюда сохраняются.</small>
 <p class="sectionLabel">Покупки и подбор</p><label>Магазин<select name="store">${storeOptions()}</select></label>
 <small>Цены можно изменить в «Покупках». Запасы из раздела «Запасы» учитываются автоматически.</small>
 ${[['ai','Нейроподбор по избранному и запасам'],['eco','Экономия · меньше трат и остатков'],['pack','Учитывать целые упаковки']].map(([k,t])=>`<label class="flex"><input type="checkbox" name="${k}" ${state[k]?'checked':''}>${t}</label>`).join('')}
 <label class="flex"><input type="checkbox" name="cal"  ${cal?'checked':''}>Показывать КБЖУ на человека</label>
 <section id="excluded"></section><p class="sub">Новый план сбросит отметки в покупках.</p>
 <p class="warn" role="alert"></p><button class="primary">${icon('spark')}Составить меню</button></form>`);
 exclusionCard(avoid);
 $('#builder').onsubmit=generate;
}
async function generate(e){
 e.preventDefault();
 const f=new FormData(e.target),s={...state,checked:[],avoid:f.getAll('avoid'),batch:meals.map((_,i)=>+f.get('b'+i))};
 for(const k of ['budget','time','diet','people','store','target'])s[k]=+f.get(k);
 for(const k of ['ai','eco','pack','cal','variety'])s[k]=f.has(k);
 const el=$('dialog .warn');
 s.length=+f.get('length');s.start=f.get('start');s.balance=+f.get('balance');s.mode=f.get('mode');s.made=[];s.skips=[];s.extras={};
 s.locked=s.locked.filter(i=>i<s.length*3);
 if(s.mode==='Экономный')s.eco=true;
 if(s.mode==='Быстрый')s.time=Math.min(25,s.time);
 if(s.mode==='Разнообразный'){s.balance=100;s.variety=true}
 if(s.mode==='До зарплаты'){s.eco=true;s.pack=true}

 el.textContent='Подбираем блюда…';e.target.querySelector('.primary').disabled=true;
 await new Promise(resolve=>setTimeout(resolve,35));
 if(!modal.open||!e.target.isConnected)return;
 e.target.querySelector(".primary").disabled=false;let result;
 try{result=solve(s)}catch(err){el.textContent='Ошибка расчёта. Проверьте данные меню. '+err.message;el.scrollIntoView();return}
 if(result.error){el.textContent=result.error;
 if(result.proposal){
 const b=document.createElement('button');b.type='button';b.textContent='Принять бюджет '+rub(result.low);b.onclick=()=>applyWeek({...s,budget:result.low},result.proposal);el.append(b)
 }el.scrollIntoView({block:'nearest'});return}
 applyWeek(s,result.plan);
}
function applyWeek(s,plan){
 remember();const pins=new Set(s.locked.flatMap(i=>group(i,s)));
 s.history=[snapshot(state),...state.history].slice(0,35);
 state={...s,locked:[...pins],plan};whole=true;day=page=0;modal.close();render();window.scrollTo(0,0);toast("План готов · "+s.length+" дн.",true);
}
function swapped(i,id){
 const plan=state.plan.slice();for(const j of group(i,state))plan[j]=id;return {...state,plan};
}
const short=i=>["Вс","Пн","Вт","Ср","Чт","Пт","Сб"][dates[Math.floor(i/3)].getDay()]+(state.length>7?" "+dates[Math.floor(i/3)].getDate():"");
function swap(i){
 if(group(i,state).some(j=>state.made.includes(j)))return toast('Уже приготовлено');
 if(state.locked.includes(i)){dialog('Блюдо закреплено',`<p>Снимите закрепление, чтобы выбрать другое блюдо.</p><button class="primary" onclick="pin(${i});swap(${i})">Открепить</button>`);return}
 const g=group(i,state);
 const choices=pool(i,state).filter(d=>d.id!==state.plan[i]&&bill(swapped(i,d.id)).cost<=state.budget);
 dialog('Заменить блюдо',`<p>Дни замены · ${g.map(short).join(', ')}</p>`+(choices.map(d=>`<button class="choice" onclick="change(swapped(${i},${d.id}));modal.close()">${image(d)}<div>${d.name}<small>${d.time} мин · корзина ${rub(bill(swapped(i,d.id)).cost)}</small></div></button>`).join('')||'<p>Нет других вариантов в рамках бюджета и настроек.</p>'));
}
function toggle(key,x){
 const a=state[key];a.includes(x)?a.splice(a.indexOf(x),1):a.push(x);render();
}
function details(id,i=-1){
 const d=dishes[id],g=i<0?[]:group(i,state),countDays=g.filter(j=>!state.skips.includes(j)).length||1,n=portions(state)*countDays;
 dialog(d.name,image(d)+(d.id>=1235&&d.remote?"<small>Вариант рецепта · общее фото группы</small>":"")+meta(d)+dishInfo(d,i)+recipeTools(id,i,n)+`<h3>Порций · ${n} — ${rub(d.cost*n)}</h3><small>${g.map(short).join(' · ')}</small>`+Object.entries(d.items).map(([k,q])=>`<div class="row item">${k}<b>${amount(k,Math.ceil(q*portions(state))*countDays)}</b></div>`).join('')+instructions(d,n)+recipeExtras(id,n));bindRecipe(d);
}
function macros(ids){return ['Б','Ж','У'].map((m,i)=>m+' '+(ids.reduce((v,id)=>v+dishes[id].macros[i],0)).toLocaleString('ru',{maximumFractionDigits:1})+' г').join(' · ')}
function meta(d,ready=false){return `<div class="meta"><span>${icon('time')}${ready?'Уже готово':d.time+' мин'}</span>${state.cal?`<span>${icon('fire')}${d.kcal} ккал</span><small>${macros([d.id])} на порцию</small>`:''}</div>`}
function card(id,i){
 const j=page?-1:day*3+i,g=page?[]:group(j,state),ready=!page&&g[0]!==j;
 const d=dishes[id],liked=state.likes.includes(id);
 return `<article><button class="photo" aria-label="Рецепт — ${d.name}" onclick="details(${id},${j})">${image(d)}</button>
 ${page?`<strong class="tag">${icon(d.breakfast?'cup':'sun')}${d.breakfast?'Завтрак':'Обед или ужин'}</strong>`:`<strong class="tag">${icon(['cup','sun','moon'][i])}${meals[i]}</strong>`}
 <button aria-pressed="${liked}" aria-label="Избранное" class="heart ${liked?'liked':''}" onclick="toggle('likes',${id})">${icon('heart')}</button>
 <div class="content"><button class="name" onclick="details(${id},${j})">${d.name}</button>${g.length>1?`<small class="batch">${ready?'Приготовлено в '+short(g[0]):'Готовим порций · '+g.length*state.people} · ${g.map(short).join(' / ')}</small>`:''}${meta(d,ready)}
 ${page===2?`<small class="kitchenHint">${methodOptions(d).flat().map(k=>equipment[k]).join(' · ')}${category===7?' · Не хватает позиций — '+stockMatch(d,state).missing:''}</small>`:''}<div class="row bottom"><b>${rub(d.cost*portions(state))}<small>на ${state.people} чел.</small></b>${page?`<button class="tint" onclick="details(${id},${j})">Рецепт</button>`:`<button class="tint" onclick="swap(${day*3+i})">${icon('swap')}Заменить</button>`}</div></div></article>`;
}
function render(){
 reconcileLots(state);
 if(todayApp){todayApp.unmount();todayApp=null}
 updatePeriod();
 dishes.forEach(d=>calculate(d,state));
 let warning='';
 try{account.store(state)}catch{warning='<p class="warn">Браузер не сохранил изменения. Проверьте доступ к локальному хранилищу.</p>'}
 $('nav').innerHTML=[6,0,2,1,3,4,5,8].map(i=>`<button class="${i===page?'active':''}" onclick="go(${i})">${icon(['calendar','cart','chef','home','chart','user','dashboard','family','spark'][i])}${innerWidth<=1209?["План","Покупки","Рецепты","Запасы","Итоги","Профиль","Главная","Семья","ИИ"][i]:tabs[i]}</button>`).join('');
 $('main').innerHTML=warning+[menu,shopping,catalog,pantry,analytics,profile,()=>'<div id="today"></div>',familyPage,()=>chefAI.page()][page]();
 if(page===6)todayDashboard();if(page===7)bindFamily();if(page===8)chefAI.mount();
 enhance();
 if(typeof studioBar==="function")studioBar();
 if(page===2){$("#find").value=query;filterCards()}
}
