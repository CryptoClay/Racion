import {grocery} from './groceries.mjs';
const names=['pyaterochka','magnit-magazin','lenta'];
const dict={Бананы:'бананы',Лимон:'лимон[ы]?',Огурцы:'огурцы',Помидоры:'помидоры|томаты',Морковь:'морковь',Картофель:'картофель',Лук:'лук репчатый',Баклажан:'баклажаны?',Кабачок:'кабачки',Авокадо:'авокадо',Тыква:'тыква',Шампиньоны:'шампиньоны',Брокколи:'брокколи|капуста брокколи',Капуста:'капуста белокочанная',Свёкла:'св[её]кла',Молоко:'молоко',Сливки:'сливки',Творог:'творог',Сметана:'сметана',Рис:'рис',Спагетти:'спагетти',Гречка:'крупа гречневая|гречка',Овсянка:'хлопья овсяные',Мука:'мука пшеничная',Пшено:'пшено',Чечевица:'чечевица',Гранола:'гранола',Яйца:'яйц[ао] курин[а-я]+',Курица:'филе куриной грудки|филе грудки цыпленка',Индейка:'филе грудки индейки',Треска:'филе трески',Лосось:'филе лосося',Пармезан:'сыр пармезан','Масло растительное':'масло подсолнечное'};
const rules=Object.entries(dict).map(([k,p])=>[k,new RegExp('^(?:'+p+')(?=[ ,.]|$)','i')]);
const months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
function period(txt,city){
 const m=txt.match(/с\s+(\d{1,2})\s+(?:([а-я]+)\s+)?(?:(20\d\d)\s+)?по\s+(\d{1,2})\s+([а-я]+)\s+(20\d\d)/i);
 if(!m)return 0;
 const a=months.indexOf(m[2]||m[5]),b=months.indexOf(m[5]),tz=city==='omsk'?6:3;
 if(a<0||b<0)return 0;
 const from=Date.UTC(+(m[3]||(+m[6]-(a>b))),a,+m[1],-tz),until=Date.UTC(+m[6],b,+m[4]+1,-tz);
 return from<=Date.now()&&until>Date.now()?until:0;
}
function item(items,name,cost,until){
 if(!until||!name||name.length>160)return;
 const exact=grocery(name);
 if(!exact&&/марин|солен|солён|консерв|детск|сгущ|кокос|сухое|растительн|овсяное|копч|вялен|заменит|ассорти|начинк|пюре|салат|приправа|соус|со вкусом|шоколад|десерт|нарезка|быстрого приготовления|рассол|сушен|сушён/i.test(name))return;
 const k=exact||rules.find(([k,re])=>re.test(name))?.[0];
 const q=name.match(/(?:^|[\s,])(\d+(?:[.,]\d+)?)\s*(кг|мл|шт|г|л)(?=$|[\s,.(])/i);
 if(!q||!k||cost<1||cost>15000)return;
 const u=q[2].toLowerCase(),size=Math.round(+q[1].replace(',','.')*(['кг','л'].includes(u)?1000:1));
 if(!size||size>10000||(['Молоко','Сливки'].includes(k)!==['мл','л'].includes(u))||((k==='Яйца')!==(u==='шт')))return;
 const rate=cost*(k==='Яйца'?1:1000)/size;
 if(rate<2||rate>10000||items[k]?.rate<=rate)return;
 items[k]={name,rate,size:u==='кг'&&size===1000?0:size,until};
}
const clean=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/&#8381;|&#x20bd;/gi,'₽').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
function parse(html,city){
 const txt=clean(html),until=period(txt.slice(0,3500),city),items={};
 if(!until)return items;
 const pieces=html.split(/<img\b/i);
 for(const piece of pieces.slice(1)){
 const name=piece.split('>')[0].match(/alt\s*=\s*"([^"]+)"/i)?.[1];
 if(!name)continue;
 const m=clean(piece.slice(piece.indexOf('>')+1,3500)).match(/(?:^|\s)(\d{1,4})[.,\s]?(\d\d)\s*₽/);
 if(m)item(items,clean(name),+m[1]+Number(m[2])/100,until);
 }
 for(const m of txt.matchAll(/(?:^|\s)(\d{1,4})[.,\s]?(\d\d)\s*₽(?:\s*\d{1,4}[.,\s]?\d\d\s*₽)?\s+([А-ЯЁ][^₽]{2,130}?\d+(?:[.,]\d+)?\s*(?:кг|мл|шт|г|л))(?=[\s,.]|$)/g))item(items,m[3],+m[1]+Number(m[2])/100,until);
 return items;
}
const recent=new Map();
async function catalog(city,i){
 const url='https://proshoper.ru/actions/'+names[i]+'/'+city+'/';
 const cached=recent.get(url);
 if(cached&&Date.now()-cached.seen<3600000)return cached;
 let items={},stamp=Date.now();
 try{
 const c=new AbortController(),t=setTimeout(()=>c.abort(),8500);
 try{
 const r=await fetch(url,{signal:c.signal,headers:{Accept:'text/html'},cf:{cacheTtl:3600,cacheEverything:true}});
 if(r.ok)items=parse(await r.text(),city);
 }finally{clearTimeout(t)}
 }catch{}
 const row={stamp,items,seen:Date.now()};
 recent.set(url,row);return row;
}
export async function offers(city){return {city,rows:await Promise.all(names.map((_,i)=>catalog(city,i)))}}
export {clean}
