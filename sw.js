// AWE Games : garde l'appli et les jeux en cache pour qu'ils s'ouvrent même sans réseau.
// Pages : réseau d'abord (pour recevoir les mises à jour), cache sinon. Le reste : cache d'abord, rempli au fil des visites.
const CACHE='awegames-v1';
const CORE=['./','index.html','manifest.webmanifest','img/salle.jpg','img/astromine.jpg','img/icon-192.png','img/icon-180.png',
  'fonts/fredoka-latin-500-normal.woff2','fonts/fredoka-latin-600-normal.woff2','fonts/fredoka-latin-700-normal.woff2',
  'astromine/index.html','https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{mode:u.startsWith('http')?'no-cors':'same-origin'})).catch(()=>{})))).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET'||r.headers.has('range'))return;
  if(r.mode==='navigate'){ e.respondWith(fetch(r).then(res=>{ const c=res.clone(); caches.open(CACHE).then(k=>k.put(r,c)); return res; }).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html')))); return; }
  e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{ if(res.ok||res.type==='opaque'){ const c=res.clone(); caches.open(CACHE).then(k=>k.put(r,c)); } return res; })));
});
