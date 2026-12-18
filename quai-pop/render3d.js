// Quai Pop · rendu 3D (three.js r160, copie locale dans vendor/, licence MIT).
// Caméra orthographique fixe inclinée : un point du sol (x, 0, z) exprimé en cases apparaît à l'écran en
// (ox + x·k, oy + z·k·K) — la même projection que la sélection au doigt, qui reste donc exacte.
// Ce module ne connaît aucune règle : il affiche l'état « vu » (V) que game.js anime à partir des événements du moteur.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

export const K = Math.sin(Math.PI / 3);                  // plongée à 60° : aplatissement du sol à l'écran = sin(60°)
const ELEV = Math.asin(K), CE = Math.cos(ELEV);
export const BUS_H = 0.95, LIFT = BUS_H * CE;            // hauteur d'un bus, et sa hauteur à l'écran en cases
export const BUS_W = 0.74, BUS_GAP = 0.26;               // largeur (≤ 90 % de la voie) et jeu aux extrémités

// ---------- ambiances : même style partout, teinté par monde ----------
export const WORLDS = {
  riviera: { bg: '#79c24f', grass: '#7cc657', floor: '#cdd6e4', quay: '#5e6880', slot: '#6f7a96', track: '#5d6474', wall: '#ffffff', sun: 0xfff3dc, sunI: 2.6, hemi: [0xe6f6ff, 0x9fb88a, .75], prop: 'palm', lower: '#f6ecd6' },
  sakura: { bg: '#8fca6a', grass: '#93cd6f', floor: '#dfd4c4', quay: '#686172', slot: '#7a7286', track: '#6a6170', wall: '#ffffff', sun: 0xfff0e8, sunI: 2.5, hemi: [0xfff0f4, 0xb0a07a, .75], prop: 'cherry', lower: '#7a4a2c' },
  alpes: { bg: '#e9f0f8', grass: '#eef3fa', floor: '#c6d1df', quay: '#57627a', slot: '#68748f', track: '#5a6478', wall: '#dfe7f2', sun: 0xffe2c4, sunI: 2.5, hemi: [0xdfe9ff, 0xb9c3d6, .8], prop: 'pine', lower: '#e9eef5' },
  neon: { bg: '#241c58', grass: '#2a2163', floor: '#35306a', quay: '#1b173f', slot: '#2c2766', track: '#1b1642', wall: '#7ff0ff', sun: 0xd7ccff, sunI: 1.9, hemi: [0xb8a8ff, 0x3a2f80, 1.1], prop: 'neonpost', lower: '#262046' }
};
export const FLY = 64;   // voyageurs en saut affichés en même temps, au plus
const tint = (hex, f) => { const c = new THREE.Color(hex); return f > 0 ? c.lerp(new THREE.Color(0xffffff), f) : c.multiplyScalar(1 + f); };

export class Board3D {
  constructor(canvas, COLORS) {
    this.COLORS = COLORS;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.localClippingEnabled = true;
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping;   // couleurs vives, sans désaturation
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();   // reflets doux de studio
    this.spr = new Map(); this.lastT = 0;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.scene.add(this.hemi);
    const d = this.sun = new THREE.DirectionalLight(0xffffff, 2); d.castShadow = true; d.shadow.mapSize.set(1536, 1536); d.shadow.radius = 3; d.shadow.bias = -0.0005; d.shadow.normalBias = 0.03;
    this.scene.add(d, d.target);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.mats = new Map(); this.geos = {};
  }
  dispose() { this.r.dispose(); }

