// LUMEN — mode « Cube 3D » (v0.8)
// Un cube dont chaque face porte sa propre grille de flèches néon (comme le plateau 2D).
// On tourne le cube au pouce, on touche une flèche : si rien ne la bloque jusqu'au bord de SA face,
// elle glisse le long de son tracé et s'envole hors du cube. Le cube grandit et se complique à chaque niveau.
import * as THREE from 'three';

const C = () => window.LUMEN_CORE;
const D4 = [[1,0],[0,1],[-1,0],[0,-1]];

// ---------- RNG ----------
function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }


// fusion simple de géométries indexées (position + normale)
function merge(list){
  let nv = 0, ni = 0; list.forEach(g => { nv += g.attributes.position.count; ni += g.index.count; });
  const pos = new Float32Array(nv*3), nor = new Float32Array(nv*3), idx = new Uint32Array(ni); let vo = 0, io = 0;
  list.forEach(g => { pos.set(g.attributes.position.array, vo*3); nor.set(g.attributes.normal.array, vo*3);
    const I = g.index.array; for (let i=0;i<I.length;i++) idx[io+i] = I[i] + vo; vo += g.attributes.position.count; io += I.length; g.dispose(); });
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos,3)); m.setAttribute('normal', new THREE.BufferAttribute(nor,3)); m.setIndex(new THREE.BufferAttribute(idx,1)); return m;
}
function plen(p){ let s = 0; for (let i=1;i<p.length;i++) s += p[i].distanceTo(p[i-1]); return s; }
function sub(p, a, b){
  const out = []; let acc = 0;
  for (let i=1;i<p.length;i++){ const L = p[i].distanceTo(p[i-1]); if (!L) continue; const s0 = acc, s1 = acc + L;
    if (s1 >= a && s0 <= b){ const t0 = Math.max(0,(a-s0)/L), t1 = Math.min(1,(b-s0)/L); if (!out.length) out.push(p[i-1].clone().lerp(p[i], t0)); out.push(p[i-1].clone().lerp(p[i], t1)); }
    acc = s1; }
  return out;
}

// ---------- Faces du cube : origine, axes u/v, normale ----------
const FACES = [
  { n:[0,0,1],  u:[1,0,0],  v:[0,-1,0] },  // devant
  { n:[1,0,0],  u:[0,0,-1], v:[0,-1,0] },  // droite
  { n:[0,0,-1], u:[-1,0,0], v:[0,-1,0] },  // derrière
  { n:[-1,0,0], u:[0,0,1],  v:[0,-1,0] },  // gauche
  { n:[0,1,0],  u:[1,0,0],  v:[0,0,1] },   // dessus
  { n:[0,-1,0], u:[1,0,0],  v:[0,0,-1] }   // dessous
];

// ---------- Progression ----------
export function levelFor(n){
  const N = Math.min(4 + Math.floor((n-1)/2), 9);           // taille d'une face : 4,4,5,5,6,6,7,7,8,8,9…
  const maxLen = Math.min(4 + Math.floor(n/2), 11);          // tracés de plus en plus longs
  const pBest = Math.min(.92, .35 + n*.06);                  // tendance à bloquer les flèches libres
  const tries = Math.min(4 + n*3, 40);
  return { N, maxLen, pBest, tries, turnP: .45, name: 'CUBE ' + N + '×' + N };
}

