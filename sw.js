// AWE Games : garde l'appli et les jeux en cache pour qu'ils s'ouvrent même sans réseau.
// Pages : réseau d'abord (pour recevoir les mises à jour), cache sinon. Le reste : cache d'abord, rempli au fil des visites.
const CACHE='awegames-v22';
const CORE=['./','index.html','manifest.webmanifest','img/salle.jpg','img/globe-astromine.jpg','img/globe-karcher.jpg','img/globe-prisme.jpg','img/globe-elixir.jpg','img/globe-maquette.jpg','img/globe-argile.jpg','img/globe-ricochet.jpg','img/globe-lumen.jpg','img/icon-192.png','img/icon-180.png',
  'fonts/fredoka-latin-500-normal.woff2','fonts/fredoka-latin-600-normal.woff2','fonts/fredoka-latin-700-normal.woff2',
  'astromine/index.html','karcher/index.html','prisme/index.html','elixir/index.html','maquette/index.html','argile/index.html','ricochet/index.html','elixir/awe-base.js','maquette/awe-base.js','argile/awe-base.js','ricochet/awe-base.js','karcher/awe-base.js','prisme/awe-base.js','lumen/index.html','lumen/game.js','lumen/lumen3d.js','https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{mode:u.includes('jsdelivr')?'cors':u.startsWith('http')?'no-cors':'same-origin'})).catch(()=>{})))).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET'||r.headers.has('range'))return;
  if(r.mode==='navigate'){ // v4 : on revalide toujours la page auprès du site (sinon le navigateur peut garder l'ancienne 10 minutes)
    e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{ const c=res.clone(); caches.open(CACHE).then(k=>k.put(r,c)); return res; }).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html')))); return; }
  e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{ if(res.ok||res.type==='opaque'){ const c=res.clone(); caches.open(CACHE).then(k=>k.put(r,c)); } return res; })));
});
