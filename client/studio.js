// Рацион 3 · общие элементы редакторов
const action=(title,call,ico='plus')=>`<button class="tint" onclick="${call}">${icon(ico)}${title}</button>`
const foodOptions=(set=keys)=>set.map(k=>`<option value="${k}"></option>`).join('')
const num=(n,label,v='',min=0,max=1000000,step=1)=>`<label>${label}<input required type="number" name="${n}" value="${v}" min="${min}" max="${max}" step="${step}"></label>`
const opts=(a,v)=>a.map(k=>`<option ${k===v?'selected':''}>${k}</option>`).join('')
const safePic=s=>/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(s)?s:''
const zones3=['Холодильник','Морозилка','Шкаф']
function studioBar(){
 const top=$('main .title')||$('main .rxHead')
 const bars={1:[['Дешевле','cheapPanel()','wallet']],2:[['Подобрать сейчас','nowPanel()','time'],['Заготовки','prepPanel()','chef'],['Рецепт с ИИ','genPanel()','spark']],3:[['Свой продукт','goodsPanel()'],['Партии','lotsPanel()','home'],['Заготовки','prepPanel()','chef'],['Что приготовить','nowPanel()','time']],4:[['Расходы и прогноз','reportPanel()','chart']],5:[['Приложение и уведомления','mobilePanel()','tune'],['Семья','go(7)','user']],7:[['Пригласить','invitePanel()','user']]}
 if(account.user==='family')bars[5].push(['Администрирование','adminPanel()','tune'])
 if(bars[page]) (top||$('main')).insertAdjacentHTML?.(top?'afterend':'afterbegin',`<div class="studio">${bars[page].map(a=>action(...a)).join('')}</div>`)
 if(page===4) $('main').insertAdjacentHTML?.('beforeend',summaryReport())
 if(page===3&&state.goods)$('main').insertAdjacentHTML?.('beforeend',`<section class="rxBox"><h3>Мои продукты</h3><div class="mygoods">${Object.entries(state.goods).map(([k,v])=>`<button onclick="goodsPanel(${keys.indexOf(k)})">${safePic(v.photo)?`<img src="${v.photo}">`:icon('chef')}<span>${k}<small>${v.kcal} ккал · ${amount(k,state.stock[k]||0)}</small></span></button>`).join('')}</div></section>`)
}
async function smallPic(file){
 if(!file?.size)return ''
 const img=await createImageBitmap(file),size=Math.min(img.width,img.height)
 const c=document.createElement('canvas');c.width=c.height=160
 c.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,160,160);img.close()
 return c.toDataURL('image/jpeg',.74)
}
function goodsPanel(idx=-1,seed='',global=false){
 const key=keys[idx]||'',v=kitchenGoods[key]||{},size=v.pack||packs[key]||100
 dialog(global?'Продукт для семьи':key?'Карточка продукта':'Свой продукт',`<form id="goods3">
 <label>Название<input required maxlength="70" name="title" value="${escapeText(key||seed)}" ${key?'readonly':''} placeholder="Колбаса Омский бекон"></label>
 <div class="grid3"><label>Категория<select name="aisle">${opts(Object.keys(foodCategories()),v.aisle)}</select></label>
 <label>Тип питания<select name="diet">${['Растительное','Молочное или яйца','Рыба','Мясо'].map((t,i)=>`<option value="${i}" ${i===(v.diet??(key?foodDiet(key):3))?'selected':''}>${t}</option>`).join('')}</select></label></div>
 <label>Аналог в рецептах<input list="types3" name="base" placeholder="Например, Варёная колбаса" value="${v.base||''}"></label><datalist id="types3">${foodOptions(keys.filter(k=>!state.goods?.[k]&&unitName(k)==='г'))}</datalist>
 <small>Значения с этикетки на 100 г</small>
 <div class="grid3">${num('kcal','ккал',v.kcal??(key?energy(key).toFixed(1):''),0,1000,.1)}${['Белки','Жиры','Углеводы'].map((t,i)=>num('pfc'[i],t,v['pfc'[i]]??nutrients[key]?.[i]??'',0,100,.1)).join('')}
 ${num('pack','Упаковка, г',size,1)}${num('price','Цена за пачку, ₽',key?+(prices[key]*size/1000).toFixed(2):'',0,100000,.01)}</div>
 ${global?'':num('stock','Добавить в запасы, г',0)}
 <label>Фотография<input type="file" accept="image/*" name="photo"></label><button class="primary">Сохранить</button></form>`)
 const f=$('#goods3')
 f.onsubmit=async e=>{
 e.preventDefault();const a=Object.fromEntries(new FormData(f)),k=a.title.trim()
 if(!safeFood(k)||!key&&keys.some(x=>x.toLowerCase()===k.toLowerCase()))return toast('Проверьте название. Используйте уникальное имя без специальных знаков.')
 if(a.base&&(!keys.includes(a.base)||unitName(a.base)!=='г'||a.base===k||state.goods?.[a.base]))return toast('Выберите аналог в граммах из списка')
 if(a.base&&foodDiet(a.base)>+a.diet)return toast('Проверьте тип питания и аналог');if(+a.p+ +a.f+ +a.c>101)return toast('Проверьте сумму БЖУ')
 try{
 const obj={price:+a.price*1000/+a.pack,pack:+a.pack,p:+a.p,f:+a.f,c:+a.c,kcal:+a.kcal,aisle:a.aisle,diet:+a.diet,base:a.base,photo:await smallPic(a.photo)||v.photo||''}
 if(global)return publish3('goods',k,obj)
 if(!registerFood(k,obj))return toast('Проверьте поля')
 state.goods={...state.goods,[k]:obj}
 modal.close();change({...state,stock:{...state.stock,...(+a.stock?{[k]:(state.stock[k]||0)+ +a.stock}:{})}});toast('Сохранено · '+k)
 }catch{toast('Не удалось сохранить. Проверьте фотографию и соединение')}
 }
}
function lotsPanel(idx=-1){
 const k=keys[idx],a=state.lots?.[k]||(!state.stock[k]?[]:[{q:state.stock[k],date:state.expiry[k]||'',zone:state.zones[k]||zones3[0]}])
 dialog('Партии и сроки',`<form id="lotPick"><input required list="lotNames" placeholder="Название продукта" value="${k||''}"><datalist id="lotNames">${foodOptions()}</datalist><button class="tint">Открыть</button></form>
 ${k?`<form id="lotRows"><div></div><button type="button" class="tint">＋ Ещё упаковка</button><small>Укажите все остатки. При готовке сначала расходуются ближайшие по сроку годные партии. Удаление строки корректирует остаток.</small><button class="primary">Сохранить партии</button></form>`:`<div class="mygoods">${Object.keys(state.stock).map(p=>`<button onclick="lotsPanel(${keys.indexOf(p)})">${p} · ${amount(p,state.stock[p])}</button>`).join('')}</div>`}`)
 $('#lotPick').onsubmit=e=>{e.preventDefault();const i=keys.indexOf(e.target.elements[0].value);if(i>=0)lotsPanel(i);else toast('Выберите продукт из списка')}
 if(!k)return
 const f=$('#lotRows')
 function row(b={}){
 f.firstElementChild.insertAdjacentHTML('beforeend',`<section class="rxBox"><div class="grid3">${num('qty','Остаток, '+unitName(k),b.q,1)}<label>Годен до<input type="date" value="${b.date||''}"></label></div><select>${opts(zones3,b.zone)}</select><div class="utility"><button type="button" onclick="this.closest('section').remove()">Убрать</button><button type="button" class="discard">В отходы</button></div></section>`)
 const node=f.firstElementChild.lastElementChild
 node.querySelector('.discard').onclick=()=>{if(b.q&&a.includes(b)&&confirm('Списать всю сохранённую партию?')){remember();const copy=a.filter(x=>x!==b);state.lots={...state.lots,[k]:copy};logEvent('waste',[{k,q:b.q,cost:rate(k,state)*b.q}]);const stock={...state.stock};if(copy.length)stock[k]-=b.q;else delete stock[k];modal.close();change({...state,stock});toast('Списано',true)}else if(!b.q)node.remove()}
 }
 if(a.length)a.forEach(row);else row()
 f.children[1].onclick=()=>row()
 f.onsubmit=e=>{e.preventDefault();const rows=[...f.querySelectorAll('section')].map(el=>({q:+el.querySelector('input').value,date:el.querySelector('[type=date]').value,zone:el.querySelector('select').value}));remember();const stock={...state.stock};if(!rows.length)delete stock[k];else stock[k]=rows.reduce((s,b)=>s+b.q,0);modal.close();change({...state,stock,lots:{...state.lots,[k]:rows}});toast('Партии сохранены',true)}
}
function nowPanel(){
 dialog('Что приготовить сейчас',`<form id="now3"><label>Обязательные продукты через запятую<input placeholder="Креветки, Ананасы консервированные" list="in3"></label><datalist id="in3">${foodOptions()}</datalist>
 <div class="mygoods">${Object.keys(state.stock).filter(k=>usable(k,state)).map(k=>`<button type="button" data-idx="${keys.indexOf(k)}">＋ ${k}</button>`).join('')}</div>
 <div class="grid3">${num('min','До, мин',state.time,1,600)}${num('budget','Докупить до, ₽',1000)}</div><button class="primary">Подобрать</button></form><div id="picks3"></div>`)
 const f=$('#now3'),input=f.querySelector('input')
 f.querySelectorAll('button[data-idx]').forEach(b=>b.onclick=()=>{input.value=[...new Set([...input.value.split(',').map(s=>s.trim()).filter(Boolean),keys[b.dataset.idx]])].join(', ')})
 f.onsubmit=e=>{e.preventDefault()
 const needles=input.value.split(',').map(x=>x.trim()).filter(Boolean),s={...state,time:+f.elements.min.value}
 const results=[...pool(0,s),...pool(1,s)].filter(d=>needles.every(q=>Object.keys(d.items).some(k=>keys.includes(q)?k===q:findFood(k,q)))).map(d=>{
 const list=add({},d,portions(s)),missing=Object.keys(list).filter(k=>list[k]>Math.max(0,usable(k,s)-(s.reserve?.[k]||0)))
 const b=bill({...s,stock:Object.fromEntries(Object.keys(list).map(k=>[k,Math.max(0,usable(k,s)-(s.reserve?.[k]||0))])),lots:{},reserve:{}},list)
 return {d,missing,cost:b.cost,score:1-missing.length/Object.keys(list).length}
 }).filter(o=>o.cost<=+f.elements.budget.value).sort((a,b)=>b.score-a.score||a.cost-b.cost||a.d.time-b.d.time)
 $('#picks3').innerHTML=results.slice(0,30).map(({d,missing,cost,score})=>`<button class="choice" onclick="details(${d.id})"><div>${d.name}<small>${d.time} мин · ${missing.length?'Докупить — '+missing.join(', '):'Всё есть'}</small></div><b>${Math.round(score*100)}%<small>${rub(cost)}</small></b></button>`).join('')||'<p>Совпадений нет. Проверьте время, бюджет и технику.</p>'
 };f.requestSubmit()
}
const swapGroups=['Гауда|Чеддер|Российский сыр|Маасдам|Эдам|Голландский сыр|Моцарелла','Куриный фарш|Фарш из индейки','Говяжий фарш|Свиной фарш|Фарш домашний','Рис|Рис длиннозёрный|Рис басмати|Рис жасмин','Пенне|Макароны|Фузилли|Рожки','Сметана|Йогурт греческий','Паприка|Копчёная паприка','Орегано|Итальянские травы|Прованские травы','Тёртые томаты|Томаты резаные','Масло растительное|Масло подсолнечное|Масло оливковое'].map(x=>x.split('|'))
function alternatives(k){
 const list=swapGroups.find(g=>g.includes(k))||[]
 return [...new Set([...list,...Object.keys({...account.shared?.goods,...state.goods}).filter(p=>kitchenGoods[p]?.base===k)])].filter(x=>x!==k&&keys.includes(x)&&!state.avoid.includes(x)&&!state.house.some(m=>m.avoid.includes(x))&&(kitchenGoods[x]?.diet||0)<=state.diet)
}
function subPanel(id,i){
 const d=dishes[id],choices=[]
 for(const k in d.items)for(const alt of alternatives(k)){
 if(alt in d.items||[...state.avoid,...state.house.flatMap(m=>m.avoid)].some(k=>excludesFood({items:{[alt]:1}},k)))continue
 const next=substitute({...d,steps:cookingSteps(d),tools:activeTools(d,state)},k,alt);calculate(next,state)
 choices.push({k,alt,next,home:usable(alt,state)})
 }
 dialog('Замена ингредиента','<small>Сравнение на порцию, замена 1 к 1. Проверьте этикетку, состав и шаги перед сохранением. Откроется редактируемый вариант.</small>'+choices.sort((a,b)=>b.home-a.home||a.next.cost-b.next.cost).map(({k,alt,next,home},n)=>`<button class="choice"><div>${k} → ${alt}<small>${home?'Дома '+amount(alt,home):'Докупить'} · ${next.kcal} ккал · ${next.macros.map(Math.round).join(' / ')} г</small></div><b>${rub(next.cost)}<small>${next.cost>d.cost?'+':''}${rub(next.cost-d.cost)}</small></b></button>`).join('')+(!choices.length?'<p>Нет подходящих аналогов. Добавьте свой продукт с привязкой к ингредиенту.</p>':''))
 modal.querySelectorAll('.choice').forEach((b,j)=>b.onclick=()=>{modal.close();newRecipe(choices[j].next,true)})
}

