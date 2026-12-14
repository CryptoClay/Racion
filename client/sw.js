// Forget obsolete offline shells so a signed-out device cannot reopen a cached dashboard.
self.oninstall=e=>e.waitUntil(self.skipWaiting())
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ration-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
