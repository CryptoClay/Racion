const box='ration-public-3'
self.oninstall=e=>e.waitUntil(caches.open(box).then(c=>c.add('/offline.html')).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ration-')&&k!==box).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
 if(e.request.mode==='navigate'&&new URL(e.request.url).origin===location.origin)e.respondWith(fetch(e.request).catch(()=>caches.match('/offline.html')))
}
self.onpush=e=>e.waitUntil(self.registration.showNotification('Рацион',{body:e.data?.text()||'Есть обновления',icon:'/icon192.png'}))
self.onnotificationclick=e=>{e.notification.close();e.waitUntil(clients.openWindow('/'))}
