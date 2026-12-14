const cacheName='weekare-shell-v29';
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName)
  .then(cache=>cache.addAll(['./index.html','./app.js','./storage.js','./live-sync.js','./sync-config.js','./sidebar.js','./extras.js','./lucian.js','./glow.js','./monitoring.js','./style.css','./lucian.css','./glow.css','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png']))
  .then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(!request.headers.has('Authorization')&&request.method==='GET'&&new URL(request.url).origin===self.location.origin){
    event.respondWith(fetch(request).catch(()=>caches.match(request.mode==='navigate'?'./index.html':request,{cacheName})));
  }
});
