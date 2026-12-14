const fs=require('node:fs'),assert=require('node:assert/strict');
const stub={},document={querySelector:q=>stub},setInterval=()=>{};
const old={plan:[28,29,30,...Array(18).fill(0)],likes:[28,29,30],custom:[{id:28,remote:'v3-1'},{id:29,name:'Личный',type:0,items:{Рис:80},time:20,breakfast:false},{id:30,remote:'v3-3'}]};
const localStorage={getItem:k=>k==='ration2'?JSON.stringify(old):null};
const account={initial:JSON.parse(localStorage.getItem('ration2'))};
const code=['catalog','data','engine','extras','week','period','app','market'].map(f=>fs.readFileSync('client/'+f+'.js','utf8')).join('\n');
eval(code+'\n('+test.toString()+')()');
function test(){
 assert.deepEqual(state.likes,[28,builtInCount,29]);assert.equal(dishes[state.plan[1]].name,'Личный');
 dishes.forEach(d=>{calculate(d,state);assert.ok(d.kcal>0);assert.ok(Number.isFinite(d.cost))});
 console.log(dishes.length,'with personal recipe');
 const run=(opts)=>{
 const s={...state,plan:initial.plan,likes:[7,3],time:40,budget:4500,target:2000,...opts};
 const start=Date.now(),result=solve(s);
 console.log(s.batch,s.budget,result.error||bill({...s,plan:result.plan}).cost,Date.now()-start+' ms');
 const plan=result.plan||result.proposal;
 if(!plan)return result;
 assert.equal(plan.length,21);
 const ids=[];
 for(let i=0;i<21;i++){
 const g=group(i,s);
 assert.ok(g.every(j=>plan[j]===plan[i]));
 assert.ok(pool(i,s).includes(dishes[plan[i]]));
 if(g[0]===i)ids.push(plan[i]);
 if(g[0]===i&&i>=3&&s.batch[i%3]>1)assert.notEqual(staple(dishes[plan[i]]),staple(dishes[plan[i-3]]));
 if(i%3===2)assert.notEqual(staple(dishes[plan[i]]),staple(dishes[plan[i-1]]));
 }
 assert.equal(ids.length,new Set(ids).size);
 if(result.plan)assert.ok(bill({...s,plan}).cost<=s.budget);
 console.log('Dinner',plan.filter((_,i)=>i%3===2).map(id=>staple(dishes[id])).join(', '));
 return result
 }
 for(const batch of [[1,2,3],[1,1,1],[3,3,3],[1,2,3]]){
 assert.ok(run({batch,eco:true,avoid:['Авокадо','Базилик','Брокколи','Нут консервированный','Свёкла','Тыква','Спаржа','Гранола','Фета'],stock:{Гречка:1000,Говядина:500}}).plan);
 }
 assert.equal(run({locked:[4],batch:[1,2,3]}).plan[4],7);
 assert.ok(run({diet:0,batch:[1,2,3],time:25}).plan);
 assert.ok(run({budget:1}).proposal);
 assert.ok(run({time:1}).error)
}