// ---------- Générateur d'une face (à l'envers : toujours faisable) ----------
// À chaque pose, on essaie plusieurs tracés et on garde de préférence celui qui bloque
// le plus de flèches encore libres : moins de flèches jouables en même temps.
function genFace(R, N, maxLen, turnP, pBest, f, startId, triesMax){
  const occ = new Int16Array(N*N).fill(-1), lines = [];
  const inb = (x,y) => x>=0 && y>=0 && x<N && y<N;
  const rayCells = (x,y,d) => { const c = []; x+=D4[d][0]; y+=D4[d][1]; while (inb(x,y)){ if (occ[y*N+x] >= 0) return null; c.push(y*N+x); x+=D4[d][0]; y+=D4[d][1]; } return c; };
  const freeRays = () => lines.map(l => { const h = l.path[l.path.length-1]; const r = rayCells(h[0], h[1], l.dir); return r ? new Set(r) : null; }).filter(Boolean);
  for (let guard=0; guard<3000; guard++){
    const cands = [];
    for (let i=0;i<N*N;i++){ if (occ[i] >= 0) continue; const x = i%N, y = (i/N)|0;
      for (let d=0; d<4; d++){ const bx = x-D4[d][0], by = y-D4[d][1]; if (!inb(bx,by) || occ[by*N+bx] >= 0) continue; if (rayCells(x,y,d)) cands.push([x,y,d]); } }
    if (!cands.length) break;
    const rays = freeRays(); let best = null, bestS = -Infinity;
    const greedy = R() < pBest, tries = greedy ? Math.min(triesMax, cands.length) : 1;
    for (let t=0; t<tries; t++){
      const [hx,hy,hd] = cands[Math.floor(R()*cands.length)];
      const ray = new Set(rayCells(hx,hy,hd));
      const target = 2 + Math.floor(R()*(maxLen-1));
      const path = [[hx,hy],[hx-D4[hd][0], hy-D4[hd][1]]]; const used = new Set(path.map(([x,y]) => y*N+x)); let d = hd;
      while (path.length < target){
        const [x,y] = path[path.length-1]; const opts = [];
        for (let k=0;k<4;k++){ const nx = x-D4[k][0], ny = y-D4[k][1], id = ny*N+nx; if (inb(nx,ny) && occ[id] < 0 && !used.has(id) && !ray.has(id)) opts.push(k); }
        if (!opts.length) break;
        d = (opts.includes(d) && R() > turnP) ? d : opts[Math.floor(R()*opts.length)];
        const nx = x-D4[d][0], ny = y-D4[d][1]; path.push([nx,ny]); used.add(ny*N+nx);
      }
      let sc = 0; for (const r of rays) for (const c of used) if (r.has(c)) { sc++; break; }
      sc = sc*2 + ray.size*.3 - (ray.size === 0 ? 1.5 : 0) + path.length*.04; // une flèche dont la sortie est longue pourra être bloquée plus tard
      if (sc > bestS){ bestS = sc; best = { path, hd }; }
    }
    const path = best.path.reverse(); const id = startId + lines.length;
    for (const [px,py] of path) occ[py*N+px] = id;
    lines.push({ id, face:f, path, dir: best.hd, alive: true });
  }
  return lines;
}
function generate(seed, L){
  const R = rng(seed); let lines = [];
  for (let f=0; f<6; f++) lines = lines.concat(genFace(R, L.N, L.maxLen, L.turnP, L.pBest, f, lines.length, L.tries));
  return { N: L.N, lines };
}

// ---------- Rendu Three.js ----------
let renderer, scene, camera, pivot, cubeGrp, cvs, raf = 0, W3 = null, active = false;
let yaw = .62, pitch = .5, vy = 0, vp = 0, dist = 0, last = 0, aim = null;
const anims = [], flashes = [];
const TUBE_R = .085, LIFT = .03;
const HIT = new THREE.MeshBasicMaterial({ visible: false });
let CYL, SPH, CONE, DIRV;
function sharedGeo(){ if (CYL) return; CYL = new THREE.CylinderGeometry(1,1,1,8,1,true); SPH = new THREE.SphereGeometry(1,10,6); CONE = new THREE.ConeGeometry(1,1,12); }

function init(){
  if (renderer) return;
  cvs = document.createElement('canvas'); cvs.id = 'c3';
  cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:none';
  document.getElementById('boardWrap').prepend(cvs);
  renderer = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, .1, 400);
  pivot = new THREE.Group(); scene.add(pivot);
  scene.add(new THREE.HemisphereLight(0xd8c8ff, 0x200830, 1.0));
  const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(5, 9, 7); scene.add(dl);
  const rl = new THREE.DirectionalLight(0xff60d0, .7); rl.position.set(-7, -3, -5); scene.add(rl);
  bindInput();
}
const V = a => new THREE.Vector3(a[0], a[1], a[2]);
// position 3D du centre d'une case (x,y) d'une face, légèrement au-dessus de la surface
function facePos(f, x, y, lift = LIFT){ const F = FACES[f], h = W3.N/2; return V(F.n).multiplyScalar(h + lift).addScaledVector(V(F.u), x + .5 - h).addScaledVector(V(F.v), y + .5 - h); }
function faceDir(f, d){ const F = FACES[f]; return V(F.u).multiplyScalar(D4[d][0]).addScaledVector(V(F.v), D4[d][1]); }

