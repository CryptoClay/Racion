import {buildCards} from "./food-cards.mjs";
import {DatabaseSync} from 'node:sqlite';
import {existsSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new DatabaseSync('catalog/recipes.sqlite',{readOnly:true});
assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
const products=Object.fromEntries(db.prepare('SELECT * FROM groceries ORDER BY name').all().map(({name,...v})=>[name,v]));
const tools=new Map(db.prepare('SELECT * FROM equipment').all().map(r=>[r.recipe_id,r.tools.split(' ')]));
const food=db.prepare('SELECT product,quantity FROM ingredients WHERE recipe_id=? ORDER BY rowid');
const prep=db.prepare('SELECT instruction FROM steps WHERE recipe_id=? ORDER BY position');
const dishes=db.prepare('SELECT * FROM recipes ORDER BY id').all().map((r,id)=>{
 assert.equal(r.id,id,'Keep recipe ids stable');
 const items=Object.fromEntries(food.all(id).map(v=>[v.product,v.quantity]));
 const steps=prep.all(id).map(v=>v.instruction);
 assert.ok(steps.length>=4&&Object.keys(items).length);
 return {id,tools:tools.get(id),name:r.name,time:r.minutes,type:r.diet,breakfast:!!r.breakfast,photo:r.photo,style:r.category,remote:r.legacy_key||'db-'+id,items,steps}
});
const photos=dishes.filter(d=>!d.style&&d.id<1235).map(d=>d.photo);
assert.equal(new Set(photos).size,photos.length,'Each photographed recipe needs its own image');
for(const photo of photos) assert.ok(Number.isInteger(photo) && existsSync(`client/dish${photo}.webp`),'Missing recipe photo '+photo);
const sauces=db.prepare('SELECT * FROM sauces ORDER BY id').all().map(row=>({...row,items:JSON.parse(row.items),steps:JSON.parse(row.steps)}));
db.close();
writeFileSync('client/catalog.js','// Generated from catalog/recipes.sqlite by scripts/export-recipes.mjs\nconst dishes='+JSON.stringify(dishes)+';\nconst kitchenGoods='+JSON.stringify(products)+';\nconst sauceBook='+JSON.stringify(sauces)+';\n');
console.log('Recipes:',dishes.length);
buildCards(dishes);
