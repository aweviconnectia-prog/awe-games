// LUMEN — mode « Formes 3D » (v0.7)
// Une forme en volume remplie de tubes néon fléchés. On la fait tourner au pouce, on touche un tube :
// s'il a la voie libre dans le sens de sa flèche, il sort en serpentant le long de son tracé.
import * as THREE from 'three';

const C = () => window.LUMEN_CORE;               // fonctions partagées exposées par game.js
const D6 = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

// ---------- RNG ----------
function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- Formes (masques de cases dans un cube N³) ----------
const SHAPES = [
  { n:'Cube',        N:3, f:() => true },
  { n:'Croix',       N:5, f:(x,y,z,c) => [x,y,z].filter(v => Math.abs(v-c) < .6).length >= 2 },
  { n:'Pyramide',    N:5, f:(x,y,z,c) => { const lvl = y; const r = (4 - lvl)/2; return Math.abs(x-c) <= r+.01 && Math.abs(z-c) <= r+.01; } },
  { n:'Grand cube',  N:4, f:() => true },
  { n:'Diamant',     N:5, f:(x,y,z,c) => Math.abs(x-c)+Math.abs(y-c)+Math.abs(z-c) <= 2.01 },
  { n:'Escalier',    N:4, f:(x,y,z) => y <= 3 - x },
  { n:'Sphère',      N:5, f:(x,y,z,c) => (x-c)**2+(y-c)**2+(z-c)**2 <= 2.45**2 },
  { n:'Anneau',      N:6, f:(x,y,z,c) => { const d = Math.hypot(x-c, z-c); return Math.abs(y-c) <= 1 && d >= 1.2 && d <= 2.9; } },
  { n:'Cube géant',  N:5, f:() => true },
  { n:'Cœur',        N:6, f:(x,y,z,c) => { const X = (x-c)/2.6, Y = (y-c)/2.6+.15; const h = (X*X+Y*Y-1)**3 - X*X*Y*Y*Y; return h <= 0 && Math.abs(z-c) <= 1.1; } },
  { n:'Grande pyramide', N:6, f:(x,y,z,c) => { const r = (5 - y)/2; return Math.abs(x-c) <= r+.01 && Math.abs(z-c) <= r+.01; } },
  { n:'Grande sphère', N:7, f:(x,y,z,c) => (x-c)**2+(y-c)**2+(z-c)**2 <= 3.1**2 }
];
export function shapeFor(n){ const i = (n-1) % SHAPES.length, lap = Math.floor((n-1)/SHAPES.length); const s = SHAPES[i]; return { ...s, N: s.N + lap, lap }; }