function colorOf(line, lit){ const [h, s] = C().skinHS(line.hue); return new THREE.Color().setHSL((((h%360)+360)%360)/360, s/100, lit ? .72 : .58); }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0,1,0);
function buildLineMesh(line, pts, lit = false, red = false){
  const g = new THREE.Group();
  const col = red ? new THREE.Color(0xff3355) : colorOf(line, lit);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().copy(col).multiplyScalar(lit ? 1.15 : .95) });
  const halo = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: lit ? .34 : .16, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color().copy(col).lerp(new THREE.Color(0xffffff), lit ? .9 : .6) });
  const P = { t:[], h:[], c:[] };
  const put = (geo, key, pos, quat, sx, sy, sz) => { _s.set(sx, sy, sz); _m.compose(pos, quat, _s); P[key].push(geo.clone().applyMatrix4(_m)); };
  const I = new THREE.Quaternion(), R0 = TUBE_R * (lit ? 1.25 : 1);
  for (let i=1;i<pts.length;i++){ const a = pts[i-1], b = pts[i], len = a.distanceTo(b); if (len < 1e-4) continue;
    const mid = a.clone().add(b).multiplyScalar(.5); _q.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    put(CYL,'t',mid,_q,R0,len,R0); put(CYL,'h',mid,_q,R0*2.6,len,R0*2.6); put(CYL,'c',mid,_q,R0*.4,len,R0*.4); }
  for (let i=0;i<pts.length-1;i++){ put(SPH,'t',pts[i],I,R0,R0,R0); put(SPH,'h',pts[i],I,R0*2.6,R0*2.6,R0*2.6); }
  const tip = pts[pts.length-1], prev = pts[pts.length-2] || tip;
  const dir = tip.clone().sub(prev).normalize(); if (!isFinite(dir.x) || dir.lengthSq() < .5) dir.set(1,0,0);
  const cq = new THREE.Quaternion().setFromUnitVectors(UP, dir), cp = tip.clone().addScaledVector(dir, .06);
  put(CONE,'t',cp,cq,.2,.32,.2); put(CONE,'h',cp,cq,.32,.44,.32);
  [['t',mat],['h',halo],['c',core]].forEach(([k,m]) => { if (!P[k].length) return; const me = new THREE.Mesh(merge(P[k]), m); me.userData.own = true; me.renderOrder = k === 'h' ? 2 : 1; g.add(me); });
  g.userData.mats = [mat, halo, core];
  return g;
}
function linePoints(l){
  const pts = l.path.map(([x,y]) => facePos(l.face, x, y));
  const dv = faceDir(l.face, l.dir); pts[pts.length-1] = pts[pts.length-1].clone().addScaledVector(dv, .22);
  return pts;
}
function disposeGroup(g){ g.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); g.userData.mats && g.userData.mats.forEach(m => m.dispose()); }
function attach(l){
  if (l.mesh){ pivot.remove(l.mesh); disposeGroup(l.mesh); }
  l.mesh = buildLineMesh(l, linePoints(l)); pivot.add(l.mesh);
  if (!l.col){ l.col = new THREE.Group(); const F = FACES[l.face];
    l.path.forEach(([x,y]) => { const b = new THREE.Mesh(PLATE, HIT); b.position.copy(facePos(l.face, x, y, .02)); b.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), V(F.n)); b.userData.line = l.id; l.col.add(b); }); }
  if (!l.col.parent) pivot.add(l.col);
}
let PLATE;