const prepBook=[
 ['Овощной бульон',800,{Морковь:120,Лук:80,Сельдерей:90,'Лавровый лист':1},'Промойте и крупно нарежьте овощи. Залейте литром воды, доведите до кипения. Томите 35 минут и процедите. Укажите фактический выход.'],
 ['Тесто для лапши',300,{Мука:200,Яйца:2,Соль:2},'Смешайте муку и соль. Вмешайте яйца и вымесите до гладкости. Оставьте под крышкой на 30 минут. Перед едой раскатайте, нарежьте и отварите до готовности.'],
 ['Котлеты куриные сырые',600,{'Куриный фарш':500,Лук:70,'Панировочные сухари':30,Соль:4},'Соедините фарш с мелко нарезанным луком и солью. Сформуйте котлеты, обваляйте в сухарях и заморозьте по отдельности. Перед подачей приготовьте до 74 °C внутри.'],
 ['Фрикадельки сырые',550,{'Говяжий фарш':500,Лук:50,Соль:4},'Измельчите лук и вмешайте в фарш с солью. Скатайте шарики и заморозьте на доске одним слоем. При приготовлении доведите центр до 71 °C или выше.'],
 ['Зажарка для супа',300,{Лук:150,Морковь:200,'Масло растительное':20},'Мелко нарежьте лук, натрите морковь. Пассеруйте на масле до мягкости, остудите и разделите на порции.']
]
function prepPanel(){
 dialog('Заготовки',`<div class="studio">${action('Соусы и маринады','saucesPanel()','chef')}${action('Свой состав','mixEditor()')}</div>${prepBook.map(([title,q,items,text],i)=>`<details class="rxBox"><summary>${title} · ~${q} г</summary><p>${text}</p>${Object.entries(items).map(([k,v])=>k+' '+amount(k,v)).join(' · ')}<button class="tint" onclick="makePrep(...prepArgs(${i}))">Оприходовать</button></details>`).join('')}`)
}
function prepArgs(i){const [t,q,m]=prepBook[i];return [t,m,q]}
function mixEditor(){
 dialog('Своя заготовка',`<form id="mix3"><input placeholder="Название" required maxlength="45">${num('out','Выход, г',500,1)}<datalist id="mixFoods">${foodOptions()}</datalist><div></div><button type="button" class="tint">＋ Ингредиент</button><button class="primary">Проверить состав</button></form>`)
 const f=$('#mix3'),line=()=>f.querySelector('div').insertAdjacentHTML('beforeend','<section class="grid3"><input required list="mixFoods" placeholder="Продукт"><input type="number" placeholder="г, мл или шт." min="1" max="10000" required></section>')
 line();f.querySelector('button').onclick=line
 f.onsubmit=e=>{e.preventDefault();const m={};for(const row of f.querySelectorAll('section')){const [k,v]=row.children;if(!keys.includes(k.value))return toast('Выберите продукт из списка');m[k.value]=(m[k.value]||0)+ +v.value}makePrep(f.elements[0].value,m,+f.elements.out.value)}
}
function makePrep(title,items,q,id){
 const d={items};calculate(d,state)
 const need=Object.keys(items).filter(k=>usable(k,state)<items[k]),base=({1:'Соус тартар',3:'Песто',5:'Соус сырный',6:'Соус терияки',7:'Соус ранч',8:'Соус барбекю'})[id]
 dialog('Готовая партия',`<form id="make3"><input required maxlength="80" name="label" value="${escapeText(title+' домашний')}">
 <small>Будет списано · ${rub(d.cost)}. Проверьте вес и пищевую ценность. Для процеженных заготовок оценка завышена.</small>
 ${Object.entries(items).map(([k,v])=>`<div class="rxLine"><span>${k}</span><b class="${need.includes(k)?'warn':''}">${amount(k,v)} / ${usable(k,state)}</b></div>`).join('')}
 ${num('out','Фактический выход, г',q,1,50000)}<label>Годен до<input name="until" type="date" min="${localISO()}" required></label><select name="zone">${opts(zones3,title.includes('сырые')?zones3[1]:zones3[0])}</select>
 <label>Заменяет покупной продукт<input list="analogs" name="analog" value="${base||''}"></label><datalist id="analogs">${foodOptions(keys.filter(k=>unitName(k)==='г'))}</datalist>
 ${need.length?'<p class="warn">Не хватает — '+need.join(', ')+'</p>':'<button class="primary">Списать и добавить в запасы</button>'}</form>`)
 $('#make3').onsubmit=e=>{
 e.preventDefault();if(need.length)return
 const {label,out,until,zone,analog}=Object.fromEntries(new FormData(e.target)),k=label.trim()
 if(!safeFood(k)||keys.includes(k)||analog&&(!keys.includes(analog)||unitName(analog)!=='г'))return toast('Укажите уникальное название партии и проверьте аналог')
 const [p,f,c]=d.macros.map(x=>100*x/+out),v={p,f,c,price:d.cost*1000/out,pack:0,kcal:Math.round(d.kcal*100/out),diet:Math.max(...Object.keys(items).map(foodDiet)),base:analog,aisle:'Соленья и заготовки',ingredients:items}
 remember();if(!registerFood(k,v))return
 const next=structuredClone(state);next.goods={...next.goods,[k]:v}
 const lines=Object.entries(items).map(([k,q])=>{if(next.lots?.[k])moveLot(next,k,-q);next.stock[k]-=q;if(!next.stock[k]){delete next.stock[k];delete next.expiry[k]}return {k,q,cost:q*rate(k,state)}})
 next.stock[k]=+out;moveLot(next,k,+out,false,until,zone)
 if(id!=null&&next.sauces)delete next.sauces[id]
 next.events.unshift({date:localISO(),kind:'cook',lines,cost:d.cost})
 modal.close();change(next);toast('Готовая партия добавлена')
 }
}
function cheapPanel(){
 const rows=[]
 for(const [k,q] of Object.entries(bill(state).buy)){
 const amountNeeded=Math.max(0,needs(state)[k]-usable(k,state))
 for(const alt of alternatives(k)){
 const cost=bill(state,{[alt]:amountNeeded+usable(alt,state)}).cost,save=rate(k,state)*q-cost
 if(save>0)rows.push({k,alt,cost,save})
 }}
 dialog('Дешевле в этом магазине',`<small>Ориентировочная экономия при покупке того же количества с учётом упаковок. Для замены откройте рецепт.</small>${rows.sort((a,b)=>b.save-a.save).map(o=>`<button class="choice" onclick="subPanel(${state.plan.find(id=>o.k in dishes[id].items)??-1},-1)" ${state.plan.some(id=>o.k in dishes[id].items)?'':'disabled'}><div>${o.k} → ${o.alt}<small>Цена покупки · ${rub(o.cost)}</small></div><b>−${rub(o.save)}</b></button>`).join('')||'<p>Более дешёвых аналогов не найдено</p>'}${action('Сравнить магазины','compareStores(3)','cart')}`)
}
function summaryReport(){
 const end=localISO(),from=localISO(atDay(end,-29)),events=state.events.filter(e=>e.date>=from&&e.date<=end),sumFor=t=>events.filter(e=>e.kind===t).reduce((a,e)=>a+e.cost,0)
 const spend=sumFor('buy'),waste=sumFor('waste'),n=events.length?Math.max(1,1+Math.round((atDay(end,0)-atDay(events.map(e=>e.date).sort()[0],0))/86400000)):0
 const tally={}
 for(const e of events)for(const l of e.lines){
 const t=tally[l.k]??={cook:0,buy:0,waste:0}
 t[e.kind]+=e.kind==='cook'?l.q:l.cost
 }
 const nextMonth=new Date(new Date().getFullYear(),new Date().getMonth()+2,0).getDate()
 return `<section class="rxBox"><h3>Последние 30 дней</h3><div class="grid3">${[['Куплено',rub(spend)],['Выброшено',rub(waste)],['Разных блюд в плане',new Set(state.plan).size],['Прогноз на следующий месяц',n>=7?rub(spend/n*nextMonth):'Нужно 7 дней истории']].map(([l,v])=>`<div class="metric3"><small>${l}</small><b>${v}</b></div>`).join('')}</div>
 <small>Прогноз по среднему расходу за ${n} дн. с первой записи в периоде. В журнале сохраняются последние 500 операций.</small>
 ${Object.entries(tally).sort((a,b)=>b[1].waste-a[1].waste||b[1].buy-a[1].buy).slice(0,12).map(([k,t])=>`<div class="rxLine"><span>${k}<small>Покупки ${rub(t.buy)} · потери ${rub(t.waste)}</small></span><b>${t.cook?'Осталось на '+Math.floor(usable(k,state)*n/t.cook)+' дн.':'—'}</b></div>`).join('')}</section>`
}
function reportPanel(){dialog('Расходы и прогноз',summaryReport()+action('Найти экономию','cheapPanel()','wallet'))}
let queue3=[],timers3=[],active3
function trackCook(id,i,n,j){
 active3={id,i,n,j};queue3=queue3.filter(t=>t.id!==id);queue3.push(active3)
}
function queueDish(id,i,n){trackCook(id,i,n,0);modal.close();toast('Добавлено. Откройте ещё один рецепт или нажмите «Готовить».');timerBar()}
function timerBar(){
 let el=$('#timerDock')
 if(!el&&document.createElement){el=document.createElement('div');el.id='timerDock';document.body.append(el)}
 if(!el)return
 el.innerHTML=timers3.map((t,i)=>`<button onclick="timers3.splice(${i},1);timerBar()">${t.label} · ${Math.ceil((t.end-Date.now())/1000)} с ×</button>`).join('')+(queue3.length?`<button onclick="showQueue()">Готовка · ${queue3.length}</button>`:'')
 el.hidden=!el.innerHTML
 if(el.parentElement!==(modal.open?modal:document.body))(modal.open?modal:document.body).append(el)
}
function showQueue(){dialog('Параллельная готовка',queue3.map(({id,i,n,j},p)=>`<div class="rxLine"><button onclick="cook(${id},${i},${n},${j})">${dishes[id].name} · шаг ${j+1}</button><button onclick="queue3.splice(${p},1);showQueue()">×</button></div>`).join('')||'Все блюда закрыты')}
function handsFree(id,i,n,j){
 setTimeout(timerBar,0)
 return `<div class="studio">${action('Прочитать','sayStep()','chef')}${action('Голос','listenStep()','spark')}${action('Таймер','moreTimer('+id+')','time')}</div><small>Команды «дальше», «назад», «повтори»</small>`
}
function moreTimer(id){const m=Number(prompt('Минут','5'));if(m>0&&m<=600){timers3.push({end:Date.now()+m*60000,label:dishes[id].name.slice(0,18)});timerBar()}}
function notifyLocal(title,body){if(typeof Notification!=='undefined'&&Notification.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification(title,{body}));else toast(title+' · '+body)}
setInterval(()=>{
 if(!timers3.length&&!queue3.length)return
 timers3=timers3.filter(t=>{if(t.end>Date.now())return true;notifyLocal('Время вышло',t.label);return false})
 timerBar()
},1000)
function sayStep(){if(!window.speechSynthesis)return toast('Озвучивание недоступно');speechSynthesis.cancel();const u=new SpeechSynthesisUtterance($('.cooking p').textContent);u.lang='ru-RU';speechSynthesis.speak(u)}
function listenStep(){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)return toast('Браузер не поддерживает голосовые команды')
 const r=new R();r.lang='ru-RU';r.onresult=e=>{
 const cmd=e.results[0][0].transcript.toLowerCase(),{id,i,n,j}=active3
 if(cmd.includes('повтор'))return sayStep()
 const step=j+(/дал|впер|след/.test(cmd)?1:cmd.includes('назад')?-1:0)
 if(step!==j&&step>=0&&step<cookingSteps(dishes[id]).length)cook(id,i,n,step);else toast('Команда не выполнена')
 };r.onerror=()=>toast('Проверьте доступ к микрофону');r.start()
}
async function genPanel(){
 dialog('Рецепт с ИИ',`<p>Локальная Ollama получит ваш запрос и список доступных продуктов. Перед сохранением проверьте состав и шаги.</p><form id="ai3"><textarea required maxlength="600" placeholder="Что приготовить в аэрогриле за 30 минут?"></textarea><button class="primary">Создать черновик</button></form><div id="aiOut"></div>`)
 $('#ai3').onsubmit=async e=>{
 e.preventDefault();const f=e.target,out=$('#aiOut')
 const avoid=[...state.avoid,...state.house.flatMap(m=>m.avoid)]
 const allowed=keys.filter(k=>foodDiet(k)<=state.diet&&!avoid.some(x=>excludesFood({items:{[k]:1}},x)))
 const foods=allowed.filter(k=>f.elements[0].value.toLowerCase().includes(k.toLowerCase())).concat(allowed.filter(k=>usable(k,state)),allowed.filter(k=>!kitchenGoods[k]),['Соль','Чеснок','Куриная грудка','Куриный фарш','Говяжий фарш','Перец болгарский','Ананасы консервированные','Креветки','Чёрный перец'].filter(k=>allowed.includes(k)))
 f.querySelector('button').disabled=true;out.textContent='Готовлю черновик…'
 try{
 const d=await post('/api/draft',{question:f.elements[0].value,foods:Object.fromEntries([...new Set(foods)].slice(0,100).map(k=>[k,usable(k,state)])),gear:Object.keys(equipment).filter(k=>availableTool(k,state)),minutes:state.time})
 if(!Object.keys(d.items).every(k=>allowed.includes(k))||!d.tools.every(k=>Object.hasOwn(equipment,k)&&availableTool(k,state)))throw Error()
 calculate(d,state)
 out.innerHTML=`<h3>${escapeText(d.name)}</h3><p>${d.kcal} ккал · ${rub(d.cost)} за порцию</p>${Object.entries(d.items).map(([k,q])=>`<div class="rxLine"><span>${k}</span><b>${amount(k,q)} · дома ${usable(k,state)}</b></div>`).join('')}<button class="tint">Проверить шаги и сохранить</button>`
 out.querySelector('button').onclick=()=>{modal.close();newRecipe(d,true)}
 }catch{out.textContent='Проверьте Ollama и состав ответа. Некорректный черновик не сохранён.'}finally{f.querySelector('button').disabled=false}
 }
}