// ---------- Générateur (construit à l'envers : toujours faisable) ----------
function generate(seed, shape, maxLen, turnP){
  const R = rng(seed), N = shape.N, c = (N-1)/2;
  const idx = (x,y,z) => (z*N + y)*N + x, inb = (x,y,z) => x>=0&&y>=0&&z>=0&&x<N&&y<N&&z<N;
  const mask = new Uint8Array(N*N*N); let cells = 0;
  for (let z=0;z<N;z++) for (let y=0;y<N;y++) for (let x=0;x<N;x++) if (shape.f(x,y,z,c)) { mask[idx(x,y,z)] = 1; cells++; }
  const occ = new Int16Array(N*N*N).fill(-1), lines = [];
  const rayClear = (x,y,z,d,self) => { const [dx,dy,dz] = D6[d]; x+=dx; y+=dy; z+=dz; while (inb(x,y,z)){ const i = idx(x,y,z); if (occ[i] >= 0 || (self && self.has(i))) return false; x+=dx; y+=dy; z+=dz; } return true; };
  const rayCells = (x,y,z,d) => { const s = new Set(), [dx,dy,dz] = D6[d]; x+=dx; y+=dy; z+=dz; while (inb(x,y,z)){ s.add(idx(x,y,z)); x+=dx; y+=dy; z+=dz; } return s; };
  const free = (x,y,z) => inb(x,y,z) && mask[idx(x,y,z)] && occ[idx(x,y,z)] < 0;
  for (let guard=0; guard<5000; guard++){
    const cands = [];
    for (let z=0;z<N;z++) for (let y=0;y<N;y++) for (let x=0;x<N;x++){ if (!free(x,y,z)) continue;
      for (let d=0; d<6; d++){ const [dx,dy,dz] = D6[d]; if (free(x-dx,y-dy,z-dz) && rayClear(x,y,z,d)) cands.push([x,y,z,d]); } }
    if (!cands.length) break;
    const [hx,hy,hz,hd] = cands[Math.floor(R()*cands.length)];
    const ray = rayCells(hx,hy,hz,hd);
    const target = 2 + Math.floor(R()*(maxLen-1));
    const path = [[hx,hy,hz],[hx-D6[hd][0], hy-D6[hd][1], hz-D6[hd][2]]];
    const used = new Set(path.map(p => idx(...p)));
    let d = hd;
    while (path.length < target){
      const [x,y,z] = path[path.length-1]; const opts = [];
      for (let k=0;k<6;k++){ const nx=x-D6[k][0], ny=y-D6[k][1], nz=z-D6[k][2]; const i = inb(nx,ny,nz) ? idx(nx,ny,nz) : -1; if (i>=0 && mask[i] && occ[i]<0 && !used.has(i) && !ray.has(i)) opts.push(k); }
      if (!opts.length) break;
      d = (opts.includes(d) && R() > turnP) ? d : opts[Math.floor(R()*opts.length)];
      const p = [x-D6[d][0], y-D6[d][1], z-D6[d][2]]; path.push(p); used.add(idx(...p));
    }
    path.reverse();
    const id = lines.length; for (const p of path) occ[idx(...p)] = id;
    lines.push({ id, path, dir: hd, alive: true });
  }
  // cases restées seules : petites flèches d'une case si leur sortie est libre
  for (let pass=0; pass<3; pass++) for (let z=0;z<N;z++) for (let y=0;y<N;y++) for (let x=0;x<N;x++){
    if (!free(x,y,z)) continue; const ds = [0,1,2,3,4,5].sort(()=>R()-.5);
    for (const d of ds) if (rayClear(x,y,z,d)) { const id = lines.length; occ[idx(x,y,z)] = id; lines.push({ id, path:[[x,y,z]], dir:d, alive:true }); break; }
  }
  return { N, lines, cells, c };
}

// ---------- Rendu Three.js ----------
let renderer, scene, camera, pivot, cvs, raf = 0, W3 = null, active = false;
let yaw = .65, pitch = .42, vy = 0, vp = 0, dist = 10, last = 0;
const anims = [];
const TUBE_R = .17;

function init(){
  if (renderer) return;
  cvs = document.createElement('canvas'); cvs.id = 'c3';
  cvs.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:none';
  document.getElementById('boardWrap').prepend(cvs);
  renderer = new THREE.WebGLRenderer({ canvas: cvs, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, .1, 200);
  pivot = new THREE.Group(); scene.add(pivot);
  scene.fog = new THREE.Fog(0x1a0630, 8, 30);
  scene.add(new THREE.HemisphereLight(0xc8b8ff, 0x200830, .9));
  const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(4, 8, 6); scene.add(dl);
  const rl = new THREE.DirectionalLight(0xff60d0, .6); rl.position.set(-6, -2, -4); scene.add(rl);
  bindInput();
}

function colorOf(line, lit){
  const [h, s] = C().skinHS(line.hue);
  return new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s/100, lit ? .7 : .56);
}
function cellPos(p){ const c = W3.c; return new THREE.Vector3(p[0]-c, p[1]-c, p[2]-c); }

