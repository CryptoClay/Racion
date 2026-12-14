// Vue dashboard, built using Node.js 24. Legacy screens share the same state and solver.
                                                         
                                                                                                                      
function wallet()         {
 const dt=new Date(), ym=localISO(dt).slice(0,7),prev=localISO(new Date(dt.getFullYear(),dt.getMonth()-1,1)).slice(0,7);
 const sum=(m       ,kind='buy')=>state.events.filter((e         )=>e.date.startsWith(m)&&e.kind===kind).reduce((a       ,e         )=>a+e.cost,0)
 const spent=sum(ym),left=state.monthLimit-spent,end=new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate(),days=end-dt.getDate()+1
 return {spent,left,days,pace:left/days,projection:spent*end/dt.getDate(),previous:sum(prev),loss:sum(ym,'waste')}
}
function soon()         {
 return keys.filter((k       )=>state.stock[k]&&state.expiry[k]&&state.expiry[k]<=localISO(atDay(localISO(),3))).sort((a       ,b       )=>state.expiry[a].localeCompare(state.expiry[b]))
}
let todayApp    
function todayDashboard(){
 const dt=dates[day],now=localISO(dt)===localISO(),b=bill(state),w=wallet(),daily=dailyTotals()[day]
 const cards=state.plan.slice(3*day,3*day+3).map((id       ,j       )=>{
 const d=dishes[id],i=day*3+j
 return {id,i,title:meals[j],ico:icon(['cup','sun','moon'][j]),pic:image(d),name:d.name,time:d.time,cal:d.kcal,liked:state.likes.includes(id),skip:state.skips.includes(i),made:state.made.includes(i)}
 })
 const dateLine=dt.toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'})
 const items=soon().map(k=>({k,j:keys.indexOf(k),amount:amount(k,state.stock[k]),until:state.expiry[k]<localISO()?'Срок истёк':state.expiry[k]===localISO()?'Сегодня':date(atDay(state.expiry[k],0))}))
 const arcs=daily.macros.map((v       ,j       )=>v*(j===1?9:4)*100/(daily.kcal||1))
 todayApp=Vue.createApp({setup(){
 return {cards,dateLine,title:now?'Сегодня':weekday(dt),items,w,arc:arcs[0]+'%',fat:(arcs[0]+arcs[1])+'%',daily,cal:state.cal,
 period:date(dates[0])+' — '+date(dates.at(-1)),before:day>0,after:day<dates.length-1,checked:state.checked.length,total:Object.keys(b.buy).length,price:rub(b.cost),left:rub(w.left),limit:rub(state.monthLimit),percent:Math.min(100,w.spent/state.monthLimit*100)+'%',money:rub,
 arrow:icon('right'),heart:icon('heart'),chef:icon('chef'),cart:icon('cart'),plus:icon('plus'),star:icon('spark'),tune:icon('tune'),calendar:icon('calendar'),clock:icon('time'),bag:icon('bag'),
 go,settings,quickChef,assistantPanel,storageItem,editStock,skipMeal,details,financeSettings,toolsPanel,
 like:(id       )=>toggle('likes',id),move:(n       )=>{day+=n;render()},openPlan:()=>{whole=false;go(0)},today:todayPlan,
 visible:(k       )=>!state.hiddenWidgets.includes(k)}
 },template:`
 <div class="vhead"><div><div class="vdate"><i v-html="calendar"></i>{{dateLine}}</div><h1>{{title}}</h1></div>
 <div class="vact"><button @click="toolsPanel" aria-label="Виджеты"><i v-html="tune"></i></button><button class="primary" @click="settings"><i v-html="star"></i>Составить меню</button></div></div>
 <section class="vday">
 <div class="vrow"><button class="naked" @click="openPlan"><h2>План на день</h2><i v-html="arrow"></i></button><div class="vact"><button aria-label="Предыдущий день" :disabled="!before" @click="move(-1)"><i class="back" v-html="arrow"></i></button><button @click="today">Сегодня</button><button aria-label="Следующий день" :disabled="!after" @click="move(1)"><i v-html="arrow"></i></button></div></div>
 <div class="vcards"><article v-for="c in cards" :key="c.i">
 <button class="vphoto" @click="c.skip?skipMeal(c.i):details(c.id,c.i)"><span v-html="c.pic" :class="{dim:c.skip}"></span><strong><i v-html="c.ico"></i>{{c.title}}</strong></button>
 <button class="vlike" :class="{red:c.liked}" @click="like(c.id)" aria-label="Избранное" v-html="heart"></button>
 <button class="vtext" @click="c.skip?skipMeal(c.i):details(c.id,c.i)"><b v-html="c.skip?'Вернуть в план':c.name"></b><small v-if="!c.skip"><i v-html="clock"></i>{{c.made?'Готово':c.time+' мин'}}<span v-if="cal">· &nbsp;{{c.cal}} ккал</span></small><small v-else>Пропущено</small></button>
 </article></div></section>
 <div class="widgets">
 <article v-if="cal&&visible('cal')" @click="go(4)"><button class="naked"><h3>Питание</h3><i v-html="arrow"></i></button><div class="vmacro">
 <div class="donut" :style="{'--a':arc,'--f':fat}"><div>{{daily.kcal}}<small>ккал</small></div></div>
 <div><p v-for="(v,j) in daily.macros"><em></em>{{['Белки','Жиры','Углеводы'][j]}}<b>{{v}} г</b></p></div></div><small>За день на человека</small></article>
 <article v-if="visible('cash')"><button class="naked" @click="financeSettings"><h3>Бюджет месяца</h3><i v-html="arrow"></i></button>
 <div class="vsum">{{money(w.spent)}} <small>из {{limit}}</small></div><div class="bar"><i :style="{width:percent}"></i></div><small>Осталось {{left}}</small>
 <button class="naked vshop" @click="go(1)"><i v-html="cart"></i>Докупить <b>{{price}}</b></button></article>
 <article v-if="visible('stock')"><button class="naked" @click="go(3)"><h3>Запасы</h3><i v-html="arrow"></i></button>
 <template v-if="items.length"><button v-for="r in items.slice(0,3)" class="naked expire" @click="storageItem(r.j)">{{r.k}}<small>{{r.until}}</small></button></template>
 <template v-else><p class="sub">Нет отмеченных сроков, истекающих в ближайшие три дня.</p><button class="tint" @click="editStock"><i v-html="plus"></i>Добавить продукты</button></template></article>
 </div>
 <div class="shortcuts"><button @click="quickChef()"><i v-html="chef"></i>Что приготовить?</button><button @click="assistantPanel()"><i v-html="star"></i>Помощник</button><button @click="go(1)"><i v-html="cart"></i>Покупки · {{checked}} из {{total}}</button><button @click="go(7)"><i v-html="bag"></i>Семейный список</button></div>`})
 todayApp.mount('#today')
}
