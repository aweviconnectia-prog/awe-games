// Quai Pop · rendu 3D (three.js r160, copie locale dans vendor/, licence MIT).
// Caméra orthographique fixe inclinée : un point du sol (x, 0, z) exprimé en cases apparaît à l'écran en
// (ox + x·k, oy + z·k·K) — la même projection que la mise en page 2D, donc interface et sélection restent alignées.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

export const K = 0.64;                       // aplatissement du sol à l'écran = sin(élévation) ≈ 40°
const ELEV = Math.asin(K), CE = Math.cos(ELEV);

// ---------- textures dessinées (aucune image externe) ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function pavers(base, var1, grout, cols = 4, rows = 4, jitter = 18) {
  return (g, w, h) => { g.fillStyle = grout; g.fillRect(0, 0, w, h); const cw = w / cols, ch = h / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const off = (j % 2) * cw / 2;
      for (const dx of [0, -w]) { const x = i * cw + off + dx; const t = rnd();
        g.fillStyle = t < .5 ? base : var1; g.globalAlpha = 1; roundRect(g, x + 3, j * ch + 3, cw - 6, ch - 6, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,' + (0.06 + rnd() * 0.08) + ')'; roundRect(g, x + 6, j * ch + 5, cw - 16, ch * .35, 6); g.fill();
        g.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.05) + ')'; roundRect(g, x + 3, j * ch + ch * .6, cw - 6, ch * .37, 6); g.fill(); } } };
}
function planks(base, dark) {
  return (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const n = 8;
    for (let j = 0; j < n; j++) { const y = j * h / n; g.fillStyle = j % 2 ? 'rgba(120,70,30,.06)' : 'rgba(255,240,210,.05)'; g.fillRect(0, y, w, h / n);
      g.strokeStyle = dark; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      const cut = rnd() * w; g.beginPath(); g.moveTo(cut, y); g.lineTo(cut, y + h / n); g.stroke();
      g.strokeStyle = 'rgba(110,60,20,.12)'; g.lineWidth = 1; for (let k = 0; k < 3; k++) { const yy = y + (k + 1) * h / n / 4; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy - 2, w * .6, yy + 2, w, yy); g.stroke(); } } };
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------- thèmes ----------
export const THEMES = {
  riviera: { sun: 0xfff1d6, sunI: 2.3, hemi: [0xcfefff, 0xe8d6b0, 1.25], bg: '#7fd3ef',
    lower: '#f6ecd6', ground: pavers('#e8d7b4', '#e0cda8', '#c9b48c'), park: pavers('#b9b4ab', '#aea99f', '#8f8a80', 3, 3), curb: '#f7efdf', rail: '#fbf6ea', dash: '#ffffff', station: pavers('#e6d6b6', '#dccaa7', '#c3ad85', 6, 2) },
  sakura: { sun: 0xfff0e6, sunI: 2.1, hemi: [0xffe6ee, 0xcaa77a, 1.25], bg: '#f6d3dc',
    lower: '#7a4a2c', ground: pavers('#c9bca6', '#bfb19a', '#a8977c', 5, 5), park: planks('#e2bf8c', 'rgba(110,62,26,.35)'), curb: '#8a5a34', rail: '#c2412f', dash: '#fff7ea', station: pavers('#d9c9ae', '#cfbfa3', '#b39f80', 6, 2) },
  alpes: { sun: 0xffd2a8, sunI: 2.2, hemi: [0xd8e4ff, 0xb9c3d6, 1.3], bg: '#f3b487',
    lower: '#e9eef5', ground: pavers('#f4f7fb', '#eef2f8', '#dbe2ec'), park: pavers('#c6d0dc', '#bcc7d4', '#a3afbf', 3, 3), curb: '#ffffff', rail: '#7b5537', dash: '#ffffff', station: pavers('#d8c4a6', '#cfba9b', '#b59d7c', 6, 2) },
  neon: { sun: 0xbfb2ff, sunI: 1.3, hemi: [0x8c7bff, 0x2a1f55, 1.0], bg: '#130f33',
    lower: '#1d1934', ground: pavers('#231d4c', '#262052', '#18143a'), park: pavers('#2b2558', '#2f2960', '#1d184a', 3, 3), curb: '#3a3380', rail: '#ff6fd8', dash: '#a59cff', station: pavers('#2a2358', '#2d265e', '#1c173f', 6, 2) }
};

const SKIN = [0xf6cfa9, 0xdca47b, 0xb07650, 0x7d4b2f, 0xefd6bd, 0xc98d63];

