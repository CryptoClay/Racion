import assert from "node:assert/strict";
import {ordinary} from "../worker/omsk.mjs";
import {offers} from "../worker/service.mjs";
globalThis.fetch=async url=>new Response('<h1>Омск</h1><table><tr><td>109,99 ₽</td><td><a href="/items/ris/">Рис 1000 г</a></td></tr></table>');
const rows=await (await ordinary(new URL('http://localhost/?group=0'))).json();
const item=rows.products.find(r=>r.k==='Рис');
assert.equal(item.rate,109.99);
assert.equal(item.size,1000);
assert.equal((await offers('omsk')).rows.length,3);
console.log("Price parser OK");

import {grocery} from '../worker/groceries.mjs'
for(const [n,k] of [
 ['Колбаса вареная Докторская 300 г','Варёная колбаса'],
 ['Креветки очищенные 400 г','Креветки'],
 ['Ананасы кольцами в сиропе 500 г','Ананасы консервированные'],
 ['Соус терияки 250 г','Соус терияки'],
 ['Фарш куриный 450 г','Куриный фарш'],
 ['Грудка куриная охлаждённая 1 кг','Куриная грудка'],
 ['Пельмени с говяжьим фаршем 500 г',''],
 ['Креветки неочищенные 500 г','']
])assert.equal(grocery(n),k,n)