// ---------- Le cube : verre fumé, grille de chaque face, arêtes néon ----------
function buildCube(N){
  if (cubeGrp){ pivot.remove(cubeGrp); cubeGrp.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  cubeGrp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(N, N, N), new THREE.MeshStandardMaterial({ color: 0x1b1030, roughness: .38, metalness: .35, emissive: 0x0d0418 }));
  body.userData.body = true; cubeGrp.add(body);
  // grille fine de chaque face
  const gp = [], h = N/2, e = .006;
  FACES.forEach(F => { const n = V(F.n), u = V(F.u), v = V(F.v);
    for (let i=0;i<=N;i++){ const t = i - h;
      gp.push(n.clone().multiplyScalar(h+e).addScaledVector(u, t).addScaledVector(v, -h), n.clone().multiplyScalar(h+e).addScaledVector(u, t).addScaledVector(v, h));
      gp.push(n.clone().multiplyScalar(h+e).addScaledVector(v, t).addScaledVector(u, -h), n.clone().multiplyScalar(h+e).addScaledVector(v, t).addScaledVector(u, h)); } });
  const gg = new THREE.BufferGeometry().setFromPoints(gp);
  cubeGrp.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xb050c0, transparent: true, opacity: .32 })));
  // arêtes néon (tube fin + halo)
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(N, N, N)); const ep = edges.attributes.position;
  const em = new THREE.MeshBasicMaterial({ color: 0xffa8ea }), eh = new THREE.MeshBasicMaterial({ color: 0xff4fc8, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i=0;i<ep.count;i+=2){ const a = new THREE.Vector3().fromBufferAttribute(ep, i), b = new THREE.Vector3().fromBufferAttribute(ep, i+1);
    const mid = a.clone().add(b).multiplyScalar(.5), q = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), L = a.distanceTo(b);
    const t1 = new THREE.Mesh(CYL, em); t1.scale.set(.03, L+.06, .03); t1.position.copy(mid); t1.quaternion.copy(q); cubeGrp.add(t1);
    const t2 = new THREE.Mesh(CYL, eh); t2.scale.set(.12, L+.2, .12); t2.position.copy(mid); t2.quaternion.copy(q); t2.renderOrder = 3; cubeGrp.add(t2); }
  edges.dispose();
  pivot.add(cubeGrp);
}

// ---------- Démarrage ----------
const ix = (l, x, y) => y*W3.N + x;
export function start(n, G){
  init(); sharedGeo(); clearScene();
  const L = levelFor(n);
  PLATE = new THREE.PlaneGeometry(.96, .96);
  W3 = generate(n*7919 + 101, L);
  W3.occ = FACES.map(() => new Int16Array(L.N*L.N).fill(-1));
  W3.lines.forEach(l => { l.hue = hueFor(l); l.path.forEach(([x,y]) => W3.occ[l.face][ix(l,x,y)] = l.id); });
  W3.removed = [];
  buildCube(L.N);
  W3.lines.forEach(attach);
  dist = 0; yaw = .62; pitch = .5; vy = vp = 0; aim = null;
  active = true; cvs.style.display = 'block'; resize();
  cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
  return { name: L.name, count: W3.lines.length, free: W3.lines.filter(l => rayInfo(l).free).length };
}
function hueFor(l){ let sx = 0, sy = 0; l.path.forEach(([x,y]) => { sx+=x; sy+=y; }); const k = l.path.length, M = Math.max(1, W3.N-1);
  const t = (sx/k)/M*.55 + (sy/k)/M*.45; const j = (((l.id*0.618) % 1) - .5)*.4 + (l.face%3)*.07; return Math.max(0, Math.min(1, t*.85 + j + .05)) * 300 - 10; }
function clearScene(){ anims.length = 0; flashes.length = 0; if (!pivot) return; while (pivot.children.length){ const o = pivot.children.pop(); if (o !== cubeGrp) disposeGroup(o); } cubeGrp = null; if (W3) W3.lines.forEach(l => { l.mesh = null; l.col = null; }); }
export function stop(){ active = false; cancelAnimationFrame(raf); if (cvs) cvs.style.display = 'none'; clearScene(); W3 = null; }
export function resize(){
  if (!renderer || !active) return;
  const r = cvs.parentNode.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
  if (W3){ const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * Math.min(1, camera.aspect)); const want = (W3.N*.82 + .3) / Math.tan(hf); if (!dist) dist = want; W3.base = want; }
}
export const remaining = () => W3 ? W3.lines.filter(l => l.alive).length : 0;
export const animating = () => anims.length > 0;

// ---------- Règle : voie libre jusqu'au bord de la face ? ----------
function rayInfo(l){
  const [dx,dy] = D4[l.dir]; let [x,y] = l.path[l.path.length-1]; let k = 0; const N = W3.N, occ = W3.occ[l.face];
  while (true){ x+=dx; y+=dy; if (x<0||y<0||x>=N||y>=N) return { free:true, dist:k }; const o = occ[y*N+x]; if (o >= 0) return { free:false, dist:k, hit:o }; k++; }
}
function toScreen(v){ const p = v.clone().applyMatrix4(pivot.matrixWorld).project(camera); const r = cvs.getBoundingClientRect(); return [ (p.x+1)/2*r.width, (1-p.y)/2*r.height, p.x ]; }

