import {buildCards} from "./food-cards.mjs";
import {DatabaseSync} from 'node:sqlite';
import {existsSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new DatabaseSync('catalog/recipes.sqlite',{readOnly:true});
assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
const food=db.prepare('SELECT product,quantity FROM ingredients WHERE recipe_id=? ORDER BY rowid');
const prep=db.prepare('SELECT instruction FROM steps WHERE recipe_id=? ORDER BY position');
const dishes=db.prepare('SELECT * FROM recipes ORDER BY id').all().map((r,id)=>{
 assert.equal(r.id,id,'Keep recipe ids stable');
 const items=Object.fromEntries(food.all(id).map(v=>[v.product,v.quantity]));
 const steps=prep.all(id).map(v=>v.instruction);
 assert.ok(steps.length>=4&&Object.keys(items).length);
 return {id,name:r.name,time:r.minutes,type:r.diet,breakfast:!!r.breakfast,photo:r.photo,style:r.category,remote:r.legacy_key||'db-'+id,items,steps}
});
const photos=dishes.filter(d=>!d.style).map(d=>d.photo);
assert.equal(new Set(photos).size,photos.length,'Each photographed recipe needs its own image');
for(const photo of photos) assert.ok(Number.isInteger(photo) && existsSync(`client/dish${photo}.webp`),'Missing recipe photo '+photo);
db.close();
writeFileSync('client/catalog.js','// Generated from catalog/recipes.sqlite by scripts/export-recipes.mjs\nconst dishes='+JSON.stringify(dishes)+';\n');
console.log('Recipes:',dishes.length);
buildCards(dishes);
