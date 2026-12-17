// Text stays untrusted. Only the renderer can emit tags, no embedded HTML or URLs.
const kitchenChat=(()=>{
 const e=x=>escapeText(String(x??''))
 function markdown(text){
  const inline=x=>e(x).replace(/`([^`\n]{1,250})`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>')
  const lines=String(text).split(/\r?\n/),cells=s=>s.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim())
  let html='',list=''
  const close=()=>{if(list)html+='</'+list+'>';list=''}
  for(let i=0;i<lines.length;i++){
   const line=lines[i].trim(),m=line.match(/^([-*+]|\d+[.)])\s+(.+)/)
   if(m){
    const tag=/^\d/.test(m[1])?'ol':'ul'
    if(tag!==list){close();list=tag;html+='<'+tag+'>'}
    html+='<li>'+inline(m[2])+'</li>';continue
   }
   close()
   if(!line)continue
   if(line.includes('|')&&lines[i+1]?.includes('|')&&cells(lines[i+1]).every(c=>/^:?-{2,}:?$/.test(c))){
    const row=(s,tag)=>'<tr>'+cells(s).map(c=>'<'+tag+'>'+inline(c)+'</'+tag+'>').join('')+'</tr>'
    html+='<div class="chatTable"><table><thead>'+row(line,'th')+'</thead><tbody>'
    i++
    while(lines[i+1]?.includes('|'))html+=row(lines[++i],'td')
    html+='</tbody></table></div>'
   }else if(/^#{1,6}\s/.test(line))html+='<h4>'+inline(line.replace(/^#+\s+/,''))+'</h4>'
   else html+='<p>'+inline(line)+'</p>'
  }
  close();return html
 }
 function intent(s){
  const q=s.toLowerCase()
  if(/назван|назови блюдо|как назвать/.test(q))return 'name'
  if(/чем замен|вместо|заменить|аналог/.test(q))return 'replace'
  if(/меню|план питан/.test(q))return 'plan'
  if(/^(?:привет|здравствуй|что ты умеешь|что умеешь|помощь)[? !.,]*$/.test(q))return 'help'
  if(/(?:дай|составь|покажи|хочу|подбери|придумай|напиши|пришли|создай|нужен|сделай).*рецепт|^рецепт|приготовить из|что приготовить|хочу (?:что-то )?приготов|приготов.*(?:дн|руб|₽|фарш|аэрогрил)|из этого приготов|сделай из/.test(q))return 'recipe'
  return /рецепт|приготов|испечь|пожарить/.test(q)?'cook':'question'
 }
 const norm=s=>s.toLowerCase().replaceAll('ё','е')
 const word='[а-яa-z]'
 function parse(text){
  const q=norm(text),rows={},occupied=[]
  const num={один:1,два:2,три:3,четыре:4,пять:5,шесть:6,семь:7,неделю:7}
  const n=q.match(/на\s+([1-7]|один|два|три|четыре|пять|шесть|семь)\s+(?:день|дня|дней|дн)/)?.[1]
  const budget=q.match(/(\d{1,6})\s*(?:₽|руб|р[. ])/)
  const tool=Object.entries({air:'аэрогрил',pan:'сковород',oven:'духовк',multi:'мультиварк',pot:'кастрюл',micro:'микроволнов',grill:'электрогрил',blend:'блендер'}).find(([,w])=>q.includes(w))?.[0]||''
  const inStock=keys.filter(k=>usable(k,state)>0)
  const cheese=inStock.find(k=>kitchenGoods[k]?.aisle==='Сыры'||/сыр|Гауда|Моцарелла/.test(k))||'Российский сыр'
  const pineapple=q.includes('консерв')?'Ананасы консервированные':inStock.find(k=>/^Ананас(ы консервированные)?$/.test(k))||'Ананас'
  function match(k,re){
   if(!keys.includes(k)||Object.hasOwn(rows,k))return
   const m=re.exec(q)
   if(!m)return
   const a=m.index+m[1].length,b=m.index+m[0].length
   if(occupied.some(([x,y])=>a<y&&b>x))return
   occupied.push([a,b])
   const amountRe='(\\d{1,5}(?:[.,]\\d+)?)\\s*(кг|килограмм[а-я]*|грамм[а-я]*|гр|г|мл|л|шт)'
   const qty=q.slice(0,a).match(new RegExp(amountRe+'[. ]*$'))||q.slice(b).match(new RegExp('^[ :—-]*'+amountRe+'(?![а-я])'))
   const specified=qty?Math.round(Number(qty[1].replace(',','.'))*(/^(к|л)/.test(qty[2])?1000:1)):null
   rows[k]=specified??usable(k,state)
  }
  const exact=(k,pattern)=>match(k,new RegExp('(^|[^а-яa-z])(?:'+pattern+')(?!'+word+')'))
  for(const [k,re] of [['Куриный фарш','курин[а-я]* фарш[а-я]*|фарш[а-я]* из куриц[а-я]*'],['Говяжий фарш','говяж[а-я]* фарш[а-я]*|фарш[а-я]* из говядин[а-я]*'],['Куриная грудка','курин[а-я]* грудк[а-я]*'],['Ананасы консервированные','консервированн[а-я]* ананас[а-я]*|ананас[а-я]* консервированн[а-я]*']])exact(k,re)
  const sorted=keys.filter(k=>k.length>2&&q.includes(norm(k))).sort((a,b)=>b.length-a.length)
  for(const k of sorted)exact(k,norm(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))
  for(const [k,re] of [[cheese,'сыр[а-я]?'],[pineapple,'ананас[а-я]*'],['Рис','рис[а-я]?'],['Курица','куриц[а-я]+'],['Яйца','яйц[а-я]*'],['Морковь','морков[а-я]*'],['Картофель','картоф[а-я]*'],['Помидоры','помидор[а-я]*'],['Чеснок','чеснок[а-я]*']])exact(k,re)
  return {days:num[n]||Number(n)||1,budget:budget?Number(budget[1]):null,tool,rows,minutes:Number(q.match(/(\d{1,3})\s*мин/)?.[1])||state.time}
 }
 function prefs(){
  dialog('Мои вкусы',`<p>Помощник будет учитывать эти пожелания в следующих беседах на всех устройствах аккаунта.</p>
   <form id="tasteForm"><label>Люблю<textarea rows="3" maxlength="240" placeholder="Например, острые супы и хрустящую корочку">${e(state.taste?.like)}</textarea></label>
   <label>Предпочитаю избегать<textarea rows="3" maxlength="240" placeholder="Например, слишком сладкие соусы">${e(state.taste?.avoid)}</textarea></label>
   <small>Строгие исключения задаются в настройках меню и профилях семьи. Очистите поля, чтобы забыть пожелания.</small>
   <button class="primary">Сохранить</button></form>`)
  $('#tasteForm').onsubmit=evt=>{
   evt.preventDefault()
   const [like,avoid]=[...evt.target.querySelectorAll('textarea')].map(t=>t.value.trim().replace(/[<>"']/g,''))
   state.taste={like,avoid};modal.close();account.store(state);toast('Вкусы сохранены')
  }
 }
 function taste(){
  const liked=(state.likes||[]).slice(-3).map(i=>dishes[i]?.name).filter(Boolean)
  const {like,avoid}=state.taste||{}
  return [like&&'Люблю '+like,avoid&&'Не люблю '+avoid,liked.length?'Избранное '+liked.join(', '):''].filter(Boolean).join('. ').slice(0,600)
 }
 function chart(x){
  const a=[...x.samples].reverse(),mx=Math.max(...a.map(v=>v[4]),1)
  const title=v=>new Date(v[0]).toLocaleString('ru')+' · '+v[1]+' · '+v[4]+' ток/с'
  return `<section class="bench"><h3>Скорость · ${e(x.model)}</h3>
   <small>Потоки · ${x.threads||'автоматически'} / до ${x.capacity} в тесте</small>
   ${a.length?`<div class="cpuBars" aria-label="Последние запросы, токенов в секунду">${a.map(v=>`<i title="${e(title(v))}" style="height:${Math.max(3,100*v[4]/mx)}%"></i>`).join('')}</div>
   <small>Последние ${a.length} · максимум ${mx.toFixed(1)} ток/с</small>
   <div class="benchHistory">${a.reverse().map(v=>`<div><span>${new Date(v[0]).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})} · ${e(({chat:'чат',photo:'фото',recipe:'рецепт',swap:'замена',week:'меню',describe:'описание'})[v[1]]||v[1])}</span><b>${v[4]} ток/с</b><small>${v[2].toFixed(1)} с · первый фрагмент ${v[3]??'—'} с · CPU ${v[5]||'авто'}</small></div>`).join('')}</div>`:'<p>Здесь появятся замеры новых ответов.</p>'}
   ${(x.trials.trials||[]).map(t=>`<p>${t.threads} потоков · ${t.rate} ток/с</p>`).join('')}</section>`
 }
 return {markdown,intent,parse,prefs,taste,chart}
})()