// ---------- Toucher ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(px, py){
  const r = cvs.getBoundingClientRect(); ndc.set((px-r.left)/r.width*2-1, -((py-r.top)/r.height*2-1));
  ray.setFromCamera(ndc, camera);
  const targets = [cubeGrp.children[0]]; W3.lines.forEach(l => { if (l.alive && l.col) targets.push(...l.col.children); });
  const hit = ray.intersectObjects(targets, false)[0];
  if (hit && !hit.object.userData.body) return W3.lines[hit.object.userData.line];
  // tolérance : la case touchée est vide, on prend la flèche la plus proche sur la même face
  if (hit && hit.object.userData.body){
    const p = pivot.worldToLocal(hit.point.clone()); let best = null, bd = .75;
    W3.lines.forEach(l => { if (!l.alive) return; l.path.forEach(([x,y]) => { const d = facePos(l.face, x, y).distanceTo(p); if (d < bd){ bd = d; best = l; } }); });
    return best;
  }
  return null;
}
function tap(px, py){ const G = C().G(); if (!G || G.over || G.paused || C().aideOpen()) return; C().act(); const l = pick(px, py); if (l) act(l); }
function act(l){
  if (!l.alive || anims.some(a => a.line === l)) return;
  const r = rayInfo(l);
  const head = facePos(l.face, ...l.path[l.path.length-1]); const [sx, sy, ndx] = toScreen(head); const pan = Math.max(-.8, Math.min(.8, ndx));
  const pts = linePoints(l), dv = faceDir(l.face, l.dir), tip = pts[pts.length-1];
  if (r.free){
    l.alive = false; l.path.forEach(([x,y]) => W3.occ[l.face][ix(l,x,y)] = -1); W3.removed.push(l.id); pivot.remove(l.col);
    const step = C().onOk(pan);
    const edge0 = r.dist + .5 - .22;
    const ext = pts.concat([tip.clone().addScaledVector(dv, W3.N + l.path.length + 8)]);
    anims.push({ type:'out', line:l, pts:ext, len:plen(pts), s:0, v:0, t0:performance.now(), edge0, ncell:l.path.length, ticks:0, popped:false, step, pan, exitP: tip.clone().addScaledVector(dv, edge0), lift: V(FACES[l.face].n) });
    C().afterChange();
  } else {
    C().onBlocked(pan, sx, sy);
    const bump = r.dist + .3;
    anims.push({ type:'bump', line:l, pts: pts.concat([tip.clone().addScaledVector(dv, bump + 1)]), len:plen(pts), bump, t0:performance.now() });
    const hl = W3.lines[r.hit]; if (hl){ const g = buildLineMesh(hl, linePoints(hl), true, true); g.userData.t0 = performance.now(); pivot.add(g); flashes.push(g); }
  }
}
function bindInput(){
  let down = null, lastX = 0, lastY = 0, moved = 0, pinch = null; const pts = new Map();
  cvs.addEventListener('pointerdown', e => { C().initAudio(); cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); aim = null;
    if (pts.size === 1){ down = { t:performance.now() }; lastX = e.clientX; lastY = e.clientY; moved = 0; vy = vp = 0; }
    else if (pts.size === 2){ const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0]-b[0], a[1]-b[1]), dist }; down = null; } });
  cvs.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2){ const [a, b] = [...pts.values()]; const d = Math.hypot(a[0]-b[0], a[1]-b[1]); dist = Math.max(W3.base*.5, Math.min(W3.base*1.6, pinch.dist * pinch.d / Math.max(20, d))); return; }
    if (!down) return; const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 8){ yaw -= dx*.009; pitch = Math.max(-1.45, Math.min(1.45, pitch + dy*.009)); vy = -dx*.009; vp = dy*.009; } });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (down && moved <= 8 && performance.now() - down.t < 450) tap(e.clientX, e.clientY); down = null; };
  cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', e => { pts.delete(e.pointerId); down = null; pinch = null; });
  cvs.addEventListener('wheel', e => { e.preventDefault(); if (W3) dist = Math.max(W3.base*.5, Math.min(W3.base*1.6, dist * (1 + e.deltaY*.001))); }, { passive:false });
}

