let rollback,toastHandle;
function remember(){rollback=structuredClone(state)}
function toast(t,undo=false){
 const el=$('#notice');clearTimeout(toastHandle);
 (modal.open?modal:document.body).append(el);
 el.textContent=t;el.hidden=false;
 if(undo&&rollback){const before=rollback,b=document.createElement('button');b.textContent='Отменить';b.onclick=()=>{state=before;el.hidden=true;render()};el.append(b)}
 toastHandle=setTimeout(()=>el.hidden=true,5500)
}
function logEvent(kind,lines){
 state.events.unshift({date:localISO(),kind,lines,cost:lines.reduce((v,l)=>v+l.cost,0)});
 state.events.length=Math.min(500,state.events.length)
}
function adjust(lines,kind){
 remember();
 const stock={...state.stock};
 if(kind==='buy'){
 const expired=[...new Set(lines.map(l=>l.k))].filter(k=>stock[k]&&!usable(k,state));
 if(expired.length){
 if(!confirm('Срок истёк · '+expired.join(', ')+'. Списать старые остатки как отходы и добавить новые покупки?'))return;
 logEvent('waste',expired.map(k=>({k,q:stock[k],cost:rate(k,state)*stock[k]})));
 for(const k of expired){if(state.lots)delete state.lots[k];delete stock[k];delete state.expiry[k];if(state.opened)delete state.opened[k]}
 }
 }
 for(const {k,q} of lines){
 stock[k]=(stock[k]||0)+(kind==='buy'?q:-q);
 if(stock[k]<=0){delete stock[k];delete state.expiry[k];if(state.opened)delete state.opened[k]}
 }
 for(const {k,q} of lines)if(state.lots?.[k]?.length)moveLot(state,k,kind==='buy'?q:-q,kind==='waste');
 logEvent(kind,lines);modal.close();change({...state,stock});toast('Запасы обновлены',true)
}
function finishMeal(i){
 const g=group(i,state).filter(p=>!state.skips.includes(p)&&!state.made.includes(p));
 if(!g.length)return toast('Уже учтено');
 const n=g.length*portions(state);
 const rows=Object.entries(dishes[state.plan[i]].items).map(([k,v])=>({k,q:Math.min(Math.ceil(v*portions(state))*g.length,usable(k,state)),need:Math.ceil(v*portions(state))*g.length}));
 dialog('Завершить готовку',`<p>${dishes[state.plan[i]].name} · ${n} порц.</p><small>Спишем только доступное количество. Недостающие ингредиенты считаем использованными вне запасов. Эти порции уйдут из списка покупок.</small>${rows.map(l=>`<div class="row item">${l.k}<b>${l.q} из ${amount(l.k,l.need)}</b></div>`).join('')}<button id="ready" class="primary">Готово · списать</button>`);
 $('#ready').onclick=()=>{adjust(rows.map(l=>({...l,cost:l.q*rate(l.k,state)})),'cook');state.made.push(...g);state.checked=state.checked.filter(k=>bill(state).buy[k]);render()}
}
function savePrices(){
 const key=localISO()+state.city;
 const rows=stores.map((_,i)=>Object.fromEntries(keys.filter(k=>source(k,i)<3).map(k=>[k,Math.round(rate(k,state,i)*unit(k)*100)/100])));
 if(rows.some(r=>Object.keys(r).length))state.priceLog=Object.fromEntries(Object.entries({...state.priceLog,[key]:rows}).slice(-90))
}
function priceChart(j=0){
 savePrices();const rows=Object.entries(state.priceLog||{}).filter(([k])=>k.endsWith(state.city)).reverse(),k=keys[j];
 dialog('История цен',`<small>${cities[state.city]} · за ${baseName(unitName(k))} · по дням открытия сайта, включая свои цены</small><select onchange="priceChart(+this.value)">${keys.map((v,i)=>`<option value="${i}" ${i===j?'selected':''}>${v}</option>`).join('')}</select>
 <div id="priceDays"></div><div class="miniTable"><b>Дата</b>${stores.map(x=>`<b>${x}</b>`).join('')}${rows.map(([t,vals])=>`<span>${t.slice(5,10).split('-').reverse().join('.')}</span>`+vals.map(v=>`<span>${v[k]!=null?rub(v[k]):'—'}</span>`).join('')).join('')}</div><small>Прочерк означает отсутствие данных.</small>`);if(state.city==="omsk")drawPrice(j,30,state.store)
}
function priceLines(shops,items=Object.keys(bill(state).buy),card=false){
 const list=needs(state);
 return items.map(k=>shops.map(i=>{const b=bill(state,{[k]:list[k]},i);return {k,i,q:b.buy[k],cost:card&&source(k,i)===0?Math.round(b.cost*(100-(state.cards?.[i]||0)))/100:b.cost,estimate:source(k,i)===3}}).sort((a,b)=>a.estimate-b.estimate||a.cost-b.cost)[0]).filter(l=>l.q)
}
function compareStores(n=2){
 const combos=[[0],[1],[2],[0,1],[0,2],[1,2],[0,1,2]].filter(a=>a.length<=n).map(a=>{
 const lines=priceLines(a,undefined,true),delivery=a.filter(i=>lines.some(l=>l.i===i)).reduce((t,i)=>t+(state.delivery?.[i]||0),0);return {a,lines,delivery,cost:lines.reduce((s,l)=>s+l.cost,delivery),missing:lines.filter(l=>l.estimate).length}
 }).sort((a,b)=>a.missing-b.missing||a.cost-b.cost||a.a.length-b.a.length);
 const best=combos[0];
 dialog('Где купить',`<div class="utility">${[1,2,3].map(i=>`<button class="${i===n?'tint':''}" onclick="compareStores(${i})">${i===1?'Один магазин':'До '+i}</button>`).join('')}</div>
 <small>Сначала выбираем корзину с минимумом оценочных цен, затем самую дешёвую. Учитываем фасовку по настройкам. Доставка учитывается только в сравнении, без переноса в журнал.</small><details><summary>Доставка или дорога</summary><form id="delivery">${stores.map((t,i)=>`<label class="line2"><span>${t}, ₽</span><input type="number" step="0.01" min="0" max="100000" value="${state.delivery?.[i]||0}"></label>`).join("")}<button class="tint">Пересчитать</button></form></details>
 ${combos.map(c=>`<div class="row item"><div>${c.a.map(i=>stores[i]).join(' + ')}<small>Оценок · ${c.missing} · дорога ${rub(c.delivery)}</small></div><b>${rub(c.cost)}</b></div>`).join('')}
 <h3>Список по магазинам</h3>${best.a.map(i=>`<h4>${stores[i]}</h4>`+best.lines.filter(l=>l.i===i).map(l=>`<label class="row"><input type="checkbox" name="basketLine" value="${keys.indexOf(l.k)}">${l.k} · ${amount(l.k,l.q)}<b>${l.estimate?'≈ ':''}${rub(l.cost)}</b></label>`).join('')).join('')}<button class="primary" id="bought">Перенести отмеченное домой</button>`)
 $('#delivery').onsubmit=e=>{e.preventDefault();state.delivery=Array.from(e.target.querySelectorAll('input'),b=>+b.value);render();compareStores(n)}
 $('#bought').onclick=()=>{const lines=Array.from(modal.querySelectorAll('input:checked'),b=>best.lines.find(l=>l.k===keys[b.value]));if(lines.length)adjust(lines,'buy');else toast('Отметьте покупки')}
}
function transfer(){
 const lines=priceLines([state.store],state.checked.filter(k=>bill(state).buy[k]));
 dialog('Пополнить запасы',`<small>Проверьте количество и стоимость покупки</small>${lines.map(l=>`<div class="row item">${l.k} · ${amount(l.k,l.q)}<b>${rub(l.cost)}</b></div>`).join('')}<button class="primary" id="accept">Добавить в запасы</button>`)
 $('#accept').onclick=()=>adjust(lines,'buy')
}
function receipt(){
 dialog('Разобрать чек',`<small>Вставьте текст чека или добавьте фото, для распознавания на вашем сервере. Для каждой строки укажите продукт, количество в г, мл или штуках и сумму в рублях.</small><textarea rows="5" placeholder="Рис 900 119,90&#10;Яйца 10 105"></textarea><input type="file" accept="image/*"><button id="parse" class="primary">Проверить строки</button><label>Считать QR с фото<input type="file" id="qrReceipt" accept="image/*" onchange="readQR(this)"></label><small id="qrInfo"></small><div id="review"></div>`);
 const area=$('dialog textarea');
 $('dialog input[type=file]').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(file.size>5800000)return toast('Выберите фото до 5,8 МБ');toast('Читаю чек…')
 try{const r=await fetch('/api/ocr',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file});if(!r.ok)throw Error();area.value=(await r.json()).text;toast('Сверьте данные с чеком')}catch{toast('Не удалось прочитать фото. Вставьте текст чека.')}}
 $('#parse').onclick=()=>{
 const rows=area.value.trim().split('\n').slice(0,100);
 $('#review').innerHTML=`<datalist id="checkFoods">${foodOptions()}</datalist><form id="ticket"><small>Продукт · количество · сумма, ₽</small>${rows.map(t=>{
 const {k,qty,cost}=parseTicket3(t);
 return `<fieldset><small>${escapeText(t)}</small><div class="row"><input list="checkFoods" value="${k||''}" placeholder="Пропуск"><input type="number" min="1" max="999999" value="${qty||''}"><input type="number" step=".01" min="0" max="999999" value="${cost??''}"></div></fieldset>`
 }).join('')}<button class="primary">В запасы и расходы</button></form>`;
 $('#ticket').onsubmit=e=>{e.preventDefault();const lines=Array.from(e.target.querySelectorAll('fieldset'),f=>{const [k,q,c]=f.elements;return {k:k.value,q:+q.value,cost:c.value?+c.value:-1}}).filter(l=>l.k);
 if(!lines.length||lines.some(l=>!keys.includes(l.k)||!l.q||l.cost<0))return toast('Проверьте количество и сумму');adjust(lines,'buy')}
 }
}
function fridge(){
 const items=Object.keys(state.stock).sort((a,b)=>(state.expiry[a]||'z').localeCompare(state.expiry[b]||'z'));
 return `<div class="utility"><button class="tint" onclick="nearMeals()">Что подходит из запасов?</button><button onclick="category=5;query=cuisine3=methodFilter='';eligibleOnly=true;maxMinutes=0;go(2)">Всё есть дома</button><button onclick="reservePanel()">Минимум и вскрытие</button><button onclick="photoStock()">По фото</button><button onclick="scanCode()">Штрихкод</button><button onclick="personalFood()">Свои продукты · ${state.other?.length||0}</button></div>
 ${items.length?`<section class="panel"><div class="row"><h3>Сроки и хранение</h3><b>≈ ${rub(items.reduce((v,k)=>v+usable(k,state)*rate(k,state),0))}</b></div><div class="storage">${items.map(k=>`<button onclick="storageItem(${keys.indexOf(k)})"><span>${k} · ${amount(k,state.stock[k])}<small>${state.zones[k]||'Место не выбрано'}</small></span><small class="${state.expiry[k]&&state.expiry[k]<=localISO(atDay(localISO(),3))?'warn':''}">${state.expiry[k]?(state.expiry[k]<localISO()?'Истёк срок':'До '+date(atDay(state.expiry[k],0))):'Указать срок'}</small></button>`).join('')}</div></section>`:''}`
}
function storageItem(j){
 if(state.lots?.[keys[j]]?.length)return lotsPanel(j);
 const k=keys[j];
 dialog(k,`<label>Годен до<input id="expires" type="date" value="${state.expiry[k]||''}"></label><label>Где хранится<select id="zone">${['Холодильник','Морозилка','Шкаф'].map(v=>`<option ${state.zones[k]===v?'selected':''}>${v}</option>`).join('')}</select></label><button class="primary" id="storeMeta">Сохранить</button><hr><label>Списать как отходы, ${unitName(k)}<input id="discard" type="number" min="1" max="${state.stock[k]}" value="${state.stock[k]}"></label><button id="bin">Списать</button>`);
 $('#storeMeta').onclick=()=>{remember();state.expiry[k]=$('#expires').value;state.zones[k]=$('#zone').value;modal.close();render();toast('Место и срок обновлены',true)};
 $('#bin').onclick=()=>{const q=+$('#discard').value;if(q&&$('#discard').reportValidity())adjust([{k,q,cost:q*rate(k,state)}],'waste')}
}
function personalFood(){
 state.other??=[];
 dialog('Свои продукты',`<small>Это заметки. Нажмите «В запасы», чтобы связать продукт со справочником и учитывать его в меню.</small><form id="other"><input placeholder="Название" required maxlength="45"><input placeholder="Количество с единицей" required maxlength="25"><input type="date"><button class="primary">Добавить</button></form>${state.other.map(([k,v,t],i)=>`<div class="row item">${escapeText(k)} · ${escapeText(v)} ${t}<button class="tint" onclick="linkPantry(${i})">В запасы</button><button onclick="state.other.splice(${i},1);render();personalFood()">Убрать</button></div>`).join('')}`)
 $('#other').onsubmit=e=>{e.preventDefault();state.other.push(Array.from(e.target.querySelectorAll('input'),x=>x.value));render();personalFood()}
}
function scanCode(){
 dialog('Штрихкод',`<small>При первом вводе выберите продукт. Код сохранится в аккаунте.</small><form id="scan"><input type="file" accept="image/*" capture="environment"><input id="barcode" inputmode="numeric" pattern="[0-9]{6,18}" placeholder="Цифры под штрихкодом" required><select id="scanItem">${keys.map(k=>`<option value="${k}">${k}, ${unitName(k)}</option>`).join('')}</select><input required type="number" min="1" max="999999" placeholder="Количество"><button class="primary">Добавить</button></form>`);
 const f=$('#scan'),[photo,code,k,q]=f.elements;
 code.oninput=()=>{if(state.codes?.[code.value])k.value=state.codes[code.value]};
 photo.onchange=async()=>{try{code.value=(await new BarcodeDetector().detect(await createImageBitmap(photo.files[0])))[0].rawValue;code.oninput()}catch{toast('Введите код вручную')}};
 f.onsubmit=e=>{e.preventDefault();if(state.stock[k.value]&&!usable(k.value,state))return toast("Сначала спишите просроченный остаток");state.codes={...state.codes,[code.value]:k.value};modal.close();change({...state,stock:{...state.stock,[k.value]:(state.stock[k.value]||0)+Number(q.value)}})}
}
function linkPantry(i){
 const [title,value,expiry]=state.other[i]
 const match=keys.find(k=>findFood(k,title))
 const parts=value.trim().replace(',','.').match(/^(\d+(?:\.\d+)?)\s*(кг|г|гр|л|мл|шт\.?)?$/i)
 const qty=parts?Math.round(+parts[1]*(/^(кг|л)$/i.test(parts[2])?1000:1)):''
 dialog('В запасы',`<p>${escapeText(title)} · ${escapeText(value)}</p><form id="linkfood"><label>Продукт<select required><option value="">Выберите продукт</option>${keys.map(k=>`<option value="${k}" ${k===match?'selected':''}>${k}, ${unitName(k)}</option>`).join('')}</select></label><label>Сколько добавить в указанных единицах<input type="number" min="1" max="999999" step="1" required value="${qty}"></label><p class="sub">Сложим с текущим остатком и сохраним ближайший срок годности. Запись исчезнет из заметок.</p><button class="primary">Перенести</button></form>`)
 $('#linkfood').onsubmit=e=>{
   e.preventDefault();const [select,input]=e.target.elements,k=select.value
   remember();const stock={...state.stock,[k]:(state.stock[k]||0)+Number(input.value)}
   if(expiry&&(!state.expiry[k]||expiry<state.expiry[k]))state.expiry[k]=expiry
   state.other.splice(i,1);modal.close();change({...state,stock});toast('Продукт в запасах',true)
 }
}
function nearMeals(){
 category=7;query='';eligibleOnly=true;maxMinutes=0;methodFilter='';go(2)
}
