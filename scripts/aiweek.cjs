// Run the same planner as the browser. Only bundled JS is executed.
const fs=require('node:fs')
const {initial,shared,offers}=JSON.parse(fs.readFileSync(0,'utf8'))
const account={initial,shared}, document={querySelector:()=>({})}, setInterval=()=>{}
const code=['catalog','data','engine','extras','week','period','app','market'].map(f=>fs.readFileSync('client/'+f+'.js','utf8')).join('\n')
eval(code+'\n('+generate.toString()+')()')
function generate(){
 const s={...state,length:7,locked:[],skips:[],made:[],extras:{},sauces:{},checked:[]}
 for(const [k,[rate,size]] of Object.entries(offers)){
  if(keys.includes(k)&&rate>0&&size>0)lookup[s.store][k]=[{rate,size,until:Number.MAX_SAFE_INTEGER}]
 }
 dishes.forEach(d=>calculate(d,s))
 const plans=[]
 for(let i=0;i<2;i++){
  const result=solve(s),plan=result.plan||result.proposal
  if(!plan||plan.length!==21)continue
  plans.push({plan,names:plan.map(j=>dishes[j].name),cost:bill({...s,plan}).cost,start:s.start,budget:s.budget})
 }
 process.stdout.write(JSON.stringify(plans))
}
