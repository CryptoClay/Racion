Object.assign(paths,{
 omit:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 6l12 12',
 right:'M9 5l7 7-7 7',plus:'M5 12h14M12 5v14'
});
function exclusionCard(items){
 const box=$('#excluded');
 const selected=keys.filter(k=>items.includes(k));
 box.innerHTML=`<button type="button" class="openPicker" onclick="openPicker()">${icon('omit')}Исключить продукты<span>${selected.length||'Выбрать'}</span>${icon('right')}</button>
 ${selected.length?`<div class="picked">${selected.map(k=>`<input type="hidden" name="avoid" value="${k}"><button type="button" aria-label="Вернуть в меню — ${k}" onclick="restoreFood(this)">${k}${icon('close')}</button>`).join('')}</div>`:'<small>Выберите ингредиенты, которые не хотите видеть в меню.</small>'}`;
}
function restoreFood(btn){
 const k=btn.previousElementSibling.value;
 exclusionCard(new FormData($('#builder')).getAll('avoid').filter(v=>v!==k));
 $('#excluded .openPicker').focus({preventScroll:true});
}
function openPicker(){
 const picker=document.createElement('dialog');
 picker.id='foodPicker';
 picker.setAttribute('aria-labelledby','pickerTitle');
 const selected=new Set(new FormData($('#builder')).getAll('avoid'));
 const categories=foodCategories();
 picker.innerHTML=`<div class="pickTop"><div class="pickTitle"><h2 id="pickerTitle">Исключить продукты</h2><button class="mini" aria-label="Отменить выбор">${icon('close')}</button></div>
 <label class="foodSearch">${icon('search')}<input type="search" aria-label="Найти продукт" placeholder="Найти продукт" autocomplete="off"></label>
 <div class="pickTabs"><button aria-pressed="true">Все продукты</button><button aria-pressed="false">Выбрано <span aria-live="polite"></span></button></div></div>
 <div class="foodGroups">${Object.entries(categories).map(([title,foods])=>`<section><h3>${title}</h3><div>${foods.map(k=>`<button data-food="${k}">${k}${icon('plus')}${icon('check')}</button>`).join('')}</div></section>`).join('')}<p hidden></p></div>
 <div class="pickFoot"><button class="plain">Сбросить</button><button class="primary">${icon('check')}Готово</button></div>`;
 document.body.append(picker);
 const [all,chosen]=picker.querySelectorAll('.pickTabs button'),search=picker.querySelector('input'),groups=picker.querySelector('.foodGroups'),reset=picker.querySelector('.pickFoot .plain');
 let only=false,undo=null;
 const norm=t=>t.trim().toLowerCase().replaceAll('ё','е');
 function update(top=false){
 const q=norm(search.value);
 all.setAttribute('aria-pressed',!only);
 chosen.setAttribute('aria-pressed',only);
 chosen.querySelector('span').textContent=selected.size;
 reset.disabled=!selected.size&&!undo;
 reset.textContent=undo?'Отменить сброс':'Сбросить';
 let count=0;
 for(const section of groups.querySelectorAll('section')){
 let visible=0;
 for(const b of section.querySelectorAll('button')){
 const name=b.dataset.food,on=selected.has(name);
 b.setAttribute('aria-pressed',on);
 b.hidden=(only&&!on)||!findFood(name,q);
 if(!b.hidden)visible++;
 }
 section.hidden=!visible;
 count+=visible;
 }
 const empty=groups.querySelector('p');
 empty.hidden=!!count;
 empty.textContent=q?'Ничего не найдено. Попробуйте другое название.':'Исключений пока нет';
 if(top)groups.scrollTop=0;
 }
 groups.onclick=e=>{
 const b=e.target.closest('button');
 if(!b)return;
 const name=b.dataset.food;
 undo=null;
 selected.has(name)?selected.delete(name):selected.add(name);
 update();
 if(b.hidden)chosen.focus();
 };
 search.oninput=()=>update(true);
 all.onclick=chosen.onclick=e=>{only=e.currentTarget===chosen;search.value='';update(true)};
 reset.onclick=()=>{if(undo){undo.forEach(k=>selected.add(k));undo=null}else{undo=[...selected];selected.clear()}update()};
 picker.querySelector('.mini').onclick=()=>picker.close();
 picker.querySelector('.primary').onclick=()=>{picker.close();exclusionCard([...selected]);$('#excluded .openPicker').focus({preventScroll:true})};
 picker.onclose=()=>picker.remove();
 update();picker.showModal();
}

function foodCategories(){
 const categories={
 'Овощи и зелень':[], 'Фрукты и ягоды':[], 'Молочное и яйца':[], 'Мясо и рыба':[], 'Бакалея и хлеб':[], 'Консервы':[], 'Мясо и птица':[], 'Рыба и морепродукты':[], 'Сыры':[], 'Соленья и заготовки':[], 'Соусы и добавки':[], 'Специи':[],'Колбасы и деликатесы':[]
 };
 keys.forEach(k=>{
 const g=aisle(k);
 const group=['Бананы','Ягоды','Лимон','Авокадо'].includes(k)?'Фрукты и ягоды':g.startsWith('Овощи')?'Овощи и зелень':g.startsWith('Молочные')?'Молочное и яйца':categories[g]?g:'Бакалея и хлеб';
 categories[group].push(k)
 });
 return categories;
}
