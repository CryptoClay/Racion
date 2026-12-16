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
  const full=includeAll||!!parent
  const lines=['Питание: '+['растительное','с яйцами и молочным','с рыбой','все продукты'][state.diet]]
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
 function ask(text){
  try{
   if(text.trim())return send({kind:'chat',title:text.trim(),parent,context:chatContext(text)})
  }catch(e){toast(e.message)}
 }
 function pageView(){
  return `<section class="ai31"><div class="row"><div><h1>ИИ-помощник</h1><small id="aiModel">Подключаюсь к серверу…</small></div>
   <button onclick="chefAI.reset()">${icon('plus')}Новый вопрос</button></div>
   <div class="aiGrid"><div class="aiDesk">
   <div class="aiActions">${action('Меню на 7 дней','chefAI.week()','calendar')}${action('Из запасов','genPanel()','chef')}${action('Разобрать фото','photoStock()','home')}</div>
   <div id="aiThread"></div>
   <form id="aiComposer"><label class="aiContext"><input type="checkbox" id="aiAll" ${includeAll?'checked':''}>Всегда учитывать меню и запасы</label><small id="aiParent"></small><textarea rows="3" maxlength="850" required placeholder="Например, что приготовить из куриного фарша за 20 минут?">${esc(draft)}</textarea>
   <div class="row"><small>Enter — отправить · Shift + Enter — новая строка</small><button class="primary">${icon('spark')}Спросить</button></div></form>
   <small>Меню и запасы добавляются по смыслу вопроса. На приветствия отвечает встроенная справка. Проверяйте состав и шаги перед готовкой.</small>
   </div><aside class="aiSide"><h3>История <small>До 30 запросов</small></h3><div id="aiRecent"></div></aside></div></section>`
 }
 function mount(){
  const form=$('#aiComposer'),input=form.querySelector('textarea')
  $('#aiAll').onchange=e=>includeAll=e.target.checked
  input.oninput=()=>draft=input.value
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}}
  form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('button');if(btn.disabled)return;btn.disabled=true;await ask(input.value);btn.disabled=false}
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
   jobs=x.jobs
   if(!fresh&&!current())selected=jobs[0]?.id||''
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
 function paint(){
  const j=current(),target=$('#aiThread'),prev=target.querySelector('.aiAnswer')
  const follow=!prev||prev.scrollHeight-prev.scrollTop-prev.clientHeight<45,scroll=prev?.scrollTop||0
  $('#aiRecent').innerHTML=jobs.map((x,i)=>`<button class="${x===j?'chosenAI':''}" onclick="chefAI.pick(${i})"><small>${labels[x.kind]} · ${new Date(x.created).toLocaleDateString('ru',{day:'numeric',month:'short'})}</small><b>${esc(x.title)}</b><small>${status(x)}</small></button>`).join('')||'<p>Здесь появятся ответы с ваших устройств.</p>'
  $('#aiParent').textContent=parent?'В контексте предыдущего ответа':''
  if(!j){
   target.innerHTML=`<div class="aiEmpty">${icon('spark')}<h2>Что будем готовить?</h2><p>Соберу неделю под ваш бюджет, предложу блюдо из запасов или помогу с рецептом.</p></div>`
   return
  }
  const act={photo:'Проверить продукты',week:'Посмотреть неделю',swap:'Открыть вариант',describe:'Сохранить в карточке',recipe:'Проверить рецепт'}[j.kind]
  target.innerHTML=`<div class="aiQuestion">${esc(j.title)}</div><div class="aiAnswer"><small>${icon('spark')}${esc(j.model)} · ${status(j)}</small>
   <div class="aiText">${esc(j.answer||(!j.error?'Подготавливаю ответ…':''))}${pending(j)?'<i></i>':''}</div>
   ${j.result.metrics?timing(j):''}
   ${j.error?'<p class="warn">'+esc(j.error)+'</p>':''}</div>
   <div class="aiActions">${j.status==='done'?(act?'<button class="primary" onclick="chefAI.review()">'+act+'</button>':'')+'<button onclick="chefAI.follow()">Уточнить</button>':''}
   <button onclick="chefAI.remove()">${pending(j)?'Отменить':'Удалить'}</button></div>`
  const answer=target.querySelector('.aiAnswer')
  answer.scrollTop=follow?answer.scrollHeight:scroll
 }
 function pick(i){streamController?.abort();fresh=i<0;selected=jobs[i]?.id||'';parent='';paint();$('#aiThread').scrollIntoView({block:'nearest'})}
 function reset(){pick(-1);draft=$('#aiComposer textarea').value='';$('#aiComposer textarea').focus()}
 function follow(){parent=selected;paint();$('#aiComposer textarea').focus()}
 async function remove(){
  try{await api('ai/remove/'+selected,{});parent=selected='';streamController?.abort();clearTimeout(timer);load(++ticket)}catch(e){toast(e.message)}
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
   send({kind:'recipe',title,context:JSON.stringify({единицы:picked.map(k=>k+' '+unitName(k)),техника:gear.map(k=>k+' '+equipment[k])}),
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
     el.innerHTML=`<div id="aiMetrics"></div><label>Установленные модели<select>${x.models.map(k=>`<option ${k===x.model?'selected':''}>${esc(k)}</option>`).join('')}</select></label><div class="aiActions">${['Для текста','Для фото','Прогреть','Выгрузить'].map(t=>`<button>${t}</button>`).join('')}</div><small>Выгрузка освобождает память. Файлы остаются на диске.</small>`
     el.querySelectorAll('button').forEach((b,i)=>b.onclick=async()=>{
      b.disabled=true
      try{
       const r=await api('admin/ai',{mode:['select','vision','warm','unload'][i],model:el.querySelector('select').value})
       if(r.id){selected=r.id;modal.close();go(8)}
       else{toast('Модель выбрана. Обновите страницу для синхронизации настроек.');clearTimeout(watch);update()}
      }catch(e){toast(e.message)}finally{b.disabled=false}
     })
    }
    el.querySelector('#aiMetrics').innerHTML=`<div class="grid3"><div class="metric3"><small>В работе и очереди</small>${x.count}</div><div class="metric3"><small>Токенов/с</small>${x.speed||'—'}</div><div class="metric3"><small>Нагрузка · 1 мин</small>${x.load??'—'}</div></div>
     <p>Текст · ${esc(x.model)}<br>Фото · ${esc(x.vision)}</p><p>${x.loaded.map(v=>esc(v.name)+' · '+(v.size/1073741824).toFixed(2)+' ГБ · GPU '+(v.size_vram/1073741824).toFixed(2)+' ГБ').join('<br>')||'В памяти нет моделей'}</p><small>Прогрев при старте · ${esc(x.boot?.[1]||({waiting:'ожидает',running:'в процессе',done:'готово',failed:'ошибка'})[x.boot?.[0]]||'—')}</small>`
   }catch(e){el.textContent=e.message}
   if(el.isConnected&&modal.open)watch=setTimeout(update,6000)
  }
  update()
 }
 return {chatContext,page:pageView,mount,ask,send,week,fridge,tools,dish,review,pick,reset,follow,remove,monitor}
})()
