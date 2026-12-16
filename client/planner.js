Object.assign(paths,{
 lock:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M7 10V7a5 5 0 0 1 10 0v3M12 14v3',
 unlock:'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M7 10V7a5 5 0 0 1 10-1M12 14v3',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 check:'M4 13l5 5L20 6',
 book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',
 bag:'M4 7h16l1 14H3L4 7M8 9V6a4 4 0 0 1 8 0v3'
});
let query='',maxMinutes=0,eligibleOnly=false,completed={};
function startPlanner(){
 tabs[0]='План питания';tabs[3]='Запасы';
 day=(new Date().getDay()+6)%7;
 try{whole=localStorage.getItem('rationView')==='week'}catch{}
}
function go(i){page=i;render();window.scrollTo(0,0)}
function viewWeek(on){
 whole=on;try{localStorage.setItem('rationView',on?'week':'day')}catch{}
 render();
}
function aisle(k){
 if(kitchenGoods[k])return kitchenGoods[k].aisle
 if(['Фета','Пармезан'].includes(k))return 'Сыры'
 const groups={
 'Овощи, фрукты и зелень':'Помидоры Огурцы Зелень Бананы Лимон Брокколи Спаржа Ягоды Картофель Морковь Базилик Лук Авокадо Шампиньоны Тыква Свёкла Капуста Кабачок Баклажан Салат',
 'Молочные продукты и яйца':'Молоко Яйца Сметана Творог Фета Йогурт Сливки Пармезан',
 'Мясо и рыба':'Курица Лосось Говядина Индейка Треска',
 'Консервы':'Фасоль Кукуруза Горошек Маслины Нут',
 'Хлеб и выпечка':'Хлеб'
 };
 return Object.keys(groups).find(g=>groups[g].split(' ').includes(k.split(' ')[0]))||'Бакалея';
}
function pin(i){
 const g=group(i,state);
 state.locked=state.locked.includes(i)?state.locked.filter(j=>!g.includes(j)):[...new Set([...state.locked,...g])];
 render();
}
function lockButton(i,inDialog=false){
 const pinned=state.locked.includes(i);
 const label=pinned?'Открепить':'Закрепить';
 return `<button title="${label} при пересборке недели" aria-label="${label}" aria-pressed="${pinned}" class="mini ${pinned?'on':''}" onclick="pin(${i});${inDialog?'details(state.plan['+i+'],'+i+')':''}">${icon(pinned?'lock':'unlock')}</button>`;
}
function recipeTools(id,i,n){
 return `${typeof chefAI==='undefined'?'':chefAI.tools(id)}<div class="utility"><button onclick="subPanel(${id},${i})">Замены</button><button onclick="queueDish(${id},${i},${n})">Готовить параллельно</button></div><div class="row cooktools"><button class="primary" onclick="completed={};cook(${id},${i},${n},0)">${icon('chef')}Готовить</button>${i<0?'':lockButton(i,true)+`<button class="mini" aria-label="Заменить" title="Заменить" onclick="swap(${i})">${icon('swap')}</button>`}
 ${i<0?`<button onclick="chooseSlot(${id})">В план</button><button onclick="modal.close();newRecipe(dishes[${id}])">Мой вариант</button>`:''}<button class="mini ${state.likes.includes(id)?'liked':''}" aria-label="Избранное" onclick="toggle('likes',${id});details(${id},${i})">${icon('heart')}</button></div>`;
}
function cook(id,i,n,j){
 holdScreen();trackCook(id,i,n,j);
 const d=dishes[id],steps=cookingSteps(d),last=j===steps.length-1;
 const back=`details(${id},${i})`,at=k=>`cook(${id},${i},${n},${k})`;
 dialog(d.name,`<div class="cooking">${image(d)}<div class="row"><small>Шаг ${j+1} из ${steps.length}</small><small>Порций · ${n}</small></div>
 <div class="bar"><i style="width:${100*(j+1)/steps.length}%"></i></div>
 <p>${steps[j].replace(/\{(\d+)\}/g,(_,v)=>v*n)}</p>
 ${handsFree(id,i,n,j)} ${timerTools()}<details><summary>Ингредиенты</summary>${Object.entries(d.items).map(([k,q])=>`<label class="flex"><input type="checkbox" ${completed[k]?'checked':''} onchange="completed['${k}']=this.checked">${k} · ${amount(k,Math.ceil(q*portions(state))*Math.round(n/portions(state)))}</label>`).join('')}</details>
 <div class="row cooktools"><button onclick="${j?at(j-1):back}">${j?'Назад':'Рецепт'}</button>
 <button class="primary" onclick="${last?(i>=0?'finishMeal('+i+')':'modal.close()'):at(j+1)}">${last?'Готово':'Далее'}</button></div></div>`);
}
function chooseSlot(id){
 const d=dishes[id],matches=pool(d.breakfast?0:1,state).includes(d);
 const options=state.plan.map((v,i)=>{
  const g=group(i,state);
  if(g[0]!==i||d.breakfast!==(i%3===0)||v===id)return '';
  const locked=g.some(j=>state.locked.includes(j)||state.made.includes(j)||state.skips.includes(j)),cost=bill(swapped(i,id)).cost;
  return `<button class="choice" ${locked||cost>state.budget?'disabled':''} onclick="change(swapped(${i},${id}));modal.close();day=${Math.floor(i/3)};whole=false;go(0)"><div>${g.map(short).join(' · ')} · ${meals[i%3]}<small>${dishes[v].name}</small><small>${locked?'Закреплено':cost>state.budget?'Сверх бюджета на '+rub(cost-state.budget):'Покупки за период · '+rub(cost)}</small></div></button>`;
 }).join('');
 dialog('Добавить в план',`<p>${d.name}</p>`+(matches?(options||'Блюдо уже есть во всех подходящих днях.'):'Блюдо не подходит по времени, типу питания или списку исключений.'));
}
let cuisine3=""
let methodFilter=''
function catalog(){
 const list=dishes.filter(d=>[true,state.likes.includes(d.id),!d.remote,d.breakfast,!d.breakfast,Object.entries(d.items).every(([k,q])=>usable(k,state)>=Math.ceil(portions(state)*q)+(state.reserve?.[k]||0)),['Десерты','Перекусы'].includes(d.style),category===7&&stockMatch(d,state).ratio>0][category]);
 return `<div class="title row"><h1>Рецепты <span class="sub" id="matches"></span></h1><button class="primary" onclick="newRecipe()">${icon('plus')}Свой рецепт</button></div>
 <div class="utility"><button class="tint" onclick="saucesPanel()">Домашние соусы</button><button onclick="importRecipe()">Импорт рецепта</button><button onclick="quickChef()">Что приготовить?</button><button onclick="assistantPanel()">Помощник</button></div><div class="searchbar"><label>${icon('search')}<input type="search" id="find" placeholder="Блюдо или ингредиент" aria-label="Поиск по рецептам" oninput="query=this.value;filterCards()"></label><select aria-label="Время приготовления" onchange="maxMinutes=+this.value;filterCards()">${[0,10,20,30,45].map(v=>`<option value="${v}" ${v===maxMinutes?'selected':''}>${v?'До '+v+' мин':'Любое время'}</option>`).join('')}</select><label class="flex"><input type="checkbox" ${eligibleOnly?'checked':''} onchange="eligibleOnly=this.checked;filterCards()">По настройкам</label></div>
 <div class="kitchenTools"><select aria-label="Разделы" onchange="cuisine3=this.value;filterCards()"><option value="">Все разделы</option>${Object.keys(collections3).map(k=>`<option ${k===cuisine3?'selected':''}>${k}</option>`).join('')}</select><select aria-label="Как готовить" onchange="methodFilter=this.value;filterCards()"><option value="">Любая техника</option>${Object.entries(equipment).map(([v,n])=>`<option value="${v}" ${methodFilter===v?'selected':''}>${n}</option>`).join('')}</select><button class="plain" onclick="go(5)">Моя кухня</button></div>
 <div class="flex filters">${['Все','Избранное','Мои','Завтраки','Обеды и ужины','Всё есть дома','Перекусы и десерты','Есть часть продуктов'].map((t,i)=>`<button class="${category===i?'tint':''}" onclick="category=${i};render()">${t}</button>`).join('')}</div>
 <div class="grid" id="results"></div><button hidden id="showMore" class="tint" onclick="cardLimit+=24;filterCards()">Показать ещё</button>
 <p id="none" hidden>${category===2&&!list.length?'Здесь будут ваши рецепты. Добавьте первое блюдо с помощью кнопки «Свой рецепт».':'Подходящих рецептов нет. Попробуйте другую категорию или уберите фильтры.'}</p>`;
}
let cardLimit=24,previousSearch='';
function filterCards(){
 const clean=v=>v.toLowerCase().replaceAll('ё','е');
 const allowed=new Set([...pool(0,state),...pool(1,state)]);
 const needle=clean(query).trim().split(/\s+/);
 const token=[query,cuisine3,category,maxMinutes,eligibleOnly,methodFilter].join('|');
 if(previousSearch!==token)cardLimit=24;
 previousSearch=token;
 const matches=dishes.filter(d=>{
 if(![true,state.likes.includes(d.id),!d.remote,d.breakfast,!d.breakfast,Object.entries(d.items).every(([k,q])=>usable(k,state)>=Math.ceil(portions(state)*q)+(state.reserve?.[k]||0)),['Десерты','Перекусы'].includes(d.style),category===7&&stockMatch(d,state).ratio>0][category])return false;
 if(cuisine3&&!collections3[cuisine3].test(d.name+" "+(d.style||"")))return false;
 if(methodFilter&&!methodOptions(d).flat().includes(methodFilter))return false;
 if((maxMinutes&&d.time>maxMinutes)||(eligibleOnly&&!allowed.has(d)))return false;
 const hay=clean([d.name,d.style||'',...Object.keys(d.items).map(foodText),...methodOptions(d).flat().map(k=>equipment[k])].join(' '));
 return needle.every(w=>hay.includes(w))
 });
 if(category===2)matches.reverse();
 if(category===7){
 const fit=new Map(matches.map(d=>[d,stockMatch(d,state)]))
 matches.sort((a,b)=>fit[b].ratio-fit[a].ratio||fit[a].missing-fit[b].missing)
 }
 if(category===5)matches.sort((a,b)=>{const first=d=>Object.keys(d.items).map(k=>state.expiry[k]||'z').sort()[0];return first(a).localeCompare(first(b))});
 $('#results').innerHTML=matches.slice(0,cardLimit).map((d,i)=>card(d.id,i)).join('');
 $('#matches').textContent=matches.length;$('#none').hidden=!!matches.length;
 $('#showMore').hidden=matches.length<=cardLimit;
 $('#showMore').textContent='Показать ещё · '+Math.min(24,matches.length-cardLimit);
}
function diversityLine(){
 const cooking=state.plan.filter((_,i)=>group(i,state).find(j=>!state.skips.includes(j))===i).concat(Object.values(state.extras));
 const count=new Set(cooking).size;
 const repeated=count<cooking.length;
 return `<div class="varietyLine"><span>${icon('chef')}Разных блюд · ${count} из ${cooking.length}</span>${repeated?'<button class="tint" onclick="settings()">Пересобрать меню</button>':'<small>За период</small>'}</div>`;
}
function summaryPanel(ids){
 const values=[0,1,2].map(j=>ids.reduce((v,id)=>v+dishes[id].macros[j],0));
 const [a,b,c]=values.map((v,j)=>v*(j===1?9:4)),total=a+b+c||1;
 const kcal=sum(ids,'kcal'),{buy,cost}=bill(state),pct=Math.min(100,cost/Math.max(1,state.budget)*100);
 return `<aside>${state.cal?`<section class="panel"><div class="row"><h3>Питание за день</h3><span class="sub">на 1 чел.</span></div>
 <div class="nutrition"><div class="ring" style="--p:${a*100/total}%;--f:${(a+b)*100/total}%"><div><b>${kcal}</b><small>ккал</small></div></div>
 <div class="legend">${['Белки','Жиры','Углеводы'].map((t,j)=>`<div class="row"><span>${t}</span><b>${Math.round(values[j])} г</b></div>`).join('')}</div></div>
 ${state.target?`<small>Цель · ${state.target} ккал · разница ${kcal-state.target>0?'+':''}${kcal-state.target}</small>`:''}</section>`:''}
 <section class="panel"><div class="row"><h3>Бюджет</h3>${icon('wallet')}</div>
 <div class="money">${rub(cost)} <span>из ${rub(state.budget)}</span></div><div class="bar"><i style="width:${pct}%"></i></div>
 <small class="${cost>state.budget?'warn':''}">${cost>state.budget?'Сверх бюджета':'Осталось'} ${rub(Math.abs(state.budget-cost))}</small>
 <div class="divider"></div><small>${cities[state.city]} · ${stores[state.store]}</small><small class="found">${priceStatus()}</small>
 <button class="tint" onclick="go(1)">${icon('cart')}Список покупок <b>${Object.keys(buy).length}</b></button></section>
 <button class="plain" onclick="go(3)">${icon('home')}Домашние запасы · ${Object.keys(state.stock).length}</button></aside>`;
}
function mealRow(id,j){
 const i=day*3+j,d=dishes[id],g=group(i,state),ready=g.find(j=>!state.skips.includes(j))!==i,liked=state.likes.includes(id);
 if(state.skips.includes(i))return `<article class="skipped"><span>${meals[j]} пропущен</span><button onclick="skipMeal(${i})">Вернуть</button></article>`;
 return `<article class="meal" data-slot="${i}" draggable="true"><button class="photo" aria-label="Рецепт — ${d.name}" onclick="details(${id},${i})">${image(d)}</button>
 <div class="mealbody"><div class="row"><strong class="kind">${icon(['cup','sun','moon'][j])}${meals[j]}</strong><div class="flex tools">
 ${lockButton(i)}<button class="mini ${liked?'liked':''}" aria-label="Избранное" title="Избранное" onclick="toggle('likes',${id})">${icon('heart')}</button></div></div>
 <button class="name" onclick="details(${id},${i})">${d.name}</button><div class="ingredients">${Object.keys(d.items).slice(0,4).join(" · ")}</div>
 <div class="meta"><span>${icon('time')}${state.made.includes(i)?'Приготовлено':ready?'Порция с '+short(g.find(j=>!state.skips.includes(j))):d.time+' мин'+(g.length>1?' · на '+g.length+' дня':'')}</span>${state.cal?`<span>${icon('fire')}${d.kcal} ккал</span>`:''}<span>${rub(d.cost*portions(state))}</span></div>
 <div class="row mealfoot"><button class="plain" onclick="slotOptions(${i})">${icon("dots")}Ещё</button><button class="plain" onclick="details(${id},${i})">${icon('book')}Рецепт</button><button class="plain" onclick="swap(${i})">${icon('swap')}Заменить</button></div>
 </div></article>`;
}
function priceStatus(){
 const items=Object.keys(bill(state).buy);
 return loading?'Обновляем цены…':items.length?'Цены из магазинов · '+coverage(items,state.store)+' из '+items.length:'Всё есть дома';
}
function duration(mins){
 const hours=Math.floor(mins/60),rest=mins%60;
 return hours?hours+' ч'+(rest?' '+rest+' мин':''):mins+' мин'
}
function menu(){
 const ids=state.plan.slice(3*day,3*day+3);
 const mins=cookingTime(day);
 const today=dates.findIndex(d=>localISO(d)===localISO(new Date()));
 return `<div class="row title lead"><div><h1>План питания</h1><div class="date flex">${icon('calendar')}${date(dates[0])} — ${date(dates.at(-1))} · ${state.people} чел.</div></div>
 <div class="flex controls"><div class="switcher flex"><button class="${!whole?'tint':''}" onclick="viewWeek(false)">День</button><button class="${whole?'tint':''}" onclick="viewWeek(true)">${state.length===7?'Неделя':'Период'}</button></div>
 <button class="primary" onclick="settings()">${icon('spark')}Составить меню</button></div></div>
 ${periodStrip()}
 ${whole?`<section class="stats">
 <button class="stat jump" onclick="go(1)">${icon('cart')}<div><small>Покупки</small><b>${rub(bill(state).cost)}</b><small>${priceStatus()}</small></div></button>
 ${state.cal?statBlock('fire','В день на человека',Math.round(dailyTotals().reduce((v,d)=>v+d.kcal,0)/state.length)+' ккал'):''}
 ${statBlock('time','Время на готовку',duration(dates.reduce((s,_,i)=>s+cookingTime(i),0)))}
 </section>${diversityLine()}${over()}${overview()}`:`<div class="days">${dates.map((dt,i)=>`<button class="${i===day?'chosen':''}" aria-pressed="${day===i}" onclick="day=${i};render()"><span>${short(i*3)}</span><b>${dt.getDate()}</b>${today===i?'<i></i>':''}</button>`).join('')}</div>
 <div class="row daytitle"><h2>${weekday(dates[day])}<span>${today===day?'Сегодня':date(dates[day])}</span></h2><small>${icon('time')}${mins?duration(mins)+' на готовку':'Без готовки'}</small></div>
 <div class="layout"><div class="meals">${ids.map(mealRow).join('')}${extraRow()}</div>${summaryPanel(dayIds(day))}</div>`}`;
}
function statBlock(k,t,v){return `<div class="stat">${icon(k)}<div><small>${t}</small><b>${v}</b></div></div>`}


