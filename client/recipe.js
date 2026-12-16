function newRecipe(seed=null,offerPlan=false){
 const box=document.createElement('dialog');
 box.id='recipePicker';
 box.setAttribute('aria-labelledby','newTitle');
 const line=k=>`<div class="stockLine" data-key="${k}"><label for="ingredient${keys.indexOf(k)}">${k}</label>
 <div class="counter"><button data-dir="-1" aria-label="Уменьшить — ${k}">${icon('minus')}</button>
 <div><input id="ingredient${keys.indexOf(k)}" type="number" inputmode="numeric" min="0" max="10000" step="1" placeholder="0" aria-label="${k}, ${unitName(k)}"><span>${unitName(k)}</span></div>
 <button data-dir="1" aria-label="Увеличить — ${k}">${icon('plus')}</button></div></div>`;
 box.innerHTML=`<div class="pickTop"><div class="pickTitle"><h2 id="newTitle">Свой рецепт</h2><button class="mini" aria-label="Закрыть без сохранения">${icon('close')}</button></div>
 <div class="pickTabs">${['Основное','Состав','Шаги'].map((t,j)=>`<button><i>${j+1}</i>${t}</button>`).join('')}</div></div>
 <div class="rPane basics">
 <label>Название блюда<input maxlength="70" required placeholder="Например, рис с овощами"></label>
 <div class="mealPick"><button aria-pressed="false">${icon('cup')}Завтрак</button><button aria-pressed="true">${icon('sun')}Обед или ужин</button></div>
 <div class="timePick"><label for="minutesRecipe">${icon('time')}Время готовки</label><div class="counter"><button aria-label="Уменьшить время">${icon('minus')}</button><div><input id="minutesRecipe" type="number" inputmode="numeric" value="25" min="1" max="600" required><span>мин</span></div><button aria-label="Увеличить время">${icon('plus')}</button></div></div>
 <label>Тип питания<select><option>По ингредиентам</option><option>Растительное</option><option>С яйцами или молочным</option><option>С рыбой</option><option>С мясом</option></select></label>
 <label>Техника<select id="ownTool"><option value="">Определить по шагам</option>${Object.entries(equipment).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
 <label class="flex saveLike"><input type="checkbox" checked>Добавить в избранное ${icon('heart')}</label></div>
 <div class="rPane mix"><div><label class="foodSearch">${icon('search')}<input type="search" placeholder="Найти продукт" aria-label="Найти продукт"></label><div class="mixTools"><small>На одну порцию</small><button aria-pressed="false">Выбрано · 0</button></div></div>
 <div class="stockGroups">${Object.entries(foodCategories()).map(([title,items])=>`<section><h3>${title}</h3>${items.map(line).join('')}</section>`).join('')}<p hidden></p></div></div>
 <div class="rPane stepsPane"><h3>Как приготовить</h3><small>Каждый шаг появится отдельно в режиме готовки.</small><div class="instructions"></div><button class="addStep tint">${icon('plus')}Добавить шаг</button></div>
 <div class="rBottom"><div role="alert" hidden></div><div class="portion"></div><div class="pickFoot"><button class="plain">Назад</button><button class="primary"></button></div></div>`;
 document.body.append(box);
 const $r=s=>box.querySelector(s),many=s=>[...box.querySelectorAll(s)];
 const tabs=many('.pickTabs button'),panes=many('.rPane'),back=$r('.pickFoot .plain'),next=$r('.pickFoot .primary'),message=$r('[role=alert]');
 const title=$r('.basics input'),mins=$r('#minutesRecipe'),kind=$r('select'),meal=many('.mealPick button');
 let breakfast=false,current=0,only=false,items={};
 const rows=many('.stockLine').map(el=>({el,k:el.dataset.key,input:el.querySelector('input')}));
 const search=$r('input[type=search]'),selected=$r('.mixTools button'),groups=$r('.stockGroups');
 function show(j){
 current=j;message.hidden=true;box.dataset.stage=j;
 tabs.forEach((b,i)=>{b.setAttribute('aria-pressed',j===i);panes[i].hidden=i!==j});
 back.hidden=!j;
 next.innerHTML=j===2?icon('check')+'Сохранить рецепт':(j?'К шагам':'К ингредиентам')+icon('right');
 refresh()
 }
 function fail(j,t,input){
 show(j);message.textContent=t;message.hidden=false;
 if(input){input.focus();input.scrollIntoView({block:'nearest'})}
 }
 function validate(j){
 if(j===0){
 if(!title.value.trim())return fail(0,'Введите название блюда.',title);
 if(!mins.validity.valid)return fail(0,'Укажите от 1 до 600 минут.',mins);
 }
 if(j===1){
 const invalid=rows.find(r=>!r.input.validity.valid);
 if(invalid){only=false;search.value='';return fail(1,'Введите целое количество от 0 до 10 000.',invalid.input)}
 if(!Object.keys(items).length){only=false;search.value='';return fail(1,'Укажите количество хотя бы одного продукта.')}
 }
 return true
 }
 function refresh(){
 items={};
 let count=0;
 const norm=t=>t.trim().toLowerCase().replaceAll('ё','е');
 for(const {el,k,input} of rows){
 const q=+input.value;
 if(q>0&&input.validity.valid)items[k]=q;
 el.hidden=!findFood(k,search.value)||(only&&!items[k]&&input!==document.activeElement);
 el.classList.toggle('hasStock',!!items[k]);
 el.querySelector('button').disabled=!(q>0);
 if(!el.hidden)count++
 }
 for(const s of groups.querySelectorAll('section'))s.hidden=!s.querySelector('.stockLine:not([hidden])');
 const empty=groups.querySelector('p');empty.hidden=!!count;empty.textContent=search.value?'Нет совпадений': 'Пока ничего не выбрано';
 const n=Object.keys(items).length;
 selected.textContent=only?'Показать все':'Выбрано · '+n;
 selected.setAttribute('aria-pressed',only);
 const d={items};calculate(d,state);
 const p=$r('.portion');p.hidden=!n||!current;
 p.innerHTML=`<b>${rub(d.cost)} / порция</b>${state.cal?`<span>${d.kcal} ккал</span><small>${d.macros.map((v,i)=>['Б','Ж','У'][i]+' '+v.toLocaleString('ru',{maximumFractionDigits:1})+' г').join(' · ')}</small>`:''}`;
 }
 box.oninput=()=>{message.hidden=true;refresh()};
 search.oninput=()=>groups.scrollTop=0;
 selected.onclick=()=>{only=!only;search.value='';groups.scrollTop=0;refresh()};
 for(const {el,k,input} of rows){
 input.onfocus=()=>input.select();
 el.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 input.value=Math.min(10000,Math.max(0,+input.value+ingredientStep(k)*Number(b.dataset.dir)))||'';
 message.hidden=true;refresh()
 }
 }
 meal.forEach((b,i)=>b.onclick=()=>{breakfast=!i;meal.forEach((v,j)=>v.setAttribute('aria-pressed',i===j))});
 many('.timePick button').forEach((b,i)=>b.onclick=()=>mins.value=Math.max(1,Math.min(600,+mins.value+(i?5:-5))));
 function addStep(focus=true){
 const div=document.createElement('div');div.className='stepEdit';
 div.innerHTML=`<b></b><textarea maxlength="2000" placeholder="Опишите действие"></textarea><button class="mini">${icon('close')}</button>`;
 $r('.instructions').append(div);
 div.querySelector('button').onclick=()=>{div.remove();renumber()};
 renumber();if(focus)div.querySelector('textarea').focus()
 }
 function renumber(){
 const nodes=many('.stepEdit');
 nodes.forEach((el,i)=>{
 el.querySelector('b').textContent=i+1;
 el.querySelector('textarea').setAttribute('aria-label','Шаг '+(i+1));
 const b=el.querySelector('button');b.hidden=nodes.length===1;b.setAttribute('aria-label','Удалить шаг '+(i+1))
 });
 $r('.addStep').hidden=nodes.length>=30
 }
 addStep(false);$r('.addStep').onclick=()=>addStep();
 tabs.forEach((b,j)=>b.onclick=()=>show(j));back.onclick=()=>show(current-1);
 next.onclick=()=>{
 if(current<2){if(validate(current))show(current+1);return}
 if(!validate(0)||!validate(1))return;
 const steps=many('textarea').map(t=>t.value.trim()).filter(Boolean).map(escapeText);
 if(!steps.length)return fail(2,'Опишите приготовление блюда.',$r('textarea'));
 const type=Math.max(kind.selectedIndex-1,...Object.keys(items).map(k=>kitchenGoods[k]?kitchenGoods[k].diet:['Курица','Говядина','Индейка'].includes(k)?3:['Лосось','Треска'].includes(k)?2:['Яйца','Молоко','Сливки','Пармезан','Творог','Сметана','Йогурт','Фета'].includes(k)?1:0));
 if(kind.selectedIndex&&kind.selectedIndex-1<type)return fail(0,'Состав не подходит для выбранного типа питания. Выберите «По ингредиентам».',kind);
 const d={tools:$r("#ownTool").value?[$r("#ownTool").value]:seed?.tools,id:dishes.length,name:escapeText(title.value.trim()),recipe:steps.join(' '),steps,time:+mins.value,type,breakfast,items};
 dishes.push(d);state.custom.push(d);if($r('.saveLike input').checked)state.likes.push(d.id);
 category=2;query=cuisine3=methodFilter='';maxMinutes=0;eligibleOnly=false;box.close();go(2);if(offerPlan)chooseSlot(d.id)
 };
 $r('.mini').onclick=()=>box.close();box.onclose=()=>box.remove();
 if(seed){
 if(seed.tools?.length===1)$r("#ownTool").value=seed.tools[0];if(seed.breakfast)meal[0].click();title.value=seed.name;mins.value=seed.time;
 for(const {k,input} of rows)input.value=seed.items[k]||'';
 (seed.steps||[seed.recipe||""]).slice(0,30).forEach((t,i)=>{if(i)addStep(false);many('textarea')[i].value=t.slice(0,2000)})
 }
 show(0);box.showModal()
}