  // ---------- caméra : k px par case, (ox, oy) = coin haut-gauche du parking à l'écran ----------
  layout(o) {
    Object.assign(this, o); const { W, H, dpr, k, ox, oy } = o;
    this.r.setPixelRatio(Math.min(dpr, 2)); this.r.setSize(W, H, false);
    const c = this.cam; c.left = -W / 2 / k; c.right = W / 2 / k; c.top = H / 2 / k; c.bottom = -H / 2 / k; c.updateProjectionMatrix();
    const T = new THREE.Vector3((W / 2 - ox) / k, 0, (H / 2 - oy) / (k * K));
    c.position.copy(T).add(new THREE.Vector3(0, Math.sin(ELEV), Math.cos(ELEV)).multiplyScalar(80)); c.lookAt(T);
    const s = this.sun; s.position.copy(T).add(new THREE.Vector3(-8, 20, 9)); s.target.position.copy(T);
    const sc = s.shadow.camera, ext = Math.max(W, H) / k * .78; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 80; sc.updateProjectionMatrix();
  }
  wx(px) { return (px - this.ox) / this.k; }
  wz(py) { return (py - this.oy) / (this.k * K); }
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H }; }

  mat(key, make) { let m = this.mats.get(key); if (!m) { m = make(); this.mats.set(key, m); } return m; }
  plastic(hex, o = {}) { return this.mat('p' + hex + JSON.stringify(o), () => new THREE.MeshPhysicalMaterial(Object.assign({ color: hex, roughness: .38, metalness: 0, clearcoat: .5, clearcoatRoughness: .28, envMapIntensity: .22 }, o))); }
  matte(hex, o = {}) { return this.mat('m' + hex + JSON.stringify(o), () => new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: .85, envMapIntensity: .12 }, o))); }
  rbox(w, h, d, r, seg = 4) { const k = [w, h, d, r, seg].map(v => +(+v).toFixed(3)).join(); return this.geos[k] || (this.geos[k] = new RoundedBoxGeometry(w, h, d, seg, r)); }
  mesh(geo, mat, x = 0, y = 0, z = 0, cast = true, recv = false) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; return m; }

  // ---------- minibus : nez vers +x, centré ----------
  makeBus(L, ck, world) {
    const out = new THREE.Group(), chassis = new THREE.Group(), g = new THREE.Group(), col = this.COLORS[ck].hex, th = WORLDS[world], W = BUS_W;
    const body = this.plastic(col), lower = world === 'neon' ? this.plastic(th.lower) : this.plastic(tint(col, -.18).getHex());
    const glass = this.mat('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x1a2d45, roughness: .07, metalness: .2, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.1 }));
    const dark = this.matte(0x1a1f2b, { roughness: .6 }), rim = this.matte(0xdfe4ea, { roughness: .4 });
    const wg = this.geos.wheel || (this.geos.wheel = new THREE.CylinderGeometry(.13, .13, .1, 20).rotateX(Math.PI / 2));
    const hub = this.geos.hub || (this.geos.hub = new THREE.CylinderGeometry(.055, .055, .105, 12).rotateX(Math.PI / 2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (L / 2 - .3), z = sz * (W / 2 - .05);
      chassis.add(this.mesh(wg, dark, x, .13, z)); chassis.add(this.mesh(hub, rim, x, .13, z * 1.02, false)); }
    g.add(this.mesh(this.rbox(L, .3, W, .1), lower, 0, .27, 0));                       // bas de caisse
    g.add(this.mesh(this.rbox(L - .04, .26, W - .02, .09), body, 0, .5, 0));          // caisse
    g.add(this.mesh(this.rbox(L - .16, .17, W + .012, .05, 2), glass, -.02, .6, 0, false)); // rangée de vitres
    const n = Math.max(2, Math.round((L - .55) / .36)), step = (L - .55) / n, post = this.rbox(.06, .17, W + .02, .02, 1);
    for (let i = 1; i < n; i++) g.add(this.mesh(post, body, -L / 2 + .3 + i * step, .6, 0, false));
    g.add(this.mesh(this.rbox(L - .02, .17, W, .085, 4), body, 0, .82, 0));          // toit bombé
    g.add(this.mesh(this.rbox(.07, .3, W - .1, .03, 2), glass, L / 2 - .015, .58, 0, false)); // pare-brise
    const lg = this.geos.lamp || (this.geos.lamp = new THREE.SphereGeometry(.05, 12, 8));
    const lampM = this.mat('lamp' + world, () => new THREE.MeshStandardMaterial({ color: 0xfff6cf, emissive: world === 'neon' ? 0x7ff0ff : 0xffe7a0, emissiveIntensity: world === 'neon' ? 2.2 : .5 }));
    for (const z of [-.24, .24]) g.add(this.mesh(lg, lampM, L / 2 + .01, .3, z, false));
    const tail = this.mat('tail', () => new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0xff2a1a, emissiveIntensity: .35 }));
    for (const z of [-.26, .26]) g.add(this.mesh(this.rbox(.04, .07, .1, .015, 1), tail, -L / 2 - .005, .32, z, false));
    if (world === 'neon') { const st = this.mat('strip' + ck, () => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.5 })); for (const sz of [-1, 1]) g.add(this.mesh(this.rbox(L - .3, .03, .02, .01, 1), st, 0, .16, sz * (W / 2 + .004), false)); }
    if (world === 'sakura') { const f = this.flower(); for (const sz of [-1, 1]) { const m = new THREE.Mesh(this.geos.flowerG, f); m.position.set(-L / 2 + .3, .4, sz * (W / 2 + .007)); m.rotation.y = sz > 0 ? 0 : Math.PI; g.add(m); } }
    g.add(this.arrow(Math.min(L * .64, 1.2)));
    const caisse = this.compact(g); caisse.name = 'body';
    out.add(this.compact(chassis), caisse, this.blob(L + .3, W + .3));
    out.userData.body = caisse;
    return out;
  }
  // ombre de contact douce (occlusion au sol), partagée par tous les objets
  blob(w, d) { const m = new THREE.Mesh(this.geos.blobG || (this.geos.blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), this.mat('blob', () => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 10, 64, 64, 62);
      gr.addColorStop(0, 'rgba(20,28,45,.55)'); gr.addColorStop(.55, 'rgba(20,28,45,.28)'); gr.addColorStop(1, 'rgba(20,28,45,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }); }));
    m.scale.set(w, 1, d); m.position.y = .006; m.renderOrder = -1; return m; }
  // Fusionne les pièces d'un groupe qui partagent un matériau : ~7 appels de dessin par bus au lieu de ~25.
  compact(g) {
    const byMat = new Map(); g.updateMatrixWorld(true);
    g.traverse(m => { if (!m.isMesh) return; const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      (byMat.get(m.material) || byMat.set(m.material, []).get(m.material)).push({ geo, cast: m.castShadow }); });
    const out = new THREE.Group();
    for (const [mat, list] of byMat) { const merged = mergeGeometries(list.map(x => x.geo), false); list.forEach(x => x.geo.dispose());
      const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = list.some(x => x.cast); mesh.receiveShadow = false; out.add(mesh); }
    return out;
  }
  flower() { if (!this.geos.flowerG) this.geos.flowerG = new THREE.CircleGeometry(.09, 20);
    return this.mat('flower', () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#ffe0ea'; for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; g.beginPath(); g.ellipse(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 12, 9, a, 0, 7); g.fill(); }
      g.fillStyle = '#f2a33a'; g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ transparent: true, map: t, roughness: .6 }); }); }
  arrow(len) {
    const key = 'arrow' + len.toFixed(2); if (!this.geos[key]) {
      const sw = .2, hw = .5, hl = Math.min(len * .45, .34), mk = e => { const s = new THREE.Shape(); s.moveTo(-len / 2 - e, -sw / 2 - e); s.lineTo(len / 2 - hl - e * .4, -sw / 2 - e); s.lineTo(len / 2 - hl - e * .4, -hw / 2 - e * 1.6); s.lineTo(len / 2 + e * 1.8, 0); s.lineTo(len / 2 - hl - e * .4, hw / 2 + e * 1.6); s.lineTo(len / 2 - hl - e * .4, sw / 2 + e); s.lineTo(-len / 2 - e, sw / 2 + e); s.closePath(); return s; };
      this.geos[key] = [new THREE.ExtrudeGeometry(mk(0), { depth: .03, bevelEnabled: true, bevelThickness: .01, bevelSize: .01, bevelSegments: 2 }).rotateX(-Math.PI / 2), new THREE.ShapeGeometry(mk(.055)).rotateX(-Math.PI / 2)]; }
    const g = new THREE.Group(), [a, o] = this.geos[key];
    const om = new THREE.Mesh(o, this.mat('arrowN', () => new THREE.MeshBasicMaterial({ color: 0x0f2340, toneMapped: false }))); om.position.y = .907; g.add(om);
    const am = new THREE.Mesh(a, this.mat('arrowW', () => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))); am.position.y = .909; g.add(am);
    return g;
  }
  // matériaux masqués (sortie du parking, arrivée/départ du quai) : copies avec plans de coupe
  clipped(group, planes, tag) {
    group.traverse(m => { if (!m.isMesh) return; m.userData.m0 = m.userData.m0 || m.material;
      m.material = this.mat(tag + m.userData.m0.uuid, () => { const c = m.userData.m0.clone(); c.clippingPlanes = planes; c.clipShadows = true; return c; }); });
    return group;
  }

  // ---------- scène d'un niveau ----------
  build(o) {   // {level, P, world, R, bays}
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    for (const [k, m] of this.mats) if (k.startsWith('dock') || k.startsWith('park')) { m.dispose(); this.mats.delete(k); }
    const th = WORLDS[o.world], { W, H } = this, R = o.R, P = o.P, [gw, gh] = o.level.grid;
    this.P = P; this.world = o.world; this.level = o.level; this.R = R;
    this.scene.background = new THREE.Color(th.bg);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.sun.color.set(th.sun); this.sun.intensity = th.sunI;
    const add = (...m) => m.forEach(x => this.root.add(x));
    const flat = (x0, z0, x1, z1, color, y = 0, rough = .95) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), this.matte(color, { roughness: rough })); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; return m; };
    const X0 = this.wx(-40), X1 = this.wx(W + 40), Ztop = this.wz(-60), Zbot = this.wz(H + 80);
    const zQ0 = this.wz(R.q.y), zQ1 = this.wz(R.q.y + R.q.h);
    add(flat(X0, Ztop, X1, zQ0, th.grass, -.03));
    add(flat(X0, zQ0, X1, zQ1, th.quay, -.02, .9));
    const curbM = this.matte(0xf4f6fa);
    add(this.mesh(this.rbox(X1 - X0, .06, .09, .03, 1), curbM, (X0 + X1) / 2, 0, zQ0 - .02, false, true));
    add(this.mesh(this.rbox(X1 - X0, .06, .09, .03, 1), curbM, (X0 + X1) / 2, 0, zQ1 + .02, false, true));
    add(flat(X0, zQ1, X1, Zbot, th.floor, -.025));
    PROPS[th.prop].call(this, add, [[this.wx(W * .035), zQ0 - .3], [this.wx(W * .965), zQ0 - .3]]);
    // places du quai
    const n = o.bays, qx = W * .06, qw = W * .88, sw = qw / n, zc = this.wz(R.q.y + R.q.h * .5);
    const dz = R.q.h * .86 / (this.k * K), dx = sw * .72 / this.k;
    const s3 = Math.min((R.q.h * .86 / (this.k * K)) / (3 - BUS_GAP + LIFT / K * .5), (sw * .62 / this.k) / BUS_W);
    this.slots = []; const slotM = this.plastic(th.slot, { clearcoat: .2, roughness: .6 });
    for (let i = 0; i < n; i++) { const cx = this.wx(qx + sw * (i + .5));
      add(this.mesh(this.rbox(dx, .04, dz, .14, 3), slotM, cx, -.005, zc, false, true));
      this.slots.push({ x: cx, z: zc, s: s3 }); }
    this.dockPlanes = [new THREE.Plane(new THREE.Vector3(0, 0, -1), zQ1 - .02), new THREE.Plane(new THREE.Vector3(0, 0, 1), -(zQ0 + .02))];
    this.parkPlanes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), .2), new THREE.Plane(new THREE.Vector3(-1, 0, 0), gw + .2), new THREE.Plane(new THREE.Vector3(0, 0, 1), .2), new THREE.Plane(new THREE.Vector3(0, 0, -1), gh + .2)];
    this.bus = []; this.dockBus = []; this.moverBus = [];
    for (let id = 0; id < P.n; id++) { const b = P.buses[id], g = this.makeBus(b.len - BUS_GAP, b.color, o.world), horiz = b.dir === 'E' || b.dir === 'O';
      g.userData.base = new THREE.Vector3(horiz ? b.x + b.len / 2 : b.x + .5, 0, horiz ? b.y + .5 : b.y + b.len / 2);
      g.position.copy(g.userData.base); g.rotation.y = { E: 0, O: Math.PI, S: -Math.PI / 2, N: Math.PI / 2 }[b.dir];
      add(g); this.bus[id] = g; }
    this.ringBuild(o, add, th);
  }
  dockGroup(id) { let g = this.dockBus[id]; if (!g) { const b = this.P.buses[id]; g = this.clipped(this.makeBus(b.len - BUS_GAP, b.color, this.world), this.dockPlanes, 'dock');
      g.rotation.y = Math.PI / 2; this.root.add(g); this.dockBus[id] = g; } return g; }
  moverGroup(id) { let g = this.moverBus[id]; if (!g) { const b = this.P.buses[id]; g = this.clipped(this.makeBus(b.len - BUS_GAP, b.color, this.world), this.parkPlanes, 'park');
      g.rotation.y = this.bus[id].rotation.y; this.root.add(g); this.moverBus[id] = g; } return g; }

  // ---------- la boucle tournante et ses deux bras d'arrivée ----------
  // Tout est calculé en pixels écran sur le plan du sol, puis converti en coordonnées monde.
  ringBuild(o, add, th) {
    const R = this.R, W = this.W, P = this.P, L = P.loop, top = R.st.y, bot = R.st.y + R.st.h - 10;
    const loopH = Math.min(R.st.h * .5, W * .46), lx0 = W * .07, lx1 = W * .93, ly1 = bot, ly0 = bot - loopH, maxTw = Math.min(loopH * .36, W * .22);
    let best = null;
    for (const lanes of [2, 3, 4, 5]) for (let pS = 40; pS >= 7; pS -= .5) {
      const tw = lanes * pS * .9 + pS * .35; if (tw > maxTw) continue;
      const w = lx1 - lx0 - tw, h = loopH - tw, rad = Math.min(h / 2, tw * 1.05), perim = 2 * (w + h) - (8 - 2 * Math.PI) * rad, rows = Math.ceil(L / lanes);
      if (rows * pS * .78 > perim) continue;
      const c = { lanes, pS, tw, rad, rows, dens: perim / rows / pS }; if (!best || c.dens < best.dens - .03 || (Math.abs(c.dens - best.dens) <= .03 && pS > best.pS)) best = c; break; }
    const { lanes, pS, tw, rad, rows } = best, sp = pS * .9;
    const x0 = lx0 + tw / 2, x1 = lx1 - tw / 2, y0 = ly0 + tw / 2, y1 = ly1 - tw / 2, cx = (lx0 + lx1) / 2;
    const pts = rrect(x0, y0, x1, y1, rad, cx, cx), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const perim = cum[cum.length - 1], near = (x, y) => { let bi = 0, bd = 1e9; pts.forEach((q, i) => { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < bd) { bd = d; bi = i; } }); return cum[bi]; };
    const gapA = pS * .8, armTop = top - pS * 2, armBot = ly0 - gapA * .15;
    this.ring = { pts, cum, perim, lanes, pS, sp, tw, rows, rowGap: perim / rows, s: pS / this.k / .46, gapA, armX: [x0, x1], armTop, armBot,
      gate: { x: cx, y: ly1 }, junc: [near(x0, y0 + rad), near(x1, y0 + rad)],
      armVisible: Math.ceil((armBot - armTop) / gapA + 1) * lanes * 2,
      title: { x0: x0 + tw / 2 + 4, x1: x1 - tw / 2 - 4, y0: top, y1: ly0 - 6 }, island: { x0: x0 + tw / 2, x1: x1 - tw / 2, y0: y0 + tw / 2, y1: y1 - tw / 2 } };
    // sol de la piste (asphalte) : boucle + bras ; bordures blanches
    const toV2 = q => new THREE.Vector2(this.wx(q[0]), this.wz(q[1]));
    const edge = (inset, a, b2) => rrect(lx0 + inset, ly0 + inset, lx1 - inset, ly1 - inset, Math.max(4, rad + tw / 2 - inset), a, b2);
    const shape = new THREE.Shape(edge(0, cx, cx).map(toV2)); shape.holes.push(new THREE.Path(edge(tw, cx, cx).map(toV2).reverse()));
    const trackM = this.matte(th.track, { roughness: .9, side: THREE.DoubleSide });
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), trackM); floor.position.y = -.012; floor.receiveShadow = true; add(floor);
    for (const ax of [x0, x1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(tw / this.k, (ly0 + rad - armTop) / (this.k * K)).rotateX(-Math.PI / 2), trackM);
      m.position.set(this.wx(ax), -.014, this.wz((armTop + ly0 + rad) / 2)); m.receiveShadow = true; add(m); }
    const gateHalf = Math.max(pS * 1.6, tw * .7), inArm = q => q[1] < ly0 + rad + 2 && (Math.abs(q[0] - x0) < tw / 2 + 1 || Math.abs(q[0] - x1) < tw / 2 + 1);
    const walls = segments(edge(0, cx - gateHalf, cx + gateHalf)).filter(([a2, b2]) => !inArm([(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2]));
    walls.push(...segments(edge(tw, cx, cx)));
    for (const sgn of [-1, 1]) for (const ax of [x0, x1]) { const outer = (ax === x0) === (sgn < 0), xw = ax + sgn * tw / 2; walls.push([[xw, armTop], [xw, outer ? ly0 + rad : ly0]]); }
    const wallM = o.world === 'neon' ? new THREE.MeshStandardMaterial({ color: 0x7ff0ff, emissive: 0x3fd6ff, emissiveIntensity: .9, roughness: .4 }) : this.plastic(th.wall, { clearcoat: .4, roughness: .4 });
    const im = new THREE.InstancedMesh(this.rbox(1, .2, .08, .035, 2), wallM, walls.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    walls.forEach(([a2, b2], i) => { const A = toV2(a2), B = toV2(b2), dx = B.x - A.x, dz = B.y - A.y;
      q4.setFromAxisAngle(up, -Math.atan2(dz, dx)); m4.compose(v.set((A.x + B.x) / 2, .1, (A.y + B.y) / 2), q4, sc.set(Math.hypot(dx, dz) + .03, 1, 1)); im.setMatrixAt(i, m4); });
    im.castShadow = true; im.receiveShadow = true; add(im);
    this.crowd = this.peopleSet(L + this.ring.armVisible); this.walk = this.peopleSet(FLY);
  }
  // Figurines monochromes instanciées : ombre de contact, corps, tête.
  peopleSet(n) {
    const G = this.geos, add = m => { m.frustumCulled = false; this.root.add(m); return m; };
    if (!G.pBody) { G.pBody = new THREE.CapsuleGeometry(.15, .15, 8, 20); G.pHead = new THREE.SphereGeometry(.19, 24, 18); }
    if (!G.blobG) this.blob(1, 1);
    const fig = this.mat('fig', () => new THREE.MeshPhysicalMaterial({ roughness: .4, clearcoat: .45, clearcoatRoughness: .3, envMapIntensity: .25 }));
    const parts = [ { im: add(new THREE.InstancedMesh(G.blobG, this.mats.get('blob'), n)), off: [0, .006, 0], sc: [.6, 1, .5] },
      { im: add(new THREE.InstancedMesh(G.pBody, fig, n)), off: [0, .3, 0], col: 0 }, { im: add(new THREE.InstancedMesh(G.pHead, fig, n)), off: [0, .68, 0], col: .1 } ];
    parts[0].im.renderOrder = -1; parts[1].im.castShadow = parts[2].im.castShadow = true;
    const set = { n, parts, m4: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), sc: new THREE.Vector3(), c: new THREE.Color(), cols: new Array(n).fill(null) };
    for (let i = 0; i < n; i++) { this.hidePerson(set, i); for (const p of parts) if (p.col != null) p.im.setColorAt(i, set.c.set(0xffffff)); }
    return set;
  }
  colorPerson(set, i, ck) { if (set.cols[i] === ck) return; set.cols[i] = ck; const hex = this.COLORS[ck].hex;
    for (const p of set.parts) if (p.col != null) { p.im.setColorAt(i, tint(hex, p.col)); p.im.instanceColor.needsUpdate = true; } }
  placePerson(set, i, x, y, z, s, sq = 0) { const { m4, q, v, sc } = set;
    for (const p of set.parts) { const k = p.sc || [1, 1, 1], ground = p.off[1] < .01;
      m4.compose(v.set(x, ground ? .006 : p.off[1] * (1 - sq) * s + y, z), q, sc.set(s * k[0] * (1 + sq * .5), s * k[1] * (1 - sq), s * k[2] * (1 + sq * .5))); p.im.setMatrixAt(i, m4); } }
  hidePerson(set, i) { const { m4, q, v, sc } = set; m4.compose(v.set(0, -9, 0), q, sc.set(0, 0, 0)); for (const p of set.parts) p.im.setMatrixAt(i, m4); }
  flush(set) { for (const p of set.parts) p.im.instanceMatrix.needsUpdate = true; }
  ringAt(d) { const { pts, cum, perim } = this.ring; d = ((d % perim) + perim) % perim;
    let lo = 1, hi = cum.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < d) lo = mid + 1; else hi = mid; }
    const a = pts[lo - 1], b = pts[lo], t = (d - cum[lo - 1]) / Math.max(1e-6, cum[lo] - cum[lo - 1]), nx = -(b[1] - a[1]), ny = b[0] - a[0], nl = Math.hypot(nx, ny) || 1;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, nx: nx / nl, ny: ny / nl }; }
  // abscisse curviligne (px) de la place i de la boucle pour une rotation donnée, et sa position écran
  slotArc(i, rot) { const r = this.ring; return (((Math.floor(i / r.lanes) * r.rowGap + rot) % r.perim) + r.perim) % r.perim; }
  loopPx(i, rot) { const r = this.ring, p = this.ringAt(this.slotArc(i, rot)), off = ((i % r.lanes) - (r.lanes - 1) / 2) * r.sp; return { x: p.x + p.nx * off, y: p.y + p.ny * off }; }
  // position écran de la personne d'indice i de la file quand `sup` personnes sont déjà entrées dans la boucle
  armPx(i, sup) { const r = this.ring, arm = Math.floor(i / r.lanes) % 2, rel = Math.max(0, i - sup), y = r.armBot - (rel / (2 * r.lanes) + .5) * r.gapA;
    if (y < r.armTop) return null; return { x: r.armX[arm] + ((i % r.lanes) - (r.lanes - 1) / 2) * r.sp, y }; }
  slotPx(k) { const s = this.slots[k]; return this.project(s.x, 0, s.z); }
  badgePx(k, len) { const s = this.slots[k]; return this.project(s.x, 0, s.z + (len - BUS_GAP) / 2 * s.s + .12); }

  // ---------- mise à jour image par image à partir de l'état vu ----------
  update(V, now, shakes) {
    const P = this.P, k = this.k, Kz = k * K;
    const movers = new Set(V.movers.map(m => m.id));
    for (let id = 0; id < P.n; id++) { const g = this.bus[id], on = ((V.mask >>> id) & 1) === 1 && !movers.has(id); g.visible = on;
      if (on) { g.position.copy(g.userData.base); const sh = shakes && shakes[id]; if (sh) { g.position.x += sh.dx / k; g.position.z += sh.dy / Kz; } }
      const mg = this.moverBus[id]; if (mg) mg.visible = false; }
    for (const m of V.movers) { const g = this.moverGroup(m.id); g.visible = true; g.position.copy(this.bus[m.id].userData.base); g.position.x += m.dx / k; g.position.z += m.dy / Kz; g.scale.setScalar(m.scale || 1); }
    this.dockBus.forEach(g => { if (g) g.visible = false; });
    V.dock.forEach((d, i) => { if (!d) return; const g = this.dockGroup(d.id), s = this.slots[i], L = P.buses[d.id].len - BUS_GAP;
      g.visible = true; g.scale.setScalar(s.s); g.position.set(s.x, 0, s.z + d.yo * (L * s.s + this.R.q.h / Kz * .55)); });
    // la foule : places de la boucle (qui tourne), puis les prochains dans les bras
    const r = this.ring, s = r.s, L = P.loop; let n = 0;
    for (let i = 0; i < L; i++, n++) { const sl = V.loop[i];
      if (!sl || !sl.c) { this.hidePerson(this.crowd, n); continue; }
      const px = this.loopPx(i, V.rot), ph = now / 120 + i * 1.7, pop = sl.t0 ? Math.min(1, (now - sl.t0) / 160) : 1;
      this.colorPerson(this.crowd, n, sl.c); this.placePerson(this.crowd, n, this.wx(px.x), Math.abs(Math.sin(ph)) * .035 * s, this.wz(px.y), s * (.4 + .6 * pop), Math.max(0, -Math.cos(ph * 2)) * .03); }
    for (let i = V.sup; n < this.crowd.n; i++, n++) { const px = i < P.total ? this.armPx(i, V.supF) : null;
      if (!px) { this.hidePerson(this.crowd, n); continue; }
      this.colorPerson(this.crowd, n, P.queue[i]); this.placePerson(this.crowd, n, this.wx(px.x), 0, this.wz(px.y), s); }
    this.flush(this.crowd);
    // voyageurs qui sautent de la sortie jusqu'à leur bus
    for (let j = 0; j < FLY; j++) { const f = V.flyers[j];
      if (!f) { this.hidePerson(this.walk, j); continue; }
      const len = P.buses[f.id].len, sl = this.slots[f.slot], doorZ = sl.z - (len - BUS_GAP) / 2 * sl.s + .1;
      const ax = this.wx(f.sx), az = this.wz(f.sy), t = f.p, e = t * t * (3 - 2 * t);
      const x = ax + (sl.x - ax) * e, z = az + (doorZ - az) * e, y = Math.sin(t * Math.PI) * .7 * s, sk = t > .8 ? s * (1 - (t - .8) * 3.5) : s;
      this.colorPerson(this.walk, j, f.color); this.placePerson(this.walk, j, x, y, z, sk, t < .12 ? (.12 - t) * 1.2 : 0); }
    this.flush(this.walk);
    // suspensions : ressort amorti sur le tangage et le rebond de chaque caisse
    const dt = Math.min(.05, Math.max(0, (now - (this.lastT || now)) / 1000)); this.lastT = now;
    for (const [id, sp] of this.spr) { for (const k of ['p', 'b']) { const a2 = -150 * sp[k] - 11 * sp[k + 'v']; sp[k + 'v'] += a2 * dt; sp[k] += sp[k + 'v'] * dt; }
      if (Math.abs(sp.p) + Math.abs(sp.b) + Math.abs(sp.pv) * .05 + Math.abs(sp.bv) * .05 < 1e-4) this.spr.delete(id); }
    const apply = (g, id, sq = 0) => { const b = g.userData.body, sp = this.spr.get(id); if (!b) return;
      b.rotation.z = sp ? sp.p : 0; b.position.y = sp ? sp.b : 0; b.scale.set(1 + sq * .6, 1 - sq, 1 + sq * .6); };
    for (let id = 0; id < P.n; id++) { if (this.bus[id].visible) apply(this.bus[id], id); }
    for (const m of V.movers) apply(this.moverGroup(m.id), m.id, (m.scale || 1) - 1);
    V.dock.forEach(d => { if (d) apply(this.dockGroup(d.id), d.id); });
  }
  // impulsion de suspension : tangage (+ nez qui se lève) et rebond vertical
  kick(id, pitch = 0, bob = 0) { const sp = this.spr.get(id) || { p: 0, pv: 0, b: 0, bv: 0 }; sp.pv += pitch; sp.bv += bob; this.spr.set(id, sp); }
  active() { return this.spr.size > 0; }
  render() { this.r.render(this.scene, this.cam); }
}

