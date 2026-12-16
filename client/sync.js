async function cryptCopy(password,data,restore=false){
 if(!crypto.subtle)throw Error('Для шифрования нужен HTTPS или localhost');
 const enc=new TextEncoder(),raw=restore?Uint8Array.from(atob(data.slice(3)),c=>c.charCodeAt(0)):crypto.getRandomValues(new Uint8Array(28));
 const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:raw.slice(0,16),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const opts={name:'AES-GCM',iv:raw.slice(16,28)};
 if(restore)return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(opts,key,raw.slice(28))));
 const body=new Uint8Array(await crypto.subtle.encrypt(opts,key,enc.encode(JSON.stringify(data))));
 let str=String.fromCharCode(...raw);for(let n=0;n<body.length;n+=8192)str+=String.fromCharCode(...body.slice(n,n+8192));
 return 'v1.'+btoa(str)
}
async function cloud(file=false){
 dialog('Резервные копии','<p>Проверяем доступ…</p>');
 let versions=[];
 if(!file){
 try{const r=await fetch('/api/sync',{cache:'no-store'});
if(r.status===401)throw Error();
 if(!r.ok)throw Error();versions=(await r.json()).versions
 }catch{return dialog('Нет связи с сервером','<button onclick="cloud(true)">Копия в файл</button>')}
 }
 dialog(file?'Резервная копия':'Резервные копии',`<p>План, профиль семьи, история, запасы и рецепты будут зашифрованы в браузере. Сохраните пароль отдельно. Восстановить его нельзя.</p><input type="password" id="secret" placeholder="Пароль копии · от 10 символов" minlength="10" required autocomplete="off">
 <button class="primary" id="backup">${file?'Скачать копию':'Сохранить на сервере'}</button>
 <h3>Восстановить</h3>${file?'<small>Выбирайте только собственные файлы.</small><input type="file" id="import">':'<small>Хранятся пять последних версий. Общее хранилище для семьи. Для восстановления нужен пароль копии.</small>'+versions.map(v=>`<button class="choice" data-ver="${v.version}">№ ${v.version} · ${new Date(v.created).toLocaleString('ru')}</button>`).join('')}<p role="status" id="result"></p>`);
 const msg=$('#result'),pass=$('#secret'),save=$('#backup');
 async function execute(v){
 if(!pass.reportValidity()||save.disabled)return;
 save.disabled=true;msg.textContent='Обработка…';
 try{
 if(v){
 const payload=file?await v.text():(await (await fetch('/api/sync?v='+v)).json()).payload;
 const next=await cryptCopy(pass.value,payload,true);
 if(!validCopy(next)||!Array.isArray(next.plan)||!next.plan.length||next.plan.length%3||next.catalogSize>builtInCount||!Array.isArray(next.custom))throw Error();
 if(!confirm('Заменить данные этого аккаунта на всех устройствах данными из копии?'))return;
 await account.restore(next);return
 }
 const payload=await cryptCopy(pass.value,state);
 if(file){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([payload]));a.download='ration-'+localISO()+'.enc';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);msg.textContent='Копия готова';return}
 if(payload.length>950000){msg.textContent='Копия слишком большая. Сохраните её в файл.';return}
 const res=await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,version:versions[0]?.version||0})});
 if(res.status===409){msg.textContent='Уже есть новая версия. Откройте синхронизацию заново.';return}
 if(!res.ok)throw Error();await cloud();toast('Копия сохранена')
 }catch{msg.textContent='Не удалось обработать копию. Проверьте пароль, версию файла, свободное место и подключение.'}finally{save.disabled=false}
 }
 save.onclick=()=>execute();if(file)$('#import').onchange=e=>execute(e.target.files[0]);else modal.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>execute(+b.dataset.ver))
}
startPlanner();updatePeriod();day=Math.max(0,dates.findIndex(d=>localISO(d)===localISO()));render();refreshFeed();checkExpiry();
if(location.hash==='#sync')cloud();if(location.hash==='#shop')go(1);if(location.hash==='#stock')go(3);
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
function validCopy(s){
 const int=Number.isSafeInteger;
 const inspect=(v,depth=0)=>{
 if(depth>12)return false;
 if(typeof v==='string')return !/[<>"']/.test(v);
 if(v&&typeof v==='object')return Object.entries(v).every(([k,val])=>!['__proto__','constructor','prototype'].includes(k)&&inspect(k,depth+1)&&inspect(val,depth+1));
 return true
 };
 const {chosenGoods,picks,house,other,...rest}=s;
 if(!inspect(rest)||![1148,1235,builtInCount].includes(s.catalogSize)||!Array.isArray(house)||!house.every(({name,...m})=>typeof name==='string'&&inspect({...m,nickname:''})&&Array.isArray(m.avoid)&&Array.isArray(m.prefer)))return false;
 if(other&&!other.every(([k,q,date])=>typeof k==='string'&&typeof q==='string'&&inspect(date)))return false;
 if(chosenGoods&&!Object.values(chosenGoods).every(({name,...v})=>typeof name==='string'&&Number.isFinite(v.rate)&&Number.isFinite(v.size)&&inspect(v)))return false;
 const id=n=>int(n)&&n>=0&&n<s.catalogSize+s.custom.length;
 const plan=h=>Array.isArray(h.plan)&&h.plan.length===h.length*3&&h.length>=1&&h.length<=30&&h.plan.every(id)&&Object.values(h.extras).every(id)&&/^\d{4}-\d\d-\d\d$/.test(h.start)&&h.batch.length===3&&h.batch.every(n=>[1,2,3].includes(n))&&[h.skips,h.made,h.locked].every(a=>Array.isArray(a)&&a.every(int));
 return plan(s)&&s.history.every(plan)&&s.likes.every(id)&&s.banned.every(id)&&s.custom.every(d=>typeof d.name==='string'&&Object.keys(d.items).every(k=>(keys.includes(k)||Object.hasOwn(s.goods||{},k)&&safeFood(k))))&&Object.keys(s.stock).every(k=>(keys.includes(k)||Object.hasOwn(s.goods||{},k)&&safeFood(k)))&&s.rates.length===3&&[0,1,2].includes(s.store)&&Array.isArray(s.events)&&Array.isArray(s.checked)
}
