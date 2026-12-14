const fs=require('node:fs'),assert=require('node:assert/strict');
const stub={addEventListener(){}},document={querySelector:q=>stub,documentElement:{dataset:{}}},setInterval=()=>{};
const localStorage={getItem:k=>null};
const code=['catalog','data','engine','extras','week','period','app','market','exclude','priceInput','stock','recipe','planner','life','dash','today','features','import','camera','sync'].map(f=>fs.readFileSync('client/'+f+'.js','utf8')).join('\n').replace(/^startPlanner\(\);.*$/m,'').replace(/^if\(location\.hash.*$/m,'').replace(/^if\('serviceWorker'.*$/m,'');
eval(code+'\n('+test.toString()+')()');
async function test(){
 updatePeriod();
 dishes.forEach(d=>calculate(d,state));
 state.history.push(snapshot(state));
 const backup=await cryptCopy('roundtrip-example',state);
 assert.ok(validCopy(await cryptCopy('roundtrip-example',backup,true)));
 await assert.rejects(cryptCopy('invalid-pass',backup,true));
 for(const page of [menu,profile,analytics,shopping,pantry,catalog,familyPage])assert.ok(!page().includes('undefined'),page.name);
 state.stock={Гречка:1000};state.expiry={Гречка:'2000-01-01'};
 assert.ok(!bill(state,{Гречка:500}).used)
 state.stock={};state.expiry={};state.house=[{avoid:['Яйца'],prefer:['Рис'],servings:'0.5'},{servings:'1',avoid:[],prefer:[]}];
 state.people=2;
 assert.equal(portions(state),1.5)
 const s={...state,plan:[],stock:{Рис:70},reserve:{Рис:200},pack:false};
 assert.equal(bill(s).buy.Рис,130);
 assert.deepEqual(bill(s).use,{});
 for(const length of [3,7,14,30]){
 const r=solve({...state,length,budget:70000,weekLimit:30,weekendLimit:30});
 assert.equal(r.plan?.length,length*3,r.error);
 assert.ok(r.plan.every(id=>!('Яйца' in dishes[id].items)&&dishes[id].time<=30));
 }
 console.log('V2 OK')
}
