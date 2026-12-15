const ingredientStep=k=>kitchenGoods[k]?.aisle==='Специи'?1:kitchenGoods[k]?.aisle==='Соусы и добавки'?5:['Чеснок','Укроп','Петрушка'].includes(k)?5:k==='Яйца'?1:['Базилик','Зелень','Масло растительное','Сироп','Орехи'].includes(k)?10:['Пармезан','Фета','Ягоды','Овсянка','Гранола','Сметана'].includes(k)?50:100;
paths.minus='M5 12h14';
function openStock(shop=-1,product=''){
 const manual=shop>=0;
 const auto=manual?{...state,rates:state.rates.map((r,j)=>shop===j?{}:r)}:null;
 const picker=document.createElement('dialog'),week=manual?bill(state).buy:needs(state);
 if(manual)picker.className="manualPrices";
 picker.id='stockPicker';
 picker.setAttribute('aria-labelledby','stockTitle');
 function line(k){
 if(manual)return manualRow(k,shop,auto);
 const u=unitName(k),pos=keys.indexOf(k);
 return `<div class="stockLine" data-key="${k}"><div><label for="qty${pos}">${k}</label>
 ${week[k]?`<button class="fillNeed" title="Указать количество на неделю" aria-label="Заполнить на неделю — ${k}, ${amount(k,week[k])}">На неделю · ${amount(k,week[k])}</button>`:''}</div>
 <div class="counter"><button data-dir="-1" aria-label="Уменьшить — ${k}">${icon('minus')}</button>
 <div><input id="qty${pos}" type="number" inputmode="numeric" min="0" max="999999" step="1" placeholder="0" value="${state.stock[k]||''}" aria-label="${k}, ${u}"><span>${u}</span></div>
 <button data-dir="1" aria-label="Увеличить — ${k}">${icon('plus')}</button></div></div>`
 }
 picker.innerHTML=`<div class="pickTop"><div class="pickTitle"><h2 id="stockTitle">${manual?'Свои цены':'Мои запасы'}</h2>${manual?'<span class="chain">'+stores[shop]+'</span>':''}<button class="mini" aria-label="Закрыть без сохранения">${icon('close')}</button></div>
 <label class="foodSearch">${icon('search')}<input type="search" placeholder="Найти продукт" aria-label="Найти продукт" autocomplete="off"></label>
 <div class="pickTabs"><button>Все</button><button>${manual?"Заданы":"Есть дома"} <span aria-live="polite"></span></button><button>${manual?"В корзине":"В меню"}</button></div></div>
 <div class="stockGroups">${Object.entries(foodCategories()).map(([title,items])=>`<section><h3>${title}</h3>${items.map(line).join('')}</section>`).join('')}<p hidden></p></div>
 <div class="stockBottom">${manual?importButton():""}<div class="pickFoot"><button class="plain">Сбросить</button><button class="primary">${icon('check')}Сохранить</button></div></div>`;
 document.body.append(picker);
 const search=picker.querySelector('input'),groups=picker.querySelector('.stockGroups'),tabs=[...picker.querySelectorAll('.pickTabs button')],clear=picker.querySelector('.pickFoot .plain');
 const rows=[...groups.querySelectorAll('.stockLine')].map(el=>({el,k:el.dataset.key,input:el.querySelector('input')}));
 let mode=0,undo=null;
 search.value=product;
 const status=picker.querySelector('[role=status]');
 if(manual){
 const file=picker.querySelector('[type=file]');
 picker.querySelector('.importBar button').onclick=()=>file.click();
 file.onchange=async()=>{
 const csv=file.files[0];if(!csv)return;
 file.value='';
 try{
 const {values,skipped}=parseRates(await csv.text());
 if(values.size){
 for(const {k,input} of rows)if(values.has(k))input.value=String(values.get(k)).replace('.',',');
 undo=null;mode=1;search.value='';update(true)
 }
 status.textContent='Загружено '+values.size+' · пропущено '+skipped+'. '+(values.size?'Проверьте и сохраните.':'Пример строки — Рис;99,90');
 }catch{status.textContent='Не удалось прочитать файл.'}
 };
 }
 const norm=t=>t.toLowerCase().trim().replaceAll('ё','е');
 function update(top=false){
 const q=norm(search.value);
 let n=0,visible=0;
 for(const {el,k,input} of rows){
 const has=manual?!!readPrice(input.value):+input.value>0;
 if(manual){
 const bad=!!input.value.trim()&&!has;
 input.setCustomValidity(bad?'Введите цену от 0,01 до 999999 ₽ с точностью до копеек или очистите поле.':'');
 input.setAttribute('aria-invalid',bad);
 }
 if(has)n++;
 el.classList.toggle('hasStock',has);
 el.hidden=!findFood(k,q)||(mode===1&&!has&&input!==document.activeElement)||(mode===2&&!week[k]);
 if(manual)el.querySelector('button').disabled=!input.value;
 else el.querySelector('[data-dir="-1"]').disabled=!has;
 if(!el.hidden)visible++;
 }
 for(const s of groups.querySelectorAll('section'))s.hidden=!s.querySelector('.stockLine:not([hidden])');
 tabs.forEach((b,j)=>b.setAttribute('aria-pressed',j===mode));
 tabs[1].querySelector('span').textContent=n;
 const msg=groups.querySelector('p');
 msg.hidden=!!visible;
 msg.textContent=q?'Ничего не найдено. Попробуйте другое название.':manual?(mode===2?'Корзина пуста.':'Ручных цен пока нет. Укажите цену на вкладке «Все».'):'Запасов пока нет. Добавьте продукты на вкладке «Все».';
 clear.disabled=!undo&&!n;
 clear.textContent=undo?'Отменить сброс':'Сбросить';
 if(top)groups.scrollTop=0;
 }
 tabs.forEach((b,i)=>b.onclick=()=>{mode=i;search.value='';update(true)});
 search.oninput=()=>update(true);
 for(const {k,el,input} of rows){
 input.oninput=()=>{undo=null;update()};
 input.onfocus=()=>input.select();
 input.onkeydown=e=>{if(e.key==='Enter'){input.blur();update()}};
 input.onblur=()=>setTimeout(()=>{if(picker.open)update()},150);
 el.onclick=e=>{
 const btn=e.target.closest('button');
 if(!btn)return;
 undo=null;
 if(manual){input.value='';update();return}
 const q=btn.dataset.dir?Math.max(0,Math.min(999999,+input.value+ingredientStep(k)*Number(btn.dataset.dir))):week[k];
 input.value=q||'';update()
 };
 }
 clear.onclick=()=>{
 const prev=rows.map(r=>r.input.value);
 rows.forEach(({input},i)=>input.value=undo?undo[i]:'');
 undo=undo?null:prev;update()
 };
 picker.querySelector('.mini').onclick=()=>picker.close();
 picker.querySelector('.primary').onclick=()=>{
 const stock={};
 for(const {k,input} of rows){
 if(!input.validity.valid){
 search.value='';mode=0;update();input.focus();input.reportValidity();return
 }
 const value=manual?readPrice(input.value):+input.value;
 if(value>0)stock[k]=value;
 }
 picker.close();
 if(manual){
 const rates=state.rates.slice();rates[shop]=stock;
 if(product)modal.close();
 change({...state,rates});savePrices();render()
 }else {for(const k of keys)if(!stock[k]){delete state.expiry[k];delete state.opened[k]};change({...state,stock})}
 };
 picker.onclose=()=>picker.remove();
 update();picker.showModal()
}