export class Board3D {
  constructor(canvas, COLORS) {
    this.COLORS = COLORS;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.scene.add(this.hemi);
    const d = this.sun = new THREE.DirectionalLight(0xffffff, 2); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0006; d.shadow.normalBias = 0.02;
    this.scene.add(d, d.target);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.mats = new Map(); this.geos = {}; this.busMeshes = new Map(); this.dockMeshes = [];
  }
  // ---------- mise en page : k px par case, (ox, oy) coin haut-gauche du parking à l'écran ----------
  layout(o) {
    Object.assign(this, o); const { W, H, dpr, k, ox, oy } = o;
    this.r.setPixelRatio(dpr); this.r.setSize(W, H, false);
    const c = this.cam; c.left = -W / 2 / k; c.right = W / 2 / k; c.top = H / 2 / k; c.bottom = -H / 2 / k; c.updateProjectionMatrix();
    const T = new THREE.Vector3((W / 2 - ox) / k, 0, (H / 2 - oy) / (k * K));
    c.position.copy(T).add(new THREE.Vector3(0, Math.sin(ELEV), Math.cos(ELEV)).multiplyScalar(80)); c.lookAt(T);
    const s = this.sun; s.position.copy(T).add(new THREE.Vector3(-9, 22, 12)); s.target.position.copy(T);
    const sc = s.shadow.camera, ext = Math.max(W, H) / k * 0.75; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 80; sc.updateProjectionMatrix();
  }
  wx(px) { return (px - this.ox) / this.k; }          // écran → sol (x)
  wz(py) { return (py - this.oy) / (this.k * K); }    // écran → sol (z)
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H }; }

  mat(key, make) { let m = this.mats.get(key); if (!m) { m = make(); this.mats.set(key, m); } return m; }
  plastic(hex, o = {}) { return this.mat('p' + hex + JSON.stringify(o), () => new THREE.MeshPhysicalMaterial(Object.assign({ color: hex, roughness: .38, metalness: 0, clearcoat: .55, clearcoatRoughness: .25 }, o))); }
  matte(hex, o = {}) { return this.mat('m' + hex + JSON.stringify(o), () => new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: .85 }, o))); }
  rbox(w, h, d, r, seg = 3) { const k = [w, h, d, r, seg].map(v => +v.toFixed(3)).join(); return this.geos[k] || (this.geos[k] = new RoundedBoxGeometry(w, h, d, seg, r)); }
  mesh(geo, mat, x = 0, y = 0, z = 0, cast = true, recv = false) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; return m; }

  // ---------- un minibus-jouet : nez vers +x, centré, longueur L ----------
  makeBus(L, ck, world) {
    const g = new THREE.Group(), col = this.COLORS[ck].hex, th = THEMES[world], W = .74;
    const body = this.plastic(col), lowerHex = world === 'alpes' || world === 'riviera' ? th.lower : world === 'sakura' ? th.lower : th.lower;
    const lower = this.plastic(lowerHex, { clearcoat: world === 'sakura' ? .8 : .4 }), glass = this.mat('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x1b3550, roughness: .12, metalness: .1, clearcoat: 1 }));
    const dark = this.matte(0x1b2130, { roughness: .6 });
    // roues
    const wg = this.geos.wheel || (this.geos.wheel = new THREE.CylinderGeometry(.14, .14, .12, 20).rotateX(Math.PI / 2));
    const hub = this.geos.hub || (this.geos.hub = new THREE.CylinderGeometry(.06, .06, .125, 12).rotateX(Math.PI / 2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (L / 2 - .3), z = sz * (W / 2 - .07);
      g.add(this.mesh(wg, dark, x, .14, z)); g.add(this.mesh(hub, this.matte(0xd9dde4), x, .14, z * 1.01, false)); }
    // caisse basse (bicolore), bande vitrée, toit bombé
    g.add(this.mesh(this.rbox(L, .34, W, .12), world === 'neon' ? this.plastic(th.lower) : lower, 0, .31, 0));
    g.add(this.mesh(this.rbox(L - .1, .22, W - .06, .07), glass, 0, .55, 0));
    const n = Math.max(2, Math.round((L - .5) / .34)), step = (L - .5) / n;
    const post = this.rbox(.07, .22, W - .02, .02, 1), pm = world === 'riviera' ? lower : body;
    for (let i = 0; i <= n; i++) g.add(this.mesh(post, pm, -L / 2 + .2 + i * step - .05, .55, 0, false));
    g.add(this.mesh(this.rbox(L + .02, .22, W + .02, .11, 4), body, 0, .74, 0));
    // pare-brise et phares côté nez
    g.add(this.mesh(this.rbox(.08, .26, W - .14, .03, 2), glass, L / 2 - .01, .52, 0, false));
    const lg = this.geos.lamp || (this.geos.lamp = new THREE.SphereGeometry(.055, 12, 8));
    const lampM = this.mat('lamp' + world, () => new THREE.MeshStandardMaterial({ color: 0xfff6cf, emissive: world === 'neon' ? 0x7ff0ff : 0xffe7a0, emissiveIntensity: world === 'neon' ? 2.2 : .5 }));
    for (const z of [-.25, .25]) g.add(this.mesh(lg, lampM, L / 2 + .02, .3, z, false));
    const tail = this.mat('tail', () => new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0xff2a1a, emissiveIntensity: .35 }));
    for (const z of [-.27, .27]) g.add(this.mesh(this.rbox(.04, .07, .1, .015, 1), tail, -L / 2 - .005, .34, z, false));
    // détails de monde (jamais sur la flèche)
    if (world === 'sakura') { const fl = this.flower(); for (const sz of [-1, 1]) { const f = new THREE.Mesh(this.geos.flowerG, fl); f.position.set(-L / 2 + .32, .3, sz * (W / 2 + .006)); f.rotation.y = sz > 0 ? 0 : Math.PI; g.add(f); } }
    if (world === 'neon') { const st = this.mat('strip' + ck, () => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6 })); for (const sz of [-1, 1]) g.add(this.mesh(this.rbox(L - .3, .035, .02, .01, 1), st, 0, .17, sz * (W / 2 + .005), false)); }
    if (world === 'alpes') { const sn = this.matte(0xffffff, { roughness: .95 }); for (const sx of [-1, 1]) g.add(this.mesh(this.rbox(.1, .08, W - .1, .04, 2), sn, sx * (L / 2 + .02), .17, 0, false)); }
    // flèche blanche épaisse, cerclée de bleu nuit, couchée sur le toit
    g.add(this.arrow(Math.min(L * .66, 1.25)));
    g.userData = { L };
    return g;
  }
  flower() { if (!this.geos.flowerG) this.geos.flowerG = new THREE.CircleGeometry(.1, 20);
    return this.mat('flower', () => new THREE.MeshStandardMaterial({ transparent: true, roughness: .6, map: canvasTex(64, 64, (g) => {
      g.fillStyle = '#ffd3e0'; for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; g.beginPath(); g.ellipse(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 12, 9, a, 0, 7); g.fill(); }
      g.fillStyle = '#f2a33a'; g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fill(); }) })); }
  arrow(len) {
    const key = 'arrow' + len.toFixed(2); if (!this.geos[key]) {
      const sw = .2, hw = .52, hl = Math.min(len * .45, .36), s = new THREE.Shape();
      s.moveTo(-len / 2, -sw / 2); s.lineTo(len / 2 - hl, -sw / 2); s.lineTo(len / 2 - hl, -hw / 2); s.lineTo(len / 2, 0); s.lineTo(len / 2 - hl, hw / 2); s.lineTo(len / 2 - hl, sw / 2); s.lineTo(-len / 2, sw / 2); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: .04, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2 }).rotateX(-Math.PI / 2);
      const o = new THREE.Shape(); const e = .06; // contour foncé
      o.moveTo(-len / 2 - e, -sw / 2 - e); o.lineTo(len / 2 - hl - e * .4, -sw / 2 - e); o.lineTo(len / 2 - hl - e * .4, -hw / 2 - e * 1.6); o.lineTo(len / 2 + e * 1.8, 0); o.lineTo(len / 2 - hl - e * .4, hw / 2 + e * 1.6); o.lineTo(len / 2 - hl - e * .4, sw / 2 + e); o.lineTo(-len / 2 - e, sw / 2 + e); o.closePath();
      this.geos[key] = [geo, new THREE.ShapeGeometry(o).rotateX(-Math.PI / 2)]; }
    const g = new THREE.Group(), [a, o] = this.geos[key];
    const white = this.mat('arrowW', () => new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const navy = this.mat('arrowN', () => new THREE.MeshBasicMaterial({ color: 0x0f2340 }));
    const om = new THREE.Mesh(o, navy); om.position.y = .853; g.add(om);
    const am = new THREE.Mesh(a, white); am.position.y = .855; g.add(am);
    return g;
  }

  // ---------- voyageurs (instanciés) ----------
  crowd(list, world) {   // list : [{x, z, color(hex), skin, s}]
    const g = new THREE.Group(); const n = list.length; if (!n) return g;
    const bodyG = new THREE.CapsuleGeometry(.15, .16, 4, 12), headG = new THREE.SphereGeometry(.165, 16, 12);
    const body = new THREE.InstancedMesh(bodyG, new THREE.MeshPhysicalMaterial({ roughness: .45, clearcoat: .4 }), n);
    const head = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ roughness: world === 'sakura' ? .5 : .6 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    const acc = [];
    list.forEach((o, i) => { const s = o.s;
      m.compose(p.set(o.x, s * .31, o.z), q, sc.set(s, s, s)); body.setMatrixAt(i, m); body.setColorAt(i, c.set(o.color));
      m.compose(p.set(o.x, s * .72, o.z), q, sc.set(s, s, s)); head.setMatrixAt(i, m); head.setColorAt(i, c.set(world === 'sakura' ? 0xf1d3a8 : world === 'neon' ? 0x2a2350 : SKIN[o.skin % SKIN.length]));
      acc.push(o); });
    body.castShadow = head.castShadow = true; g.add(body, head);
    // accessoires : lunettes (Riviera), chignon (Sakura), bonnet (Alpes), visière lumineuse (Néon) ; yeux
    const mk = (geo, mat, f) => { const im = new THREE.InstancedMesh(geo, mat, n); acc.forEach((o, i) => { const r = f(o); m.compose(p.set(o.x + r[0] * o.s, r[1] * o.s, o.z + r[2] * o.s), q, sc.set(o.s * (r[3] || 1), o.s * (r[4] || 1), o.s * (r[5] || 1))); im.setMatrixAt(i, m); if (r[6] != null) im.setColorAt(i, c.set(r[6])); }); g.add(im); return im; };
    if (world === 'riviera') { mk(new THREE.BoxGeometry(.27, .07, .05), new THREE.MeshStandardMaterial({ color: 0x10161f, roughness: .2 }), () => [0, .73, .14]);
      mk(new THREE.CylinderGeometry(.13, .2, .1, 16), new THREE.MeshPhysicalMaterial({ roughness: .5, clearcoat: .3 }), o => [0, .86, -.01, 1, 1, 1, o.color]);
      mk(new THREE.SphereGeometry(.13, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ roughness: .5, clearcoat: .3 }), o => [0, .89, -.01, 1, 1, 1, o.color]); }
    else { const eye = new THREE.SphereGeometry(.026, 8, 6), em = new THREE.MeshBasicMaterial({ color: world === 'neon' ? 0x7ff0ff : 0x1d140f });
      mk(eye, em, () => [-.055, .72, .15]); mk(eye, em, () => [.055, .72, .15]); }
    if (world === 'sakura') mk(new THREE.SphereGeometry(.172, 14, 10, 0, Math.PI * 2, 0, Math.PI * .34), new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: .5 }), () => [0, .725, -.02]);
    if (world === 'sakura') { mk(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1c1410 }), () => [0, .9, -.05]); mk(new THREE.TorusGeometry(.075, .028, 8, 16).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ roughness: .4, clearcoat: .6 }), o => [0, .88, -.05, 1, 1, 1, o.color]); }
    if (world === 'alpes') { mk(new THREE.SphereGeometry(.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * .5), new THREE.MeshStandardMaterial({ roughness: .9 }), o => [0, .77, 0, 1, 1, 1, o.color]);
      mk(new THREE.SphereGeometry(.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), () => [0, .95, 0]); }
    if (world === 'neon') mk(new THREE.BoxGeometry(.26, .06, .04), new THREE.MeshStandardMaterial({ color: 0x7ff0ff, emissive: 0x7ff0ff, emissiveIntensity: 1.8 }), () => [0, .72, .16]);
    return g;
  }

  // ---------- construction de la scène d'un niveau ----------
  build(o) {   // o : {level, P, world, R, slots, dock:[{id,load}|null], present:[ids], queue:[colors], pos, walkers:[{color, t}], sym}
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    this.busMeshes.clear(); this.dockMeshes = [];
    const th = THEMES[o.world], W = this.W, H = this.H, R = o.R, P = o.P, [gw, gh] = o.level.grid;
    seed = o.level.id * 31 + 7;
    this.scene.background = new THREE.Color(th.bg);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.sun.color.set(th.sun); this.sun.intensity = th.sunI;
    const add = (...m) => { m.forEach(x => this.root.add(x)); };
    const x0 = this.wx(-20), x1 = this.wx(W + 20), zTop = this.wz(-H * .4), zBot = this.wz(H * 1.3);
    // sol général
    const plane = (x, z, w, d, tex, rep, y = 0, extra = {}) => { const t = tex.clone ? tex : tex; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial(Object.assign({ roughness: .9 }, typeof tex === 'string' ? { color: tex } : { map: tex }, extra))); m.position.set(x, y, z); m.receiveShadow = true; return m; };
    const tex = (draw, rx, ry, size = 256) => canvasTex(size, size, draw, [rx, ry]);
    add(plane((x0 + x1) / 2, (zTop + zBot) / 2, x1 - x0, zBot - zTop, tex(th.ground, (x1 - x0) / 2, (zBot - zTop) / 2), 0, -.02));
    // station (promenade) + quai
    const zSt0 = this.wz(R.st.y + R.st.h * .08), zSt1 = this.wz(R.st.y + R.st.h), zQ1 = this.wz(R.q.y + R.q.h);
    add(plane((x0 + x1) / 2, (zSt0 + zQ1) / 2, x1 - x0, zQ1 - zSt0, tex(th.station, (x1 - x0) / 3, (zQ1 - zSt0) / 1.5), 0, -.01));
    // parking : sol propre + bordure en relief
    const pad = .22, pw = gw + 2 * pad, pd = gh + 2 * pad;
    add(plane(gw / 2, gh / 2, gw + .1, gh + .1, tex(th.park, gw / 1.5, gh / 1.5), 0, .005));
    const curb = this.plastic(th.curb, { clearcoat: .1, roughness: .7 });
    const cb = (x, z, w, d) => { const m = this.mesh(this.rbox(w, .16, d, .06, 2), curb, x, .06, z, true, true); add(m); };
    cb(gw / 2, -pad / 2 - .05, pw + .1, pad); cb(gw / 2, gh + pad / 2 + .05, pw + .1, pad); cb(-pad / 2 - .05, gh / 2, pad, pd); cb(gw + pad / 2 + .05, gh / 2, pad, pd);
    // décor du monde
    DECOR[o.world].call(this, { add, plane, tex, x0, x1, zTop, zBot, zSt0, zSt1, zQ1, gw, gh, R, th });
    // places du quai : pointillés
    const n = P.bays, qx = W * .06, qw = W * .88, sw = qw / n, zQ = this.wz(R.q.y + R.q.h * .55);
    const slotW = sw * .9 / this.k, slotD = R.q.h * .78 / (this.k * K);
    const dash = canvasTex(256, 128, (g, w, h) => { g.strokeStyle = th.dash; g.lineWidth = 9; g.setLineDash([22, 14]); roundRect(g, 8, 8, w - 16, h - 16, 26); g.stroke(); });
    const busScale = Math.min((sw * 1.02 / this.k) / 2.74, (R.q.h * .9 / this.k) / (.74 * K + .95 * Math.sqrt(1 - K * K)));
    this.slotPos = [];
    for (let i = 0; i < n; i++) { const cx = this.wx(qx + sw * (i + .5));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(slotW, slotD).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dash, transparent: true, opacity: .9 })); m.position.set(cx, .012, zQ); add(m);
      this.slotPos.push({ x: cx, z: zQ, s: busScale }); }
    // bus du parking
    for (const id of o.present) { const b = P.buses[id], L = b.len - .26, g = this.makeBus(L, b.color, o.world);
      const horiz = b.dir === 'E' || b.dir === 'O';
      g.position.set(horiz ? b.x + b.len / 2 : b.x + .5, 0, horiz ? b.y + .5 : b.y + b.len / 2);
      g.rotation.y = { E: 0, O: Math.PI, S: -Math.PI / 2, N: Math.PI / 2 }[b.dir];
      g.traverse(m => { if (m.isMesh) m.castShadow = true; });
      add(g); this.busMeshes.set(id, g); }
    // bus à quai (nez vers la gauche, comme sur la planche)
    o.dock.forEach((d, i) => { if (!d) return; const b = P.buses[d.id], g = this.makeBus(b.len - .26, b.color, o.world), sp = this.slotPos[i];
      g.scale.setScalar(sp.s); g.position.set(sp.x, 0, sp.z); g.rotation.y = Math.PI; add(g); this.dockMeshes[i] = g; });
    // foule dense en U
    const people = this.crowdLayout(o, R);
    add(this.crowd(people, o.world));
  }
  // Circuit en U sur le quai piéton : tête de file en bas à gauche, côté embarquement.
  crowdLayout(o, R) {
    const W = this.W, k = this.k, pS = Math.max(16, Math.min(30, R.st.h * .2)), ab = 2, sp = pS * .82;
    const lane = ab * sp, top = R.st.y + R.st.h * .14 + lane / 2, bot = R.st.y + R.st.h - lane / 2 - 4;
    const left = W * .05 + lane / 2, right = W * .95 - lane / 2, rad = Math.min(lane * .9, (bot - top) / 2);
    // contour arrondi : départ en bas au centre-gauche, vers la gauche, on monte, on traverse, on redescend
    const pts = []; const push = (x, y) => pts.push([x, y]);
    const start = W * .42;
    for (let x = start; x > left + rad; x -= 1) push(x, bot);
    for (let a = 0; a <= 90; a += 3) push(left + rad - Math.sin(a * Math.PI / 180) * rad, bot - rad + Math.cos(a * Math.PI / 180) * rad);
    for (let y = bot - rad; y > top + rad; y -= 1) push(left, y);
    for (let a = 0; a <= 90; a += 3) push(left + rad - Math.cos(a * Math.PI / 180) * rad, top + rad - Math.sin(a * Math.PI / 180) * rad);
    for (let x = left + rad; x < right - rad; x += 1) push(x, top);
    for (let a = 0; a <= 90; a += 3) push(right - rad + Math.sin(a * Math.PI / 180) * rad, top + rad - Math.cos(a * Math.PI / 180) * rad);
    for (let y = top + rad; y < bot - rad; y += 1) push(right, y);
    for (let a = 0; a <= 90; a += 3) push(right - rad + Math.cos(a * Math.PI / 180) * rad, bot - rad + Math.sin(a * Math.PI / 180) * rad);
    for (let x = right - rad; x > W * .62; x -= 1) push(x, bot);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const at = d => { let i = cum.findIndex(v => v >= d); if (i < 1) i = 1; const t = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      const a = pts[i - 1], b = pts[i]; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, nx: -(b[1] - a[1]), ny: b[0] - a[0] }; };
    const out = [], rowGap = pS * .72, s = pS / k / .42, rows = Math.floor(cum[cum.length - 1] / rowGap);
    for (let i = o.pos; i < o.queue.length; i++) { const j = i - o.pos, row = Math.floor(j / ab), lanePos = j % ab; if (row >= rows) break;
      const p = at(row * rowGap + rowGap * .5), nl = Math.hypot(p.nx, p.ny) || 1, off = (lanePos - (ab - 1) / 2) * sp;
      const jit = (((i * 9301 + 49297) % 233280) / 233280 - .5) * pS * .12;
      out.push({ x: this.wx(p.x + p.nx / nl * off + jit), z: this.wz(p.y + p.ny / nl * off), color: this.COLORS[o.queue[i]].hex, skin: (i * 7 + 3) % 6, s }); }
    this.headPx = at(rowGap * .5);
    return out;
  }
  render() { this.r.render(this.scene, this.cam); }
}