// fusion simple de géométries indexées (position + normale)
function merge(list){
  let nv = 0, ni = 0; list.forEach(g => { nv += g.attributes.position.count; ni += g.index.count; });
  const pos = new Float32Array(nv*3), nor = new Float32Array(nv*3), idx = new Uint32Array(ni); let vo = 0, io = 0;
  list.forEach(g => { pos.set(g.attributes.position.array, vo*3); nor.set(g.attributes.normal.array, vo*3);
    const I = g.index.array; for (let i=0;i<I.length;i++) idx[io+i] = I[i] + vo; vo += g.attributes.position.count; io += I.length; g.dispose(); });
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos,3)); m.setAttribute('normal', new THREE.BufferAttribute(nor,3)); m.setIndex(new THREE.BufferAttribute(idx,1)); return m;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0,1,0);
// géométrie d'un tube (tracé + flèche) le long d'une polyligne de points : 3 maillages (tube, halo, filament)
function buildLineMesh(line, pts, lit = false, red = false){
  const g = new THREE.Group();
  const col = red ? new THREE.Color(0xff3355) : colorOf(line, lit);
  const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: lit ? 1.3 : .32, roughness: .3, metalness: .15 });
  const halo = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: lit ? .22 : .06, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color().copy(col).lerp(new THREE.Color(0xffffff), .75) });
  const P = { t:[], h:[], c:[] };
  const put = (geo, key, pos, quat, sx, sy, sz) => { _s.set(sx, sy, sz); _m.compose(pos, quat, _s); P[key].push(geo.clone().applyMatrix4(_m)); };
  const I = new THREE.Quaternion();
  for (let i=1;i<pts.length;i++){ const a = pts[i-1], b = pts[i], len = a.distanceTo(b); if (len < 1e-4) continue;
    const mid = a.clone().add(b).multiplyScalar(.5); _q.setFromUnitVectors(UP, b.clone().sub(a).normalize());
    put(CYL,'t',mid,_q,TUBE_R,len,TUBE_R); put(CYL,'h',mid,_q,TUBE_R*1.6,len,TUBE_R*1.6); put(CYL,'c',mid,_q,TUBE_R*.32,len,TUBE_R*.32); }
  for (let i=0;i<pts.length-1;i++){ put(SPH,'t',pts[i],I,TUBE_R,TUBE_R,TUBE_R); put(SPH,'h',pts[i],I,TUBE_R*1.6,TUBE_R*1.6,TUBE_R*1.6); }
  const tip = pts[pts.length-1], prev = pts.length > 1 ? pts[pts.length-2] : tip.clone().sub(DIRV[line.dir]);
  const dir = tip.clone().sub(prev).normalize(); if (!isFinite(dir.x) || dir.lengthSq() < .5) dir.copy(DIRV[line.dir]);
  const cq = new THREE.Quaternion().setFromUnitVectors(UP, dir), cp = tip.clone().addScaledVector(dir, .1);
  put(CONE,'t',cp,cq,.34,.46,.34); put(CONE,'h',cp,cq,.48,.6,.48);
  [['t',mat],['h',halo],['c',core]].forEach(([k,m]) => { if (!P[k].length) return; const me = new THREE.Mesh(merge(P[k]), m); me.userData.own = true; g.add(me); });
  g.userData.mats = [mat, halo, core];
  return g;
}
let CYL, SPH, CONE, BOX, DIRV;
function sharedGeo(){
  if (CYL) return;
  CYL = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  SPH = new THREE.SphereGeometry(1, 14, 10);
  CONE = new THREE.ConeGeometry(1, 1, 16);
  BOX = new THREE.BoxGeometry(.92, .92, .92);
  DIRV = D6.map(d => new THREE.Vector3(...d));
}
function linePoints(line){
  const pts = line.path.map(cellPos);
  const dv = DIRV[line.dir];
  if (pts.length === 1) pts.unshift(pts[0].clone().addScaledVector(dv, -.3));
  pts[pts.length-1] = pts[pts.length-1].clone().addScaledVector(dv, .14);
  return pts;
}
function disposeGroup(g){ g.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); g.userData.mats && g.userData.mats.forEach(m => m.dispose()); }
function attach(line){
  if (line.mesh){ pivot.remove(line.mesh); disposeGroup(line.mesh); }
  line.mesh = buildLineMesh(line, linePoints(line)); pivot.add(line.mesh);
  if (!line.col){ line.col = new THREE.Group(); line.path.forEach(p => { const b = new THREE.Mesh(BOX, HIT); b.position.copy(cellPos(p)); b.userData.line = line.id; line.col.add(b); }); }
  if (!line.col.parent) pivot.add(line.col);
}
const HIT = new THREE.MeshBasicMaterial({ visible: false });

