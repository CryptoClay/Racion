paths.upload='M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5';
function readPrice(t){
 const s=t.trim().replace(/[\s₽]/g,'').replace(',','.');
 return /^\d+(?:\.\d{1,2})?$/.test(s)&&+s>0&&+s<=999999?+s:0;
}
function parseRates(text){
 const norm=s=>s.trim().toLowerCase().replaceAll('ё','е');
 const names=new Map(keys.map(k=>[norm(k),k])),values=new Map();
 let skipped=0;
 for(const line of text.split(/\r?\n/)){
 if(!line.trim())continue;
 const fields=line.replaceAll('"','').split(/[;\t]/);
 if(/^(продукт|товар|название)$/i.test(fields[0].trim()))continue;
 const k=names.get(norm(fields[0])),v=readPrice(fields[1]||'');
 if(!k||!v||fields.length!==2){skipped++;continue}
 values.set(k,v);
 }
 return {values,skipped}
}
function manualRow(k,i,auto){
 const u='₽/'+baseName(unitName(k)),a=offer(k,auto,i),value=state.rates[i][k];
 const baseline=(a?.rate??prices[k]).toFixed(2).replace(/\.00$/,'').replace('.',',');
 return `<div class="stockLine" data-key="${k}"><div><label for="price${keys.indexOf(k)}">${k}</label>
 <small>${a?(a.cat?'Каталог':'Акция'):'Оценка'} · ${baseline} ₽</small></div>
 <div class="priceField"><input id="price${keys.indexOf(k)}" inputmode="decimal" type="text" autocomplete="off" placeholder="—" value="${value?String(value).replace('.',','):''}" aria-label="${k}, ${u}"><span>${u}</span>
 <button aria-label="Убрать свою цену — ${k}" title="Вернуть автоматическую цену">${icon('close')}</button></div></div>`
}
function importButton(){
 return `<div class="importBar"><button class="tint">${icon('upload')}Импорт CSV</button><input type="file" hidden accept=".csv,text/csv,.tsv"><small role="status">Пример строки CSV — Рис;99,90</small></div>`
}
