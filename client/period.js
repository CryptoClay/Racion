function localISO(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function atDay(s,n){const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return d}
function weekday(d){return days[(d.getDay()+6)%7]}
function updatePeriod(){
 dates=Array.from({length:state.length},(_,i)=>atDay(state.start,i));day=Math.max(0,Math.min(state.length-1,day))
 document.documentElement.dataset.theme=state.theme;
}
function periodControls(){
 return `<div class="row"><label>Начало<input required type="date" name="start" value="${state.start}"></label><label>Дней<input type="number" name="length" min="1" max="30" value="${state.length}" required></label></div>
 <div class="quick">${[3,7,14,30].map(n=>`<button type="button" onclick="this.form.elements.namedItem('length').value=${n}">${n} дн.</button>`).join('')}</div>
 <label>Режим<select name="mode">${['Обычный','Экономный','Быстрый','Разнообразный','До зарплаты'].map(t=>`<option ${state.mode===t?'selected':''}>${t}</option>`).join('')}</select></label>
 <small>«До зарплаты» учитывает целые упаковки и запасы. Введите число дней и общий бюджет. Быстрый режим ограничит готовку 25 минутами.</small>
 <label>Экономия ↔ Разнообразие<input type="range" min="0" max="100" name="balance" value="${state.balance}"></label>`
}
const periodKeys=['made','plan','start','length','batch','people','locked','skips','extras','sauces','budget','mode','target'];
function snapshot(s){
 const obj={...Object.fromEntries(periodKeys.map(k=>[k,s[k]])),cost:bill(s).cost,saved:Date.now()};
 return structuredClone(obj)
}
function dayIds(i){
 const list=state.plan.slice(3*i,3*i+3).filter((_,j)=>!state.skips.includes(3*i+j));
 if(state.extras[i]!=null)list.push(state.extras[i]);
 return list
}
function dailyTotals(){
 return dates.map((dt,i)=>{
 const ids=dayIds(i),time=ids.reduce((v,id)=>v+dishes[id].time,0);
 return {dt,kcal:sum(ids,'kcal'),cost:sum(ids,'cost')*portions(state),time,ids,macros:[0,1,2].map(j=>Math.round(ids.reduce((v,id)=>v+dishes[id].macros[j],0)))}
 })
}
function periodStrip(){
 return `<div class="utility"><button onclick="todayPlan()">${icon('sun')}Сегодня</button><button onclick="schedule()">График</button><button onclick="rebuildRest()">Пересобрать остаток</button><button onclick="showHistory()">${icon('calendar')}История · ${state.history.length}</button><button onclick="go(4)">${icon('chart')}Аналитика</button><button onclick="settings()">${state.length} дн. · ${rub(state.budget)}</button></div>`
}
function todayPlan(){
 const i=dates.findIndex(d=>localISO(d)===localISO());
 if(i<0){toast('Сегодня вне текущего плана. Выберите дату начала в настройках.');return}
 day=i;whole=false;go(0)
}
function showHistory(){
 dialog('Календарь меню',`<label>Перейти к дате<input type="date" min="${state.start}" max="${localISO(dates.at(-1))}" value="${localISO(dates[day])}" onchange="const n=dates.findIndex(d=>localISO(d)===this.value);if(n>=0){day=n;modal.close();viewWeek(false)}"></label>
 <button class="tint" onclick="settings();$('#builder').elements.start.value='${localISO(atDay(state.start,state.length))}'">Составить следующий план ${icon('right')}</button>
 <p class="sub">При пересборке предыдущий план сохраняется. Восстановление вернёт блюда и даты. Текущие запасы останутся без изменений.</p>
 ${state.history.map((h,i)=>`<button class="choice" onclick="previewHistory(${i})">${icon('calendar')}<div>${date(atDay(h.start,0))} — ${date(atDay(h.start,h.length-1))} · ${h.people} чел.<small>${new Set(h.plan).size} блюд · ${rub(h.cost)} · сохранено ${new Date(h.saved).toLocaleDateString('ru')}</small></div></button>`).join('')||'<small>Предыдущих планов пока нет</small>'}`)
}
function previewHistory(i){
 const h=state.history[i];
 dialog('План на '+h.length+' дн.',`<div class="flex"><button onclick="schedule()">График</button><button onclick="rebuildRest()">Пересобрать остаток</button><button onclick="showHistory()">Назад</button><button class="primary" onclick="restorePlan(${i})">Восстановить</button></div>${Array.from({length:h.length},(_,j)=>`<p><b>${date(atDay(h.start,j))}</b></p>${h.plan.slice(j*3,j*3+3).map((id,k)=>h.skips.includes(j*3+k)?'Пропуск':dishes[id].name).join(' · ')}${h.extras[j]!=null?' · '+dishes[h.extras[j]].name:''}`).join('')}`)
}
function restorePlan(i){
 const h=state.history[i];remember();
 const next={...state,...structuredClone(Object.fromEntries(periodKeys.map(k=>[k,h[k]]))),checked:[],history:[snapshot(state),...state.history.filter((_,idx)=>idx!==i)]};
 state=next;day=0;whole=true;modal.close();go(0);toast('План восстановлен',true)
}
function skipMeal(i){
 if(group(i,state).some(j=>state.made.includes(j))||state.locked.includes(i))return toast('Блюдо приготовлено или закреплено');
 remember();const skips=state.skips.includes(i)?state.skips.filter(x=>x!==i):[...state.skips,i];
 modal.close();change({...state,skips});toast('Покупки пересчитаны',true)
}
function slotOptions(i){
 dialog(meals[i%3],`<p>${dishes[state.plan[i]].name}</p><button class="choice" onclick="finishMeal(${i})">${icon('check')}Приготовлено · списать продукты</button>
 <button class="choice" onclick="skipMeal(${i})">${icon('minus')}Пропустить приём пищи</button><p class="sub">Поменять местами с другим днём</p>
 ${dates.map((dt,j)=>{const pos=j*3+i%3;return canMove(i,pos)?`<button class="choice" onclick="moveMeal(${i},${pos})"><div>${date(dt)}<small>${dishes[state.plan[pos]].name}</small></div></button>`:''}).join('')}`)
}
function canMove(i,j){
 if(i<0||j<0||!dishes[state.plan[i]]||!Number.isInteger(j)||!Number.isInteger(i)||i%3!==j%3||!dishes[state.plan[j]])return false;
 const a=group(i,state),b=group(j,state);
 return a[0]!==b[0]&&![...a,...b].some(p=>state.locked.includes(p)||state.made.includes(p)||state.skips.includes(p))
}
function moveMeal(i,j){
 if(!canMove(i,j))return toast('Для обмена выберите другой свободный день и тот же приём пищи');
 remember();const plan=state.plan.slice();
 group(i,state).forEach(p=>plan[p]=state.plan[j]);group(j,state).forEach(p=>plan[p]=state.plan[i]);
 modal.close();change({...state,plan});toast('Блюда поменялись местами',true)
}
function extraRow(){
 const id=state.extras[day];
 return id==null?'<button class="addSnack" onclick="snackPicker()">+ Добавить перекус или десерт</button>':`<div class="row panel"><button class="plain" onclick="details(${id})">${dishes[id].name} · ${rub(dishes[id].cost*portions(state))}</button><button class="mini" onclick="setSnack(-1)">${icon('close')}</button></div>`
}
function setSnack(id){remember();const extras={...state.extras};if(id<0)delete extras[day];else extras[day]=id;modal.close();change({...state,extras});toast('План обновлён',true)}
function snackPicker(){
 dialog('Дополнительное блюдо',`<p class="sub">Одна порция на человека. Корзина и питание за день будут пересчитаны.</p><input type="search" placeholder="Поиск блюда" oninput="for(const b of modal.querySelectorAll('.choice'))b.hidden=!b.textContent.toLowerCase().includes(this.value.toLowerCase())">${[...pool(0,state),...pool(1,state)].sort((a,b)=>Number(b.style==="Десерты")-Number(a.style==="Десерты")||a.kcal-b.kcal).slice(0,300).map(d=>`<button class="choice" onclick="setSnack(${d.id})">${image(d)}<div>${d.name}<small>${d.time} мин · ${rub(d.cost*portions(state))}</small></div></button>`).join('')}`)
}