// ---------- Démarrage d'une forme ----------
export function start(n, G){
  init(); sharedGeo();
  clearScene();
  const sh = shapeFor(n);
  const maxLen = Math.min(3 + Math.floor(n/2), 8), turnP = .45;
  W3 = generate(n*7919 + 101, sh, maxLen, turnP);
  W3.occ = new Int16Array(W3.N**3).fill(-1);
  W3.lines.forEach(l => { l.hue = hueFor(l); l.path.forEach(p => W3.occ[ix(p)] = l.id); attach(l); });
  W3.removed = [];
  dist = 0; // calculé au cadrage
  yaw = .65; pitch = .42; vy = .0; vp = 0;
  active = true; cvs.style.display = 'block';
  resize();
  cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
  return { name: sh.n, count: W3.lines.length };
}
const ix = p => (p[2]*W3.N + p[1])*W3.N + p[0];
function hueFor(l){ let sx=0, sy=0, sz=0; l.path.forEach(p => { sx+=p[0]; sy+=p[1]; sz+=p[2]; }); const k = l.path.length, M = Math.max(1, W3.N-1);
  const t = ((sx/k)/M*.45 + (sy/k)/M*.35 + (sz/k)/M*.2); const j = ((l.id*0.618) % 1 - .5)*.35; return Math.max(0, Math.min(1, t + j)) * 300 - 10; }
function clearScene(){ anims.length = 0; if (!pivot) return; while (pivot.children.length){ const o = pivot.children.pop(); disposeGroup(o); } if (W3) W3.lines.forEach(l => { l.mesh = null; l.col = null; }); }
export function stop(){ active = false; cancelAnimationFrame(raf); if (cvs) cvs.style.display = 'none'; clearScene(); W3 = null; }
export function resize(){
  if (!renderer || !active) return;
  const r = cvs.parentNode.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
  camera.userData.fit = 1;
  if (W3){ const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * Math.min(1, camera.aspect)); const want = (W3.N*.62 + .45) / Math.tan(hf); if (!dist || dist < W3.N) dist = want; W3.base = want; }
}
export const remaining = () => W3 ? W3.lines.filter(l => l.alive).length : 0;
export const animating = () => anims.length > 0;

// ---------- Règle : voie libre ? ----------
function rayInfo(l){
  const [dx,dy,dz] = D6[l.dir]; let [x,y,z] = l.path[l.path.length-1]; let k = 0; const N = W3.N;
  while (true){ x+=dx; y+=dy; z+=dz; if (x<0||y<0||z<0||x>=N||y>=N||z>=N) return { free:true, dist:k }; const o = W3.occ[ix([x,y,z])]; if (o >= 0) return { free:false, dist:k, hit:o }; k++; }
}

// ---------- Projection écran (pour les +1, étincelles, panoramique) ----------
function toScreen(v){ const p = v.clone().applyMatrix4(pivot.matrixWorld).project(camera); const r = cvs.getBoundingClientRect(); return [ (p.x+1)/2*r.width, (1-p.y)/2*r.height, p.x ]; }

