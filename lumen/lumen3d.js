// LUMEN — mode « Cube 3D » (v0.8)
// Un cube dont chaque face porte sa propre grille de flèches néon (comme le plateau 2D).
// On tourne le cube au pouce, on touche une flèche : si rien ne la bloque jusqu'au bord de SA face,
// elle glisse le long de son tracé et s'envole hors du cube. Le cube grandit et se complique à chaque niveau.
import * as THREE from 'three';

const C = () => window.LUMEN_CORE;
const D4 = [[1,0],[0,1],[-1,0],[0,-1]];

// ---------- RNG ----------
function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }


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
  const SIZES = [4,5,5,6,6,7,7,8,8,9];                      // taille d'une face selon le cube (niveau du jeu − 1)
  const N = SIZES[Math.min(n, SIZES.length) - 1];
  const maxLen = 3 + Math.floor((N - 4)/2);                  // tracés un peu plus longs sur les grands cubes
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
const anims = [];
const CP = 64, CPM = 40, M = 6;            // pixels par case (faces / plan de sortie), marge en cases du plan de sortie
const HIT = new THREE.MeshBasicMaterial({ visible: false });
let CYL, PLATE;
const UP = new THREE.Vector3(0,1,0);
function sharedGeo(){ if (CYL) return; CYL = new THREE.CylinderGeometry(1,1,1,8,1,true); }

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
// point 3D d'une position (x,y) en cases sur une face (coin haut-gauche = 0,0)
function faceXY(f, x, y, lift = .02){ const F = FACES[f], h = W3.N/2; return V(F.n).multiplyScalar(h + lift).addScaledVector(V(F.u), x - h).addScaledVector(V(F.v), y - h); }
function basis(f){ const F = FACES[f]; return new THREE.Matrix4().makeBasis(V(F.u), V(F.v).negate(), V(F.n)); }

// ---------- Flèches dessinées à plat (même rendu que les grilles 2D) ----------
const pts2 = l => { const p = l.path.map(([x,y]) => [x+.5, y+.5]); const [dx,dy] = D4[l.dir]; const t = p[p.length-1]; p[p.length-1] = [t[0]+dx*.22, t[1]+dy*.22]; return p; };
const px = (p, k, off=0) => p.map(([x,y]) => [(x+off)*k, (y+off)*k]);
function plen(p){ let s = 0; for (let i=1;i<p.length;i++) s += Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); return s; }
function sub(p, a, b){ const out = []; let acc = 0;
  for (let i=1;i<p.length;i++){ const [x0,y0] = p[i-1], [x1,y1] = p[i], L = Math.hypot(x1-x0, y1-y0); if (!L) continue; const s0 = acc, s1 = acc+L;
    if (s1 >= a && s0 <= b){ const t0 = Math.max(0,(a-s0)/L), t1 = Math.min(1,(b-s0)/L); if (!out.length) out.push([x0+(x1-x0)*t0, y0+(y1-y0)*t0]); out.push([x0+(x1-x0)*t1, y0+(y1-y0)*t1]); }
    acc = s1; } return out; }

let faces = [];
function buildFaces(N){
  faces.forEach(F => { F.tex.dispose(); F.mesh.geometry.dispose(); F.mesh.material.dispose(); });
  faces = FACES.map((F, f) => {
    const c = document.createElement('canvas'); c.width = c.height = N*CP; const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(N, N), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(basis(f)).setPosition(V(F.n).multiplyScalar(N/2 + .012)); mesh.renderOrder = 2;
    pivot.add(mesh);
    return { c, ctx, tex, mesh, dirty: true };
  });
}
const busy = l => anims.some(a => a.line === l);
let hintL = null, hintT = 0; const flashes = []; // { line, t0 }
function drawFace(f, now){
  const F = faces[f], c = F.ctx; c.clearRect(0, 0, F.c.width, F.c.height);
  for (const l of W3.lines){ if (l.face !== f) continue;
    const bump = anims.find(a => a.line === l && a.type === 'bump');
    if (bump){ const k = Math.min(1, (now - bump.t0)/380); const e = (k < .4 ? k/.4 : 1-(k-.4)/.6) * bump.bump; C().draw2D(c, px(sub(bump.pts, e, e+bump.len), CP), l.hue, true, 1, k < .85, CP); continue; }
    if (!l.alive || busy(l)) continue;
    let lit = false, alpha = 1;
    if (hintL === l){ const k = (now - hintT)/1000; if (k < 3){ lit = true; alpha = .55 + .45*Math.sin(k*9); } else hintL = null; }
    C().draw2D(c, px(pts2(l), CP), l.hue, lit, alpha, false, CP);
  }
  for (let i=flashes.length-1;i>=0;i--){ const fl = flashes[i]; if (fl.line.face !== f) continue; const k = (now - fl.t0)/500; if (k >= 1 || !fl.line.alive){ flashes.splice(i,1); continue; }
    c.globalAlpha = 1-k; C().draw2D(c, px(pts2(fl.line), CP), fl.line.hue, true, 1, true, CP); c.globalAlpha = 1; }
  F.tex.needsUpdate = true; F.dirty = false;
}
function faceAnimated(f){ return anims.some(a => a.line.face === f && a.type === 'bump') || (hintL && hintL.face === f) || flashes.some(x => x.line.face === f); }

