const stores=['Пятёрочка','Магнит','Лента'];
const escapeText=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const unitName=k=>k==='Яйца'?'шт.':['Молоко','Сливки'].includes(k)?'мл':'г';
const storeOptions=()=>stores.map((t,i)=>`<option value="${i}" ${state.store===i?'selected':''}>${t}</option>`).join('');
function change(next){
 reconcileLots(next);const a=bill(state).buy,b=bill(next).buy;
 next.checked=state.checked.filter(k=>b[k]&&a[k]===b[k]);
 state=next;render();
}
function pantry(){
 return `<div class="title row"><div><h1>Домашние запасы</h1><p class="sub">Вычитаем из покупок то, что уже есть на кухне.</p></div><button onclick="editStock()" class="primary">${icon("home")}Мои запасы</button></div>
 <section class="stats pantryStats">${statBlock('bag','Продуктов дома',Object.keys(state.stock).length)}${statBlock('chef','В меню',Object.keys(bill(state).use).length)}${statBlock('wallet','Экономия на покупках',rub(bill({...state,stock:{}}).cost-bill(state).cost))}</section>
 ${fridge()}${Object.keys(state.stock).length?inventory(false):`<div class="list"><div class="empty">${icon('bag')}<h3>Какие продукты уже есть дома?</h3><button class="tint" onclick="editStock()">+ Добавить продукты</button></div></div>`}`;
}
function editStock(shop=-1,product=''){
 openStock(shop,product)
}
function over(){const diff=bill(state).cost-state.budget;return diff>0?`<p class="warn">Бюджет превышен на ${rub(diff)}. Составьте меню заново с учётом изменений.</p>`:''}
let category=0;
function inventory(inBasket){
 const {use,cost}=bill(state),list=Object.keys(inBasket?use:state.stock).sort((a,b)=>a.localeCompare(b,'ru'));
 const saved=bill({...state,stock:{}}).cost-cost;
 function qty(k,q){
 if(!q)return '—';
 return q>=1000&&unit(k)!==1?(q/1000).toLocaleString('ru')+' '+baseName(unitName(k)):amount(k,q)
 }
 return `<section class="inventory">
 <div class="invHead"><div>${icon('home')}<h3>${inBasket?'Из запасов':'Остатки по плану'}</h3><span>${list.length}</span></div>
 ${inBasket?'<button class="plain" onclick="editStock()">Изменить</button>':''}</div>
 ${inBasket&&saved>0?`<small>Покупки дешевле на ${rub(saved)}</small>`:''}
 <table><thead><tr><th>Продукт</th><th>Дома</th><th>В меню</th><th>Останется</th></tr></thead>
 <tbody>${list.map(k=>{const n=use[k]||0,total=state.stock[k];return `<tr><th scope="row">${k}</th><td>${qty(k,total)}</td><td>${qty(k,n)}</td><td>${qty(k,total-n)}</td></tr>`}).join('')}</tbody></table></section>`
}