// ---------- Toucher ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(px, py){
  const r = cvs.getBoundingClientRect(); ndc.set((px-r.left)/r.width*2-1, -((py-r.top)/r.height*2-1));
  ray.setFromCamera(ndc, camera);
  const targets = []; W3.lines.forEach(l => { if (l.alive && l.col) targets.push(...l.col.children); });
  const hit = ray.intersectObjects(targets, false)[0];
  return hit ? W3.lines[hit.object.userData.line] : null;
}
function tap(px, py){
  const G = C().G(); if (!G || G.over || G.paused || C().aideOpen()) return;
  C().act();
  const l = pick(px, py); if (l) act(l);
}
function act(l){
  if (!l.alive || anims.some(a => a.line === l)) return;
  const r = rayInfo(l);
  const head = cellPos(l.path[l.path.length-1]); const [sx, sy, ndx] = toScreen(head); const pan = Math.max(-.8, Math.min(.8, ndx));
  const pts = linePoints(l), dv = DIRV[l.dir], tip = pts[pts.length-1];
  if (r.free){
    l.alive = false; l.path.forEach(p => W3.occ[ix(p)] = -1); W3.removed.push(l.id);
    pivot.remove(l.col);
    const step = C().onOk(pan);
    const edge0 = r.dist + .5 - .14;
    const ext = pts.concat([tip.clone().addScaledVector(dv, W3.N*2 + l.path.length + 6)]);
    anims.push({ type:'out', line:l, pts:ext, len:plen(pts), s:0, v:0, t0:performance.now(), edge0, ncell:l.path.length, ticks:0, popped:false, step, pan, exitP: tip.clone().addScaledVector(dv, edge0) });
    C().afterChange();
  } else {
    const hit = W3.lines[r.hit];
    C().onBlocked(pan, sx, sy);
    const bump = r.dist + .32;
    const ext = pts.concat([tip.clone().addScaledVector(dv, bump + 1)]);
    anims.push({ type:'bump', line:l, pts:ext, len:plen(pts), bump, t0:performance.now() });
    flash(hit);
  }
}
function flash(l){ if (!l || !l.mesh) return; const g = buildLineMesh(l, linePoints(l), true, true); pivot.add(g); g.userData.t0 = performance.now(); flashes.push(g); }
const flashes = [];

function bindInput(){
  let down = null, lastX = 0, lastY = 0, moved = 0, pinch = null;
  const pts = new Map();
  cvs.addEventListener('pointerdown', e => { C().initAudio(); cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1){ down = { x:e.clientX, y:e.clientY, t:performance.now() }; lastX = e.clientX; lastY = e.clientY; moved = 0; vy = vp = 0; }
    else if (pts.size === 2){ const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0]-b[0], a[1]-b[1]), dist }; down = null; } });
  cvs.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2){ const [a, b] = [...pts.values()]; const d = Math.hypot(a[0]-b[0], a[1]-b[1]); dist = Math.max(W3.base*.55, Math.min(W3.base*1.8, pinch.dist * pinch.d / Math.max(20, d))); return; }
    if (!down) return; const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 8){ yaw += dx*.0095; pitch = Math.max(-1.35, Math.min(1.35, pitch + dy*.0095)); vy = dx*.0095; vp = dy*.0095; } });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (down && moved <= 8 && performance.now() - down.t < 450) tap(e.clientX, e.clientY);
    down = null; };
  cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', e => { pts.delete(e.pointerId); down = null; pinch = null; });
  cvs.addEventListener('wheel', e => { e.preventDefault(); if (W3) dist = Math.max(W3.base*.55, Math.min(W3.base*1.8, dist * (1 + e.deltaY*.001))); }, { passive:false });
}

// ---------- Indice / annuler ----------
export function hint(){
  const free = W3.lines.filter(l => l.alive && rayInfo(l).free); if (!free.length) return false;
  const l = free[Math.floor(Math.random()*free.length)];
  const g = buildLineMesh(l, linePoints(l), true); pivot.add(g); g.userData.t0 = performance.now(); g.userData.hint = true; flashes.push(g);
  // tourne doucement la forme pour montrer la flèche
  const h = cellPos(l.path[l.path.length-1]); const want = Math.atan2(h.x, h.z); let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); vy = d * .06;
  return true;
}
export function undo(){
  if (!W3.removed.length || anims.length) return false;
  const l = W3.lines[W3.removed.pop()]; l.alive = true; l.path.forEach(p => W3.occ[ix(p)] = l.id); attach(l); return true;
}