// plan de sortie : la flèche continue à plat dans le plan de sa face, au-delà de l'arête
function launchPlane(f, N){
  const S = N + 2*M, c = document.createElement('canvas'); c.width = c.height = S*CPM; const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  mesh.matrixAutoUpdate = false; mesh.matrix.copy(basis(f)).setPosition(V(FACES[f].n).multiplyScalar(N/2 + .03)); mesh.renderOrder = 3;
  pivot.add(mesh); return { c, ctx, tex, mesh };
}
function dropPlane(P){ pivot.remove(P.mesh); P.tex.dispose(); P.mesh.geometry.dispose(); P.mesh.material.dispose(); }

// ---------- Le cube : verre fumé, grille de chaque face, arêtes néon ----------
function buildCube(N){
  cubeGrp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(N, N, N), new THREE.MeshStandardMaterial({ color: 0x1b1030, roughness: .38, metalness: .35, emissive: 0x0d0418 }));
  body.userData.body = true; cubeGrp.add(body);
  const gp = [], h = N/2, e = .006;
  FACES.forEach(F => { const n = V(F.n), u = V(F.u), v = V(F.v);
    for (let i=0;i<=N;i++){ const t = i - h;
      gp.push(n.clone().multiplyScalar(h+e).addScaledVector(u, t).addScaledVector(v, -h), n.clone().multiplyScalar(h+e).addScaledVector(u, t).addScaledVector(v, h));
      gp.push(n.clone().multiplyScalar(h+e).addScaledVector(v, t).addScaledVector(u, -h), n.clone().multiplyScalar(h+e).addScaledVector(v, t).addScaledVector(u, h)); } });
  cubeGrp.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gp), new THREE.LineBasicMaterial({ color: 0xb050c0, transparent: true, opacity: .32 })));
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(N, N, N)); const ep = edges.attributes.position;
  const em = new THREE.MeshBasicMaterial({ color: 0xffa8ea }), eh = new THREE.MeshBasicMaterial({ color: 0xff4fc8, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i=0;i<ep.count;i+=2){ const a = new THREE.Vector3().fromBufferAttribute(ep, i), b = new THREE.Vector3().fromBufferAttribute(ep, i+1);
    const mid = a.clone().add(b).multiplyScalar(.5), q = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), L = a.distanceTo(b);
    const t1 = new THREE.Mesh(CYL, em); t1.scale.set(.03, L+.06, .03); t1.position.copy(mid); t1.quaternion.copy(q); cubeGrp.add(t1);
    const t2 = new THREE.Mesh(CYL, eh); t2.scale.set(.12, L+.2, .12); t2.position.copy(mid); t2.quaternion.copy(q); t2.renderOrder = 4; cubeGrp.add(t2); }
  edges.dispose(); pivot.add(cubeGrp);
}
function colliders(l){
  if (l.col) return; l.col = new THREE.Group(); const F = FACES[l.face];
  l.path.forEach(([x,y]) => { const b = new THREE.Mesh(PLATE, HIT); b.position.copy(faceXY(l.face, x+.5, y+.5)); b.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), V(F.n)); b.userData.line = l.id; l.col.add(b); });
}

