// Small ingredient-based illustrations for recipes without photographs.
const plateCache=new Map();
function plateArt(d){
 if(plateCache.has(d.id))return plateCache.get(d.id);
 let seed=d.id+5;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const colors={Морковь:'f49232',Тыква:'e98b27',Помидоры:'ed5642',Лосось:'fc9071',Зелень:'498956',Базилик:'599c40',Брокколи:'518147',Кабачок:'a6c85f',Фасоль:'9e4340',Свёкла:'a73b5c',Ягоды:'bd3658',Кукуруза:'ffc533',Горошек:'88ad41',Фета:'fffae5',Гречка:'966240',Огурцы:'82b963',Курица:'d69956',Индейка:'d49349',Говядина:'955238',Треска:'f0dfc3',Листья:'3e884c',Салат:'78a545',Шампиньоны:'ad8260',Яйца:'f8c64b',Сметана:'fff7e2',Маслины:'393031',Бананы:'ffe4a3',Лимон:'fee073',Авокадо:'a7bf50',Орехи:'ba773b',Хлеб:'cd873f',Баклажан:'654956',Чечевица:'e6a543',Капуста:'bfce78',Творог:'fcf4e3'};
 const ingredients=Object.keys(d.items).filter(k=>!['Масло растительное','Мука','Сливки','Молоко','Сироп'].includes(k));
 const palette=['#244e48','#714338','#32485d','#435239','#8c583d','#514366'][d.id%6];
 const circle=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="${palette}"/><path d="M0 0H120L40 270H0 M480 270H380L460 0H480" fill="#ffffff0c"/><g transform="translate(240 135) rotate(${d.id*37%360})">${circle(5,9,125,'#0003')}${circle(0,0,124,'#ede5d7')}${circle(0,0,108,'#d7cdbb')}${circle(0,0,105,'#fff8e9')}`;
 const style=d.style;
 if(['Тосты','Сэндвичи','Лепёшки'].includes(style))svg+='<rect x="-78" y="-75" width="156" height="150" rx="25" fill="#dfab68" stroke="#9e5728" stroke-width="8"/>';
 else if(['Блинчики','Оладьи','Омлеты','Запеканки'].includes(style))svg+=circle(-4,7,92,'#af6227')+circle(0,0,92,'#f3b84e')+circle(0,0,84,'#f7cf71');
 else svg+=circle(0,0,99,style==='Супы'?'#eb9b40':'#'+(colors[ingredients[0]]||'ebd2a2'));
 if(style==='Паста')for(let i=0;i<16;i++)svg+=`<ellipse rx="${30+i*3}" ry="${45+i*2}" transform="rotate(${i*37})" fill="none" stroke="#ffe3a2" stroke-width="5"/>`;
 const toppings=ingredients.slice(1).length?ingredients.slice(1):ingredients;
 for(let j=0;j<52;j++){
 const a=rand()*6.28,r=Math.sqrt(rand())*78,x=Math.round(Math.cos(a)*r),y=Math.round(Math.sin(a)*r);
 const k=toppings[j%toppings.length],c='#'+(colors[k]||'e0b574'),size=5+Math.round(rand()*8);
 svg+=`<g transform="translate(${x} ${y}) rotate(${Math.round(rand()*180)})">`;
 if(['Помидоры','Огурцы','Бананы','Ягоды','Горошек','Маслины','Кукуруза'].includes(k))svg+=circle(0,0,size,c)+circle(0,0,size*.62,k==='Маслины'?'#120f13':'#ffffff41')+circle(-2,-2,2,'#fff7');
 else svg+=`<rect width="${size*2}" height="${size*1.35}" x="-${size}" rx="4" fill="${c}" stroke="#51280b2b" stroke-width="1.5"/><path d="M-3 3h7" stroke="#fff5" stroke-width="2"/>`;
 svg+='</g>'
 }
 svg+='</g></svg>';
 const html=`<img loading="lazy" src="${URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))}" alt="" title="Иллюстрация">`;
 plateCache.set(d.id,html);return html
}