function foodDiet(k){return kitchenGoods[k]?.diet??(['Курица','Говядина','Индейка'].includes(k)?3:['Лосось','Треска'].includes(k)?2:['Яйца','Молоко','Сливки','Пармезан','Творог','Сметана','Йогурт','Фета'].includes(k)?1:0)}
async function invitePanel(){
 if(account.user!=='family')return toast('Приглашения создаёт владелец семьи')
 try{
 const {token}=await post('/api/invite',{})
 dialog('Приглашение на сутки',`<p>Ссылка создаёт один аккаунт с доступом к общим спискам и запасам. Передайте её лично участнику семьи.</p><input readonly id="inviteLink" value="${location.origin}/login#invite=${token}"><button class="primary" onclick="$('#inviteLink').select();navigator.clipboard?.writeText($('#inviteLink').value)">Копировать</button>`)
 }catch{toast('Приглашение не создано')}
}
async function publish3(kind,key,value){
 try{
 if(!await account.flush())throw Error()
 await post('/api/studio',{kind,key,value,rev:account.shared.rev})
 location.reload()
 }catch{toast('Не сохранено. Проверьте поля и обновите страницу при конфликте версий.')}
}
async function adminPanel(){
 if(account.user!=='family')return
 dialog('Администрирование','Проверяем службы…')
 const r=await fetch('/api/admin/system')
 if(!r.ok)return dialog('Администрирование','Нет доступа к серверу')
 const x=await r.json(),s=account.shared.settings||{}
 dialog('Администрирование',`<div class="grid3">${[['База',x.db],['Redis',x.redis?'Подключён':'Нет связи'],['Celery',x.worker&&Date.now()-x.worker<240000?'Работает':'Нет сигнала'],['Ollama',x.ai?'Настроена':'Выключена']].map(([k,v])=>`<div class="metric3"><small>${k}</small><b>${v}</b></div>`).join('')}</div>
 <div class="studio">${action('Аккаунты','account.manage()','user')}${action('Пригласить','invitePanel()')}${action('Копия меню','cloud()','cloud')}${action('Обновить цены','refreshServer(this)','cart')}</div>
 <section class="rxBox"><h3>Справочник семьи</h3><p>Изменения видны после перезагрузки. Личные продукты останутся в своём аккаунте.</p>
 <div class="studio">${action('Добавить продукт',"goodsPanel(-1,'',true)")}</div>
 <form id="editFood"><input required list="all3" placeholder="Изменить продукт"><datalist id="all3">${foodOptions(keys.filter(k=>unitName(k)==='г'&&!state.goods?.[k]))}</datalist><button>Открыть карточку</button></form>
 <form id="editDish"><input required list="allDishes" placeholder="Название блюда"><datalist id="allDishes">${dishes.slice(0,builtInCount).map(d=>`<option value="${escapeText(d.name)} · №${d.id}">`).join('')}</datalist><button>Изменить рецепт и фото</button></form></section>
 <form id="sources3"><label>Модель Ollama<input name="model" maxlength="80" value="${escapeText(x.model)}"></label>
 <label class="flex"><input type="checkbox" name="omsk" ${s.omsk!==false?'checked':''}>Каталог Омска</label><label class="flex"><input type="checkbox" name="catalog" ${s.catalog!==false?'checked':''}>Акции</label><button class="primary">Сохранить настройки</button></form>
 <h3>Ошибки загрузки</h3>${x.errors.map(([k,t,msg])=>`<small>${escapeText(k)} · ${new Date(t).toLocaleString('ru')} · ${escapeText(msg)}</small>`).join('')||'Нет записей'}
 <h3>Обновления</h3><p>3.0 · Партии, свои продукты, заготовки, приглашения и офлайн-копия</p><p>2.2 · Моя кухня и соусы</p><p>2.1 · Аккаунты и синхронизация</p>`)
 $('#editFood').onsubmit=e=>{e.preventDefault();const i=keys.indexOf(e.target.elements[0].value);if(i>=0&&unitName(keys[i])==='г'&&!state.goods?.[keys[i]])goodsPanel(i,'',true);else toast('Выберите продукт из списка')}
 $('#sources3').onsubmit=e=>{e.preventDefault();const a=e.target.elements;publish3('settings','config',{model:a.model.value,omsk:a.omsk.checked,catalog:a.catalog.checked})}
 $('#editDish').onsubmit=e=>{
 e.preventDefault();const id=Number(e.target.elements[0].value.split(' · №').pop()),d=dishes[id]
 if(!d||id>=builtInCount)return toast('Выберите блюдо')
 dialog('Редактор рецепта',`<form id="dishEdit"><input required value="${escapeText(d.name)}" maxlength="80">${num('time','Минут',d.time,1,600)}<label>Шаги, по одному на строку<textarea required rows="12">${escapeText(d.steps.join('\n'))}</textarea></label><label>Новое фото<input type="file" accept="image/*"></label><button class="primary">Опубликовать для семьи</button></form>`)
 $('#dishEdit').onsubmit=async ev=>{ev.preventDefault();const [a,b,c,p]=ev.target.elements;await publish3('recipes',String(id),{name:a.value,time:+b.value,steps:c.value.split('\n').map(s=>s.trim()).filter(Boolean),photo:await smallPic(p.files[0])||d.cover||''})}
 }
}
async function disablePush3(){
 try{
 if(!navigator.serviceWorker)return
 const r=await navigator.serviceWorker.getRegistration(),sub=await r?.pushManager?.getSubscription()
 if(sub){await sub.unsubscribe();await post('/api/push',{endpoint:sub.endpoint,remove:true})}
 }catch{}
}
async function mobilePanel(){
 dialog('Приложение и уведомления',`<p>В меню браузера выберите «Установить приложение» или «На экран Домой». Для этих функций нужен HTTPS или localhost.</p>
 <div class="studio">${action('Включить уведомления','enablePush3()','time')}${action('Отключить','disablePush3()','close')}</div>
 <h3>Без сети</h3><p>Снимок меню и покупок на этом устройстве. После изменений сохраните его заново. Копия остаётся зашифрованной после выхода.</p><form id="save3"><input type="password" minlength="10" required autocomplete="new-password" placeholder="Пароль копии от 10 символов"><button class="primary">Сохранить снимок</button></form>
 <div class="studio"><a href="/offline.html">Открыть копию</a><button onclick="localStorage.removeItem('ration-offline3');toast('Копия удалена')">Удалить</button></div>`)
 $('#save3').onsubmit=async e=>{
 e.preventDefault()
 try{
 if(!navigator.serviceWorker||!isSecureContext)throw Error()
 await navigator.serviceWorker.ready
 const summary=['Рацион · '+new Date().toLocaleString('ru'),'','КУПИТЬ',...Object.entries(bill(state).buy).filter(([k])=>!state.checked.includes(k)).map(([k,v])=>k+' · '+amount(k,v)),'',...dates.flatMap((dt,i)=>[date(dt),...dayIds(i).map(id=>'• '+dishes[id].name),''])]
 localStorage.setItem('ration-offline3',await cryptCopy(e.target.elements[0].value,summary.join('\n')));toast('Снимок сохранён');e.target.reset()
 }catch{toast('Нужны HTTPS, поддержка офлайн-режима и свободное место')}
 }
}
async function enablePush3(){
 try{
 if(await Notification.requestPermission()!=='granted')throw Error()
 const r=await navigator.serviceWorker.ready,{key}=await (await fetch('/api/push')).json()
 const sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
 await post('/api/push',sub.toJSON());toast('Уведомления включены')
 }catch{toast('Не удалось подписаться. Проверьте HTTPS и разрешение браузера.')}
}

function sharePantry3(){
 const stock=Object.fromEntries(Object.keys(state.stock).filter(k=>!state.goods?.[k]&&usable(k,state)>0).map(k=>[k,usable(k,state)]))
 if(confirm('Заменить общие остатки? Будет отправлено позиций — '+Object.keys(stock).length))editFamily('stock','','',stock)
}

function parseTicket3(line){
 const t=line.toLowerCase().replaceAll('ё','е').replace(/(\d),(\d)/g,'$1.$2')
 const k=[...keys].sort((a,b)=>b.length-a.length).find(k=>t.includes(k.toLowerCase().replaceAll('ё','е')))
 const a=t.match(/\d+(?:\.\d+)?/g)?.map(Number)||[]
 const m=t.match(/(\d+(?:\.\d+)?)\s*(кг|мл|шт|г|л)(?=$|[\s.×*])/)
 const qty=m?Math.round(Number(m[1])*(m[2]==='кг'||m[2]==='л'?1000:1)):a.at(-2)
 return {k,qty,cost:a.length>=2?a.at(-1):undefined}
}