// ---------- décors par monde (bordures uniquement : rien entre les bus) ----------
function palm(self, x, z, h, lean = .15) {
  const g = new THREE.Group(), trunk = self.matte(0xa0703f, { roughness: .9 });
  for (let i = 0; i < 6; i++) { const m = self.mesh(new THREE.CylinderGeometry(.09 - i * .006, .11 - i * .006, h / 6, 8), trunk, lean * i * h / 6, h / 12 + i * h / 6, 0); m.rotation.z = -lean * .5; g.add(m); }
  const leaf = self.plastic(0x3fa75a, { clearcoat: .2, roughness: .6 });
  for (let i = 0; i < 7; i++) { const l = self.mesh(new THREE.SphereGeometry(.5, 10, 6), leaf, 0, 0, 0); l.scale.set(1.25, .12, .34); const a = i * Math.PI * 2 / 7;
    l.position.set(lean * h + Math.cos(a) * .5, h + .02 - .1, Math.sin(a) * .5); l.rotation.set(0, -a, -.35); g.add(l); }
  g.add(self.mesh(new THREE.SphereGeometry(.13, 10, 8), self.matte(0x7a4a24), lean * h, h, 0));
  g.position.set(x, 0, z); return g;
}
function sakuraTree(self, x, z, h, r) {
  const g = new THREE.Group(); g.add(self.mesh(new THREE.CylinderGeometry(.08, .14, h, 8), self.matte(0x5d3a28), 0, h / 2, 0));
  const pinks = [0xffc4d6, 0xffadc7, 0xffd9e5, 0xf89bb8];
  for (let i = 0; i < 9; i++) { const m = self.mesh(new THREE.IcosahedronGeometry(r * (.45 + rnd() * .3), 1), self.matte(pinks[i % 4], { roughness: .75, flatShading: true }), (rnd() - .5) * r * 1.4, h + (rnd() - .2) * r * .7, (rnd() - .5) * r * 1.0); g.add(m); }
  g.position.set(x, 0, z); return g;
}
function lantern(self, x, y, z, s = 1) {
  const g = new THREE.Group(); const m = self.mat('lant', () => new THREE.MeshStandardMaterial({ color: 0xe8352a, emissive: 0xff5a2a, emissiveIntensity: .55, roughness: .5 }));
  const b = self.mesh(new THREE.SphereGeometry(.16 * s, 14, 10), m, 0, 0, 0, false); b.scale.y = 1.25; g.add(b);
  for (const yy of [-.2, .2]) g.add(self.mesh(new THREE.CylinderGeometry(.08 * s, .08 * s, .04 * s, 12), self.matte(0x2a1a12), 0, yy * s, 0, false));
  g.position.set(x, y, z); return g;
}
function railing(self, add, xa, xb, z, gap, color) {
  const m = self.plastic(color, { clearcoat: .2, roughness: .5 }), post = new THREE.CylinderGeometry(.04, .045, .34, 8);
  for (let x = xa; x <= xb; x += .55) { if (gap && x > gap[0] && x < gap[1]) continue; add(self.mesh(post, m, x, .17, z)); }
  const seg = (a, b) => { const r = self.mesh(new THREE.CylinderGeometry(.035, .035, b - a, 8).rotateZ(Math.PI / 2), m, (a + b) / 2, .33, z); add(r); };
  if (gap) { seg(xa, gap[0]); seg(gap[1], xb); } else seg(xa, xb);
}
const DECOR = {
  riviera(o) {
    const { add, plane, x0, x1, zTop, zSt0, zQ1, gw, gh, R } = o, self = this;
    // mer en haut et en bas, plage
    const sea = canvasTex(256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2c9fd7'); gr.addColorStop(1, '#55c6e8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h; g.beginPath(); g.arc(x, y, 10, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } }, [2, 1]);
    const zSea = zSt0 - .25; add(plane((x0 + x1) / 2, (zTop + zSea) / 2, x1 - x0, zSea - zTop, sea, 0, -.05, { roughness: .25, metalness: .1 }));
    add(self.mesh(self.rbox(x1 - x0, .18, .22, .06, 2), self.plastic(0xf4ecdc, { clearcoat: .1 }), (x0 + x1) / 2, .05, zSea));
    // voilier
    const boat = new THREE.Group(); boat.add(self.mesh(self.rbox(1.1, .22, .4, .1), self.plastic(0x8a5533), 0, .1, 0));
    const sail = new THREE.Shape(); sail.moveTo(0, 0); sail.lineTo(.6, 0); sail.lineTo(0, 1.1); sail.closePath();
    const sm = new THREE.Mesh(new THREE.ShapeGeometry(sail), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide })); sm.position.set(.02, .24, 0); boat.add(sm);
    const s2 = new THREE.Mesh(new THREE.ShapeGeometry(sail), new THREE.MeshStandardMaterial({ color: 0xff5855, side: THREE.DoubleSide })); s2.scale.set(-.7, .85, 1); s2.position.set(-.02, .24, 0); boat.add(s2);
    boat.position.set(this.wx(this.W * .82), 0, zSea - 1.2); add(boat);
    // maison blanche et bougainvilliers en haut à gauche
    const hx = this.wx(this.W * .08), hz = zSea - .9;
    add(self.mesh(self.rbox(1.6, 1.1, 1.1, .08), self.matte(0xffffff, { roughness: .7 }), hx, .55, hz - .3));
    add(self.mesh(self.rbox(1.75, .14, 1.25, .05), self.matte(0xd9714a), hx, 1.15, hz - .3));
    add(self.mesh(self.rbox(.28, .5, .04, .04, 1), self.matte(0x2f7fc4), hx + .2, .25, hz + .26));
    for (let i = 0; i < 8; i++) add(self.mesh(new THREE.IcosahedronGeometry(.18 + rnd() * .1, 1), self.matte([0xff5fa2, 0xff86bb, 0xe8467f][i % 3], { flatShading: true }), hx + .9 + rnd() * .9, .2 + rnd() * .5, hz + .1 + rnd() * .3));
    // rambarde entre la foule et le quai, avec une ouverture côté tête de file
    const zr = this.wz(R.st.y + R.st.h - 2), gx = this.wx(this.W * .16);
    railing(self, add, this.wx(4), this.wx(this.W - 4), zr, [gx - .5, gx + .55], 0xfbf6ea);
    // plage, parasol, château de sable, palmiers
    const zB = gh + .5; const sand = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#f2dba8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(160,120,60,' + rnd() * .15 + ')'; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }, [6, 3]);
    add(plane((x0 + x1) / 2, zB + 2, x1 - x0, 3.2, sand, 0, -.012));
    add(plane((x0 + x1) / 2, zB + 5.5, x1 - x0, 4, sea, 0, -.015, { roughness: .25 }));
    const para = new THREE.Group(); para.add(self.mesh(new THREE.CylinderGeometry(.03, .03, 1.1, 8), self.matte(0xffffff), 0, .55, 0));
    const stripes = canvasTex(256, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff4f4c'; g.fillRect(i * w / 8, 0, w / 8, h); } });
    para.add(self.mesh(new THREE.ConeGeometry(.75, .35, 16, 1, true), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: .6 }), 0, 1.15, 0));
    para.position.set(-.7, 0, zB + 1.4); add(para);
    const castle = new THREE.Group(); const sm2 = self.matte(0xe6c487, { roughness: 1 });
    castle.add(self.mesh(self.rbox(.7, .3, .5, .05), sm2, 0, .15, 0)); for (const dx of [-.28, .28]) castle.add(self.mesh(new THREE.CylinderGeometry(.12, .14, .45, 10), sm2, dx, .22, 0)), castle.add(self.mesh(new THREE.ConeGeometry(.14, .2, 10), sm2, dx, .55, 0));
    castle.position.set(gw + .4, 0, zB + 1.3); add(castle);
    add(palm(self, -1.25, gh + .9, 1.9, -.12)); add(palm(self, gw + 1.25, gh + 1.1, 2.0, .12)); add(palm(self, gw + 1.1, zSt0 - .1, 1.6, -.1));
  },
  sakura(o) {
    const { add, plane, x0, x1, zTop, zSt0, gw, gh, R } = o, self = this;
    // gare japonaise au fond : façade claire, piliers rouges, toit sombre
    const zG = zSt0 - .45, w = x1 - x0 - 1.2, cx = (x0 + x1) / 2;
    add(self.mesh(self.rbox(w, 1.0, .9, .04), self.matte(0xf6efe2, { roughness: .8 }), cx, .5, zG - .55));
    for (let x = x0 + 1.2; x < x1 - 1; x += 1.1) add(self.mesh(self.rbox(.12, 1.05, .12, .03, 1), self.plastic(0xc2412f, { clearcoat: .2 }), x, .52, zG - .08));
    const shoji = canvasTex(128, 64, (g, ww, hh) => { g.fillStyle = '#fff6e6'; g.fillRect(0, 0, ww, hh); g.strokeStyle = '#7b4a2a'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * ww / 8, 0); g.lineTo(i * ww / 8, hh); g.stroke(); } for (let j = 0; j <= 3; j++) { g.beginPath(); g.moveTo(0, j * hh / 3); g.lineTo(ww, j * hh / 3); g.stroke(); } }, [Math.round(w / 1.6), 1]);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w - .2, .6), new THREE.MeshStandardMaterial({ map: shoji, roughness: .8 })); sh.position.set(cx, .5, zG - .09); add(sh);
    const roof = self.mesh(new THREE.CylinderGeometry(.55, 1.2, .65, 4, 1).rotateY(Math.PI / 4), self.matte(0x3b4256, { roughness: .6 }), cx, 1.3, zG - .6); roof.scale.set((w + 1) / 1.7, 1, .9); add(roof);
    add(self.mesh(self.rbox(w + .6, .08, 1.5, .03), self.plastic(0xc2412f), cx, 1.0, zG - .5));
    for (let x = x0 + 1.7; x < x1 - 1; x += 2.2) add(lantern(self, x, .78, zG + .05, 1));
    // rambarde rouge entre la foule et le quai
    const zr = this.wz(R.st.y + R.st.h - 2), gx = this.wx(this.W * .16);
    railing(self, add, this.wx(4), this.wx(this.W - 4), zr, [gx - .5, gx + .55], 0xc2412f);
    // cerisiers, étang aux carpes, pont rouge, lanterne de pierre
    add(sakuraTree(self, -1.2, zSt0 - .2, 1.4, .8)); add(sakuraTree(self, gw + 1.3, gh + .9, 1.4, .8)); add(sakuraTree(self, -1.2, gh + 1.0, 1.3, .8));
    const zB = gh + .6;
    const pond = canvasTex(256, 128, (g, ww, hh) => { const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#5fb7b4'); gr.addColorStop(1, '#3f9a9e'); g.fillStyle = gr; g.fillRect(0, 0, ww, hh);
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(rnd() * ww, rnd() * hh, 14, 5, 0, 0, 7); g.stroke(); } });
    add(plane(gw / 2, zB + 1.9, gw + 3, 2.6, pond, 0, -.01, { roughness: .2, metalness: .1 }));
    for (let i = 0; i < 7; i++) add(self.mesh(new THREE.CylinderGeometry(.18 + rnd() * .1, .2, .02, 14), self.matte(0x5aa040), .4 + rnd() * (gw - .8), .01, zB + 1.2 + rnd() * 1.4, false));
    for (let i = 0; i < 3; i++) { const koi = self.mesh(new THREE.CapsuleGeometry(.07, .22, 4, 8).rotateZ(Math.PI / 2), self.plastic(i % 2 ? 0xff8a2a : 0xffffff), 1 + i * 1.6, .02, zB + 1.6 + (i % 2) * .5, false); koi.rotation.y = rnd() * 3; add(koi); }
    const bridge = self.mesh(new THREE.TorusGeometry(1.0, .09, 8, 24, Math.PI), self.plastic(0xc8352a), gw - .4, 0, zB + 2.1); add(bridge);
    for (let i = 0; i < 4; i++) add(self.mesh(new THREE.DodecahedronGeometry(.25 + rnd() * .2, 0), self.matte(0x8d8f93, { flatShading: true }), -.5 + rnd() * .8, .12, zB + .6 + rnd() * 2));
    const sl = new THREE.Group(); const st = self.matte(0x9c9a94, { roughness: .9 });
    sl.add(self.mesh(self.rbox(.3, .5, .3, .03), st, 0, .25, 0)); sl.add(self.mesh(self.rbox(.38, .25, .38, .04), st, 0, .62, 0)); sl.add(self.mesh(new THREE.ConeGeometry(.34, .25, 4).rotateY(Math.PI / 4), st, 0, .88, 0));
    sl.position.set(gw + .75, 0, gh + .3); add(sl);
  },
  alpes(o) { const { add, gw, gh, zSt0 } = o, self = this;
    for (const [x, z, h] of [[-.8, gh * .3, 1.3], [gw + .8, gh * .7, 1.5], [-.9, gh + .8, 1.2], [gw + .9, zSt0 - .2, 1.1]]) { const g = new THREE.Group();
      for (let i = 0; i < 3; i++) { g.add(self.mesh(new THREE.ConeGeometry(.5 - i * .12, .6, 8), self.matte(0x2c5a4a, { flatShading: true }), 0, .45 + i * .35, 0)); g.add(self.mesh(new THREE.ConeGeometry(.22 - i * .05, .2, 8), self.matte(0xffffff), 0, .7 + i * .35, 0)); }
      g.position.set(x, 0, z); g.scale.setScalar(h); add(g); } },
  neon(o) { const { add, gw, gh } = o, self = this;
    for (const [x, col] of [[-.4, 0xff6fd8], [gw + .4, 0x7ff0ff]]) add(self.mesh(new THREE.CylinderGeometry(.04, .04, gh, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2 }), x, .2, gh / 2, false)); }
};
