// Persistent tasks are owned by the account. No photos or answers in localStorage.
const chefAI=(()=>{
 const esc=x=>escapeText(String(x??''))
 const labels={chat:'Вопрос',recipe:'Из запасов',week:'Меню недели',photo:'Фото',swap:'Замена',describe:'Описание',warm:'Прогрев',unload:'Выгрузка'}
 const pending=x=>x.status==='waiting'||x.status==='running'
 const omitted=()=>[...state.avoid,...state.house.flatMap(m=>m.avoid)]
 const allowed=k=>keys.includes(k)&&foodDiet(k)<=state.diet&&!omitted().some(x=>excludesFood({items:{[k]:1}},x))
 const stocks=()=>keys.filter(k=>usable(k,state)>0&&allowed(k)).sort((a,b)=>(state.expiry[a]||'9999').localeCompare(state.expiry[b]||'9999'))
 const context=()=>JSON.stringify({исключить:omitted(),бюджет:state.budget,человек:state.people,минут:state.time,питание:state.diet,
  техника:Object.keys(equipment).filter(k=>availableTool(k,state)).map(k=>equipment[k]),дома:stocks().slice(0,40).map(k=>k+' '+amount(k,usable(k,state)))}).slice(0,1700)
 let jobs=[],selected='',draft='',ticket=0,timer,watch,parent='',fresh=false
 const current=()=>jobs.find(j=>j.id===selected)
 async function api(url,body){
  const photo=body instanceof Blob
  const r=await fetch('/api/'+url,body===undefined?{cache:'no-store'}:{method:'POST',
    headers:{'Content-Type':photo?'application/octet-stream':'application/json'},body:photo?body:JSON.stringify(body)})
  const data=await r.json().catch(()=>({}))
  if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Не удалось выполнить запрос. Проверьте соединение и данные.')
  return data
 }
 async function send(b){
  try{
   const r=await api(b instanceof Blob?'ai/photo':'ai',b)
   selected=r.id;fresh=false;parent='';draft=''
   if(modal.open)modal.close()
   go(8)
   if(r.cached)toast('Нашёл готовый ответ за последние сутки')
   return true
  }catch(e){toast(e.message);return false}
 }
 let includeAll=false
 function chatContext(text){
  const q=text.toLowerCase()
  if(!parent&&/^(?:привет[ ,!.]*)?что (?:ты )?умеешь[?!. ]*$/.test(q))return ''
  const full=includeAll
  const lines=['Питание: '+['растительное','с яйцами и молочным','с рыбой','все продукты'][state.diet]]
  if(kitchenChat.taste())lines.push(kitchenChat.taste())
  const avoid=[...new Set(omitted())]
  if(avoid.length)lines.push('Исключить: '+avoid.join(', '))
  if(lines.join('\n').length>1800)throw Error('Список исключений слишком длинный для чата. Используйте подбор в разделе плана.')
  if(full||/меню|рацион|план питан|мо[иёе] (завтрак|обед|ужин)|на недел|сегодня|завтра|вчера/.test(q)){
   lines.push('Меню: '+state.plan.slice(0,21).map(i=>dishes[i].name).join(', ').slice(0,900))
  }
  if(full||/запас|холодильник|дома|приготов|сготов|докупить|есть в наличии|что (есть|сделать)|остатк/.test(q)){
   const list=stocks()
   if(list.length)lines.push('Запасы: '+list.slice(0,40).map(k=>k+' '+amount(k,usable(k,state))).join(', ').slice(0,760))
  }
  if(full||/бюджет|цен|стоим|эконом|руб|₽|меню|недел/.test(q))lines.push('Бюджет '+state.budget+' ₽, человек '+state.people)
  if(full||/готов|рецепт|испечь|пожарить|техник|ужин|обед|завтрак|блюд/.test(q)){
   lines.push(state.time+' мин, '+Object.keys(equipment).filter(k=>availableTool(k,state)).map(k=>equipment[k]).join(', '))
  }
  return lines.join('\n').slice(0,3800)
 }
 let mode='normal',filter='',lastPaint=''
 const names={short:'Кратко',normal:'Обычно',long:'Подробно'}
 const intentLabel={name:'Идеи названий',replace:'Замена',recipe:'Карточка рецепта',plan:'План питания',cook:'Приготовление',help:'Справка',question:'Вопрос'}
 function ask(text){
  const title=text.trim()
  if(!title)return
  const intent=kitchenChat.intent(title)
  if(intent==='recipe'){design(title);return}
  return chat(title,intent,parent,false)
 }
 function chat(title,intent,previous,redo){
  try{
   return send({kind:'chat',style:mode,title,parent:previous,intent,regenerate:redo,context:chatContext(title)})
  }catch(e){toast(e.message)}
 }
 function pageView(){
  return `<section class="ai31"><div class="row"><div><h1>ИИ-помощник</h1><small id="aiModel">Подключаюсь к серверу…</small></div>
   <div class="aiActions"><button onclick="kitchenChat.prefs()">${icon('heart')}Мои вкусы</button><button class="tint" onclick="chefAI.reset()">${icon('plus')}Новый чат</button></div></div>
   <div class="aiGrid"><div class="aiDesk">
   <div class="aiActions quickAI">${action('Меню на 7 дней','chefAI.week()','calendar')}${action('Из запасов','genPanel()','chef')}${action('Разобрать фото','photoStock()','home')}</div>
   <div id="aiThread" role="log" aria-label="Сообщения"></div>
   <form id="aiComposer">
   <small id="aiParent"></small>
   <textarea aria-label="Сообщение повару" rows="2" maxlength="850" required placeholder="Что приготовим сегодня?">${esc(draft)}</textarea>
   <div class="row"><div class="aiModes">${Object.entries(names).map(([v,k])=>`<button type="button" aria-pressed="${mode===v}" data-mode="${v}">${k}</button>`).join('')}</div>
   <button type="submit" class="primary">${icon('spark')}Отправить</button></div>
   <label class="aiContext"><input type="checkbox" id="aiAll" ${includeAll?'checked':''}>Всегда учитывать меню и запасы</label></form>
   <small>Enter — отправить · Shift + Enter — новая строка. Проверяйте состав перед готовкой.</small>
   </div><aside class="aiSide"><h3>Диалоги <small>30 запросов</small></h3><input id="chatFind" type="search" aria-label="Поиск по истории" placeholder="Найти в истории" value="${esc(filter)}"><div id="aiRecent"></div></aside></div></section>`
 }

 function mount(){
  const form=$('#aiComposer'),input=form.querySelector('textarea')
  $('#aiAll').onchange=e=>includeAll=e.target.checked
  $('#chatFind').oninput=e=>{filter=e.target.value;historyList()}
  for(const b of form.querySelectorAll('[data-mode]'))b.onclick=()=>{
   mode=b.dataset.mode
   for(const t of form.querySelectorAll('[data-mode]'))t.setAttribute('aria-pressed',String(t===b))
  }
  input.oninput=()=>draft=input.value
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}}
  form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('[type=submit]');if(btn.disabled)return;btn.disabled=true;await ask(input.value);btn.disabled=false}
  streamController?.abort();clearTimeout(timer);load(++ticket)
 }
 let streamController
 async function stream(job,t){
  streamController=new AbortController()
  const abort=streamController
  const stop=setTimeout(()=>abort.abort(),15500)
  try{
   const r=await fetch('/api/ai/stream/'+job.id,{signal:abort.signal,cache:'no-store'})
   if(!r.ok||!r.body)return
   const reader=r.body.getReader(),decoder=new TextDecoder()
   let buf=''
   while(page===8&&ticket===t&&selected===job.id){
    const {value,done}=await reader.read()
    if(done||page!==8||ticket!==t||selected!==job.id)break
    buf+=decoder.decode(value,{stream:true})
    const lines=buf.split('\n');buf=lines.pop()
    for(const line of lines){
     const x=JSON.parse(line)
     if(x.status!=='running')return
     if(job.answer!==x.answer){job.answer=x.answer;paint()}
    }
   }
  }catch{}finally{clearTimeout(stop);abort.abort()}
 }
 async function load(t){
  if(t!==ticket||page!==8)return
  try{
   const x=await api('ai')
   if(t!==ticket||page!==8)return
   const before=current()
   jobs=x.jobs
   if(!fresh&&!current())selected=jobs[0]?.id||''
   if(current()?.status==='done'&&['recipe','chat','week','photo','describe','swap'].includes(current().kind)&&(!before||pending(before)||!parent))parent=selected
   if(parent&&!jobs.some(j=>j.id===parent))parent=''
   $('#aiModel').textContent=x.enabled?x.model+' · '+(jobs.some(pending)?'Можно закрыть вкладку':'Локальная модель'):'Ollama выключена'
   paint()
   if(current()?.status==='running'&&['chat','describe'].includes(current().kind)&&typeof ReadableStream!=='undefined')await stream(current(),t)
  }catch(e){if(page===8&&t===ticket)$('#aiModel').textContent=e.message+' Повторяю…'}
  if(t===ticket&&page===8)timer=setTimeout(()=>load(t),jobs.some(pending)?750:7000)
 }
 function status(j){
  return j.status==='waiting'?'В очереди · № '+j.position:j.status==='running'?'Готовлю · '+Math.max(0,Math.floor((Date.now()-j.started)/1000))+' с':j.status==='failed'?'Ошибка':j.hits?'Готово · повторный запрос':'Готово'
 }
 function timing(j){
  const m=j.result.metrics
  return `<small class="aiTiming">${j.hits?'Исходный запрос · ':''}Очередь ${Math.max(0,(j.started-j.created)/1000).toFixed(1)} с · Первый текст ${esc(m.first)} с · Загрузка ${esc(m.load)} с · Вход ${esc(m.tokens)} ток. за ${esc(m.prompt)} с · Генерация ${esc(m.generate)} с · ${esc(j.speed)} ток/с</small>`
 }
 function historyList(){
  const groups=new Map()
  jobs.forEach((v,i)=>{
   const key=v.root||v.id
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(i)
  })
  $('#aiRecent').innerHTML=[...groups.values()].map(ids=>{
   if(!ids.some(i=>(jobs[i].title+' '+jobs[i].answer).toLowerCase().includes(filter.toLowerCase())))return ''
   const x=jobs[ids[0]],first=jobs[ids[ids.length-1]]
   return `<button class="${ids.some(i=>jobs[i].id===selected)?'chosenAI':''}" onclick="chefAI.pick(${ids[0]})"><small>${labels[first.kind]||'CPU'} · ${new Date(x.created).toLocaleDateString('ru',{day:'numeric',month:'short'})}</small><b>${esc(first.title)}</b><small>${status(x)} · ${ids.length} сообщ.</small></button>`
  }).join('')||'<p>Диалогов пока нет</p>'
 }
 function paint(){
  const j=current(),target=$('#aiThread')
  historyList()
  const resume=parent&&jobs.find(x=>x.id===parent)
  $('#aiParent').textContent=resume?'Продолжение · '+resume.title.slice(0,54):''
  if(!j){
   lastPaint=""
   target.innerHTML=`<div class="aiEmpty">${icon('spark')}<h2>Что будем готовить?</h2><p>Назови продукты, прибор и бюджет. Я предложу рецепт, а «Рацион» рассчитает покупки.</p><button onclick="chefAI.example()">Попробовать пример с фаршем</button></div>`
   return
  }
  const thread=jobs.filter(x=>(x.root||x.id)===(j.root||j.id)).reverse()
  const key=JSON.stringify([selected,thread.map(v=>[v.id,v.status,v.answer,v.hits])])
  if(key===lastPaint&&target.childElementCount&&!pending(j))return
  lastPaint=key
  const scroll=target.scrollTop,follow=target.dataset.last!==selected||target.scrollHeight-scroll-target.clientHeight<60
  const opened=[...target.querySelectorAll('details[open]')].map(el=>el.dataset.id).filter(Boolean)
  const slot=$('#aiSlot')?.value
  target.dataset.last=selected
  target.innerHTML=thread.map(v=>{
   const focus=v===j,ready=v.status==='done',i=jobs.indexOf(v)
   const act={photo:'Проверить продукты',week:'Посмотреть неделю',swap:'Открыть вариант',describe:'Сохранить в карточке'}[v.kind]
   const heading=v.status==='waiting'?'Ожидает очереди':v.status==='running'?(v.answer?'Генерация':'Обработка запроса'):v.status==='failed'?'Не завершено':v.model
   const card=v.kind==='recipe'&&ready&&focus
   const body=card?recipeCard(v):kitchenChat.markdown(v.answer||(!v.error?'Подготавливаю ответ…':''))
   return `<div class="aiTurn"><div class="aiQuestion">${esc(v.title)}</div><div class="aiAnswer"><small>${icon('spark')}${esc(heading)} · ${esc(intentLabel[v.intent]||labels[v.kind]||'CPU')}${pending(v)?' · '+status(v):''}</small>
   <div class="aiText">${body}${pending(v)?'<i></i>':''}</div>
   ${v.result.metrics?`<details data-id="${v.id}"><summary>Статистика ответа</summary>${timing(v)}</details>`:''}
   ${v.error?'<p class="warn">'+esc(v.error)+'</p>':''}</div>
   <div class="aiActions replyActions">
   ${focus?`${ready&&act?`<button class="primary" onclick="chefAI.review()">${act}</button>`:''}
   ${ready&&v.kind==='chat'?'<button onclick="chefAI.convert()">В рецепт</button>':''}
   ${!pending(v)&&['chat','recipe'].includes(v.kind)&&v.model!=='Справка Рациона'?'<button onclick="chefAI.again()">Ещё вариант</button>':''}
   ${ready?'<button onclick="chefAI.follow()">Уточнить</button>':''}
   <button onclick="chefAI.remove()">${pending(v)?'Отменить':'Удалить'}</button>`:`<button onclick="chefAI.pick(${i})">Выбрать сообщение</button>`}</div></div>`
  }).join('')
  for(const el of target.querySelectorAll('details[data-id]'))el.open=opened.includes(el.dataset.id)
  if(slot&&$('#aiSlot')&&[...$('#aiSlot').options].some(o=>o.value===slot))$('#aiSlot').value=slot
  const active=target.querySelectorAll('.aiTurn')[thread.indexOf(j)]
  target.scrollTop=follow?(pending(j)?target.scrollHeight:active.offsetTop-target.offsetTop):scroll
 }
 function pick(i){
  streamController?.abort();fresh=i<0;selected=jobs[i]?.id||'';parent=jobs[i]?.status==='done'?selected:''
  paint();$('#aiThread').scrollIntoView({block:'nearest'})
 }
 function reset(){pick(-1);draft=$('#aiComposer textarea').value='';$('#aiComposer textarea').focus()}
 function follow(){parent=selected;paint();$('#aiComposer textarea').focus()}
 function example(){
  draft=$('#aiComposer textarea').value='У меня есть 500 граммов куриного фарша, сыр и ананасы. Хочу приготовить что-нибудь в аэрогриле на два дня, бюджет на докупку 300 рублей.'
  $('#aiComposer textarea').focus()
 }
 function convert(){
  const j=current()
  design('Составь рецепт по ответу. '+j.title.slice(0,500),j)
 }
 function again(){
  const j=current()
  if(j.kind==='recipe')return design(j.title,j,true)
  return chat(j.title,j.intent||kitchenChat.intent(j.title),j.parent||'',true)
 }
 async function remove(){
  try{await api('ai/remove/'+selected,{});parent=selected='';streamController?.abort();clearTimeout(timer);load(++ticket)}catch(e){toast(e.message)}
 }

 function design(title,j=null,redo=false){
  const from=j?.kind==='recipe'?j.brief:null,parsed=kitchenChat.parse(title)
  if(j?.kind==='chat'){
   const suggested=kitchenChat.parse(j.answer)
   if(!parsed.tool)parsed.tool=suggested.tool
   for(const k of Object.keys(suggested.rows))if(!Object.hasOwn(parsed.rows,k)&&allowed(k))parsed.rows[k]=usable(k,state)
  }
  const h=from?.days?from:parsed
  const rows=from?.days?from.onhand:parsed.rows
  const foods=keys.filter(allowed)
  dialog('Проверим рецепт',`<form id="chefBrief">
   <textarea rows="3" maxlength="650" required aria-label="Задача повару">${esc(title.slice(0,650))}</textarea>
   <div class="briefTop"><label>Дней<input name="days" type="number" min="1" max="7" required value="${h.days}"></label>
   <label>Докупить, ₽<input name="cash" type="number" min="0" max="1000000" placeholder="Без лимита" value="${h.budget??''}"></label>
   <label>Минут<input name="minutes" type="number" min="1" max="600" required value="${Math.min(parsed.minutes,state.time)}"></label></div>
   <label>Способ приготовления<select name="tool"><option value="">По моей кухне</option>
   ${Object.entries(equipment).filter(([k])=>availableTool(k,state)||k===h.tool).map(([k,v])=>`<option value="${k}" ${k===h.tool?'selected':''}>${v}${availableTool(k,state)?'':' · нет в профиле'}</option>`).join('')}</select></label>
   <h3>Обязательные продукты</h3><small>Проверьте сорт продукта и укажите, сколько есть дома на все дни. Ноль означает, что продукт нужно купить. Удалите лишние строки.</small>
   <datalist id="chefFoods">${foods.map(k=>`<option value="${esc(k)}"></option>`).join('')}</datalist>
   <div id="briefRows"></div><button type="button" class="tint" id="moreFood">+ Продукт</button>
   <p id="briefInfo"></p><small>Выбранные количества заменят остатки в запасах только после подтверждения. Цены и КБЖУ рассчитает «Рацион».</small>
   <button class="primary">Подтвердить и составить рецепт</button></form>`)
  const form=$('#chefBrief'),f=form.elements
  function info(){
   const tool=f.tool.value
   $('#briefInfo').textContent=portions(state)*+f.days.value+' порц. · '+state.people+' чел.'+(tool&&!availableTool(tool,state)?' · Прибор будет добавлен в «Мою кухню» после подтверждения.':'')
  }
  function line(k='',q=0){
   if($('#briefRows').children.length>=16)return toast('До 16 основных продуктов')
   const el=document.createElement('div')
   el.className='briefLine'
   el.innerHTML=`<input list="chefFoods" placeholder="Название" aria-label="Продукт" value="${esc(k)}"><input type="number" min="0" max="100000" required value="${esc(q)}" aria-label="Дома"><small></small><button type="button" aria-label="Убрать">×</button>`
   $('#briefRows').appendChild(el)
   const [name,qty,unit,del]=el.children
   const refresh=()=>{unit.textContent=allowed(name.value)?unitName(name.value):'!'}
   name.oninput=()=>{refresh();qty.value=allowed(name.value)?usable(name.value,state):0}
   del.onclick=()=>el.remove()
   refresh()
  }
  for(const [k,q] of Object.entries(rows).slice(0,16))line(k,q)
  $('#moreFood').onclick=()=>line()
  form.oninput=info;info()
  form.onsubmit=async ev=>{
   ev.preventDefault()
   const onhand={},stock={...state.stock},days=+f.days.value,tool=f.tool.value,minutes=+f.minutes.value
   const servings=days*portions(state),required=[],changed=[]
   if(minutes>state.time)return toast('В профиле установлен лимит '+state.time+' мин')
   for(const row of form.querySelectorAll('.briefLine')){
    const k=row.children[0].value.trim(),q=+row.children[1].value
    if(!k)continue
    if(!allowed(k)||required.includes(k))return toast('Проверьте название, повторы и исключения — '+k)
    if(q!==usable(k,state)){
     if(state.lots?.[k]?.length||(state.stock[k]&&!usable(k,state)))return toast('Измените партии в запасах — '+k)
     stock[k]=q;changed.push(k+' → '+amount(k,q))
    }
    onhand[k]=q;required.push(k)
   }
   const budget=f.cash.value===''?null:+f.cash.value
   const extra=tool&&!availableTool(tool,state)
   const gear=Object.keys(equipment).filter(k=>availableTool(k,state)||k===tool)
   const choices=[...new Set([...required,...stocks().slice(0,12),'Соль','Чеснок','Чёрный перец','Масло растительное','Лук','Рис','Яйца','Молоко','Сливки','Помидоры','Мука','Картофель','Куриная грудка','Овсянка','Творог','Гречка','Морковь','Сметана','Зелень'])].filter(allowed)
   const foods={}
   for(const k of choices){
    const qty=onhand[k]??usable(k,state),limit=k==='Яйца'?6:600
    const cap=Math.floor(Math.floor(qty/days)/portions(state))
    if(!required.includes(k)&&budget!=null&&cap<=0&&bill(state,{[k]:Math.ceil(portions(state))*days}).cost>budget)continue
    if(required.includes(k)&&qty&&cap>0)foods[k]=Math.min(cap,limit)
    else if(budget===0&&cap<=0){if(required.includes(k))return toast('Нет запаса для нулевого бюджета — '+k)}
    else foods[k]=budget===0?Math.min(limit,cap):limit
   }
   if(!Object.keys(foods).length)return toast('Добавьте запасы или разрешите докупку.')
   if(extra)changed.push('Добавить прибор «'+equipment[tool]+'»')
   if(changed.length&&!confirm('Сохранить в профиле?\n'+changed.join('\n')))return
   if(changed.length){
    change({...state,stock,...(extra?{gear,noOven:!gear.includes('oven')}:{})})
    if(!await account.flush())return toast('Сначала завершите синхронизацию')
   }
   const question=f[0].value.trim()
   const ctx=[kitchenChat.taste(),'Единицы по умолчанию г. Яйца в штуках, молоко и сливки в мл.',
    'Техника '+(tool?[tool]:gear).map(k=>k+'='+equipment[k]).join(', '),'Дома '+JSON.stringify(onhand),
    'Лимит докупки '+(budget??'не задан')].join('\n')
   const btn=form.querySelector('.primary');btn.disabled=true
   try{await send({kind:'recipe',style:mode,intent:'recipe',title:question,context:ctx,
     parent:redo?(j?.parent||''):(j?.id||parent),regenerate:redo,
     brief:{days,budget,onhand,required,tool,servings},draft:{question,foods,gear:tool?[tool]:gear,minutes}})}
   finally{btn.disabled=false}
  }
 }
 function costCard(j){
  const r=j.result,h=j.brief||{},days=h.days||1
  if(!r.items||!Object.keys(r.items).every(allowed)||!r.tools.every(k=>Object.hasOwn(equipment,k)&&availableTool(k,state))||r.time>state.time)return null
  const d={name:r.name,items:r.items,time:r.time,steps:r.steps,tools:r.tools,breakfast:r.breakfast,type:Math.max(...Object.keys(r.items).map(foodDiet))}
  calculate(d,state)
  const list={}
  for(let i=0;i<days;i++)add(list,d,portions(state))
  const b=bill(state,list),over=h.budget!=null&&b.cost>h.budget
  return {d,days,list,b,over}
 }
 function slots(c){
  const ids=[]
  for(let i=0;i<state.plan.length;i++){
   if((i%3===0)!==c.d.breakfast)continue
   const span=Array.from({length:c.days},(_,n)=>i+n*3)
   if(span.every(k=>{
    const limit=[0,6].includes(atDay(state.start,Math.floor(k/3)).getDay())?state.weekendLimit:state.weekLimit
    return k<state.plan.length&&!state.locked.includes(k)&&!state.made.includes(k)&&!state.skips.includes(k)&&(!limit||c.d.time<=limit)&&group(k,state).every(x=>span.includes(x))
   }))ids.push({i,span})
  }
  return ids
 }
 function recipeCard(j){
  const c=costCard(j)
  if(!c)return '<p class="warn">Техника, время или ограничения изменились. Пересоберите рецепт.</p>'
  const {d,days,list,b,over}=c
  const open=slots(c)
  return `<article class="dishAI"><div class="dishHead"><div><small>${d.tools.map(k=>equipment[k]).join(' · ')} · ${d.time} мин</small><h3>${esc(d.name)}</h3></div><b>${days} дн. · ${portions(state)*days} порц.</b></div>
   ${state.cal?`<div class="macroAI">${[d.kcal+' ккал',...d.macros.map((x,i)=>['Б','Ж','У'][i]+' '+Math.round(x)+' г')].map(t=>`<span>${t}</span>`).join('')}<small>на порцию</small></div>`:''}
   <h4>На все порции</h4>
   ${Object.entries(list).map(([k,q])=>`<div class="lineAI"><span>${esc(k)} · ${amount(k,q)}<small>В запасах ${amount(k,usable(k,state))}</small></span><b>${b.buy[k]?`+ ${amount(k,b.buy[k])} · ${rub(rate(k,state)*b.buy[k])}<small>${source(k,state.store)===3?'Оценка':source(k,state.store)===2?'Своя цена':'Каталог'}</small>`:'Есть дома'}</b></div>`).join('')}
   <p class="${over?'warn':''}"><b>Докупить ≈ ${rub(b.cost)}${j.brief?.budget!=null?' из '+rub(j.brief.budget):''}</b>${over?' · превышение '+rub(b.cost-j.brief.budget):''}</p>
   <small>${stores[state.store]} · ${state.pack?'целые упаковки':'по весу'} · отдельно от других блюд плана. Расчёт обновляется по текущим запасам.</small>
   <details><summary>Приготовление · ${d.steps.length} шагов</summary><ol>${d.steps.map(t=>`<li>${esc(t)}</li>`).join('')}</ol></details>
   <small>Проверьте состав и шаги перед готовкой. В плане выбранные блюда будут заменены.</small>
   ${open.length?`<select aria-label="Заменить в плане" id="aiSlot">${open.map(({i,span})=>`<option value="${i}">${meals[i%3]} · ${span.map(short).join(' / ')} · ${esc(dishes[state.plan[i]].name)}</option>`).join('')}</select>`:'<small>Нет свободного блока дней. Проверьте закрепления, режим готовки и период.</small>'}
   <div class="aiActions">${open.length?'<button class="primary" onclick="chefAI.planDish()">В меню</button>':''}
   ${!state.aiBasket?.[j.id]?'<button onclick="chefAI.basket()">В покупки</button>':'<button onclick="go(1)">Уже в покупках</button>'}
   <button onclick="chefAI.review()">Изменить рецепт</button></div></article>`
 }
 function basket(){
  const j=current(),c=costCard(j)
  if(!c||state.aiBasket?.[j.id])return
  if(state.plan.some(id=>dishes[id]?.fromAI===j.id))return toast('Продукты уже учтены в меню')
  if(c.over&&!confirm('Докупка выше лимита. Всё равно добавить?'))return
  const next={...state,aiBasket:{...state.aiBasket,[j.id]:{name:escapeText(c.d.name),list:c.list}}}
  const a=bill(state),b=bill(next)
  if(b.cost<=a.cost&&!Object.keys(b.buy).some(k=>b.buy[k]>(a.buy[k]||0)))return toast('Дополнительно покупать ничего не нужно')
  remember();change(next);go(1);toast('Список обновлён с учётом запасов',true)
 }
 function planDish(){
  const j=current(),c=costCard(j)
  if(!c)return
  const opt=slots(c).find(x=>x.i===+$('#aiSlot').value)
  if(!opt)return toast('План изменился')
  const s={...state,plan:state.plan.slice(),custom:state.custom.slice(),aiBasket:{...state.aiBasket}}
  delete s.aiBasket[j.id]
  const found=dishes.find(d=>d.fromAI===j.id)
  const d=found||{...c.d,id:dishes.length,name:escapeText(c.d.name),steps:c.d.steps.map(escapeText),recipe:escapeText(c.d.steps.join(' ')),fromAI:j.id}
  if(found&&state.banned.includes(found.id))return toast('Рецепт в исключениях')
  if(opt.span.every(k=>s.plan[k]===d.id))return toast('Уже в меню')
  if(!found)dishes.push(d)
  let sum
  try{
   for(const k of opt.span)s.plan[k]=d.id
   sum=bill(s).cost
  }finally{if(!found)dishes.pop()}
  if((sum>s.budget||c.over)&&!confirm('Лимит превышен. Стоимость покупок плана '+rub(sum)+'. Заменить блюда?'))return
  if(!found){dishes.push(d);s.custom.push(d)}
  s.history=[snapshot(state),...state.history].slice(0,35)
  change(s);day=Math.floor(opt.i/3);whole=false;go(0);toast('Рецепт сохранён. Предыдущий план в истории')
 }
 function shopping(){
  return Object.entries(state.aiBasket||{}).map(([id,v])=>/^[a-f0-9]{24}$/.test(id)?`<div class="rxLine"><span>Из чата · ${esc(v.name)}</span><button onclick="chefAI.drop('${id}')">Убрать</button></div>`:'').join('')
 }
 function drop(id){
  const aiBasket={...state.aiBasket};delete aiBasket[id];remember();change({...state,aiBasket});toast('Дополнительные продукты убраны',true)
 }

 async function week(){
  if(!await account.flush())return toast('Сначала завершите синхронизацию')
  const offers={}
  for(const k of keys){
   const o=offer(k,state,state.store)
   if(o?.size&&o.rate)offers[k]=[o.rate,o.size]
  }
  await send({kind:'week',title:'Меню на 7 дней · '+state.start+' · '+rub(state.budget),offers,context:context()})
 }
 function fridge(){
  const list=stocks().slice(0,35)
  if(!list.length)return dialog('Из запасов','<p>Нет доступных продуктов с учётом исключений.</p><button onclick="modal.close();go(3)">Перейти в запасы</button>')
  dialog('Из запасов',`<p>Одна порция · до ${state.time} мин. Сначала продукты с ближайшим сроком годности.</p><form id="aiFridge"><textarea maxlength="500" required>Предложи простой ужин из моих запасов</textarea><div class="aiList">${list.map(k=>`<label class="line2"><input type="checkbox" checked>${esc(k)} · ${amount(k,usable(k,state))}</label>`).join('')}</div><button class="primary">Создать черновик</button></form>`)
  $('#aiFridge').onsubmit=e=>{
   e.preventDefault()
   const title=e.target.elements[0].value,picked=list.filter((_,i)=>e.target.elements[i+1].checked)
   if(!picked.length)return toast('Выберите продукты')
   const gear=Object.keys(equipment).filter(k=>availableTool(k,state))
   send({kind:'recipe',style:mode,title,context:kitchenChat.taste()+JSON.stringify({единицы:picked.map(k=>k+' '+unitName(k)),техника:gear.map(k=>k+' '+equipment[k])}),
    draft:{question:title,foods:Object.fromEntries(picked.map(k=>[k,Math.floor(usable(k,state))])),gear,minutes:state.time}})
  }
 }
 function tools(id){
  const saved=state.descriptions?.[id]
  return `${saved?.name===dishes[id].name?'<p>'+esc(saved.text)+'</p>':''}<div class="utility"><button onclick="chefAI.dish(${id},false)">${icon('spark')}Описание</button><button onclick="chefAI.dish(${id},true)">Подобрать замену</button></div>`
 }
 function choices(d){
  const out=[]
  for(const k in d.items)for(const alt of alternatives(k)){
   if(alt in d.items||!allowed(alt)||unitName(alt)!==unitName(k))continue
   const next=substitute({...d,steps:cookingSteps(d),tools:activeTools(d,state)},k,alt)
   calculate(next,state)
   out.push({next,label:k+' → '+alt+' · '+(usable(alt,state)>=d.items[k]?'есть дома':'докупить')+' · '+rub(next.cost)})
  }
  return out.slice(0,15)
 }
 function dish(id,swap){
  const d=dishes[id],opts=swap?choices(d).map(x=>x.label):[]
  if(swap&&!opts.length)return toast('Нет совместимых аналогов. Добавьте продукт с привязкой к ингредиенту.')
  send({kind:swap?'swap':'describe',dish:id,title:d.name,options:opts,context:JSON.stringify(d.items).slice(0,1700)+' '+cookingSteps(d).join(' ').slice(0,1100)})
 }
 function review(){
  const j=current(),r=j.result,d=dishes[r.dish]
  if(j.kind==='week')return preview(r)
  if(j.kind==='photo')return photoReview(r.items)
  if(j.kind==='recipe'){
   if(j.brief?.days&&costCard(j))return newRecipe(r,true)
   if(!Object.entries(r.items).every(([k,n])=>allowed(k)&&usable(k,state)>=n)||!r.tools.every(k=>availableTool(k,state))||r.time>state.time)return toast('Проверьте запасы и технику и повторите запрос')
   return newRecipe(r,true)
  }
  if(!d||d.name!==j.title)return toast('Карточка изменилась. Повторите запрос.')
  if(j.kind==='describe'){
   state.descriptions={...state.descriptions,[d.id]:{name:d.name,text:j.answer.replace(/[<>"']/g,"")}}
   render();details(d.id,-1);return
  }
  const match=choices(d).find(x=>x.label===r.choice)
  if(!match)return toast('Условия изменились. Подберите замену заново.')
  newRecipe(match.next,true)
 }
 function preview(r){
  const s={...state,length:7,plan:r.plan,locked:[],made:[],skips:[],checked:[],extras:{},sauces:{}}
  const pools=[0,1].map(i=>new Set(pool(i,s).map(d=>d.id)))
  const tooLong=(id,i)=>{
   const limit=[0,6].includes(atDay(s.start,Math.floor(i/3)).getDay())?s.weekendLimit:s.weekLimit
   return limit&&dishes[id]?.time>limit
  }
  if(r.start!==s.start||r.plan.some((id,i)=>tooLong(id,i)||!pools[+(i%3!==0)].has(id)||dishes[id].name!==r.names[i]||group(i,s).some(n=>s.plan[n]!==id)))return toast('Изменились условия. Соберите неделю повторно.')
  const cost=bill(s).cost
  dialog('Меню на 7 дней',`<p class="${cost>s.budget?'warn':''}">${s.start} · ${rub(cost)} из ${rub(s.budget)}${cost>s.budget?' · сверх бюджета':''}</p>
   <div class="aiList">${Array.from({length:7},(_,i)=>`<h3>${weekday(atDay(s.start,i))}</h3>${r.names.slice(i*3,i*3+3).map((v,n)=>`<p><small>${meals[n]}</small>${esc(v)}</p>`).join('')}`).join('')}</div>
   <p>Текущий план уйдёт в историю. Закрепления, отметки покупок и готовки, соусы и дополнительные блюда сбросятся.</p><button class="primary" id="aiAccept">Заменить текущий план</button>`)
  $('#aiAccept').onclick=()=>applyWeek(s,r.plan)
 }


 function photoReview(items){
  if(!items.length)return toast('Попробуйте другое фото')
  const norm=s=>s.toLowerCase().replaceAll('ё','е').trim()
  dialog('Проверьте продукты',`<p>Исправьте названия по справочнику и укажите количество. Пустая строка количества пропускается.</p>
   <form id="aiPhoto"><datalist id="aiGoods">${foodOptions()}</datalist>${items.map(s=>`<div class="aiItem"><input aria-label="Продукт" list="aiGoods" value="${esc(keys.find(k=>norm(k)===norm(s))||s)}"><input type="number" min="0" max="99999" placeholder="0" aria-label="Количество"><small></small></div>`).join('')}<button class="primary">Добавить в запасы</button></form>`)
  const rows=[...modal.querySelectorAll('.aiItem')]
  for(const row of rows){
   const f=row.firstChild
   f.oninput=()=>row.lastChild.textContent=keys.includes(f.value)?unitName(f.value):'Выберите'
   f.oninput()
  }
  $('#aiPhoto').onsubmit=e=>{
   e.preventDefault();const stock={...state.stock};let added=false
   for(const row of rows){
    const k=row.children[0].value,n=+row.children[1].value
    if(!n)continue
    if(!keys.includes(k))return toast('Выберите продукт из списка')
    if(stock[k]&&!usable(k,state))return toast('Сначала спишите просроченный остаток')
    stock[k]=(stock[k]||0)+n;added=true
   }
   if(!added)return toast('Укажите количество')
   remember();modal.close();change({...state,stock});toast('Запасы обновлены',true)
  }
 }
 async function monitor(){
  clearTimeout(watch)
  dialog('Модели и нагрузка','<section id="aiMonitor">Проверяю Ollama…</section>')
  const el=$('#aiMonitor')
  async function update(){
   if(!el.isConnected||!modal.open)return
   try{
    const x=await api('admin/ai')
    if(!el.isConnected)return
    if(!el.querySelector('select')){
     el.innerHTML=`<div id="aiMetrics"></div><label>Установленные модели<select>${x.models.map(k=>`<option ${k===x.model?'selected':''}>${esc(k)}</option>`).join('')}</select></label><div class="aiActions">${['Для текста','Для фото','Прогреть','Выгрузить','Подобрать потоки CPU','Сбросить потоки'].map(t=>`<button>${t}</button>`).join('')}</div><small>Выгрузка освобождает память. Файлы остаются на диске.</small>`
     el.querySelectorAll('button').forEach((b,i)=>b.onclick=async()=>{
      b.disabled=true
      try{
       if(i===4&&!confirm('Запустить тест на выбранной модели? Несколько минут высокой нагрузки, другие запросы в это время ждут. Самый быстрый режим будет сохранён автоматически.'))return
       const r=await api('admin/ai',{mode:['select','vision','warm','unload','tune','auto'][i],model:el.querySelector('select').value})
       if(r.id){fresh=false;selected=r.id;modal.close();go(8)}
       else{toast('Настройки изменены. Обновите страницу для синхронизации настроек.');clearTimeout(watch);update()}
      }catch(e){toast(e.message)}finally{b.disabled=false}
     })
    }
    el.querySelector('#aiMetrics').innerHTML=`<div class="grid3"><div class="metric3"><small>В работе и очереди</small>${x.count}</div><div class="metric3"><small>Токенов/с</small>${x.speed||'—'}</div><div class="metric3"><small>Нагрузка · 1 мин</small>${x.load??'—'}</div></div>
     ${kitchenChat.chart(x)}<p>Текст · ${esc(x.model)}<br>Фото · ${esc(x.vision)}</p><p>${x.loaded.map(v=>esc(v.name)+' · '+(v.size/1073741824).toFixed(2)+' ГБ · GPU '+(v.size_vram/1073741824).toFixed(2)+' ГБ').join('<br>')||'В памяти нет моделей'}</p><small>Прогрев при старте · ${esc(x.boot?.[1]||({waiting:'ожидает',running:'в процессе',done:'готово',failed:'ошибка'})[x.boot?.[0]]||'—')}</small>`
   }catch(e){el.textContent=e.message}
   if(el.isConnected&&modal.open)watch=setTimeout(update,6000)
  }
  update()
 }
 return {example,convert,again,recipeCard,costCard,slots,planDish,basket,shopping,drop,chatContext,page:pageView,mount,ask,send,week,fridge,tools,dish,review,pick,reset,follow,remove,monitor}
})()
