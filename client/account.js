// The only local draft is scoped to this tab and account. The server owns the last acknowledged revision.
const account=(()=>{
 let shared={}
 let name='',rev=0,base='',pending='',timer,writing,conflict=false,ready=false,notice='',key='',initial=null
 const rawFetch=window.fetch.bind(window)
 const login=()=>location.replace('/login')
 function status(text){
   notice=text
   for(const el of document.querySelectorAll('[data-account-status]'))el.textContent=text
 }
 async function request(url,body){
   const r=await fetch('/api/'+url,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
   if(r.status===401){login();throw Error('Сессия истекла')}
   const x=await r.json().catch(()=>({}))
   if(!r.ok)throw Object.assign(Error(typeof x.detail==='string'?x.detail:r.status===413?'Слишком много данных для синхронизации':'Проверьте поля и подключение'),{status:r.status})
   return x
 }
 function draft(){
   try{if(pending)sessionStorage.setItem(key,JSON.stringify({rev,pending}));else sessionStorage.removeItem(key)}catch{status('Черновик доступен только до закрытия страницы')}
 }
 function store(data){
   const {lastDeals,...personal}=data
   const s=JSON.stringify(personal)
   if(s===base&&!writing&&!pending)return
   if(pending===s)return
   pending=s;draft();clearTimeout(timer)
   if(!conflict){status('Сохраняем…');timer=setTimeout(flush,450)}
 }
 async function flush(){
   clearTimeout(timer)
   while(writing)await writing
   if(!pending||conflict)return !pending
   const value=pending
   writing=request('me',{revision:rev,data:JSON.parse(value)}).then(x=>{
     rev=x.revision;base=value
     if(pending===value)pending=''
     draft();status(pending?'Сохраняем…':'Синхронизировано')
   }).catch(e=>{
     if(e.status===409){conflict=true;status('Выберите версию');resolveConflict()}
     else{status('Не сохранено · повторим позже');if(ready)toast('Не удалось сохранить изменения. '+e.message)}
   }).finally(()=>{writing=null})
   await writing
   if(pending&&pending!==value&&!conflict)return flush()
   return !pending
 }
 async function resolveConflict(){
   if(!conflict||modal.open)return
   dialog('Две версии меню','<p>На другом устройстве тоже были изменения. Выберите, какую версию оставить для всех устройств этого аккаунта. Изменения не объединяются.</p><button class="primary" id="takeRemote">Загрузить с сервера</button><button id="keepHere">Оставить эту версию</button>')
   $('#takeRemote').onclick=()=>{if(confirm('Отменить несохранённые изменения на этом устройстве?')){pending='';draft();location.reload()}}
   $('#keepHere').onclick=async()=>{
     try{
       const other=await request('me')
       if(!confirm('Перезаписать серверную версию № '+other.revision+' данными с этого устройства?'))return
       rev=other.revision;conflict=false;modal.close();await flush()
     }catch{toast('Проверьте подключение')}
   }
 }
 let checking=false
 async function poll(){
   if(!ready||checking||document.hidden)return
   checking=true
   try{
     if(conflict){resolveConflict();return}
     if(pending){await flush();return}
     const x=await request('me?since='+rev)
     if(x.revision>rev&&!pending&&!writing){
       if(modal.open||document.activeElement?.matches('input,textarea,select')){status('Есть новая версия');return}
       sessionStorage.setItem('ration-page',String(page))
       location.reload()
     }else if(!pending)status('Синхронизировано')
   }catch{status('Нет связи с сервером')}finally{checking=false}
 }
 function legacy(){return name==='family'&&(localStorage.getItem('ration2')||localStorage.getItem('ration1'))}
 async function boot(){
   const x=await request('me')
   name=x.name;rev=x.revision;key='ration-draft-'+name;initial=x.data;base=JSON.stringify(initial)
   window.fetch=async (url,opt={})=>{
     if(typeof url!=='string'||!url.startsWith('/api/'))return rawFetch(url,opt)
     const headers=new Headers(opt.headers);headers.set('X-Ration-User',name)
     const response=await rawFetch(url,{...opt,headers})
     if(response.status===401)login()
     return response
   }
   shared=await request('studio')
   const saved=JSON.parse(sessionStorage.getItem(key)||'null')
   if(saved&&saved.pending!==base){
     initial=JSON.parse(saved.pending);pending=saved.pending;conflict=saved.rev!==rev
   }else if(!rev&&legacy()&&confirm('В этом браузере есть прежний рацион. Перенести его в аккаунт family? При отмене копия останется в браузере.')){
     initial=JSON.parse(legacy())
   }
   status(conflict?'Выберите версию':pending?'Сохраняем…':'Синхронизировано')
   for(const item of document.querySelector('#modules').content.querySelectorAll('script')){
     await new Promise((ok,fail)=>{
       const s=document.createElement('script');s.src=item.getAttribute('src');s.onload=ok;s.onerror=fail;document.body.appendChild(s)
     })
   }
   ready=true
   document.getElementById('waitLogin')?.remove()
   const last=Number(sessionStorage.getItem('ration-page')??-1);sessionStorage.removeItem('ration-page')
   if(location.pathname==="/admin")adminPanel();else if(last>=0&&last<=8&&Number.isInteger(last))go(last)
   if(conflict)resolveConflict()
   if(pending)flush()
   setInterval(poll,12000)
   document.addEventListener('visibilitychange',()=>document.hidden?flush():poll())
   addEventListener('online',poll)
   addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 }
 async function logout(){
   if(!await flush())return toast('Сначала сохраните изменения')
   try{await disablePush3();await request('logout',{});sessionStorage.removeItem(key);login()}catch{toast('Выход не подтверждён. Проверьте сеть')}
 }
 function password(){
   dialog('Сменить пароль',`<form id="passwd"><label>Текущий пароль<input name="current" type="password" maxlength="256" autocomplete="current-password" required></label><label>Новый пароль<input name="password" type="password" minlength="12" maxlength="256" autocomplete="new-password" placeholder="От 12 символов" required></label><small>Потребуется снова войти на всех устройствах.</small><button class="primary">Сменить пароль и выйти</button><p role="alert"></p></form>`)
   $('#passwd').onsubmit=async e=>{
     e.preventDefault();const f=e.target
     try{if(!await flush())throw Error('Сначала сохраните изменения');await request('password',Object.fromEntries(new FormData(f)));login()}
     catch(err){f.querySelector('p').textContent=err.message}
   }
 }
 async function manage(){
   try{
     const rows=await request('accounts')
     dialog('Аккаунты',`<p>У каждого свой рацион. Семейный список и зашифрованные резервные копии общие.</p>
     ${rows.map(r=>`<div class="acct-row"><b>${r.name}</b>${r.name==='family'?'<small>Владелец</small>':`<button data-user="${r.name}" data-act="reset">Пароль</button><button data-user="${r.name}" data-act="${r.enabled?'disable':'enable'}">${r.enabled?'Отключить':'Включить'}</button>`}</div>`).join('')}
     <button id="addUser" class="primary">+ Создать аккаунт</button>`)
     $('#addUser').onclick=()=>edit()
     modal.querySelectorAll('[data-act]').forEach(b=>b.onclick=async()=>{
       const {user,act}=b.dataset
       if(act==='reset')return edit(user)
       if(!confirm(b.textContent+' аккаунт '+user+'?'))return
       try{await request('accounts',{name:user,action:act});manage()}catch(e){toast(e.message)}
     })
   }catch(e){toast(e.message)}
 }
 function edit(user=''){
   dialog(user?'Новый пароль':'Новый аккаунт',`<form id="addAcct"><label>Логин<input name="name" value="${user}" ${user?'readonly':''} required pattern="[a-z0-9_\\-]{1,24}" maxlength="24" autocomplete="off"></label><small>Строчные латинские буквы, цифры, дефис и подчёркивание</small><label>Пароль<input name="password" type="password" minlength="12" maxlength="256" autocomplete="new-password" placeholder="От 12 символов" required></label><button class="primary">Сохранить</button><p role="alert"></p></form>`)
   $('#addAcct').onsubmit=async e=>{
     e.preventDefault();const form=e.target
     try{await request('accounts',{action:user?'reset':'create',...Object.fromEntries(new FormData(form))});manage()}catch(err){form.querySelector('p').textContent=err.message}
   }
 }
 async function restore(data){
   if(!await flush())return toast('Проверьте синхронизацию')
   store(data)
   if(await flush())location.reload()
   else {pending='';draft();conflict=false;status('Восстановление отменено');toast('Не удалось восстановить данные')}
 }
 function importOld(){
   if(confirm('Заменить текущий рацион прежним меню этого браузера на всех устройствах?'))restore(JSON.parse(legacy()))
 }
 function card(){
   return `<section class="rxBox acct"><div class="rxLine"><h3>${icon('user')} ${name}</h3><button class="rxMore" onclick="account.logout()">Выйти</button></div>
   <button class="acct-sync" onclick="account.poll()">${icon('cloud')}<span data-account-status>${notice}</span></button>
   ${name==='family'?linkRow('family','Аккаунты','account.manage()','Создать или отключить доступ'):''}
   ${linkRow('lock','Сменить пароль','account.password()')}
   ${legacy()?linkRow('download','Прежнее меню','account.importOld()','Из этого браузера'):''}</section>`
 }
 return {get shared(){return shared},get user(){return name},flush,get initial(){return initial},boot,store,poll,logout,manage,card,password,restore,importOld}
})()
account.boot().catch(()=>{document.querySelector('#waitLogin').textContent='Не удалось открыть рацион. Проверьте соединение и обновите страницу.'})
