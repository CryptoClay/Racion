function photoStock(){
 dialog('Продукты по фото',`<p>Выберите фото продуктов. Обработку выполняет модель с поддержкой изображений на настроенном сервере Ollama. Перед сохранением проверьте названия и заполните количества.</p><input type="file" id="photo2" accept="image/*" capture="environment"><form id="suggest"></form>`)
 const f=$('#suggest')
 $('#photo2').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 if(file.size>5800000)return toast('Выберите фото до 5,8 МБ')
 f.textContent='Распознаю продукты…'
 try{
 const r=await fetch('/api/vision',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})
 if(!r.ok)throw Error()
 const a=(await r.json()).items.filter(k=>keys.includes(k))
 f.innerHTML=a.length?a.map(k=>`<label class="line2"><span>${k} · ${unitName(k)}</span><input type="number" min="0" max="99999" placeholder="0"></label>`).join('')+'<button class="primary">Пополнить запасы</button>':'Совпадений нет. Добавьте продукты вручную.'
 f.onsubmit=ev=>{
 ev.preventDefault();const stock={...state.stock}
 for(const [j,k] of a.entries()){
 const q=+f.elements[j].value;if(!q)continue
 if(stock[k]&&!usable(k,state))return toast('Сначала спишите просроченный остаток')
 stock[k]=(stock[k]||0)+q
 }
 remember();modal.close();change({...state,stock});toast('Запасы обновлены',true)
 }
 }catch{f.textContent='Не удалось прочитать фото. Проверьте VISION_MODEL и подключение Ollama.'}
 }
}
function discountPanel(){
 dialog('Карты магазинов',`<p>Укажите скидку карты и стоимость дороги или доставки. Скидка действует только в сравнении корзин на обычные цены из каталога. Скидки не суммируются с акциями.</p><form id="discounts">${stores.map((t,i)=>`<h3>${t}</h3><div class="row"><label>Скидка, %<input type="number" step=".1" value="${state.cards?.[i]||0}" min="0" max="90"></label><label>Дорога, ₽<input type="number" step=".01" value="${state.delivery?.[i]||0}" min="0" max="100000"></label></div>`).join('')}<button class="primary">Сравнить</button></form>`)
 $('#discounts').onsubmit=e=>{e.preventDefault();const inputs=e.target.elements;state.cards=stores.map((_,i)=>+inputs[2*i].value);state.delivery=stores.map((_,i)=>+inputs[2*i+1].value);render();compareStores()}
}
function watchPrices(){
 dialog('Следить за ценами',`<small>Проверяем предложения выбранного города при обновлении открытого сайта. Укажите максимальную цену за килограмм, литр или штуку. Пустое поле снимает отслеживание.</small><form id="watchForm">${keys.map(k=>`<label class="line2"><span>${k}, ₽ / ${baseName(unitName(k))}</span><input type="number" min="0" max="999999" step=".01" value="${state.watch?.[k]||''}"></label>`).join('')}<button class="primary">Сохранить</button></form>`)
 $('#watchForm').onsubmit=e=>{e.preventDefault();state.watch={};keys.forEach((k,i)=>{const v=+e.target.elements[i].value;if(v)state.watch[k]=v});modal.close();render();priceAlerts(true)}
}
function priceAlerts(force=false){
 const deals=[]
 for(const [k,v] of Object.entries(state.watch||{})){
 const p=stores.map((s,i)=>({s,rate:offer(k,state,i)?.rate})).filter(x=>x.rate&&x.rate<=v).sort((a,b)=>a.rate-b.rate)[0]
 if(p)deals.push(k+' · '+p.s+' '+rub(p.rate))
 }
 if(force||deals.length&&state.lastDeals!==deals.join())toast(deals.join(' / ')||'Пока нет предложений по заданным ценам')
 state.lastDeals=deals.join()
}