// ---------- Démarrage ----------
const ix = (l, x, y) => y*W3.N + x;
export function start(n, G){
  init(); sharedGeo(); clearScene();
  const L = levelFor(n);
  PLATE = new THREE.PlaneGeometry(.96, .96);
  W3 = generate(n*7919 + 101, L);
  W3.occ = FACES.map(() => new Int16Array(L.N*L.N).fill(-1));
  W3.lines.forEach(l => { l.hue = hueFor(l); l.path.forEach(([x,y]) => W3.occ[l.face][ix(l,x,y)] = l.id); colliders(l); pivot.add(l.col); });
  W3.removed = [];
  buildCube(L.N); buildFaces(L.N);
  dist = 0; yaw = .62; pitch = .5; vy = vp = 0; aim = null; hintL = null;
  active = true; cvs.style.display = 'block'; resize();
  cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
  return { name: L.name, count: W3.lines.length, free: W3.lines.filter(l => rayInfo(l).free).length };
}
export function redraw(){ faces.forEach(F => F.dirty = true); }
function hueFor(l){ let sx = 0, sy = 0; l.path.forEach(([x,y]) => { sx+=x; sy+=y; }); const k = l.path.length, Mx = Math.max(1, W3.N-1);
  const t = (sx/k)/Mx*.55 + (sy/k)/Mx*.45; const j = (((l.id*0.618) % 1) - .5)*.4 + (l.face%3)*.07; return Math.max(0, Math.min(1, t*.85 + j + .05)) * 300 - 10; }
function clearScene(){
  anims.forEach(a => a.P && dropPlane(a.P)); anims.length = 0; flashes.length = 0;
  if (!pivot) return;
  faces.forEach(F => { F.tex.dispose(); F.mesh.material.dispose(); F.mesh.geometry.dispose(); }); faces = [];
  while (pivot.children.length){ const o = pivot.children.pop(); o.traverse(x => { if (x.geometry && x.geometry !== CYL && x.geometry !== PLATE) x.geometry.dispose(); if (x.material && x.material !== HIT) x.material.dispose(); }); }
  cubeGrp = null; if (W3) W3.lines.forEach(l => { l.col = null; });
}
export function stop(){ active = false; cancelAnimationFrame(raf); if (cvs) cvs.style.display = 'none'; clearScene(); W3 = null; }
export function resize(){
  if (!renderer || !active) return;
  const r = cvs.parentNode.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
  if (W3){ const hf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * Math.min(1, camera.aspect)); const want = (W3.N*.82 + .3) / Math.tan(hf); if (!dist) dist = want; W3.base = want; }
}
export const remaining = () => W3 ? W3.lines.filter(l => l.alive).length : 0;
export const animating = () => anims.some(a => a.type === 'out');

// ---------- Règle : voie libre jusqu'au bord de la face ? ----------
function rayInfo(l){
  const [dx,dy] = D4[l.dir]; let [x,y] = l.path[l.path.length-1]; let k = 0; const N = W3.N, occ = W3.occ[l.face];
  while (true){ x+=dx; y+=dy; if (x<0||y<0||x>=N||y>=N) return { free:true, dist:k }; const o = occ[y*N+x]; if (o >= 0) return { free:false, dist:k, hit:o }; k++; }
}
function toScreen(v){ const p = v.clone().applyMatrix4(pivot.matrixWorld).project(camera); const r = cvs.getBoundingClientRect(); return [ (p.x+1)/2*r.width, (1-p.y)/2*r.height, p.x ]; }

