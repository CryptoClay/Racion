tabs.push('Аналитика','Профиль');
Object.assign(paths,{chart:'M4 3v18h17M9 16v-5m5 5V5m5 11V8',dots:'M4 12h1m6 0h1m6 0h1',minus:'M5 12h14'});
let dragged=null,metric=0,clockEnd=0;
function enhance(){
 if(page===1&&$('#shopSearch'))$('#shopSearch').value=shopQuery;
 const strip=$('.days');if(strip)strip.scrollLeft=Math.max(0,strip.querySelector('.chosen').offsetLeft-strip.offsetLeft-strip.clientWidth/2+30);
 document.querySelectorAll('[data-slot]').forEach(el=>{
 el.ondragstart=e=>{dragged=+el.dataset.slot;e.dataTransfer.setData('text/plain',String(dragged))};
 el.ondragover=e=>{if(canMove(dragged,+el.dataset.slot)){e.preventDefault();el.classList.add('target')}};
 el.ondragleave=()=>el.classList.remove('target');
 el.ondrop=e=>{e.preventDefault();moveMeal(dragged,+el.dataset.slot);dragged=null};
 el.ondragend=()=>dragged=null
 })
}
function dishInfo(d,i){
 const tools=activeTools(d,state).map(k=>equipment[k]);
 const pairs=[['Рис','Гречка'],['Курица','Индейка'],['Треска','Лосось'],['Йогурт','Сметана']];
 const alt=pairs.flatMap(a=>a.map((k,j)=>k in d.items&&!state.avoid.includes(a[1-j])&&!state.house.some(m=>m.avoid.includes(a[1-j]))?k+' → '+a[1-j]:'')).filter(Boolean);
 return `${variants(d,i)}<small>${d.time<=15?'Просто':d.time<=35?'Средне':'Потребуется время'} · ${tools.join(', ')||'кухонный инвентарь'} · ${state.people} чел.</small>
 ${alt.length?`<small>Идеи замены без пересчёта · ${alt.join(', ')}</small>`:''}
 <div class="utility stars">${[1,2,3,4,5].map(v=>`<button aria-label="Оценка ${v}" class="${state.scores[d.id]>=v?'lit':''}" onclick="state.scores[${d.id}]=${v};render();details(${d.id},${i})">★</button>`).join('')}<button onclick="toggle('banned',${d.id});details(${d.id},${i})">${state.banned.includes(d.id)?'Вернуть в подбор':'Не предлагать'}</button></div>
 ${i>=0?`<button class="tint" onclick="slotOptions(${i})">${state.made.includes(i)?'Приготовлено ✓':'Списать продукты, пропустить или перенести'}</button>`:''}`
}
function timerTools(){
 return `<div class="utility"><input id="minutes" type="number" min="1" max="600" value="5" aria-label="Минуты"><button onclick="if($('#minutes').value&&$('#minutes').reportValidity()){clockEnd=Date.now()+60000*Number($('#minutes').value);tick()}">Таймер, мин</button><button onclick="document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()">На весь экран</button></div>`
}
function tick(){
 const t=$('#clock');if(!clockEnd)return;
 (modal.open?modal:document.body).append(t);
 const v=Math.max(0,Math.ceil((clockEnd-Date.now())/1000));t.hidden=false;
 t.textContent=(v?Math.floor(v/60)+':'+String(v%60).padStart(2,'0'):'Время вышло')+' ×';
 t.onclick=()=>{clockEnd=0;t.hidden=true}
}
setInterval(tick,1000);
Object.assign(paths,{
 cloud:'M6 18h12a4 4 0 0 0 0-8A6 6 0 0 0 6 8a5 5 0 0 0 0 10Z M12 16V9m-3 3 3-3 3 3',
 download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
 bell:'M5 10a7 7 0 1 1 14 0v5l2 3H3l2-3zM10 21h4',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
 list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
 oven:'M4 3h16v18H4zM4 9h16M8 6h1m5 0h2M8 13h8',
 sliders:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M13 4h4v4h-4zM7 10h4v4H7zM13 16h4v4h-4z',
 leaf:'M20 3C14 7 3 3 4 14c1 9 17 9 16-11ZM3 21l12-11',
 checkList:'M5 4h14v17H5zM9 3h6v3H9zm0 10 2 2 4-5'
})
function mark(k,tone=''){return `<span class="rxMark ${tone}">${icon(k)}</span>`}
function screenTitle(title,actions,subtitle=''){
 return `<div class="rxHead"><div><h1>${title}</h1><div class="rxHint">${subtitle||icon('calendar')+date(dates[0])+' — '+date(dates.at(-1))+' · '+state.people+' чел.'}</div></div><div class="rxActions">${actions}</div></div>`
}
function linkRow(k,name,fn,sub='',tone=''){
 return `<button class="rxLink" onclick="${fn}">${mark(k,tone)}<span>${name}${sub?`<small>${sub}</small>`:''}</span>${icon('right')}</button>`
}
function analytics(){
 const rows=dailyTotals(),events=state.events.filter(e=>e.date>=state.start&&e.date<=localISO(dates.at(-1)))
 const total=t=>events.filter(e=>e.kind===t).reduce((a,e)=>a+e.cost,0)
 const names=['Стоимость блюд','Время готовки','Калории','Белки','Жиры','Углеводы']
 if(!state.cal&&metric>1)metric=0
 const vals=rows.map((d,i)=>[d.cost,cookingTime(i),d.kcal,...d.macros][metric])
 const fmt=v=>metric===0?rub(v):Math.round(v)+['',' мин',' ккал',' г',' г',' г'][metric]
 const freq={};for(const id of rows.flatMap(r=>r.ids))freq[id]=(freq[id]||0)+1
 const spend=total('buy'),buy=bill(state).cost,left=state.budget-spend-buy
 const max=Math.max(...vals,1),avg=vals.reduce((a,b)=>a+b,0)/rows.length
 const stat=(k,title,v,tip,fn,tone='')=>`<button class="rxBox rxStat ${tone}" onclick="${fn}">${mark(k,tone)}<span>${title}<b>${rub(v)}</b><small>${tip}</small></span></button>`
 const dishesByCount=Object.entries(freq).sort((a,b)=>b[1]-a[1])
 return `<div class="rx">
 ${screenTitle('Аналитика',`<button onclick="showHistory()">${icon('history')}История</button><button class="tint" onclick="financeSettings()">${icon('wallet')}Бюджет месяца</button>`)}
 <div class="rxTrio">
 ${stat('wallet','Потрачено',spend,'По журналу за период',"document.getElementById('journal2').scrollIntoView({block:'center'})")}
 ${stat('cart','Осталось купить',buy,'Перейти к покупкам','go(1)','blue')}
 ${stat('chart',left<0?'Сверх бюджета':'Свободно',Math.abs(left),'Лимит на период · '+rub(state.budget),'settings()',left<0?'orange':'purple')}
 </div>
 <div class="rxGrid">
 <div class="rxStack">
 <section class="rxBox">
 <div class="rxLine"><h3>По дням</h3><select aria-label="Показатель графика" onchange="metric=+this.value;render()">${names.slice(0,state.cal?6:2).map((v,i)=>`<option value="${i}" ${metric===i?'selected':''}>${v}</option>`).join('')}</select></div>
 <div class="rxAvg"><b>${fmt(avg)}</b> в среднем за день${metric>=2?' на порцию':metric===0?' по ценам ингредиентов':''}</div>
 <div class="rxScroll"><div class="rxBars" style="--num:${rows.length}">
 ${rows.map(({dt},i)=>`<button class="rxColumn" title="${date(dt)} · ${fmt(vals[i])} — открыть день" onclick="day=${i};whole=false;go(0)"><span class="rxRod" style="height:${Math.round(100*vals[i]/max)}%"><b>${fmt(vals[i])}</b></span><span class="rxDay">${short(i*3).split(' ')[0]} <strong>${dt.getDate()}</strong></span></button>`).join('')}
 </div></div><small class="rxHint">${icon('calendar')}Нажмите на столбец, чтобы открыть меню дня</small>
 </section>
 <section class="rxBox" id="journal2"><div class="rxLine"><h3>Журнал <span class="rxCount">${events.length}</span></h3><button class="tint" onclick="receipt()">${icon('plus')}Чек</button></div>
 ${events.map(e=>`<details class="rxLog"><summary>${date(atDay(e.date,0))} · ${{cook:'Приготовлено',buy:'Покупка',waste:'Отходы'}[e.kind]} <b>${rub(e.cost)}</b></summary>${e.lines.map(l=>l.k+' '+amount(l.k,l.q)).join(' · ')}</details>`).join('')||'<p class="rxText">Здесь появятся внесённые чеки и списания из запасов.</p>'}
 </section></div>
 <div class="rxStack">
 <section class="rxBox"><div class="rxLine"><h3>Блюда в плане</h3><span class="rxCount">${dishesByCount.length} разных</span></div>
 ${dishesByCount.slice(0,5).map(([id,n])=>`<button class="rxLink rxDish" onclick="details(${id})">${image(dishes[id])}<span>${dishes[id].name}</span><small>× ${n}</small></button>`).join('')||'<p class="rxText">В плане нет блюд.</p>'}
 <button class="rxMore" onclick="whole=true;go(0)">Открыть весь план ${icon('right')}</button></section>
 <section class="rxBox"><div class="rxLine"><h3>Из запасов</h3>${icon('home')}</div><div class="rxPair"><span>На готовку<b>${rub(total('cook'))}</b></span><span>Списано в отходы<b>${rub(total('waste'))}</b></span></div><small>По ценам на момент списания</small></section>
 </div></div></div>`
}
function cookingTime(i){
 return state.plan.slice(i*3,i*3+3).reduce((t,id,j)=>t+(group(i*3+j,state).find(p=>!state.skips.includes(p))===i*3+j?dishes[id].time:0),dishes[state.extras[i]]?.time||0)
}
function profile(){
 const light=state.theme==='light'
 const sel=(k,options)=>`<select aria-label="${k==='lookback'?'История меню':'Повторы основы'}" onchange="state.${k}=+this.value;render()">${options.map(([v,t])=>`<option value="${v}" ${(state[k]??(k==='lookback'?30:0))===v?'selected':''}>${t}</option>`).join('')}</select>`
 return `<div class="rx">
 ${screenTitle('Профиль',`<button onclick="state.theme='${light?'dark':'light'}';render()">${icon(light?'moon':'sun')}${light?'Тёмная':'Светлая'} тема</button>`,'Семья, предпочтения и данные')}
 <div class="rxGrid"><div class="rxStack">
 <section class="rxBox">
 <div class="rxLine"><h3>Моя семья <span class="rxCount">${state.house.length}</span></h3><button class="tint" onclick="member()">${icon('plus')}Добавить</button></div>
 ${state.house.map((m,i)=>`<button class="rxLink" onclick="member(${i})"><span class="rxAvatar">${escapeText(m.name.slice(0,1).toUpperCase())}</span><span>${escapeText(m.name)} · ×${m.servings||1}<small>${m.goal} · Исключить — ${m.avoid.join(', ')||'нет'}</small></span>${icon('right')}</button>`).join('')||`<div class="rxEmpty">${mark('family','purple')}<div><b>Для кого готовим?</b><p>Добавьте участников, чтобы учитывать их порции, любимые продукты и исключения.</p></div></div>`}
 <details class="rxInfo"><summary>Как учитываются порции и исключения?</summary>Учитываем размер порции каждого, когда число участников совпадает с количеством человек в меню. В других случаях на каждого приходится одна стандартная порция. КБЖУ указаны на стандартную порцию. При подборе исключаем продукты всех участников. При аллергии дополнительно проверяйте состав.</details>
 </section>
 ${gearPanel()}
 <section class="rxBox"><div class="rxLine"><h3>Подбор блюд</h3><button class="rxMore" onclick="settings()">${icon('tune')}Настройки меню</button></div>

 <label class="rxPref"><span>История меню<small>Реже предлагать недавние блюда</small></span>${sel('lookback',[[0,'Не учитывать'],[7,'7 дней'],[14,'14 дней'],[30,'30 дней']])}</label>
 <label class="rxPref"><span>Повторы одной основы<small>За 7 дней для каждого приёма пищи</small></span>${sel('maxBase',[[0,'Автоматически'],[1,'1 раз'],[2,'2 раза'],[3,'3 раза']])}</label>
 </section>
 <section class="rxBox"><div class="rxLine"><h3>Исключённые блюда <span class="rxCount">${state.banned.length}</span></h3><button class="rxMore" onclick="go(2)">К рецептам ${icon('right')}</button></div>
 ${state.banned.map(id=>`<button class="rxLink rxDish" title="Вернуть в подбор" onclick="toggle('banned',${id})">${image(dishes[id])}<span>${dishes[id].name}</span>${icon('close')}</button>`).join('')||'<p class="rxText">Чтобы скрыть блюдо, откройте рецепт и выберите «Не предлагать».</p>'}</section>
 </div>
 <div class="rxStack">
 ${typeof account==='undefined'?'':account.card()}
 <section class="rxBox"><h3>Мои данные</h3><p class="rxText">Меню, покупки и запасы синхронизируются между устройствами вашего аккаунта.</p>
 ${linkRow('cloud','Резервные копии','cloud()','Копии на вашем сервере','blue')}
 ${linkRow('download','Копия в файл','cloud(true)','Сохранение и восстановление','purple')}
 <a class="rxLink" href="/recipes.sqlite" download>${mark('book')}<span>База рецептов<small>${builtInCount} блюд · SQLite</small></span>${icon('download')}</a>
 </section>
 <section class="rxBox rxSlim"><h3>Быстрый доступ</h3>
 ${linkRow('family','Семейный список','go(7)')}
 ${linkRow('wallet','Бюджет месяца','financeSettings()')}
 ${linkRow('dashboard','Виджеты главной','toolsPanel()')}
 ${linkRow('bell','Сроки и оповещения','notifyStock()',state.notify?'Включены':'Выключены')}
 ${linkRow('chart','Аналитика','go(4)')}
 ${linkRow('spark','Помощник','assistantPanel()')}
 </section></div></div></div>`
}
function member(i=state.house.length){
 const m=state.house[i]||{name:'',avoid:[],prefer:[]};
 const select=(k,v)=>`<select name="${k}">${v.map(t=>`<option ${m[k]===t?'selected':''}>${t}</option>`).join('')}</select>`;
 dialog('Участник семьи',`<form id="member"><label>Имя<input name="nickname" required maxlength="40"></label>
 <div class="row">${['Возраст','Рост, см','Вес, кг'].map((t,j)=>`<label>${t}<input name="p${j}" type="number" min="1" max="999" step=".1" value="${m['p'+j]||''}"></label>`).join('')}</div>
 <label>Размер порции${select("servings",["1","0.5","1.5","2"])}</label><label>Пол${select('sex',['Не указан','Мужской','Женский'])}</label><label>Активность${select('activity',['Низкая','Средняя','Высокая'])}</label><label>Цель${select('goal',['Поддержание','Набор массы','Снижение веса'])}</label><small>Параметры для заметок. Цель по калориям задаётся вручную.</small>
 <p>Пищевые предпочтения</p><div class="tastes">${keys.map((k,j)=>`<label class="row">${k}<select name="k${j}">${['Обычно','Люблю','Исключить'].map((v,n)=>`<option value="${n}" ${n===(m.avoid.includes(k)?2:m.prefer.includes(k)?1:0)?'selected':''}>${v}</option>`).join('')}</select></label>`).join('')}</div>
 <div class="utility"><button class="primary">Сохранить</button>${state.house[i]?`<button type="button" onclick="state.house.splice(${i},1);modal.close();render()">Удалить</button>`:''}</div></form>`);
 const f=$('#member');f.elements.nickname.value=m.name;
 f.onsubmit=e=>{e.preventDefault();const a=Object.fromEntries(new FormData(f)),pick=n=>keys.filter((k,j)=>+a['k'+j]===n);state.house[i]={...a,name:a.nickname,avoid:pick(2),prefer:pick(1)};modal.close();render()}
}
function gearPanel(){
 return `<section class="rxBox"><div class="rxLine"><h3>Моя кухня</h3>${icon('chef')}</div>
 <p class="rxText">Отметьте, чем пользуетесь. Новый план учтёт все нужные для блюда приборы.</p>
 <div class="gearGrid">${Object.entries(equipment).filter(([k])=>k!=='cold').map(([k,label])=>`<label><input type="checkbox" value="${k}" ${availableTool(k,state)?'checked':''} onchange="state.gear=Array.from(this.closest('.gearGrid').querySelectorAll('input:checked'),x=>x.value);state.noOven=!state.gear.includes('oven');render()">${label}</label>`).join('')}</div>
 <label class="rxPref"><span>Сначала продукты из дома<small>Выше приоритет блюд, для которых уже есть основные ингредиенты.</small></span><input class="rxSwitch" type="checkbox" ${state.useStock!==false?'checked':''} onchange="state.useStock=this.checked;render()"></label></section>`
}