// ---------- Indice / annuler ----------
export function hint(){
  const free = W3.lines.filter(l => l.alive && rayInfo(l).free); if (!free.length) return false;
  const l = free[Math.floor(Math.random()*free.length)];
  const g = buildLineMesh(l, linePoints(l), true); g.userData.t0 = performance.now(); g.userData.hint = true; pivot.add(g); flashes.push(g);
  const n = V(FACES[l.face].n); aim = { yaw: Math.atan2(n.x, n.z) + (n.y ? yaw : 0) , pitch: n.y ? Math.sign(n.y)*1.1 : .35 }; // tourne le cube vers la bonne face
  return true;
}
export function undo(){ if (!W3.removed.length || anims.length) return false; const l = W3.lines[W3.removed.pop()]; l.alive = true; l.path.forEach(([x,y]) => W3.occ[l.face][ix(l,x,y)] = l.id); attach(l); return true; }

// ---------- Boucle ----------
function loop(now){
  raf = requestAnimationFrame(loop); if (!active) return;
  const dt = Math.min(.05, (now - last)/1000); last = now;
  const G = C().G(); const paused = G && G.paused;
  if (aim){ let d = aim.yaw - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d*.08; pitch += (aim.pitch - pitch)*.08; if (Math.abs(d) < .01 && Math.abs(aim.pitch-pitch) < .01) aim = null; }
  else if (!paused){ yaw += vy; pitch = Math.max(-1.45, Math.min(1.45, pitch + vp)); vy *= .92; vp *= .92; }
  camera.position.set(Math.sin(yaw)*Math.cos(pitch)*dist, Math.sin(pitch)*dist, Math.cos(yaw)*Math.cos(pitch)*dist); camera.lookAt(0,0,0);
  pivot.updateMatrixWorld();
  for (let i=anims.length-1;i>=0;i--){
    const a = anims[i], k = (now - a.t0)/1000;
    if (a.g){ pivot.remove(a.g); disposeGroup(a.g); a.g = null; }
    if (a.line.mesh){ pivot.remove(a.line.mesh); disposeGroup(a.line.mesh); a.line.mesh = null; }
    if (a.type === 'out'){
      if (k > .06){ a.v = Math.min(a.v + dt*55, 20); a.s += a.v*dt; }
      while (a.ticks < a.ncell && a.s > a.edge0 + a.ticks){ C().tick(a.ticks + (a.step%5)*2, a.pan); a.ticks++; }
      if (!a.popped && a.s > a.edge0 + a.len*.9){ a.popped = true; const [x, y] = toScreen(a.exitP); C().onOut(a.step, a.pan, x, y, a.line.hue); }
      let p = sub(a.pts, a.s, a.s + a.len);
      // une fois sortie de sa face, la flèche s'éloigne aussi du cube (elle « décolle »)
      const over = a.s - a.edge0; if (over > 0) p = p.map(q => q.clone().addScaledVector(a.lift, Math.min(1.2, over*.08)));
      if (p.length >= 2 && a.s < a.edge0 + a.len + 7){ a.g = buildLineMesh(a.line, p, true); pivot.add(a.g); }
      else { anims.splice(i,1); if (!a.popped){ a.popped = true; const [x, y] = toScreen(a.exitP); C().onOut(a.step, a.pan, x, y, a.line.hue); } C().checkWin(); }
    } else {
      const T = .38, u = Math.min(1, k/T); const e = (u < .4 ? u/.4 : 1-(u-.4)/.6) * a.bump;
      if (u < 1){ a.g = buildLineMesh(a.line, sub(a.pts, e, e + a.len), true, u < .85); pivot.add(a.g); }
      else { anims.splice(i,1); attach(a.line); }
    }
  }
  for (let i=flashes.length-1;i>=0;i--){ const f = flashes[i], k = (now - f.userData.t0)/1000, life = f.userData.hint ? 3 : .5;
    if (k > life){ pivot.remove(f); disposeGroup(f); flashes.splice(i,1); continue; }
    const v = f.userData.hint ? .5 + .5*Math.sin(k*9) : 1 - k/life; f.userData.mats.forEach((m, j) => { m.transparent = true; m.opacity = j === 1 ? .4*v : v; }); }
  renderer.render(scene, camera);
}

window.L3D = { start, stop, resize, remaining, animating, hint, undo, levelFor, ready: true, get W3(){ return W3; }, rayInfo: l => rayInfo(l), tapLine: id => act(W3.lines[id]), pick: (x,y) => pick(x,y) };
window.dispatchEvent(new Event('l3d-ready'));
