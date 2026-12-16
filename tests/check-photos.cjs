const fs=require('node:fs'),assert=require('node:assert/strict')
const code=['catalog','plates'].map(k=>fs.readFileSync('client/'+k+'.js','utf8')).join('\n')
eval(code+'\n('+test.toString()+')()')
function test(){
 const paths=new Set()
 for(const d of dishes){
   const f=d.style?plateArt(d).match(/src="\/(.*?)"/)[1]:'dish'+d.photo+'.webp'
   assert.ok(fs.existsSync('client/'+f),d.name)
   if(d.id>=1235)continue;assert.ok(!paths.has(f),d.name)
   paths.add(f)
   if(f.endsWith('.svg')){
     const raw=fs.readFileSync('client/'+f,'utf8')
     assert.equal(raw.match(/data:image\/jpeg;base64,/g).length,2)
     assert.ok(raw.includes('xlink:href="#side"'))
   }
 }
 assert.equal(paths.size,1235)
 console.log('Checked',paths.size,'recipe images')
}