// ---------- Boucle ----------
function plen(p){ let s = 0; for (let i=1;i<p.length;i++) s += p[i].distanceTo(p[i-1]); return s; }
function sub(p, a, b){
  const out = []; let acc = 0;
  for (let i=1;i<p.length;i++){ const L = p[i].distanceTo(p[i-1]); if (!L) continue; const s0 = acc, s1 = acc + L;
    if (s1 >= a && s0 <= b){ const t0 = Math.max(0,(a-s0)/L), t1 = Math.min(1,(b-s0)/L); if (!out.length) out.push(p[i-1].clone().lerp(p[i], t0)); out.push(p[i-1].clone().lerp(p[i], t1)); }
    acc = s1; }
  return out;
}
function loop(now){
  raf = requestAnimationFrame(loop);
  if (!active) return;
  const dt = Math.min(.05, (now - last)/1000); last = now;
  const G = C().G(); const paused = G && (G.paused || G.over && !anims.length);
  // inertie de rotation
  if (!paused){ yaw += vy; pitch = Math.max(-1.35, Math.min(1.35, pitch + vp)); vy *= .92; vp *= .92; }
  const D = dist; if (W3 && scene.fog){ scene.fog.near = D - W3.N*.35; scene.fog.far = D + W3.N*1.6 + 2; }
  camera.position.set(Math.sin(yaw)*Math.cos(pitch)*D, Math.sin(pitch)*D, Math.cos(yaw)*Math.cos(pitch)*D);
  camera.lookAt(0, 0, 0);
  pivot.updateMatrixWorld();
  // animations de sortie / de choc
  for (let i=anims.length-1;i>=0;i--){
    const a = anims[i], k = (now - a.t0)/1000;
    if (a.g){ pivot.remove(a.g); disposeGroup(a.g); a.g = null; }
    if (a.type === 'out'){
      if (a.line.mesh){ pivot.remove(a.line.mesh); disposeGroup(a.line.mesh); a.line.mesh = null; }
      if (k > .06){ a.v = Math.min(a.v + dt*60, 22); a.s += a.v*dt; }
      while (a.ticks < a.ncell && a.s > a.edge0 + a.ticks){ C().tick(a.ticks + (a.step%5)*2, a.pan); a.ticks++; }
      if (!a.popped && a.s > a.edge0 + a.len*.9){ a.popped = true; const [x, y] = toScreen(a.exitP); C().onOut(a.step, a.pan, x, y, a.line.hue); }
      const p = sub(a.pts, a.s, a.s + a.len);
      if (p.length >= 2 && a.s < a.edge0 + a.len + 8){ a.g = buildLineMesh(a.line, p, true); pivot.add(a.g); }
      else { anims.splice(i,1); if (!a.popped){ a.popped = true; const [x, y] = toScreen(a.exitP); C().onOut(a.step, a.pan, x, y, a.line.hue); } C().checkWin(); }
    } else {
      const T = .38, u = Math.min(1, k/T); const e = (u < .4 ? u/.4 : 1-(u-.4)/.6) * a.bump;
      if (a.line.mesh){ pivot.remove(a.line.mesh); disposeGroup(a.line.mesh); a.line.mesh = null; }
      if (u < 1){ a.g = buildLineMesh(a.line, sub(a.pts, e, e + a.len), true, u < .85); pivot.add(a.g); }
      else { anims.splice(i,1); attach(a.line); }
    }
  }
  for (let i=flashes.length-1;i>=0;i--){ const f = flashes[i], k = (now - f.userData.t0)/1000, life = f.userData.hint ? 3 : .5;
    if (k > life){ pivot.remove(f); disposeGroup(f); flashes.splice(i,1); continue; }
    const v = f.userData.hint ? .5 + .5*Math.sin(k*9) : 1 - k/life; f.userData.mats[0].opacity = v; f.userData.mats[0].transparent = true; f.userData.mats[1].opacity = .4*v; f.visible = v > .05; }
  renderer.render(scene, camera);
}

window.L3D = { start, stop, resize, remaining, animating, hint, undo, shapeFor, ready: true, get W3(){ return W3; }, rayInfo: l => rayInfo(l), tapLine: id => act(W3.lines[id]), pick: (x,y) => pick(x,y) };
window.dispatchEvent(new Event('l3d-ready'));
