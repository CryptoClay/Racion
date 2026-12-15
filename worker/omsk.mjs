import {grocery} from './groceries.mjs';
import {clean} from "./service.mjs"
// Public, city-level catalogue. Cache extracted offers rather than pages.
const domain='https://omsk.shopoclick.ru',chains=['pyaterochka','magnit','lenta'];
const additional={"chay-chernyy":"Чёрный чай","sous":"Соусы","kofe-rastvorimyy":"Растворимый кофе","chay-zelenyy":"Зелёный чай","chay-travyanoy":"Травяной чай","produkty-bystrogo-prigotovleniya":"Продукты БП","kofe-v-zernah":"Кофе в зёрнах","rybnye-konservy":"Рыбные консервы","ketchup-tomatnaya-pasta":"Кетчуп, томатная паста","kofe-molotyy":"Молотый кофе","myasnye-konservy":"Мясные консервы","maslo-olivkovoe-i-prochie":"Масло оливковое и прочие","mayonez":"Майонез","gorchica-hren-adzhika":"Горчица, хрен, аджика","chips":"Чипсы","ogurtsy-marinovannye":"Огурцы маринованные и солёные","kakao":"Какао","kofe-v-kapsulah":"Кофе в капсулах","sahar":"Сахар","sol":"Соль","kislomolochka":"Кисломолочные продукты","slivochnoe-maslo":"Сливочное масло","tvorozhki":"Творожки и десерты","molochnye-kokteyli":"Молочные коктейли","sgushchennoe-moloko":"Сгущённое молоко","konfety":"Конфеты","marmelad-zefir-pastila":"Мармелад, зефир, пастила","shokolad":"Шоколад","shokoladnyy-batonchik":"Шоколадный батончик","torty":"Торты","varene-dzhem-konfityur":"Варенье, джем, конфитюр","pirozhnoe":"Пирожное","halva-i-vostochnye-sladosti":"Халва и восточные сладости","med":"Мед","kolbasy":"Колбаса","delikatesy-i-vetchina":"Деликатесы и ветчина","sosiski-i-sardelki":"Сосиски и сардельки","pelmeni-i-manty":"Пельмени и манты","pashtety-i-holodcy":"Паштеты и холодцы","gazirovka":"Газировка","nektary":"Нектары","voda-pitevaya":"Вода питьевая","soki":"Соки","voda-mineralnaya":"Вода минеральная","energetiki":"Энергетики","rastitelnye-napitki":"Растительные напитки","morozhenoe":"Мороженое","blinchiki":"Блинчики","moreprodukty":"Морепродукты","zakuski":"Закуски из рыбы","ikra":"Икра","krabovye-palochki":"Крабовые палочки","farsh-i-polufabrikaty":"Фарш и полуфабрикаты","subprodukty":"Субпродукты"};
const sections={...Object.fromEntries(['kolbasy','sosiski-i-sardelki','moreprodukty','sous','myasnye-konservy','delikatesy-i-vetchina','ogurtsy-marinovannye','ketchup-tomatnaya-pasta','sol','slivochnoe-maslo','rybnye-konservy','mayonez','gorchica-hren-adzhika'].map(x=>[x,additional[x]])),kukuruza:'Кукуруза',
 moloko:'Молоко',yayca:'Яйца',krupy:'Крупы',ptica:'Птица',smetana:'Сметана',tvorog:'Творог',slivki:'Сливки','maslo-podsolnechnoe':'Масло растительное',makarony:'Макароны',
 'hlopya-myusli-kashi':'Хлопья',hleb:'Хлеб','muka-smesi-dlya-vypechki':'Мука','olivki-i-masliny':'Оливки и маслины',bobovye:'Бобовые',fasol:'Фасоль',goroshek:'Горошек',syr:'Сыр',yogurt:'Йогурт','sirop-i-topping':'Сироп','zamorozka-ovoshchi-griby':'Овощи замороженные','zamorozka-yagody':'Ягоды',ryba:'Рыба',myaso:'Мясо'
};
const veg={pomidory:'Помидоры',kapusta:'Капуста',kartofel:'Картофель',luk:'Лук',ogurcy:'Огурцы',avokado:'Авокадо',tykva:'Тыква',morkov:'Морковь',kabachki:'Кабачок',griby:'Шампиньоны',baklazhany:'Баклажан',svekla:'Свёкла','kapusta/kapusta-brokkoli':'Брокколи'};
const detect={
 krupy:{Рис:/^рис( |$)/i,Гречка:/гречк|гречнев/i,Пшено:/пшено/i,Чечевица:/чечевиц/i},
 ptica:{Индейка:/^(?=.*(?:грудк|филе))(?=.*инди)/i,Курица:/^(?!.*(?:инди|утк|бедр))(?=.*(?:филе|грудк))(?=.*(?:кури|цыпл|петелин|троекур|мираторг|приоскол|черкиз|ясные зори))/i},
 'hlopya-myusli-kashi':{Овсянка:/овсян|геркулес/i,Гранола:/гранол/i},
 'olivki-i-masliny':{Маслины:/маслин/i},bobovye:{Чечевица:/чечевиц/i},
 syr:{Фета:/фета/i,Пармезан:/пармезан/i},
 'zamorozka-ovoshchi-griby':{Брокколи:/брокколи/i,Горошек:/горошек/i},
 ryba:{Треска:/треск/i,Лосось:/лосос|с[её]мг/i},myaso:{Говядина:/говя[жд]/i},
 makarony:{Спагетти:/спагетти/i}
};
function identify(cat,name,link){
 const precise=grocery(name)
 if(precise)return precise
 if(Object.hasOwn(additional,cat)||/бедр|крылыш|голен|фарш/i.test(name))return ''
 const s=(name+' '+link.split('/').pop()).toLowerCase();
 if(/смесь|соус|десерт|топпинг|перепел|сырок|детск|начинк|маринад|колбас|копч|сол[её]н|рассол|сгущ|котлет|фарш|крем|блинн|сухое|кокосов|шоколад|лапша|гречневая мука|рисовая мука|мороженое|добавк|пюре/.test(name.toLowerCase()))return '';
 if(cat==='moloko'&&!/^молоко /i.test(name))return '';
 if(cat==='tvorog'&&!/^творог /i.test(name))return '';
 if(cat==='smetana'&&!/^сметана /i.test(name))return '';
 if(cat==='yayca'&&!/^яйц/i.test(name))return '';
 if(cat==='zamorozka-yagody'&&!/ягод|вишн|малин|клубник|черник|смородин|ежевик|брусник|клюкв/i.test(name))return '';
 if(cat==='makarony'&&/spagetti|spaghetti/.test(s))return 'Спагетти';
 if(cat==='ptica'&&/indeik|indeyk/.test(s)&&/филе|грудка/i.test(name))return 'Индейка';
 if(cat==='ptica'&&/kurin|tsyplen|cyplen/.test(s)&&/филе|грудка/i.test(name))return 'Курица';
 if(cat==='yogurt'&&!/натурал|греческ|классич|без добав|grechesk|natural/.test(s))return '';
 if(cat==='fasol'&&!/консерв|в сок|собствен|konserv|soku/.test(s))return '';
 if(cat==='hleb'&&/хлебц|лаваш|булоч/i.test(name))return '';
 if(detect[cat])return Object.entries(detect[cat]).find(([k,re])=>re.test(name))?.[0]||'';
 return sections[cat]||'';
}
function dateInfo(html){
 const t=clean(html).match(/(?:цены обновлены|обновлено|магазинах Омска на)\s*:?\s*(\d\d)\.(\d\d)\.(20\d\d)/i);
 const stamp=t?Date.UTC(+t[3],+t[2]-1,+t[1],0):Date.now();
 return {dated:!!t,stamp,until:stamp+(t?10:1)*86400000};
}
function rowsOf(html){
 const rows=[];
 for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
 const cells=Array.from(m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),v=>clean(v[1]));
 if(cells.length>=2)rows.push({cells,href:m[1].match(/href=["']([^"']*\/items\/[^"']+)/i)?.[1]||''});
 }
 return rows;
}
const money=t=>Number(t.replace(/(\d)\s+(?=\d{3}(?:[.,]|\s*₽))/g,'$1').match(/(\d+(?:[.,]\d+)?)\s*₽/)?.[1]?.replace(',','.'));
const pack=t=>{
 const m=t.toLowerCase().match(/(?:^|[\s,~(])(\d+(?:[.,]\d+)?)\s*(кг|мл|шт|г|л)(?=$|[\s,.()])/);
 if(!m)return;
 const q=Math.round(Number(m[1].replace(',','.'))*(/^(л|кг)$/.test(m[2])?1000:1));
 if(q>0&&q<=25000)return [q,m[2]==='шт'?'шт.':/л/.test(m[2])?'мл':'г'];
};
function readCategory(html,cat,i,url){
 const age=dateInfo(html),rows=[];
 if(age.until<Date.now()||!clean(html.slice(0,60000)).includes('Омск')&&!/Омск/i.test(html))return rows;
 for(const {cells:[price,name],href} of rowsOf(html)){
 const cost=money(price),p=pack(name);
 if(!p||!(cost>0&&cost<30000)||name.length>160||!href)continue;
 let [size,unitName]=p;
 let k=identify(cat,name,href);
 if(k==='Масло растительное'&&unitName==='мл'){size=Math.round(size*0.92);unitName='г'}
 if(k&&unitName!==(k==='Яйца'?'шт.':['Молоко','Сливки'].includes(k)?'мл':'г'))k='';
 const rate=cost*(unitName==='шт.'?1:1000)/size;
 const link=/^\/items\/[a-z0-9_/-]+$/i.test(href)?domain+href:url;
 rows.push({k,i,cat,name,price:cost,size,unitName,rate,url:link,...age});
 }
 return rows;
}
function readVegetables(html,cat,url){
 const age=dateInfo(html),rows=[];
 if(age.until<Date.now()||!/Омск/i.test(html))return rows;
 for(const {cells:[price,store,name]} of rowsOf(html)){
 const i=[/^Пят[её]рочка/i,/^Магнит/i,/^Лента/i].findIndex(re=>re.test(store));
 if(i<0||!name||!/₽\s*\/\s*кг/i.test(price)||/марин|солен|солён|смесь|консерв|готов|фри |печен/i.test(name))continue;
 const rate=money(price);
 if(!(rate>2&&rate<9000))continue;
 const size=price.includes('на вес')?0:pack(price)?.[0]||0;
 const k=cat==='griby'&&!/шампиньон/i.test(name)?'':veg[cat];
 rows.push({i,k,cat,name,store,rate,price:size?Math.round(rate*size/10)/100:rate,size,unitName:'г',url,...age});
 }
 return rows;
}
const shelf=new Map();
async function requestList(url,read){
 const old=shelf.get(url);
 if(old?.expires>Date.now())return old.pending;
 const pending=(async()=>{
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),7000);
 try{
 const r=await fetch(url,{headers:{Accept:'text/html'},signal:ac.signal,cf:{cacheEverything:true,cacheTtl:21600}});
 if(!r.ok)return [];
 const html=await r.text();
 return read(html);
 }catch{return []}finally{clearTimeout(timer)}
 })();
 shelf.set(url,{expires:Date.now()+21600000,pending});
 const list=await pending;
 if(!list.length)shelf.get(url).expires=Date.now()+900000;
 return list;
}
async function fetchSection(cat,i){
 if(Object.hasOwn(veg,cat)){
 const slug=cat.includes('/')?cat:cat+'/'+cat;
 const url=domain+'/items/produkty/ovoshchi/'+slug;
 return requestList(url,html=>readVegetables(html,cat,url));
 }
 if((!Object.hasOwn(sections,cat)&&!Object.hasOwn(additional,cat))||!chains[i])return [];
 const url=domain+'/magazin/'+chains[i]+'/'+cat;
 return requestList(url,html=>readCategory(html,cat,i,url));
}
async function ordinary(u){
 const group=u.searchParams.get('group');
 const tasks=/^more[012][01]$/.test(group)?Object.keys(additional).slice(+group[5]*27,+group[5]*27+27).map(k=>[k,+group[4]]):group==='veg'?Object.keys(veg).map(k=>[k,0]):/^[012]$/.test(group)?Object.keys(sections).map(k=>[k,+group]):[];
 if(!tasks.length)return new Response('Unknown group',{status:400});
 const result=[],queue=tasks.slice();
 async function work(){while(queue.length){const pair=queue.shift();result.push(...await fetchSection(...pair))}}
 await Promise.all(Array.from({length:4},work));
 return Response.json({group,products:result,at:Date.now()},{headers:{'Cache-Control':'public, max-age=3600'}});
}
export {ordinary}