function saucesPanel(){
 dialog('Домашние соусы',`<p class="rxText">Выберите соус и нужный вес. Состав добавится к покупкам на этот период. Приёмы пищи останутся без изменений.</p>
 <input type="search" placeholder="Поиск соуса или маринада" oninput="for(const b of modal.querySelectorAll('button.choice'))b.hidden=!b.textContent.toLowerCase().includes(this.value.toLowerCase())">${sauceBook.map(d=>`<button class="choice" onclick="sauceView(${d.id})"><div>${d.name}<small>${d.minutes} мин · ${equipment[d.tool]} · ${d.grams} г</small></div>${state.sauces?.[d.id]?'<b>✓ '+Number(state.sauces[d.id])+' г</b>':icon('right')}</button>`).join('')}`)
}
function sauceView(id){
 const d=sauceBook[id],saved=state.sauces?.[id]
 const avoid=[...state.avoid,...state.house.flatMap(m=>m.avoid)].filter(k=>excludesFood(d,k))
 dialog(d.name,`<button class="plain" onclick="saucesPanel()">← Все соусы</button>
 <p class="rxText">${d.minutes} мин · ${equipment[d.tool]} · Выход примерный</p>
 ${availableTool(d.tool,state)?'':'<p class="warn">Прибор выключен в профиле</p>'}
 ${avoid.length?'<p class="warn">В исключениях — '+escapeText(avoid.join(', '))+'</p>':''}
 <form id="sauceForm"><label>Сколько приготовить, г<input type="number" value="${Number(saved)||d.grams}" min="25" max="2000" required step="1"></label>
 <div id="sauceCalc" class="rxBox"></div>
 <ol>${d.steps.map(step=>`<li>${step}</li>`).join('')}</ol>
 <p class="rxText">Учитываем ингредиенты в общей корзине. КБЖУ соуса указаны отдельно от дневного плана.</p>
 <div class="utility"><button class="primary">${saved?'Изменить количество':'Добавить в покупки'}</button>
 ${saved?'<button type="button" id="dropSauce">Убрать из покупок</button>':''}</div></form>`)
 const f=$("#sauceForm"),input=f.querySelector("input");f.insertAdjacentHTML("beforeend",`<button type="button" class="tint" id="makeMix">Приготовить и оприходовать</button>`);$("#makeMix").onclick=()=>{if(input.reportValidity())makePrep(d.name,sauceItems(d,+input.value),+input.value,id)}
 const next=q=>{
  const sauces={...state.sauces}
  if(q)sauces[id]=q;else delete sauces[id]
  return {...state,sauces}
 }
 input.oninput=()=>{
  const out=$('#sauceCalc')
  if(!input.validity.valid){out.textContent='Укажите от 25 до 2 000 г';return}
  const q=Number(input.value),mix={items:sauceItems(d,q)}
  calculate(mix,state)
  out.innerHTML=Object.entries(mix.items).map(([k,v])=>`<div class="rxLine"><span>${k}</span><b>${amount(k,v)}</b></div>`).join('')+
   `<p>${mix.kcal} ккал · Б / Ж / У — ${mix.macros.map(Math.round).join(' / ')} г</p><small>На весь соус · продукты на ${rub(mix.cost)}<br>Корзина с соусом · ${rub(bill(next(q)).cost)}</small>`
 }
 input.oninput()
 const save=q=>{modal.close();change(next(q));saucesPanel()}
 f.onsubmit=e=>{e.preventDefault();save(Number(input.value))}
 if(saved)$('#dropSauce').onclick=()=>save(0)
}