// ---------- Toucher ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(px0, py0){
  const r = cvs.getBoundingClientRect(); ndc.set((px0-r.left)/r.width*2-1, -((py0-r.top)/r.height*2-1));
  ray.setFromCamera(ndc, camera);
  const targets = [cubeGrp.children[0]]; W3.lines.forEach(l => { if (l.alive && l.col) targets.push(...l.col.children); });
  const hit = ray.intersectObjects(targets, false)[0];
  if (hit && !hit.object.userData.body) return W3.lines[hit.object.userData.line];
  if (hit && hit.object.userData.body){ // tolérance : case vide touchée, on prend la flèche la plus proche
    const p = pivot.worldToLocal(hit.point.clone()); let best = null, bd = .75;
    W3.lines.forEach(l => { if (!l.alive) return; l.path.forEach(([x,y]) => { const d = faceXY(l.face, x+.5, y+.5).distanceTo(p); if (d < bd){ bd = d; best = l; } }); });
    return best; }
  return null;
}
function tap(x, y){ const G = C().G(); if (!G || G.over || G.paused || C().aideOpen()) return; C().act(); const l = pick(x, y); if (l) act(l); }
function act(l){
  if (!l.alive || busy(l)) return;
  const r = rayInfo(l), N = W3.N;
  const hd = l.path[l.path.length-1]; const [sx, sy, ndx] = toScreen(faceXY(l.face, hd[0]+.5, hd[1]+.5)); const pan = Math.max(-.8, Math.min(.8, ndx));
  const p = pts2(l), [dx,dy] = D4[l.dir], t = p[p.length-1];
  if (r.free){
    l.alive = false; l.path.forEach(([x,y]) => W3.occ[l.face][ix(l,x,y)] = -1); W3.removed.push(l.id); pivot.remove(l.col);
    const step = C().onOk(pan);
    const edge0 = r.dist + .5 - .22, far = N + l.path.length + M;
    const ext = p.concat([[t[0]+dx*far, t[1]+dy*far]]);
    const ex = [t[0]+dx*edge0, t[1]+dy*edge0];
    anims.push({ type:'out', line:l, pts:ext, len:plen(p), s:0, v:0, t0:performance.now(), edge0, ncell:l.path.length, ticks:0, popped:false, step, pan, exitP: faceXY(l.face, ex[0], ex[1]), P: launchPlane(l.face, N) });
    faces[l.face].dirty = true; C().afterChange();
  } else {
    C().onBlocked(pan, sx, sy);
    anims.push({ type:'bump', line:l, pts: p.concat([[t[0]+dx*(r.dist+1.3), t[1]+dy*(r.dist+1.3)]]), len:plen(p), bump: r.dist + .3, t0:performance.now() });
    const hl = W3.lines[r.hit]; if (hl) flashes.push({ line: hl, t0: performance.now() });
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
  const l = free[Math.floor(Math.random()*free.length)]; hintL = l; hintT = performance.now();
  const n = V(FACES[l.face].n); aim = { yaw: n.y ? yaw : Math.atan2(n.x, n.z), pitch: n.y ? Math.sign(n.y)*1.1 : .35 };
  return true;
}
export function undo(){ if (!W3.removed.length || animating()) return false; const l = W3.lines[W3.removed.pop()]; l.alive = true; l.path.forEach(([x,y]) => W3.occ[l.face][ix(l,x,y)] = l.id); colliders(l); pivot.add(l.col); faces[l.face].dirty = true; return true; }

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
    if (a.type === 'out'){
      if (k > .06){ a.v = Math.min(a.v + dt*55, 20); a.s += a.v*dt; }
      while (a.ticks < a.ncell && a.s > a.edge0 + a.ticks){ C().tick(a.ticks + (a.step%5)*2, a.pan); a.ticks++; }
      if (!a.popped && a.s > a.edge0 + a.len*.9){ a.popped = true; const [x, y] = toScreen(a.exitP); C().onOut(a.step, a.pan, x, y, a.line.hue); }
      const P = a.P, c = P.ctx; c.clearRect(0, 0, P.c.width, P.c.height);
      const seg = sub(a.pts, a.s, a.s + a.len);
      const fade = Math.max(0, 1 - Math.max(0, a.s - a.edge0 - a.len) / 4);
      if (seg.length >= 2 && fade > 0){
        const tr = sub(a.pts, Math.max(0, a.s - 2.5), a.s + .2);
        if (tr.length >= 2){ c.save(); c.globalAlpha = .3*fade; c.lineCap = 'round'; c.strokeStyle = `hsl(${C().skinHS(a.line.hue)[0]},100%,72%)`; c.lineWidth = CPM*.22; c.beginPath(); px(tr, CPM, M).forEach(([x,y],j) => j ? c.lineTo(x,y) : c.moveTo(x,y)); c.stroke(); c.restore(); }
        c.globalAlpha = fade; C().draw2D(c, px(seg, CPM, M), a.line.hue, true, 1, false, CPM); c.globalAlpha = 1;
        P.tex.needsUpdate = true;
      } else { dropPlane(P); anims.splice(i,1); if (!a.popped){ a.popped = true; const [x, y] = toScreen(a.exitP); C().onOut(a.step, a.pan, x, y, a.line.hue); } C().checkWin(); }
    } else if (k > .4){ anims.splice(i,1); faces[a.line.face].dirty = true; }
  }
  faces.forEach((F, f) => { if (F.dirty || faceAnimated(f)) drawFace(f, now); });
  renderer.render(scene, camera);
}

window.L3D = { start, stop, resize, remaining, animating, hint, undo, redraw, levelFor, ready: true, get W3(){ return W3; }, rayInfo: l => rayInfo(l), tapLine: id => act(W3.lines[id]), pick: (x,y) => pick(x,y) };
window.dispatchEvent(new Event('l3d-ready'));