// rectangle arrondi (px) parcouru depuis (a, bas) vers la gauche, tour complet, jusqu'à (b, bas)
function rrect(x0, y0, x1, y1, r, a, b) {
  const p = [], A = (cx, cy, s, e) => { for (let t = 0; t <= 1.0001; t += .1) { const an = s + (e - s) * t; p.push([cx + Math.cos(an) * r, cy + Math.sin(an) * r]); } };
  p.push([a, y1]); p.push([x0 + r, y1]); A(x0 + r, y1 - r, Math.PI / 2, Math.PI); p.push([x0, y0 + r]); A(x0 + r, y0 + r, Math.PI, Math.PI * 1.5);
  p.push([x1 - r, y0]); A(x1 - r, y0 + r, -Math.PI / 2, 0); p.push([x1, y1 - r]); A(x1 - r, y1 - r, 0, Math.PI / 2); p.push([b, y1]);
  return densify(p, 6);
}
function densify(p, step) { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], [bx, by] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step)); for (let j = 1; j <= n; j++) o.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n]); } return o; }
function segments(p) { const s = []; for (let i = 1; i < p.length; i++) s.push([p[i - 1], p[i]]); return s; }

// ---------- petits décors de bord, teintés par monde ----------
const PROPS = {
  palm(add, spots) { for (const [x, z] of spots) { const g = new THREE.Group(), tr = this.matte(0xa0703f);
    for (let i = 0; i < 5; i++) g.add(this.mesh(new THREE.CapsuleGeometry(.085, .2, 6, 16), tr, i * .03, .15 + i * .3, 0));
    const lf = this.plastic(0x3fa75a, { clearcoat: .1, roughness: .6 }); for (let i = 0; i < 7; i++) { const l = this.mesh(new THREE.SphereGeometry(.5, 20, 12), lf); l.scale.set(1.2, .12, .32); const a = i * Math.PI * 2 / 7; l.position.set(.15 + Math.cos(a) * .45, 1.5, Math.sin(a) * .45); l.rotation.set(0, -a, -.35); g.add(l); }
    g.position.set(x, 0, z); add(g); } },
  cherry(add, spots) { for (const [x, z] of spots) { const g = new THREE.Group(); g.add(this.mesh(new THREE.CylinderGeometry(.07, .12, 1, 8), this.matte(0x5d3a28), 0, .5, 0));
    [0xffc4d6, 0xffadc7, 0xffd9e5, 0xf89bb8].forEach((c, i) => { for (let j = 0; j < 3; j++) g.add(this.mesh(new THREE.SphereGeometry(.32, 20, 14), this.matte(c, { roughness: .7 }), Math.cos(i * 1.6 + j) * .35, 1.05 + j * .12, Math.sin(i * 1.6 + j) * .25)); });
    g.position.set(x, 0, z); add(g); } },
  pine(add, spots) { for (const [x, z] of spots) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { g.add(this.mesh(new THREE.ConeGeometry(.5 - i * .12, .6, 24), this.plastic(0x2f6b56, { clearcoat: .2, roughness: .6 }), 0, .45 + i * .35, 0)); g.add(this.mesh(new THREE.SphereGeometry(.13 - i * .03, 16, 10), this.matte(0xffffff), 0, .76 + i * .35, 0)); } g.position.set(x, 0, z); add(g); } },
  neonpost(add, spots) { spots.forEach(([x, z], i) => { const col = i ? 0x7ff0ff : 0xff6fd8; add(this.mesh(new THREE.CylinderGeometry(.04, .05, 1.4, 8), this.matte(0x1a1640), x, .7, z));
    add(this.mesh(new THREE.SphereGeometry(.16, 14, 10), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2 }), x, 1.45, z)); }); }
};
