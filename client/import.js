let wake
async function holdScreen(){
 if(!wake||wake.released)try{wake=await navigator.wakeLock?.request('screen')}catch{}
}
modal.addEventListener('close',()=>{wake?.release();wake=null})
async function notifyStock(){
 if(!('Notification' in window))return toast('В этом браузере нет уведомлений')
 if(state.notify){state.notify=false;render();return toast('Уведомления отключены')}
 state.notify=(await Notification.requestPermission())==='granted';render()
 toast(state.notify?'Проверяем сроки при открытии и каждый час':'Проверьте разрешения браузера')
 if(state.notify)checkExpiry()
}
async function checkExpiry(){
 if(!state.notify||!('Notification' in window)||Notification.permission!=='granted'||state.lastNotice===localISO()||!soon().length)return
 const body=soon().join(', ')
 try{
 const sw=await navigator.serviceWorker?.getRegistration()
 if(sw?.active)await sw.showNotification('Проверьте сроки продуктов',{body})
 else new Notification('Проверьте сроки продуктов',{body})
 state.lastNotice=localISO();localStorage.setItem('ration2',JSON.stringify(state))
 }catch{}
}
setInterval(checkExpiry,3600000)
async function readQR(input){
 const info=$('#qrInfo')
 try{
 const b=await createImageBitmap(input.files[0]),found=await new BarcodeDetector({formats:['qr_code']}).detect(b)
 const params=new URLSearchParams(found[0].rawValue),sum=Number(params.get('s'))
 if(!sum||!params.has('fn'))throw Error()
 info.textContent='Сумма по QR · '+rub(sum)+'. Для списка позиций вставьте текст электронного чека.'
 }catch{info.textContent='QR не прочитан. Используйте фото чека или его текст.'}
}
async function drawPrice(j,days,i){
 const el=$('#priceDays');if(!el)return
 el.innerHTML=`<h3>Каталоги Омска</h3><select onchange="drawPrice(${j},${days},+this.value)">${stores.map((t,v)=>`<option value="${v}" ${i===v?'selected':''}>${t}</option>`).join('')}</select><div class="utility">${[7,30,90].map(t=>`<button class="${t===days?'tint':''}" onclick="drawPrice(${j},${t},${i})">${t} дней</button>`).join('')}</div><div id="historyBars">Загружаю…</div><small>Минимальные цены за день. Ниже — данные этого устройства.</small>`
 const bars=el.querySelector('#historyBars')
 try{const r=await fetch('/api/history?product='+encodeURIComponent(keys[j])+'&days='+days)
 const points=(await r.json()).filter(x=>x[1]===i),max=Math.max(...points.map(x=>x[2]),1)
 bars.innerHTML=points.map(([t,shop,v])=>`<button title="${rub(v)}" style="height:${55+v/max*95}px" onclick="toast(this.title)">${t.slice(5).split('-').reverse().join('.')}<br>${Math.round(v)} ₽</button>`).join('')||'<small>По этому продукту ещё нет данных</small>';bars.scrollLeft=bars.scrollWidth
 }catch{bars.textContent='История на сервере недоступна'}
}
function importRecipe(){
 dialog('Импорт рецепта',`<p>Вставьте ссылку на страницу с разметкой Recipe или выберите сохранённый HTML или JSON. Если сайт запрещает прямое чтение, используйте файл.</p><input type="url" placeholder="https://…" id="remoteURL"><input type="file" accept=".json,.html,.htm" id="remoteFile"><button class="primary" id="readRecipe">Разобрать</button><div id="reviewImport"></div>`)
 $('#readRecipe').onclick=async()=>{
 const out=$('#reviewImport');out.textContent='Загружаю…'
 try{
 const file=$('#remoteFile').files[0];let body
 if(file)body=await file.text()
 else{
 const url=new URL($('#remoteURL').value)
 if(url.protocol!=='https:')throw Error()
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();body=await r.text()
 }
 if(body.length>5000000)throw Error()
 let nodes=[]
 const visit=o=>{if(Array.isArray(o))o.forEach(visit);else if(o&&typeof o==='object'){if(o.recipeIngredient&&o.recipeInstructions)nodes.push(o);else Object.values(o).forEach(visit)}}
 if(/^\s*[{[]/.test(body))visit(JSON.parse(body))
 else for(const m of body.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){try{visit(JSON.parse(m[1]))}catch{}}
 const d=nodes[0],parts=d.recipeIngredient.map(String).slice(0,70)
 const steps=(Array.isArray(d.recipeInstructions)?d.recipeInstructions:[d.recipeInstructions]).flatMap(v=>v.itemListElement||[v]).map(v=>String(v.text||v)).slice(0,30)
 const time=d.totalTime||d.cookTime||'',mins=Number(time.match(/(\d+)H/)?.[1]||0)*60+Number(time.match(/(\d+)M/)?.[1]||0)
 out.innerHTML=`<h3>${escapeText(String(d.name))}</h3><label>Порций в оригинале<input type="number" step="1" min="1" max="200" value="${Number(String(d.recipeYield).match(/\d+/)?.[0]||1)}"></label><p class="sub">Сопоставьте ингредиенты и введите суммарное количество в граммах, мл или штуках. При импорте разделим на число порций и округлим вверх.</p><div id="incoming">${parts.map(t=>`<small>${escapeText(t)}</small><div class="line2"><select><option value="">Пропустить</option>${keys.map(k=>`<option value="${k}" ${t.toLowerCase().includes(k.toLowerCase())?'selected':''}>${k}, ${unitName(k)}</option>`).join('')}</select><input type="number" min="1" max="100000" value="${Number(t.match(/(\d+)\s*(?:г\b|г |мл|шт)/i)?.[1]||0)||''}"></div>`).join('')}</div><button class="primary">Проверить в редакторе</button>`
 out.querySelector('button').onclick=()=>{
 const items={},q=out.querySelector('input');if(!q.reportValidity()||!+q.value)return
 for(const el of out.querySelectorAll('.line2')){
 const k=el.querySelector('select').value,v=el.querySelector('input')
 if(!k)continue;if(!+v.value||!v.reportValidity())return toast('Проверьте количество')
 items[k]=(items[k]||0)+Math.ceil(+v.value/+q.value)
 }
 modal.close();newRecipe({name:String(d.name).slice(0,80),time:mins||30,items,steps})
 }
 }catch{out.textContent='Не удалось прочитать Recipe. Проверьте разметку и попробуйте сохранённый файл.'}
 }
}
