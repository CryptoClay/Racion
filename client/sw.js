const name='ration-20.2';
const shell=['/','/icon.svg','/manifest.webmanifest',...['style','planner','market','exclude','polish','release','v2','screens'].map(s=>'/'+s+'.css'),...['catalog','plates','data','engine','extras','week','period','app','market','exclude','priceInput','stock','recipe','planner','life','dash','vue','today','features','import','camera','sync'].map(s=>'/'+s+'.js'),...Array.from({length:28},(_,i)=>'/dish'+i+'.webp')];
self.oninstall=e=>e.waitUntil(caches.open(name).then(c=>c.addAll(shell)).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(a=>Promise.all(a.filter(k=>k.startsWith('ration-')&&k!==name).map(k=>caches.delete(k)))).then(()=>clients.claim()));
self.onfetch=e=>{
 const u=new URL(e.request.url);
 if(u.origin!==location.origin||e.request.method!=='GET'||!shell.includes(u.pathname)||u.search)return;
 e.respondWith(fetch(e.request).catch(()=>caches.match(u.pathname)))
};
