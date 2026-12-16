let shared=null, lastHome=0
Object.assign(paths,{dashboard:'M3 3h7v7H3zM14 3h7v10h-7zM3 14h7v7H3zM14 17h7v4h-7z',family:'M14 21v-2a6 6 0 0 0-12 0v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 7m1 3q5 1 5 7'})
tabs.push('Главная','Семья')
Object.assign(state,{monthLimit:25000,reserve:{},opened:{},notes:{},hiddenWidgets:[],weight:{},weekLimit:0,weekendLimit:0,...structuredClone(state)})
$('#logo').innerHTML+= '<span id="vTag">3.0</span>'
$('#logo').onclick=()=>go(6)
function toolsPanel(){
 dialog('Главная страница',`<p class="sub">Отметьте виджеты для главного экрана</p>${[['cal','Питание'],['cash','Бюджет месяца'],['stock','Запасы']].map(([k,v])=>`<label class="line2"><input type="checkbox" ${state.hiddenWidgets.includes(k)?'':'checked'} onchange="toggle('hiddenWidgets','${k}')">${v}</label>`).join('')}<button class="primary" onclick="modal.close();go(6)">На главную</button>`)
}
function financeSettings(){
 const w=wallet()
 dialog('Финансы за месяц',`<form id="finance"><label>Лимит расходов на месяц, ₽<input min="1" max="9999999" type="number" value="${state.monthLimit}" required></label><button class="primary">Сохранить</button></form>
 ${[['Покупки',w.spent],['Остаток',w.left],['Доступно в день',w.pace],['Прогноз до конца месяца',w.projection],['Прошлый месяц',w.previous],['Выброшенные продукты',w.loss],['Стоимость запасов',keys.reduce((v,k)=>v+usable(k,state)*rate(k,state),0)]].map(([t,v])=>`<div class="row item">${t}<b>${rub(v)}</b></div>`).join('')}
 <small>Прогноз по среднему расходу с начала месяца. В расчёте только покупки, внесённые в журнал. Осталось дней с учётом сегодняшнего · ${w.days}.</small><button class="tint" onclick="receipt()">Внести чек</button>`)
 $('#finance').onsubmit=e=>{e.preventDefault();state.monthLimit=+e.target.elements[0].value;modal.close();render()}
}
function quickChef(minutes=25,kind=1,only=false){
 const available=pool(kind,{...state,time:minutes}).map(d=>({d,b:bill(state,add({...state.reserve},d,portions(state)))})).filter(x=>!only||!x.b.cost).sort((a,b)=>a.b.cost-b.b.cost||a.d.time-b.d.time)
 dialog('Что приготовить?',`<div class="utility"><button onclick="quickChef(${minutes},0,${only})" class="${!kind?'tint':''}">Завтрак</button><button onclick="quickChef(${minutes},1,${only})" class="${kind?'tint':''}">Обед или ужин</button></div><div class="utility">${[10,15,25,40,60].map(m=>`<button class="${m===minutes?'tint':''}" onclick="quickChef(${m},${kind},${only})">${m} мин</button>`).join('')}</div>
 <label class="line2"><input type="checkbox" ${only?'checked':''} onchange="quickChef(${minutes},${kind},this.checked)">Только из имеющихся продуктов</label><small>Покупки для отдельного блюда на ${state.people} чел. с учётом запасов, минимального остатка и упаковок.</small>
 ${available.slice(0,30).map(({d,b})=>`<button class="choice" onclick="details(${d.id})">${image(d)}<div>${d.name}<small>${d.time} мин · ${b.cost?'Докупить на '+rub(b.cost):'Всё есть'}</small></div></button>`).join('')||'<p>Увеличьте время или разрешите покупки.</p>'}`)
}
function schedule(){
 dialog('Рабочий график',`<form id="calendarForm"><label>Будни · до скольких минут на блюдо<input name="work" type="number" min="1" max="600" value="${state.weekLimit||''}" placeholder="Как в настройках"></label><label>Выходные · минут на блюдо<input name="rest" type="number" min="1" max="600" value="${state.weekendLimit||''}" placeholder="Как в настройках"></label><small>Дополнительные ограничения для следующей генерации по дню начала готовки. Ниже отметьте приёмы пищи вне дома для текущего плана. Приготовленные и закреплённые блюда защищены.</small>
 ${dates.map((dt,j)=>`<div class="line2"><span>${short(j*3)} · ${dt.getDate()}</span>${meals.map((m,z)=>{const i=j*3+z;return `<label><input name="skip" type="checkbox" value="${i}" ${state.skips.includes(i)?'checked':''} ${state.locked.includes(i)||group(i,state).some(p=>state.made.includes(p))?'disabled':''}>${m.slice(0,3)}</label>`}).join('')}</div>`).join('')}<button class="primary">Применить</button></form>`)
 $('#calendarForm').onsubmit=e=>{e.preventDefault();remember();const f=e.target;const skips=Array.from(f.querySelectorAll('[name=skip]:checked'),x=>+x.value);modal.close();change({...state,skips,weekLimit:+f.elements.work.value,weekendLimit:+f.elements.rest.value});toast('Расписание сохранено',true)}
}
function rebuildRest(){
 const first=day*3,locked=state.plan.map((_,i)=>i).filter(i=>i<first||state.made.includes(i)||state.locked.includes(i)||state.skips.includes(i))
 const next={...state,locked}
 dialog('Обновить оставшиеся дни',`<p>С ${date(dates[day])} пересчитаем незакреплённые блюда. Прошедшие дни, приготовленные порции и пропуски сохранятся.</p><button class="primary" id="rebuild">Пересчитать</button><p class="warn"></p>`)
 $('#rebuild').onclick=()=>{
 const r=solve(next),p=r.plan||r.proposal
 if(!p){$('dialog .warn').textContent=r.error;return}
 const updated={...state,plan:p,history:[snapshot(state),...state.history].slice(0,35)}
 if(bill(updated).cost>state.budget&&!confirm('Покупки на '+rub(bill(updated).cost)+' превышают бюджет. Принять?'))return
 remember();modal.close();change(updated);toast('План обновлён',true)
 }
}
function assistantPanel(){
 dialog('Помощник',`<small>Быстрые команды работают локально. Для свободного вопроса подключите Ollama на своём сервере.</small>
 <div class="utility"><button onclick="quickChef(15)">Ужин за 15 минут</button><button onclick="rebuildRest()">Пересобрать с выбранного дня</button><button onclick="quickChef(40,1,true)">Из запасов</button><button onclick="financeSettings()">Бюджет месяца</button></div>
 <form id="ask"><textarea maxlength="650" placeholder="Например, ужин за 20 минут или меню на 5 дней за 2500 рублей" required rows="4"></textarea><div class="utility"><button class="primary">Разобрать команду</button><button type="button" id="aiAsk">Спросить Ollama</button></div></form><small>Ollama получит вопрос, названия блюд, исключения, запасы и лимит расходов. Ответы сами ничего не меняют.</small><div class="chatReply"></div>`)
 const f=$('#ask'),out=$('.chatReply')
 f.onsubmit=e=>{e.preventDefault();const q=f.elements[0].value.toLowerCase(),m=+(q.match(/(\d+)\s*мин/)?.[1]||25)
 if(/меню|план/.test(q)){
 const n=q.match(/(\d+)\s*д/)?.[1],b=q.match(/(\d+)\s*(?:руб|₽)/)?.[1];settings();const form=$('#builder').elements
 if(n)form.namedItem('length').value=n;if(b)form.budget.value=b;if(/мин/.test(q))form.time.value=m;return}
 if(/бюджет|расход/.test(q))return financeSettings()
 if(/ужин|завтрак|обед|приготов|запас/.test(q))return quickChef(m,/завтрак/.test(q)?0:1,/запас/.test(q))
 out.textContent='Доступные команды — меню, бюджет, завтрак, обед, ужин, из запасов.'}
 $('#aiAsk').onclick=async()=>{if(!f.reportValidity())return;out.textContent='Готовлю ответ…'
 try{const menu=JSON.stringify({бюджет:state.budget,дома:state.stock,исключить:[...state.avoid,...state.house.flatMap(m=>m.avoid)],меню:dates.map((_,i)=>dayIds(i).map(id=>dishes[id].name))}).slice(0,5500)
 const r=await post('/api/ask',{question:f.elements[0].value,menu});out.textContent=r.text}catch{out.textContent='Модель недоступна. Проверьте подключение Ollama и имя модели.'}}
}
function recipeExtras(id,n){
 const d=dishes[id],yieldG=state.weight[id]||0
 return `<details><summary>Порции, выход блюда и заметки</summary><label>Порций для готовки<input type="number" id="portion2" value="${n}" step=".5" min=".5" max="100"></label><div id="mix2"></div><label>Фактический вес одной готовой порции, г<input type="number" min="1" max="20000" id="yield2" value="${yieldG||''}"></label>
 <div id="density"></div><label>Моя заметка<textarea rows="3" maxlength="800" id="note2">${state.notes[id]||''}</textarea></label><button class="tint" onclick="saveNote(${id})">Сохранить</button><small>Здесь меняется только расчёт для кухни. В плане остаются исходные порции.</small></details>
 ${id<builtInCount?`<button class="plain" onclick="vote(${id})">${icon('family')}Голос за блюдо</button>`:''}`
}
function bindRecipe(d){
 const q=$('#portion2'),g=$('#yield2')
 function refresh(){if(!q.checkValidity()||!g.checkValidity())return
 $('#mix2').innerHTML=Object.entries(d.items).map(([k,n])=>`<div class="row item">${k}<b>${amount(k,Math.ceil(n*+q.value))}</b></div>`).join('')
 $('#density').textContent=+g.value&&state.cal?['ккал','г белков','г жиров','г углеводов'].map((unit,j)=>Math.round([d.kcal,...d.macros][j]*1000/+g.value)/10+' '+unit).join(' · ')+' на 100 г':''}
 q.oninput=g.oninput=refresh;refresh()
}
function saveNote(id){
 if(!$('#yield2').reportValidity())return
 state.weight[id]=+$('#yield2').value;state.notes[id]=escapeText($('#note2').value);render();toast('Заметка сохранена')
}
function reservePanel(){
 dialog('Минимальные остатки',`<small>Оставим эти количества после готовки. Нехватку включим в покупки даже для продуктов вне меню. Справа можно указать дату вскрытия.</small><form id="reserve">${keys.map((k,i)=>`<div class="line2"><span>${k}, ${unitName(k)}</span><input aria-label="Минимум для ${k}" type="number" min="0" max="99999" style="width:22%" value="${state.reserve[k]||''}" placeholder="0"><input type="date" aria-label="Вскрыто ${k}" value="${state.opened[k]||''}"></div>`).join('')}<button class="primary">Сохранить</button></form>`)
 $('#reserve').onsubmit=e=>{e.preventDefault();const inputs=e.target.elements,reserve={},opened={};keys.forEach((k,i)=>{if(+inputs[i*2].value)reserve[k]=+inputs[i*2].value;if(inputs[i*2+1].value)opened[k]=inputs[i*2+1].value});modal.close();change({...state,reserve,opened})}
}
function bigShop(){
 dialog('В магазине','<div id="bigShop"></div>')
 const b=bill(state)
 $('#bigShop').innerHTML=Object.keys(b.buy).sort((a,b)=>aisle(a).localeCompare(aisle(b),'ru')).map(k=>`<label class="line2"><input type="checkbox" ${state.checked.includes(k)?'checked':''} onchange="toggle('checked','${k}')"><span>${k}<small>${amount(k,b.buy[k])} · ${aisle(k)}</small></span><b>${rub(roundSum(k,b.buy))}</b></label>`).join('')+`<button class="primary" onclick="if(state.checked.length)transfer();else toast('Отметьте покупки')">Перенести домой</button>`
}
function speakInput(field){
 const API=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!API)return toast('Голосовой ввод недоступен. Используйте клавиатуру.')
 const rec=new API();rec.lang='ru-RU';rec.onresult=e=>field.value=e.results[0][0].transcript;rec.onerror=()=>toast('Не удалось распознать речь');rec.start()
}
async function post(path,data){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!r.ok)throw Error(String(r.status));return r.json()
}
function familyPage(){
 return `<div class="title row"><h1>Семья</h1><button class="tint" onclick="pullFamily(true)">Обновить</button></div><div class="box2"><h3>Общий список</h3><p class="sub">Для входа используйте логин и пароль от своего сервера. Изменения видны всем участникам семьи.</p><form id="familyForm"><input required maxlength="160" placeholder="Например, молоко 1 л"><button type="button" onclick="speakInput($('#familyForm input'))">Голос</button><button class="primary">Добавить</button></form><div id="familyRows"></div></div><div id="board"></div>`
}
async function pullFamily(force=false){
 try{
 const r=await fetch('/api/home',{cache:'no-store'});if(!r.ok)throw Error()
 const doc=await r.json();if(!force&&shared?.revision===doc.revision)return
 if(shared&&doc.revision<shared.revision)return
 if(shared&&shared.revision!==doc.revision&&shared.user!==doc.changedBy&&doc.items.some(x=>x.done&&!shared.items.find(y=>y.id===x.id)?.done))notifyLocal("Покупка отмечена",doc.changedBy);else if(shared&&shared.revision!==doc.revision&&shared.user!==doc.changedBy)toast('Список обновил '+doc.changedBy)
 shared=doc;state.votes=Object.fromEntries(Object.entries(doc.votes).map(([k,a])=>[k,a.length]));drawFamily()
 }catch{if($('#familyRows'))$('#familyRows').textContent='Нет доступа к серверу. Проверьте вход и соединение.'}
}
async function editFamily(action,key='',value='',stock={}){
 try{
 if(!shared)await pullFamily(true);if(!shared)throw Error()
 const d=await post('/api/home',{action,key:String(key),value,stock,revision:shared.revision})
 shared={...shared,...d};state.votes=Object.fromEntries(Object.entries(d.votes).map(([k,a])=>[k,a.length]));drawFamily();return true
 }catch(e){if(e.message==='409'){await pullFamily(true);toast('Список изменился. Проверьте его и повторите.')}else toast('Действие не сохранено. Проверьте сервер.');return false}
}
async function vote(id){if(await editFamily('vote',id))toast(shared.votes[id]?.includes(shared.user)?'Голос учтён':'Голос снят')}
function drawFamily(){
 if(page!==7||!shared||!$('#board'))return
 const d=shared
 $('#familyRows').innerHTML=`<small>Вход · ${d.user} · версия ${d.revision}</small>`+d.items.map(x=>`<div class="line2"><input type="checkbox" aria-label="Куплено" onchange="editFamily('toggle','${x.id}')" ${x.done?'checked':''}><span style="${x.done?'text-decoration:line-through':''}">${escapeText(x.title)}<small>${escapeText(x.by)}</small></span><button aria-label="Убрать" onclick="if(confirm('Убрать из общего списка?'))editFamily('delete','${x.id}')">${icon('close')}</button></div>`).join('')
 $('#board').innerHTML=`<section class="box2"><h3>Общий холодильник</h3><p class="sub">Синхронизация количества вручную. В семью передаются годные остатки из общего справочника. Личные продукты и сроки остаются в аккаунте.</p><p>${Object.entries(d.stock).map(([k,q])=>k+' '+amount(k,q)).join(' · ')||'Пока пусто'}</p><div class="utility"><button onclick="sharePantry3()">Отправить мои запасы</button><button onclick="useFamilyStock()">Применить общие</button></div></section>
 <div class="layout"><section class="panel"><h3>Кто готовит</h3>${dates.map(dt=>{const k=localISO(dt);return `<label class="line2"><span>${date(dt)}</span><select onchange="editFamily('duty','${k}',this.value)"><option value="">Не назначено</option>${d.members.map(u=>`<option ${d.duties[k]===u?'selected':''}>${u}</option>`).join('')}</select></label>`}).join('')}</section>
 <aside><section class="panel"><h3>Голоса за блюда</h3>${Object.entries(d.votes).sort((a,b)=>b[1].length-a[1].length).map(([id,a])=>`<button class="plain" onclick="details(${id})">${dishes[id].name} · ${a.length}</button>`).join('')||'<small>Откройте рецепт и проголосуйте за него.</small>'}</section></aside></div>
 <details class="box2"><summary>Состояние сервера</summary>${d.user==='family'?'<button class="tint" onclick="refreshServer(this)">Обновить каталоги Омска в фоне</button>':''}<p>${d.db} · Ollama ${d.ai?'настроена':'отключена'}</p>${d.feeds.map(([k,t])=>`<small>${k} · ${new Date(t).toLocaleString('ru')}</small>`).join('')||'Пока нет загруженных каталогов.'}</details>`
}
function useFamilyStock(){
 if(!shared||!confirm('Заменить общие продукты и очистить их сроки и партии? Личные продукты останутся.'))return
 const own=o=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>state.goods?.[k]))
 if(Object.keys(shared.stock).some(k=>!keys.includes(k)))return toast('Обновите страницу для загрузки семейного каталога')
 remember();change({...state,lots:own(state.lots),expiry:own(state.expiry),zones:own(state.zones),stock:{...shared.stock,...own(state.stock)}});toast('Запасы заменены',true)
}
function bindFamily(){
 drawFamily();pullFamily(true)
 $('#familyForm').onsubmit=async e=>{e.preventDefault();const f=e.target;if(await editFamily('add','',f.elements[0].value))f.reset()}
}
setInterval(()=>{if(page===7&&!document.hidden&&!modal.open&&!$('#board select:focus'))pullFamily()},3000)

async function refreshServer(button){
 button.disabled=true
 try{await post('/api/admin/refresh',{});toast('Обновление поставлено в очередь. Через несколько минут обновите цены в покупках.')}
 catch{toast('Проверьте доступ и состояние Redis.')}
 finally{button.disabled=false}
}
