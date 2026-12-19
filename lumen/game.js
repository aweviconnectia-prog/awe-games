// LUMEN v0.11 — écran de chargement des sons · v0.10 — une seule progression : niveau 1 en grille, puis le cube dès le niveau 2 · v0.9 — flèches 2D dessinées sur les faces du cube · v0.8 — mode Cube 3D (une grille de flèches par face) · v0.7 mixage des volumes · v0.6 — toucher satisfaisant, lumens à gagner, atelier (flèches et décors) · v0.5 sons de flèches · style Synthwave (décor en shader, lasers à aberration chromatique), style Prisme en option
{
'use strict';
const $ = id => document.getElementById(id);
const DIRS = [[1,0],[0,1],[-1,0],[0,-1]]; // E S W N

// ---------- RNG ----------
function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- Level generator (built in reverse, always solvable) ----------
function generate(seed, W, H, minLen, maxLen, turnP){
  const R = rng(seed);
  const occ = new Int16Array(W*H).fill(-1);
  const lines = [];
  const inb = (x,y) => x>=0 && y>=0 && x<W && y<H;
  const rayCells = (x,y,d) => { const c=[]; x+=DIRS[d][0]; y+=DIRS[d][1]; while(inb(x,y)){ if(occ[y*W+x]>=0) return null; c.push(y*W+x); x+=DIRS[d][0]; y+=DIRS[d][1]; } return c; };
  for (let guard=0; guard<4000; guard++){
    // every (head cell, direction) whose exit ray is clear and whose back cell is free
    const cands = [];
    for (let i=0;i<W*H;i++){ if (occ[i]>=0) continue; const x=i%W, y=(i/W)|0;
      for (let d=0; d<4; d++){ const bx=x-DIRS[d][0], by=y-DIRS[d][1]; if (!inb(bx,by) || occ[by*W+bx]>=0) continue; if (rayCells(x,y,d)) cands.push([x,y,d]); } }
    if (!cands.length) break;
    const [hx,hy,hd] = cands[Math.floor(R()*cands.length)];
    const ray = new Set(rayCells(hx,hy,hd));
    const target = minLen + Math.floor(R()*(maxLen-minLen+1));
    const path = [[hx,hy],[hx-DIRS[hd][0], hy-DIRS[hd][1]]];
    const used = new Set(path.map(([x,y])=>y*W+x));
    let d = hd; // walking backwards: next step goes opposite of travel
    while (path.length < target){
      const [x,y] = path[path.length-1];
      const opts = [];
      for (let k=0;k<4;k++){ const nx=x-DIRS[k][0], ny=y-DIRS[k][1]; const id=ny*W+nx; if (inb(nx,ny) && occ[id]<0 && !used.has(id) && !ray.has(id)) opts.push(k); }
      if (!opts.length) break;
      d = (opts.includes(d) && R() > turnP) ? d : opts[Math.floor(R()*opts.length)];
      const nx=x-DIRS[d][0], ny=y-DIRS[d][1]; path.push([nx,ny]); used.add(ny*W+nx);
    }
    path.reverse(); // tail ... head
    const id = lines.length;
    for (const [px,py] of path) occ[py*W+px] = id;
    lines.push({ id, path, dir: hd, alive: true });
  }
  return { W, H, lines };
}

function levelParams(n){
  const size = Math.min(8 + Math.floor((n-1)/2), 14);
  return { W:size, H:size, minLen: 2, maxLen: Math.min(5 + Math.floor(n/2), 11), turnP: 0.45 };
}

// ---------- Persistence ----------
const store = {
  get(k, d){ try { const v = localStorage.getItem('lumen_'+k); return v==null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('lumen_'+k, JSON.stringify(v)); } catch(e){} }
};
const S = Object.assign({ mus:60, sfx:80, vib:true, cb:false, track:0, mode:'zen', level:1, stars:{}, level3:1, theme:'synth', pack:'satis', lumens:0, skin:'neon', decor:'synth', owned:{ skin:['neon'], decor:['synth','prisme'] } }, store.get('settings', {}));
if (S.theme === 'prisme' && !store.get('migr6', 0)) { S.decor = 'prisme'; }
if (!store.get('migr6', 0)) { if (S.pack === 'synth') S.pack = 'satis'; store.set('migr6', 1); }
const save = () => { store.set('settings', S); try { localStorage.setItem('awe.vol', JSON.stringify({ m:S.mus/100, s:S.sfx/100 })); } catch(e){} };
try { const v = JSON.parse(localStorage.getItem('awe.vol')); if (v && v.m>=0 && v.m<=1 && v.s>=0 && v.s<=1) { S.mus = Math.round(v.m*100); S.sfx = Math.round(v.s*100); } } catch(e){}

// ---------- Audio ----------
const TRACKS = [
  { f:'audio/m_komorebi.mp3', t:'Komorebi — Sulu', root:52 },          // E major
  { f:'audio/m_deeply.mp3', t:'Deeply — Dyalla', root:48 },            // C major
  { f:'audio/m_be_like_water.mp3', t:'Be Like Water — Resonant Circuits', root:53 } // F major
];
const PENTA = [0,2,4,7,9];
// mixage (v0.7) : corrections mesurées hors ligne, en multiplicateur de chaque son
const MIX = { tok:1.65, zip:3.8, pop:1.95, coin:1.9, pluck:1.9, glass:1.6, hum:.38,
  s:{ heart_lost:.77, menu_ignite:1.4, ui_tap:1.5, ui_toggle_on:.66, ui_toggle_off:.66, neon_blocked:.92, arrow_error:.92 } };
let AC=null, master, sfxBus, musBus, verb, echo, buffers={}, musicEl=null, musicNode=null, humSrc=null;
const SAMPLES = ['arrow_laser','arrow_laser2','arrow_sweep','arrow_error','neon_click','slide_whoosh','neon_blocked','heart_lost','menu_ignite','ambience_neon_hum_loop','ui_tap','ui_toggle_on','ui_toggle_off'];
// v0.11 : écran « Chargement des sons… » (même règle que le socle AWE) : les effets sont téléchargés dès l'ouverture, prêts au premier geste ; 0,45 s mini, 6 s maxi ; la musique se précharge ensuite sans bloquer
const PRE = {};
SAMPLES.forEach(n => { PRE[n] = fetch('audio/'+n+'.mp3').then(r=>{ if(!r.ok) throw 0; return r.arrayBuffer(); }); PRE[n].catch(()=>{}); });
(function(){
  const go = () => {
    const ov = document.createElement('div'); ov.id = 'lload'; ov.setAttribute('role','status');
    ov.innerHTML = '<div class="lt">LUMEN</div><div class="lb"><i></i></div><div class="ls">Chargement des sons…</div>'; document.body.appendChild(ov);
    let n = 0, done = false; const tot = SAMPLES.length, t0 = performance.now();
    const end = () => { if (done) return; done = true; setTimeout(() => { ov.classList.add('off'); setTimeout(() => ov.remove(), 450);
      let tr = 0; try { tr = S.track || 0; } catch(e){} fetch(TRACKS[tr].f).then(r=>r.blob()).catch(()=>{}); }, Math.max(0, 450 - (performance.now() - t0))); };
    const one = () => { n++; ov.querySelector('i').style.width = Math.round(n/tot*100) + '%'; if (n >= tot) end(); };
    Object.values(PRE).forEach(p => p.then(one, one)); setTimeout(end, 6000);
  };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
function initAudio(){
  if (AC) { if (AC.state==='suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext||window.webkitAudioContext)(); } catch(e){ return; }
  master = AC.createGain(); master.connect(AC.destination);
  // limiteur général + compresseur de « colle » sur les effets
  const lim = AC.createDynamicsCompressor(); lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08;
  master.disconnect(); master.connect(lim); lim.connect(AC.destination);
  const glue = AC.createDynamicsCompressor(); glue.threshold.value = -12; glue.knee.value = 6; glue.ratio.value = 4; glue.attack.value = .002; glue.release.value = .12; glue.connect(master);
  sfxBus = AC.createGain(); sfxBus.connect(glue);
  musBus = AC.createGain(); musBus.connect(master);
  // small glass-room reverb
  verb = AC.createConvolver(); const len = AC.sampleRate*1.6, ir = AC.createBuffer(2,len,AC.sampleRate);
  for (let c=0;c<2;c++){ const d=ir.getChannelData(c); for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2); }
  verb.buffer = ir; const vg = AC.createGain(); vg.gain.value = .28; verb.connect(vg); vg.connect(sfxBus);
  // écho synthwave (croche pointée) pour les notes des flèches
  echo = AC.createDelay(1); echo.delayTime.value = .27; const fb = AC.createGain(); fb.gain.value = .32; const eg = AC.createGain(); eg.gain.value = .24;
  const ef = AC.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 3200;
  echo.connect(ef); ef.connect(fb); fb.connect(echo); ef.connect(eg); eg.connect(sfxBus);
  applyVolumes();
  SAMPLES.forEach(n => (PRE[n]||Promise.reject()).catch(()=>fetch('audio/'+n+'.mp3').then(r=>r.arrayBuffer())).then(b=>AC.decodeAudioData(b.slice(0))).then(buf=>{ buffers[n]=buf; if(n==='ambience_neon_hum_loop') startHum(); }).catch(()=>{}));
  startMusic();
}
let duckV = 1;
function duck(amount=.45, dur=1.8){ if (!AC) return; duckV = amount; applyVolumes(); setTimeout(()=>{ duckV = 1; if (AC) musBus.gain.setTargetAtTime((S.mus/100)**2*1.45, AC.currentTime, .4); }, dur*1000); }
function applyVolumes(){
  if (!AC) return;
  const m = (S.mus/100), s = (S.sfx/100);
  musBus.gain.setTargetAtTime(m*m*1.45*duckV, AC.currentTime, .05);
  sfxBus.gain.setTargetAtTime(s*s*1.0, AC.currentTime, .05);
}
function startMusic(){
  if (!AC) return;
  if (musicEl) { musicEl.pause(); }
  musicEl = new Audio(TRACKS[S.track].f); musicEl.loop = true; musicEl.crossOrigin = 'anonymous';
  try { musicNode && musicNode.disconnect(); musicNode = AC.createMediaElementSource(musicEl); musicNode.connect(musBus); } catch(e){ musicEl.volume = (S.mus/100)*.8; }
  musicEl.play().catch(()=>{});
}
function startHum(){
  if (!buffers.ambience_neon_hum_loop || humSrc) return;
  humSrc = AC.createBufferSource(); humSrc.buffer = buffers.ambience_neon_hum_loop; humSrc.loop = true;
  const g = AC.createGain(); g.gain.value = MIX.hum; humSrc.connect(g); g.connect(sfxBus); humSrc.start();
}
function play(name, gain=1, rate=1, pan=0){
  if (!AC || !buffers[name]) return;
  const src = AC.createBufferSource(); src.buffer = buffers[name]; src.playbackRate.value = rate;
  const g = AC.createGain(); g.gain.value = gain * (MIX.s[name] || 1);
  let node = g;
  if (AC.createStereoPanner){ const p = AC.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  src.connect(g); node.connect(sfxBus); src.start();
}
// glass note, tuned to the current track's key
function glass(step, gain=.5, when=0, pan=0){
  if (!AC) return;
  const root = TRACKS[S.track].root + 24; // two octaves up
  const oct = Math.floor(step/5), deg = ((step%5)+5)%5;
  const midi = root + PENTA[deg] + 12*Math.min(oct,1) ;
  const f = 440*Math.pow(2,(midi-69)/12);
  const t0 = AC.currentTime + when;
  const out = AC.createGain(); out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(gain*MIX.glass, t0+.004); out.gain.exponentialRampToValueAtTime(.0008, t0+1.4);
  let node = out;
  if (AC.createStereoPanner){ const p = AC.createStereoPanner(); p.pan.value = pan; out.connect(p); node = p; }
  node.connect(sfxBus); node.connect(verb);
  [[1,1,1.4],[2.0,.35,.35],[3.01,.18,.18],[4.2,.08,.1]].forEach(([m,a,dec])=>{
    const o = AC.createOscillator(); o.type='sine'; o.frequency.value = f*m;
    const g = AC.createGain(); g.gain.setValueAtTime(a, t0); g.gain.exponentialRampToValueAtTime(.0005, t0+dec);
    o.connect(g); g.connect(out); o.start(t0); o.stop(t0+1.5);
  });
}

// synthé « pluck » rétro, accordé sur le morceau : deux dents de scie désaccordées + carré à l'octave basse, filtre qui se ferme
function noteFreq(step, up){ const root = TRACKS[S.track].root + up; const oct = Math.floor(step/5), deg = ((step%5)+5)%5; return 440*Math.pow(2,(root + PENTA[deg] + 12*Math.min(oct,1) - 69)/12); }
function pluck(step, gain=.4, when=0, pan=0, bright=1){
  if (!AC) return;
  const f = noteFreq(step, 12), t0 = AC.currentTime + when;
  const amp = AC.createGain(); amp.gain.setValueAtTime(0, t0); amp.gain.linearRampToValueAtTime(gain*MIX.pluck, t0+.004); amp.gain.exponentialRampToValueAtTime(.0006, t0+.62);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.setValueAtTime(5200*bright, t0); lp.frequency.exponentialRampToValueAtTime(520, t0+.28);
  let node = amp; if (AC.createStereoPanner){ const p = AC.createStereoPanner(); p.pan.value = pan; amp.connect(p); node = p; }
  lp.connect(amp); node.connect(sfxBus); node.connect(echo); node.connect(verb);
  [['sawtooth',1,1,.5],['sawtooth',1.0065,1,.5],['square',.5,1,.28]].forEach(([type,m,_,a])=>{ const o = AC.createOscillator(); o.type = type; o.frequency.value = f*m; const g = AC.createGain(); g.gain.value = a; o.connect(g); g.connect(lp); o.start(t0); o.stop(t0+.7); });
}
// son d'une flèche libérée / bloquée, selon le jeu de sons choisi
function arrowOk(step, pan){
  if (S.pack === 'satis'){ tok(pan); return; }
  const semis = PENTA[((step%5)+5)%5] + 12*Math.min(Math.floor(step/5),1);
  if (S.pack === 'verre'){ glass(step, .42, 0, pan); play('neon_click', .55, 1, pan); setTimeout(()=>play('slide_whoosh', .45, 1+Math.random()*.1, pan), 70); return; }
  if (S.pack === 'laser'){ play(step%2 ? 'arrow_laser2' : 'arrow_laser', .5, Math.pow(2,(semis-4)/12), pan); setTimeout(()=>play('arrow_sweep', .3, 1.05+Math.random()*.1, pan), 60); return; }
  pluck(step, .34, 0, pan); play('arrow_laser', .16, Math.pow(2,(semis+3)/12), pan); setTimeout(()=>play('arrow_sweep', .26, 1.1+Math.random()*.08, pan), 50);
}
function arrowBlocked(pan){
  if (S.pack === 'satis'){ tok(pan); play('arrow_error', .4, .9, pan); play('neon_blocked', .3, .75, pan); return; }
  if (S.pack === 'verre'){ play('neon_blocked', .7, 1, pan); return; }
  play('arrow_error', .55, 1, pan); play('neon_blocked', .25, .8, pan);
}
function finale(){ [0,1,2,3,4,5,7].forEach((st,i)=> S.pack==='verre' ? glass(st, .32, i*.075, (i/6)*1.2-.6) : pluck(st, .28, i*.075, (i/6)*1.2-.6, 1.3)); }


// ---------- Toucher « satisfaisant » : déclic net au toucher, cliquetis quand le tube passe le bord, pop rond à la sortie ----------
let noiseBuf = null;
function noise(){ if (!noiseBuf){ noiseBuf = AC.createBuffer(1, AC.sampleRate*.05, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1; } return noiseBuf; }
function panNode(pan, mul=1){ const m = AC.createGain(); m.gain.value = mul; m.connect(sfxBus); if (AC.createStereoPanner){ const p = AC.createStereoPanner(); p.pan.value = pan; p.connect(m); return p; } return m; }
function tok(pan=0){
  if (!AC) return; const t = AC.currentTime, out = panNode(pan, MIX.tok);
  const o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(110, t+.05);
  const g = AC.createGain(); g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.001, t+.075); o.connect(g); g.connect(out); o.start(t); o.stop(t+.09);
  const n = AC.createBufferSource(); n.buffer = noise(); const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
  const ng = AC.createGain(); ng.gain.setValueAtTime(.32, t); ng.gain.exponentialRampToValueAtTime(.001, t+.012); n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t); n.stop(t+.02);
}
function zipTick(i, pan=0){
  if (!AC) return; const t = AC.currentTime, out = panNode(pan, MIX.zip);
  const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = 1300*Math.pow(2, Math.min(i,14)*1.5/12);
  const g = AC.createGain(); g.gain.setValueAtTime(.13, t); g.gain.exponentialRampToValueAtTime(.001, t+.03); o.connect(g); g.connect(out); o.start(t); o.stop(t+.04);
}
function popOut(step, pan=0){
  if (!AC) return; const t = AC.currentTime, out = panNode(pan, MIX.pop);
  // bulle ronde
  const o = AC.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(1050, t+.055);
  const g = AC.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.4, t+.006); g.gain.exponentialRampToValueAtTime(.001, t+.14); o.connect(g); g.connect(out); o.start(t); o.stop(t+.16);
  // la note de la série (accordée sur le morceau) + scintillement de la pièce gagnée
  pluck(step, .2*MIX.pop/MIX.pluck, .01, pan, .75);
  const b = AC.createOscillator(); b.type = 'sine'; b.frequency.value = noteFreq(step, 36);
  const bg = AC.createGain(); bg.gain.setValueAtTime(0, t+.03); bg.gain.linearRampToValueAtTime(.07, t+.035); bg.gain.exponentialRampToValueAtTime(.001, t+.4); b.connect(bg); bg.connect(out); bg.connect(verb); b.start(t+.03); b.stop(t+.45);
}
function coinTick(i){ if (!AC) return; const t = AC.currentTime; const o = AC.createOscillator(); o.type='sine'; o.frequency.value = noteFreq(i%10, 36); const g = AC.createGain(); g.gain.setValueAtTime(.09*MIX.coin, t); g.gain.exponentialRampToValueAtTime(.001, t+.12); o.connect(g); g.connect(sfxBus); g.connect(verb); o.start(t); o.stop(t+.14); }

function vib(p){ if (S.vib && navigator.vibrate) { try { navigator.vibrate(p); } catch(e){} } }

/* ---------- aide : fiche « règles du jeu » et astuces (module partagé des jeux AWE) ---------- */
const AIDE=(()=>{ let C=null,box,toast,tm=0,ti=0,lastTip=-1e9,idle=0,wait=40,misses=0,seen=false; const now=()=>performance.now()/1000;
  function init(c){ C=c; wait=c.idle||40; const t=c.theme,s=document.createElement('style');
    s.textContent='#regles{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:22px;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transition:opacity .25s}#regles.off{opacity:0;pointer-events:none}#regles.off *{pointer-events:none!important}'
     +'#regles .rc{width:min(340px,100%);max-height:86vh;overflow:auto;background:'+t.bg+';color:'+t.fg+';border:1px solid '+t.line+';border-radius:'+t.r+';padding:22px 20px 18px;text-align:left;box-shadow:0 20px 60px rgba(0,0,0,.5);pointer-events:auto}'
     +'#regles .rk{font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:'+t.ac+';text-align:center}#regles .rt{font-size:26px;font-weight:700;text-align:center;margin:4px 0 14px;line-height:1.1}'
     +'#regles ol{margin:0;padding:0;list-style:none;counter-reset:r;display:flex;flex-direction:column;gap:11px}#regles li{counter-increment:r;position:relative;padding-left:36px;font-size:15px;line-height:1.38;letter-spacing:0;text-transform:none}'
     +'#regles li::before{content:counter(r);position:absolute;left:0;top:-1px;width:25px;height:25px;border-radius:50%;background:'+t.ac+';color:'+t.on+';font-size:13px;font-weight:700;display:grid;place-items:center}'
     +'#regles .rok{display:block;width:100%;margin-top:18px;min-height:48px;border:0;border-radius:30px;background:'+t.ac+';color:'+t.on+';font:inherit;font-size:16px;font-weight:700;letter-spacing:.06em;cursor:pointer;pointer-events:auto}'
     +'#astuce{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + '+t.top+'px);transform:translateX(-50%);z-index:25;width:max-content;max-width:min(340px,calc(100% - 28px));box-sizing:border-box;background:'+t.bg+';color:'+t.fg+';border:1px solid '+t.line+';border-radius:14px;padding:9px 14px 10px;font-size:14px;line-height:1.32;letter-spacing:0;text-transform:none;text-align:left;box-shadow:0 8px 26px rgba(0,0,0,.4);transition:opacity .3s,transform .3s;pointer-events:auto;cursor:pointer}'
     +'#astuce.off{opacity:0;transform:translate(-50%,-10px);pointer-events:none}#astuce b{display:block;font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:'+t.ac+';margin-bottom:2px;font-weight:700}';
    document.head.appendChild(s);
    box=document.createElement('div'); box.id='regles'; box.className='off'; box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','Règles du jeu');
    box.innerHTML='<div class="rc"><div class="rk">Règles du jeu</div><div class="rt">'+c.title+'</div><ol>'+c.rules.map(r=>'<li>'+r+'</li>').join('')+'</ol><button type="button" class="rok">Compris</button></div>';
    document.body.appendChild(box); box.querySelector('.rok').onclick=close; box.addEventListener('pointerdown',e=>{ if(e.target===box)close(); });
    toast=document.createElement('div'); toast.id='astuce'; toast.className='off'; toast.setAttribute('role','status'); toast.innerHTML='<b>Astuce</b><span></span>'; toast.onclick=()=>toast.classList.add('off'); document.body.appendChild(toast);
    try{ seen=localStorage.getItem('awe.regles.'+c.id)==='1'; }catch(e){}
    if(!window.__KTEST)setInterval(tick,1000); }
  function rules(){ box.classList.remove('off'); toast.classList.add('off'); seen=true; try{ localStorage.setItem('awe.regles.'+C.id,'1'); }catch(e){} }
  function close(){ box.classList.add('off'); idle=0; }
  const open=()=>!!box&&!box.classList.contains('off');
  function first(){ idle=0; misses=0; if(!seen&&!window.__KTEST)rules(); }
  function say(txt){ toast.lastChild.textContent=txt; toast.classList.remove('off'); clearTimeout(tm); tm=setTimeout(()=>toast.classList.add('off'),8000); lastTip=now(); }
  function tip(i,force){ if(!C||open()||(!force&&now()-lastTip<20))return false; if(i===undefined){ i=ti%C.tips.length; ti++; } say(C.tips[i]); return true; }
  function act(){ idle=0; wait=C?C.idle||40:40; }
  function miss(n){ if(++misses>=(n||3)){ misses=0; tip(); } }
  function tick(){ if(!C||!C.playing||!C.playing()||open()||document.hidden)return; if(++idle>=wait){ idle=0; wait=Math.min(wait*1.6,180); tip(); } }
  return {init,rules,first,tip,say,act,miss,open,tick,get state(){ return {idle,wait,misses,ti,tipOn:!toast.classList.contains('off'),txt:toast.lastChild.textContent,rulesOn:open()}; }};
})();


// ---------- Outil de mixage (mesure hors ligne de chaque son) ----------
window.__mix = async function(){
  initAudio(); await new Promise(r=>setTimeout(r,1500));
  const keep = { AC, sfxBus, verb, echo, noiseBuf };
  const res = {};
  const meas = async (name, fn, dur=1.6) => {
    const off = new OfflineAudioContext(2, Math.round(keep.AC.sampleRate*dur), keep.AC.sampleRate);
    AC = off; noiseBuf = null; sfxBus = off.createGain(); sfxBus.connect(off.destination);
    verb = off.createConvolver(); verb.buffer = keep.verb.buffer; const vg = off.createGain(); vg.gain.value = .28; verb.connect(vg); vg.connect(sfxBus);
    echo = off.createDelay(1); echo.delayTime.value = .27; const fb = off.createGain(); fb.gain.value = .32; const eg = off.createGain(); eg.gain.value = .24; echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(sfxBus);
    fn();
    const buf = await off.startRendering(); const L = buf.getChannelData(0), R = buf.getChannelData(1);
    let pk = 0, best = 0; const W = Math.round(off.sampleRate*.1); for (let i=0;i<L.length;i++){ const v = Math.max(Math.abs(L[i]),Math.abs(R[i])); if (v>pk) pk=v; }
    for (let s=0; s+W<=L.length; s+=Math.round(W/4)){ let e=0; for (let i=s;i<s+W;i++) e += (L[i]*L[i]+R[i]*R[i])/2; best = Math.max(best, Math.sqrt(e/W)); }
    res[name] = { peak: +(20*Math.log10(pk+1e-9)).toFixed(1), rms100: +(20*Math.log10(best+1e-9)).toFixed(1) };
  };
  try {
    await meas('tok', ()=>tok(0));
    await meas('zipTick', ()=>zipTick(3,0), .4);
    await meas('popOut', ()=>popOut(2,0));
    await meas('blocked', ()=>arrowBlocked(0));
    await meas('heart_lost', ()=>play('heart_lost', .4), 1.2);
    await meas('menu_ignite', ()=>play('menu_ignite', .45), 2.5);
    await meas('ui_tap', ()=>play('ui_tap', .5), .4);
    await meas('toggle', ()=>play('ui_toggle_on', .5), .5);
    await meas('coinTick', ()=>coinTick(3), .4);
    await meas('finale', ()=>finale(), 2.5);
    await meas('synthPack', ()=>{ const p=S.pack; S.pack='synth'; arrowOk(2,0); S.pack=p; });
    await meas('hum', ()=>{ const s=AC.createBufferSource(); s.buffer=buffers.ambience_neon_hum_loop; const g=AC.createGain(); g.gain.value=MIX.hum; s.connect(g); g.connect(sfxBus); s.start(); }, 2);
  } finally { Object.assign(window, {}); AC = keep.AC; sfxBus = keep.sfxBus; verb = keep.verb; echo = keep.echo; noiseBuf = keep.noiseBuf; }
  // musique : niveau moyen du fichier
  const mb = await fetch(TRACKS[S.track].f).then(r=>r.arrayBuffer()).then(b=>AC.decodeAudioData(b));
  const m = mb.getChannelData(0); let e=0, n=0; for (let i=0;i<m.length;i+=7){ e+=m[i]*m[i]; n++; } res.music = { rmsAvg: +(10*Math.log10(e/n)).toFixed(1) };
  return res;
};

// ---------- Game state ----------
const cv = $('cv'), ctx = cv.getContext('2d');
const stat = document.createElement('canvas'), sctx = stat.getContext('2d');
let G = null; // current game
let cell = 30, ox = 0, oy = 0, dpr = 1;
const anims = []; const parts = [];

function newGame(kind, n){
  if (kind === 'shape' || (kind === 'level' && n >= 2)) return newShape(n);
  if (window.L3D) L3D.stop(); cv.classList.remove('fx');
  const daily = kind === 'daily';
  const d = new Date(); const dkey = d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
  const P = daily ? { W:10, H:10, minLen:2, maxLen:8, turnP:.45 } : levelParams(n);
  const seed = daily ? dkey*7919 : n*104729 + 17;
  const lv = generate(seed, P.W, P.H, P.minLen, P.maxLen, P.turnP);
  G = { kind, n, dkey, ...lv, occ: new Int16Array(P.W*P.H).fill(-1), removed: [], errors: 0, hearts: 3, hints: 3, combo: 0,
        chrono: S.mode==='chrono', time: 0, limit: Math.round(lv.lines.length*2.4 + 25), over: false, paused: false, hintLine: -1, hintT: 0, flash: {} };
  lv.lines.forEach(l => { l.hue = hueFor(l, P.W, P.H); l.path.forEach(([x,y]) => G.occ[y*P.W+x] = l.id); });
  $('lvl').textContent = daily ? 'DÉFI DU JOUR' : 'NIVEAU ' + n;
  $('hintN').textContent = G.hints;
  G.earned = 0; renderHearts(); updLeft(); updWallet(); AIDE.first(); AIDE.act();
  $('timer').textContent = G.chrono ? fmt(G.limit) : '';
  show('game'); layout();
}
function hueFor(l, W, H){
  let sx=0, sy=0; l.path.forEach(([x,y])=>{sx+=x;sy+=y;}); sx/=l.path.length; sy/=l.path.length;
  return ((sx/W)*0.55 + (sy/H)*0.45) * 300 - 10;
}
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
function updLeft(){ const n = G.dim3 ? L3D.remaining() : G.lines.filter(l=>l.alive).length; $('left').textContent = n + (n>1 ? ' tubes restants' : ' tube restant'); }
function renderHearts(){
  $('hearts').innerHTML = [0,1,2].map(i => `<svg viewBox="0 0 24 24" class="${i<G.hearts?'':'off'}"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.4.7-1.2 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill="${i<G.hearts?'#ff5c7a':'none'}" stroke="#ff8fa3" stroke-width="1.4"/></svg>`).join('');
}


// ---------- Synthwave : décor animé en shader WebGL ----------
const SKY = (() => {
  const cvs = $('sky'); let gl = null, prog, uR, uT, uP, uH, uS, U, pulse = 0, t0 = performance.now(), ok = false;
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision mediump float;uniform vec2 R;uniform float T,P,H,SR;uniform vec3 CT,CM,CL,CG,S1,S2;
  float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n1(float x){float i=floor(x),f=fract(x);return mix(h1(vec2(i,3.)),h1(vec2(i+1.,3.)),f*f*(3.-2.*f));}
  void main(){vec2 uv=gl_FragCoord.xy/R;float asp=R.x/R.y;float hz=H;vec3 col;
   vec3 top=CT,mid=CM,low=CL;
   if(uv.y>hz){float t=(uv.y-hz)/(1.-hz);
     col=mix(low*.6,mid,smoothstep(0.,.3,t));col=mix(col,top,smoothstep(.25,1.,t));
     vec2 sp=floor(gl_FragCoord.xy/2.);float s=h1(sp);col+=step(.9965,s)*vec3(.9,.85,1.)*(.45+.55*sin(T*1.7+s*60.))*smoothstep(.1,.6,t);
     vec2 c=vec2(.5,hz+.11);vec2 d=(uv-c)*vec2(asp,1.);float r=length(d);float sr=SR;
     float sunM=smoothstep(sr,sr-.003,r);float below=clamp((c.y-uv.y)/sr,0.,1.);
     float band=fract((c.y-uv.y)/.026+T*.25);float cut=step(band,below*.7)*step(uv.y,c.y);
     vec3 sc=mix(S1,S2,clamp((c.y+sr-uv.y)/(2.*sr),0.,1.));
     col=mix(col,sc,sunM*(1.-cut));col+=sc*.32*exp(-max(r-sr,0.)*7.)*(1.-sunM);
     float m=hz+.022+.055*n1(uv.x*asp*5.+2.)+.018*n1(uv.x*asp*19.+7.);float m2=hz+.01+.03*n1(uv.x*asp*9.+11.);
     if(uv.y<m){float k=(uv.y-hz)/(m-hz);col=mix(top*1.1,mid*.9,k*k);col+=CG*exp(-(m-uv.y)*220.)*.55;}
     if(uv.y<m2){col=mix(top*.5,mid*.45,(uv.y-hz)/(m2-hz));}
   }else{float y=hz-uv.y;float z=.11/(y+.002);float x=(uv.x-.5)*asp*z*9.;float gz=z*5.+T*.9;
     float px=asp*z*9./R.x*1.4;float pz=.55/((y+.002)*(y+.002))/R.y*1.4;
     float lx=1.-smoothstep(0.,px,abs(fract(x)-.5)*-1.+.5);float lz=1.-smoothstep(0.,pz,abs(fract(gz)-.5)*-1.+.5);
     lx=clamp(lx,0.,1.);lz=clamp(lz,0.,1.);float g=max(lx,lz);float fade=exp(-z*.02)*smoothstep(0.,.02,y);
     col=top*1.6+mid*exp(-y*6.);col+=g*CG*(.55+P*.9)*fade;col+=vec3(.5,.9,1.)*g*P*.35*fade;}
   col+=CG*exp(-abs(uv.y-hz)*110.)*.75;
   gl_FragColor=vec4(col,1.);}`;
  function init(){
    try { gl = cvs.getContext('webgl', { antialias:false, alpha:false, powerPreference:'low-power' }); } catch(e){}
    if (!gl) return;
    const sh = (t,s) => { const o = gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
    const v = sh(gl.VERTEX_SHADER,VS), f = sh(gl.FRAGMENT_SHADER,FS); if (!v||!f) { gl = null; return; }
    prog = gl.createProgram(); gl.attachShader(prog,v); gl.attachShader(prog,f); gl.linkProgram(prog); gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog,'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    uR = gl.getUniformLocation(prog,'R'); uT = gl.getUniformLocation(prog,'T'); uP = gl.getUniformLocation(prog,'P'); uH = gl.getUniformLocation(prog,'H'); uS = gl.getUniformLocation(prog,'SR'); U = {}; ['CT','CM','CL','CG','S1','S2'].forEach(k => U[k] = gl.getUniformLocation(prog,k));
    ok = true; size();
  }
  function size(){ if (!ok) return; const s = Math.min(window.devicePixelRatio||1, 1.5); cvs.width = Math.round(innerWidth*s); cvs.height = Math.round(innerHeight*s); gl.viewport(0,0,cvs.width,cvs.height); }
  function draw(dt){
    if (!ok || !SYN() || document.hidden) return;
    pulse = Math.max(0, pulse - dt*1.6);
    const inGame = $('game').classList.contains('on');
    gl.uniform2f(uR, cvs.width, cvs.height); gl.uniform1f(uT, (performance.now()-t0)/1000); gl.uniform1f(uP, Math.min(pulse,1.6)); gl.uniform1f(uH, inGame ? .2 : .14); gl.uniform1f(uS, inGame ? .15 : .07);
    const c = (DC().c || DECORS[0].c); gl.uniform3fv(U.CT, c.top); gl.uniform3fv(U.CM, c.mid); gl.uniform3fv(U.CL, c.low); gl.uniform3fv(U.CG, c.grid); gl.uniform3fv(U.S1, c.s1); gl.uniform3fv(U.S2, c.s2);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return { init, size, draw, kick(v=1){ pulse = Math.min(2, pulse+v); }, get ok(){ return ok; } };
})();

// ---------- Atelier (boutique) ----------
let shopTab = 'skin';
function drawSkinPreview(cvs, sk){
  const c = cvs.getContext('2d'), W = cvs.width = 168, H = cvs.height = 84; c.clearRect(0,0,W,H);
  const keep = cell; cell = 26; c.save();
  const sy = SYN(); 
  [[[18,22],[70,22],[70,62]],[[96,62],[96,22],[148,22]],[[30,62],[60,62]]].forEach((pts,i)=>{ const h = [40,130,250][i];
    if (sy) strokeLaser(c, pts, h, i===1, 1, 0, sk); else { const ks = S.skin; S.skin = sk.id; strokeGlass(c, pts, h, i===1); S.skin = ks; } });
  c.restore(); cell = keep;
}
function renderShop(){
  updWallet();
  document.querySelectorAll('#shopTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === shopTab));
  const list = shopTab === 'skin' ? SKINS : DECORS, owned = S.owned[shopTab], cur = shopTab === 'skin' ? S.skin : S.decor;
  $('shopGrid').innerHTML = list.map(it => {
    const has = owned.includes(it.id), on = cur === it.id;
    const pv = shopTab === 'skin' ? `<canvas class="pv" data-k="${it.id}"></canvas>` : (it.c ? `<div class="pv swt" style="background:linear-gradient(180deg,rgb(${it.c.top.map(v=>v*255|0)}) 0%,rgb(${it.c.mid.map(v=>v*255|0)}) 45%,rgb(${it.c.low.map(v=>v*255|0)}) 62%,rgb(${it.c.top.map(v=>v*255|0)}) 64%);"><i style="background:linear-gradient(rgb(${it.c.s1.map(v=>v*255|0)}),rgb(${it.c.s2.map(v=>v*255|0)}))"></i><u style="background:repeating-linear-gradient(90deg,rgb(${it.c.grid.map(v=>v*255|0)}) 0 1px,transparent 1px 14px)"></u></div>` : `<div class="pv swt prs"></div>`);
    const act = on ? '<button class="buy on" disabled>Équipé</button>' : has ? `<button class="buy" data-k="${it.id}">Équiper</button>` : `<button class="buy price${S.lumens < it.p ? ' poor' : ''}" data-k="${it.id}">${LUMEN_SVG}${it.p}</button>`;
    return `<div class="item${on?' on':''}" data-k="${it.id}">${pv}<div class="nm">${it.n}</div>${act}</div>`; }).join('');
  if (shopTab === 'skin') document.querySelectorAll('#shopGrid canvas.pv').forEach(cv2 => drawSkinPreview(cv2, SKINS.find(k => k.id === cv2.dataset.k)));
  document.querySelectorAll('#shopGrid .buy:not([disabled])').forEach(b => b.addEventListener('click', () => buy(b.dataset.k, b)));
}
function buy(id, btn){
  initAudio();
  const list = shopTab === 'skin' ? SKINS : DECORS, it = list.find(k => k.id === id), owned = S.owned[shopTab];
  if (!owned.includes(id)){
    if (S.lumens < it.p){ play('arrow_error', .45); const card = btn.closest('.item'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); $('shopMsg').textContent = `Il te manque ${it.p - S.lumens} lumens. Réussis des niveaux pour en gagner.`; return; }
    S.lumens -= it.p; owned.push(id); [0,2,4,5,7].forEach((st,i)=>pluck(st, .25, i*.06, 0, 1.2)); play('menu_ignite', .3); $('shopMsg').textContent = `${it.n} débloqué !`;
  } else { tok(0); $('shopMsg').textContent = ''; }
  if (shopTab === 'skin') S.skin = id; else S.decor = id;
  save(); applyTheme(); renderShop();
  const card = document.querySelector(`#shopGrid .item[data-k="${id}"]`); if (card){ card.classList.add('flash'); }
}

function applyTheme(){ document.body.classList.toggle('synth', SYN()); drawStatic(); if (window.L3D && L3D.redraw) L3D.redraw(); }


// ---------- Mode Formes 3D ----------
function load3D(){ return window.L3D ? Promise.resolve() : new Promise(res => addEventListener('l3d-ready', res, { once:true })); }
async function newShape(n){
  $('lvl').textContent = 'NIVEAU ' + n; $('left').textContent = 'Chargement…';
  G = { kind:'level', n, dim3:true, lines:[], removed:[], errors:0, hearts:3, hints:3, combo:0, chrono: S.mode==='chrono', time:0, limit:60, over:false, paused:false, hintLine:-1, flash:{}, earned:0 };
  show('game'); cv.classList.add('fx'); renderHearts(); updWallet(); anims.length = 0; parts.length = 0; floats.length = 0;
  await load3D();
  const info = L3D.start(n - 1, G);   // niveau 2 = premier cube
  G.limit = Math.round(info.count*3 + 30);
  $('lvl').textContent = 'NIVEAU ' + n + ' · CUBE ' + info.name.split(' ')[1];
  $('hintN').textContent = G.hints; $('timer').textContent = G.chrono ? fmt(G.limit) : '';
  updLeft(); layout(); AIDE.first(); AIDE.act();
  if (!store.get('tipcube', 0)) { store.set('tipcube', 1); setTimeout(()=>AIDE.say('Chaque face du cube a ses flèches. Fais tourner le cube avec ton pouce, pince pour zoomer, puis touche une flèche : elle sort si rien ne la bloque jusqu\'au bord de sa face.'), 600); }
}
window.LUMEN_CORE = {
  G: () => G, aideOpen: () => AIDE.open(), act: () => AIDE.act(), initAudio: () => initAudio(), skinHS: (h) => skinHS(h),
  onOk(pan){ const step = G.combo; arrowOk(G.combo, pan); G.combo++; vib(12); SKY.kick(.7); return step; },
  tick(i, pan){ if (S.pack === 'satis') zipTick(i, pan); },
  onOut(step, pan, x, y, hue){ if (S.pack === 'satis') popOut(step, pan); gainLumen(x, y, { hue }); vib(8); },
  onBlocked(pan){ G.errors++; G.combo = 0; G.hearts--; renderHearts(); AIDE.miss(2); arrowBlocked(pan); setTimeout(()=>play('heart_lost', .4), 180); vib([30,40,30]); if (G.hearts <= 0) setTimeout(()=>lose('Plus de cœurs'), 600); },
  afterChange(){ updLeft(); }, checkWin: () => checkWin(),
  draw2D(c, pts, hue, lit, alpha, red, cellPx){ const keep = cell; cell = cellPx; strokeGlass(c, pts, hue, lit, alpha, red ? 1 : 0); cell = keep; }
};

// ---------- Layout & drawing ----------
function layout(){
  if (!G) return;
  if (G.dim3){ const r = $('boardWrap').getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2.5); cv.style.width = r.width+'px'; cv.style.height = r.height+'px'; cv.width = Math.round(r.width*dpr); cv.height = Math.round(r.height*dpr); cell = Math.min(r.width, r.height)/9; window.L3D && L3D.resize(); return; }
  const wrap = $('boardWrap'); const r = wrap.getBoundingClientRect();
  const size = Math.floor(Math.min(r.width, r.height) - 4);
  if (size < 60) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.style.width = cv.style.height = size + 'px';
  cv.width = cv.height = Math.round(size*dpr);
  stat.width = stat.height = cv.width;
  const pad = size*0.045;
  cell = (size - pad*2) / Math.max(G.W, G.H);
  ox = pad + (size - pad*2 - cell*G.W)/2; oy = pad + (size - pad*2 - cell*G.H)/2;
  drawStatic();
}
const cx = x => ox + (x+.5)*cell, cy = y => oy + (y+.5)*cell;
function linePts(l){
  const pts = l.path.map(([x,y]) => [cx(x), cy(y)]);
  const [dx,dy] = DIRS[l.dir]; const h = pts[pts.length-1];
  pts[pts.length-1] = [h[0]+dx*cell*.22, h[1]+dy*cell*.22];
  return pts;
}


// ---------- Atelier : apparences des flèches et décors ----------
const SKINS = [
  { id:'neon', n:'Néon', p:0, pal:[322,278,188], s:100 },
  { id:'verre', n:'Verre clair', p:60, pal:[205,220,190], s:25, glass:true },
  { id:'emeraude', n:'Émeraude', p:80, pal:[150,125,170], s:95 },
  { id:'glace', n:'Glace', p:90, pal:[195,212,178], s:85 },
  { id:'sunset', n:'Coucher de soleil', p:110, pal:[16,338,44], s:100 },
  { id:'blanc', n:'Blanc pur', p:120, pal:[260,200,320], s:8 },
  { id:'or', n:'Or', p:150, pal:[44,32,54], s:95 },
  { id:'arc', n:'Arc-en-ciel', p:200, rainbow:true, s:100 }
];
const DECORS = [
  { id:'synth', n:'Synthwave', p:0, c:{ top:[.035,.01,.10], mid:[.24,.04,.36], low:[.85,.18,.52], grid:[1,.22,.85], s1:[1,.9,.42], s2:[1,.22,.6] } },
  { id:'prisme', n:'Prisme', p:0 },
  { id:'emeraude', n:'Nuit émeraude', p:180, c:{ top:[.01,.04,.045], mid:[.02,.2,.17], low:[.18,.72,.48], grid:[.3,1,.62], s1:[.85,1,.62], s2:[.1,.78,.55] } },
  { id:'ocean', n:'Océan', p:180, c:{ top:[.01,.02,.08], mid:[.03,.12,.32], low:[.2,.55,.92], grid:[.35,.82,1], s1:[.82,.96,1], s2:[.3,.5,1] } },
  { id:'aube', n:'Aube dorée', p:250, c:{ top:[.08,.03,.12], mid:[.45,.15,.25], low:[1,.55,.25], grid:[1,.62,.25], s1:[1,.96,.62], s2:[1,.45,.2] } }
];
const SK = () => SKINS.find(k => k.id === S.skin) || SKINS[0];
const DC = () => DECORS.find(k => k.id === S.decor) || DECORS[0];
function skinHS(h0, sk = SK()){
  const idx = h0 < 95 ? 0 : h0 < 170 ? 1 : 2;
  if (sk.rainbow){ const h = ((h0 % 360) + 360) % 360; return [h, 100, (h+150)%360, idx]; }
  if (sk.id === 'neon' && !SYN()) { const h = ((h0 % 360) + 360) % 360; return [h, 100, (h+150)%360, idx]; } // Prisme : arc-en-ciel d'origine
  return [sk.pal[idx], sk.s, sk.pal[(idx+1)%3], idx];
}

// ---------- Synthwave : tube laser à aberration chromatique ----------
const SYN = () => S.decor !== 'prisme';
const synthHue = h => h < 95 ? 322 : h < 170 ? 278 : 188;
const twin = h => h === 188 ? 322 : 188;
function strokeLaser(c, pts, hue0, lit, alpha=1, red=0, sk=SK()){
  const [hue, sat, tw, idx] = red ? [352,100,188,0] : skinHS(hue0, sk), w = cell*.5; const gl = !red && sk.glass;
  const tip = pts[pts.length-1], prev = pts[pts.length-2];
  const ang = Math.atan2(tip[1]-prev[1], tip[0]-prev[0]);
  const path = (dx=0,dy=0) => { c.beginPath(); c.moveTo(pts[0][0]+dx,pts[0][1]+dy); for (let i=1;i<pts.length;i++) c.lineTo(pts[i][0]+dx,pts[i][1]+dy);
    const L = cell*.34, a1 = ang+2.45, a2 = ang-2.45; const hx = tip[0]+Math.cos(ang)*cell*.12+dx, hy = tip[1]+Math.sin(ang)*cell*.12+dy;
    c.moveTo(hx+Math.cos(a1)*L, hy+Math.sin(a1)*L); c.lineTo(hx,hy); c.lineTo(hx+Math.cos(a2)*L, hy+Math.sin(a2)*L); };
  c.lineCap='round'; c.lineJoin='round';
  const k = lit ? 1 : .78;
  // halo
  c.save(); c.shadowColor = `hsla(${hue},${sat}%,${gl?80:60}%,${.9*alpha})`; c.shadowBlur = cell*(lit?1.1:.55);
  c.strokeStyle = `hsla(${hue},${sat}%,${gl?75:55}%,${(lit?.55:gl?.22:.32)*alpha})`; c.lineWidth = w*(lit?.62:.46); path(); c.stroke(); c.restore();
  // aberration chromatique : fantômes décalés de la couleur jumelle
  if (!red){ const o = Math.max(1, cell*.045)*(lit?1.6:1);
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `hsla(${tw},${sat}%,60%,${.22*alpha*k})`; c.lineWidth = w*.16; path(o,0); c.stroke();
    c.strokeStyle = `hsla(${(hue+40)%360},${sat}%,60%,${.16*alpha*k})`; path(-o,o*.5); c.stroke();
    c.globalCompositeOperation = 'source-over'; }
  // tube
  c.strokeStyle = `hsla(${hue},${sat}%,${gl?(lit?88:80):(lit?70:62)}%,${alpha*(gl?.55:1)})`; c.lineWidth = w*(gl?.34:.26); path(); c.stroke();
  // filament
  c.strokeStyle = `hsla(${hue},${sat}%,${lit?97:88}%,${alpha*(lit?1:.85)})`; c.lineWidth = w*(lit?.12:.08); path(); c.stroke();
  if (S.cb && !red) { const dash = CB_DASH[idx*2+1] || []; if (dash.length){ c.save(); c.setLineDash(dash.map(v=>v*cell)); c.strokeStyle='rgba(18,4,40,.9)'; c.lineWidth=w*.14; c.beginPath(); c.moveTo(pts[0][0],pts[0][1]); for (let i=1;i<pts.length;i++) c.lineTo(pts[i][0],pts[i][1]); c.stroke(); c.restore(); } }
}

const CB_DASH = [[],[.05,.16],[.32,.12],[.02,.1,.18,.1],[.5,.08,.06,.08],[.12,.12]];
function strokeGlass(c, pts, hue, lit, alpha=1, red=0){
  if (SYN()) return strokeLaser(c, pts, hue, lit, alpha, red);
  let sm = 1; if (!red){ const q = skinHS(hue); hue = q[0]; sm = q[1]/100; }
  const w = cell*.5;
  const col = (s0,l,a) => { const s = Math.round(s0*sm); return red ? `hsla(352,${s}%,${l}%,${a*alpha})` : `hsla(${hue},${s}%,${l}%,${a*alpha})`; };
  const tip = pts[pts.length-1], prev = pts[pts.length-2];
  const ang = Math.atan2(tip[1]-prev[1], tip[0]-prev[0]);
  const path = () => { c.beginPath(); c.moveTo(pts[0][0],pts[0][1]); for (let i=1;i<pts.length;i++) c.lineTo(pts[i][0],pts[i][1]); };
  const head = () => { c.beginPath(); const L = cell*.36, Wd = cell*.36;
    c.moveTo(tip[0]+Math.cos(ang)*L*.75, tip[1]+Math.sin(ang)*L*.75);
    c.lineTo(tip[0]+Math.cos(ang+2.3)*Wd, tip[1]+Math.sin(ang+2.3)*Wd);
    c.lineTo(tip[0]+Math.cos(ang-2.3)*Wd, tip[1]+Math.sin(ang-2.3)*Wd); c.closePath(); };
  c.lineCap='round'; c.lineJoin='round';
  // glow
  c.save(); c.shadowColor = col(100,60, lit ? .95 : .55); c.shadowBlur = cell*(lit ? .9 : .45);
  c.strokeStyle = col(100,55,lit ? .55 : .28); c.lineWidth = w*1.15; path(); c.stroke();
  c.fillStyle = col(100,60,lit?.6:.3); head(); c.fill(); c.restore();
  // rim (glass edge)
  c.strokeStyle = col(100, lit ? 82 : 70, .95); c.lineWidth = w; path(); c.stroke();
  c.fillStyle = col(100, lit?82:70, .95); head(); c.fill();
  // body (tinted glass)
  c.strokeStyle = col(95, lit ? 58 : 34, lit ? .95 : .9); c.lineWidth = w*.62; path(); c.stroke();
  c.save(); c.strokeStyle = col(95, lit?58:34, .95); c.lineWidth = w*.24; head(); c.stroke(); c.restore();
  // core filament / highlight
  c.strokeStyle = lit ? 'rgba(255,255,255,.95)' : col(100,80,.55); c.lineWidth = w*(lit?.2:.12); path(); c.stroke();
  if (S.cb && !red) { const dash = CB_DASH[Math.floor(((hue+20)%300)/50)%6]; if (dash.length){ c.save(); c.setLineDash(dash.map(v=>v*cell)); c.strokeStyle='rgba(10,8,25,.85)'; c.lineWidth=w*.22; path(); c.stroke(); c.restore(); } }
}
function drawStatic(){
  if (!G || G.dim3) return;
  sctx.setTransform(dpr,0,0,dpr,0,0);
  sctx.clearRect(0,0,stat.width,stat.height);
  // board frame
  const bw = cell*G.W, bh = cell*G.H;
  if (SYN()){
    const x0 = ox-cell*.3, y0 = oy-cell*.3, W0 = bw+cell*.6, H0 = bh+cell*.6;
    sctx.save();
    sctx.fillStyle = 'rgba(16,3,36,.78)'; sctx.fillRect(x0,y0,W0,H0);
    const sg = sctx.createLinearGradient(0,y0,0,y0+H0); sg.addColorStop(0,'rgba(120,40,200,.18)'); sg.addColorStop(1,'rgba(255,60,170,.10)'); sctx.fillStyle = sg; sctx.fillRect(x0,y0,W0,H0);
    sctx.fillStyle = 'rgba(255,255,255,.035)'; for (let y=y0; y<y0+H0; y+=3) sctx.fillRect(x0,y,W0,1);
    sctx.shadowColor = '#ff5fcf'; sctx.shadowBlur = cell*.6; sctx.strokeStyle = '#ffb6f0'; sctx.lineWidth = 2; sctx.strokeRect(x0,y0,W0,H0);
    sctx.shadowBlur = 0; sctx.strokeStyle = 'rgba(126,233,255,.9)'; sctx.lineWidth = 2.5; const t = cell*.6;
    [[x0,y0,1,1],[x0+W0,y0,-1,1],[x0,y0+H0,1,-1],[x0+W0,y0+H0,-1,-1]].forEach(([x,y,a,b])=>{ sctx.beginPath(); sctx.moveTo(x+a*t,y); sctx.lineTo(x,y); sctx.lineTo(x,y+b*t); sctx.stroke(); });
    sctx.restore();
    sctx.strokeStyle = 'rgba(160,120,255,.16)'; sctx.lineWidth = 1;
    for (let y=0;y<G.H;y++) for (let x=0;x<G.W;x++){ const a=cx(x), b=cy(y), s=cell*.07; sctx.beginPath(); sctx.moveTo(a-s,b); sctx.lineTo(a+s,b); sctx.moveTo(a,b-s); sctx.lineTo(a,b+s); sctx.stroke(); }
    const moving0 = new Set(anims.map(a=>a.line.id));
    for (const l of G.lines) if (l.alive && !moving0.has(l.id)) strokeGlass(sctx, linePts(l), l.hue, false);
    return;
  }
  sctx.save();
  const g = sctx.createLinearGradient(ox,oy,ox+bw,oy+bh);
  ['#ff4d6d','#ffb347','#ffe66d','#5dfc8d','#4dd8ff','#7b6dff','#ff5df2'].forEach((c,i,a)=>g.addColorStop(i/(a.length-1),c));
  sctx.globalAlpha = .07; sctx.fillStyle = g; if (cell > 4) rr(sctx, ox-cell*.25, oy-cell*.25, bw+cell*.5, bh+cell*.5, cell*.5); sctx.fill();
  sctx.globalAlpha = .55; sctx.strokeStyle = g; sctx.lineWidth = 1.2; sctx.stroke();
  sctx.restore();
  // dot grid
  sctx.fillStyle = 'rgba(255,255,255,.07)';
  for (let y=0;y<G.H;y++) for (let x=0;x<G.W;x++){ sctx.beginPath(); sctx.arc(cx(x),cy(y),cell*.05,0,7); sctx.fill(); }
  const moving = new Set(anims.map(a=>a.line.id));
  for (const l of G.lines) if (l.alive && !moving.has(l.id)) strokeGlass(sctx, linePts(l), l.hue, false);
}
function rr(c,x,y,w,h,r){ c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }

// polyline sub-path between distances a..b along pts
function subPath(pts, a, b){
  const out = []; let acc = 0;
  for (let i=1;i<pts.length;i++){
    const [x0,y0]=pts[i-1],[x1,y1]=pts[i]; const L = Math.hypot(x1-x0,y1-y0); if (!L) continue;
    const s0 = acc, s1 = acc+L;
    if (s1 >= a && s0 <= b){
      const t0 = Math.max(0,(a-s0)/L), t1 = Math.min(1,(b-s0)/L);
      if (!out.length) out.push([x0+(x1-x0)*t0, y0+(y1-y0)*t0]);
      out.push([x0+(x1-x0)*t1, y0+(y1-y0)*t1]);
    }
    acc = s1;
  }
  return out;
}
function pathLen(p){ let s=0; for (let i=1;i<p.length;i++) s+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]); return s; }

// ---------- Interaction ----------
function rayInfo(l){
  const [dx,dy] = DIRS[l.dir]; let [x,y] = l.path[l.path.length-1]; let k = 0;
  while (true){ x+=dx; y+=dy; if (x<0||y<0||x>=G.W||y>=G.H) return { free:true, dist:k }; const o = G.occ[y*G.W+x]; if (o>=0) return { free:false, dist:k, hit:o }; k++; }
}
function tapAt(px, py){
  if (!G || G.dim3 || G.over || G.paused || AIDE.open()) return;
  AIDE.act();
  const x = Math.floor((px-ox)/cell), y = Math.floor((py-oy)/cell);
  if (x<0||y<0||x>=G.W||y>=G.H) return;
  let id = G.occ[y*G.W+x];
  if (id < 0) { // forgiving: nearest neighbour cell
    let best=-1, bd=1e9; for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx=x+dx, ny=y+dy; if(nx<0||ny<0||nx>=G.W||ny>=G.H) continue; const o=G.occ[ny*G.W+nx]; if(o<0) continue; const d=Math.hypot(cx(nx)-px,cy(ny)-py); if(d<bd&&d<cell*.85){bd=d;best=o;} } id = best;
  }
  if (id < 0) return;
  const l = G.lines[id]; if (!l.alive || anims.some(a=>a.line===l)) return;
  const r = rayInfo(l);
  const pan = Math.max(-.8, Math.min(.8, (cx(l.path[l.path.length-1][0]) / (cell*G.W+ox*2))*2-1));
  if (r.free){
    l.alive = false; l.path.forEach(([x,y]) => G.occ[y*G.W+x] = -1);
    G.removed.push(l.id);
    arrowOk(G.combo, pan);
    G.combo++; vib(12); SKY.kick(.7);
    const pts = linePts(l); const [dx,dy] = DIRS[l.dir]; const t = pts[pts.length-1];
    const far = cell*(Math.max(G.W,G.H)+l.path.length+3);
    const ext = pts.concat([[t[0]+dx*far, t[1]+dy*far]]);
    const edge0 = (r.dist + .5 - .22)*cell;
    anims.push({ type:'out', line:l, pts:ext, len:pathLen(pts), s:0, v:0, t0:performance.now(), edge0, ncell:l.path.length, ticks:0, popped:false, step:G.combo-1, pan, ex:t[0]+dx*edge0, ey:t[1]+dy*edge0, dx, dy });
    drawStatic(); updLeft();
  } else {
    G.errors++; G.combo = 0; G.hearts--; renderHearts(); AIDE.miss(2);
    arrowBlocked(pan); setTimeout(()=>play('heart_lost', .4), 180); vib([30,40,30]);
    const pts = linePts(l); const [dx,dy] = DIRS[l.dir]; const t = pts[pts.length-1];
    const bump = r.dist*cell + cell*.28;
    const ext = pts.concat([[t[0]+dx*(bump+cell), t[1]+dy*(bump+cell)]]);
    anims.push({ type:'bump', line:l, pts:ext, len:pathLen(pts), bump, t0:performance.now() });
    G.flash[r.hit] = performance.now();
    drawStatic();
    if (G.hearts <= 0) setTimeout(()=>lose('Plus de cœurs'), 600);
  }
}
cv.addEventListener('pointerdown', e => { initAudio(); const b = cv.getBoundingClientRect(); tapAt(e.clientX-b.left, e.clientY-b.top); });

function undo(){
  if (G && G.dim3){ if (!G.over && L3D.undo()){ play('ui_toggle_off', .5); G.combo = Math.max(0, G.combo-1); updLeft(); } return; }
  if (!G || G.over || !G.removed.length || anims.length) return;
  const id = G.removed.pop(); const l = G.lines[id];
  l.alive = true; l.path.forEach(([x,y]) => G.occ[y*G.W+x] = id);
  play('ui_toggle_off', .5); G.combo = Math.max(0, G.combo-1);
  drawStatic(); updLeft();
}
function hint(){
  if (G && G.dim3){ if (G.over || G.hints<=0) return; if (L3D.hint()){ G.hints--; $('hintN').textContent = G.hints; play('ui_toggle_on', .5); pluck(4, .2); } return; }
  if (!G || G.over || G.hints<=0) return;
  const free = G.lines.filter(l => l.alive && rayInfo(l).free);
  if (!free.length) return;
  const l = free[Math.floor(Math.random()*free.length)];
  G.hints--; $('hintN').textContent = G.hints; G.hintLine = l.id; G.hintT = performance.now();
  play('ui_toggle_on', .5); glass(4, .2);
}

// ---------- Lumens ----------
const floats = [];
function gainLumen(x, y, l){
  if (!G) return; G.earned = (G.earned||0) + 1; S.lumens += 1; updWallet(); save();
  floats.push({ x, y, t:performance.now(), hue: skinHS(l.hue)[0] });
  for (let i=0;i<10;i++){ const a = Math.random()*6.283, v = cell*(1.5+Math.random()*3); parts.push({ x, y, vx:Math.cos(a)*v, vy:Math.sin(a)*v, life:.45, hue: Math.random()<.5 ? skinHS(l.hue)[0] : 48 }); }
}
const LUMEN_SVG = '<svg viewBox="0 0 20 20" class="lm"><path d="M10 1l4.2 6.3L10 19 5.8 7.3z" fill="url(#lmg)"/><path d="M10 1l4.2 6.3H5.8z" fill="#fff" opacity=".55"/><defs><linearGradient id="lmg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6a8"/><stop offset=".5" stop-color="#ff7ad9"/><stop offset="1" stop-color="#6be8ff"/></linearGradient></defs></svg>';
function updWallet(){ document.querySelectorAll('.wallet b').forEach(e => e.textContent = S.lumens); }

// ---------- Loop ----------
let last = performance.now();
function frame(now){
  const dt = Math.min(.05, (now-last)/1000); last = now;
  if (G && !G.paused && !G.over && !AIDE.open() && $('game').classList.contains('on')){
    if (G.chrono){ G.time += dt; const left = G.limit - G.time; $('timer').textContent = fmt(left); $('timer').classList.toggle('low', left < 10); if (left <= 0) lose('Temps écoulé'); }
  }
  SKY.draw(dt);
  if (G && $('game').classList.contains('on')) render(now, dt);
  requestAnimationFrame(frame);
}
function render(now, dt){
  ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,cv.width,cv.height);
  if (!G.dim3) ctx.drawImage(stat,0,0);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if (!G.dim3) {
  // hint pulse
  if (G.hintLine >= 0){ const l = G.lines[G.hintLine]; const k = (now-G.hintT)/1000;
    if (!l.alive || k > 3.2) G.hintLine = -1; else { ctx.globalAlpha = .5+.5*Math.sin(k*9); strokeGlass(ctx, linePts(l), l.hue, true); ctx.globalAlpha = 1; } }
  // flashed obstacles
  for (const id in G.flash){ const k=(now-G.flash[id])/1000; const l=G.lines[id]; if (k>.5||!l.alive){ delete G.flash[id]; continue; } ctx.globalAlpha = 1-k*2; strokeGlass(ctx, linePts(l), l.hue, true, 1, 1); ctx.globalAlpha = 1; }
  // animations
  for (let i=anims.length-1;i>=0;i--){
    const a = anims[i]; const k = (now-a.t0)/1000;
    if (a.type==='out'){
      const lit = Math.min(1, k/.07);
      if (k < .07){ strokeGlass(ctx, subPath(a.pts,0,a.len), a.line.hue, true); continue; }
      a.v = Math.min(a.v + dt*cell*95, cell*34); a.s += a.v*dt;
      const p = subPath(a.pts, a.s, a.s+a.len);
      if (p.length >= 2){
        // light trail
        const tr = subPath(a.pts, Math.max(0,a.s-cell*2.5), a.s+cell*.2);
        if (tr.length>=2){ ctx.save(); ctx.lineCap='round'; ctx.strokeStyle = `hsla(${skinHS(a.line.hue)[0]},${skinHS(a.line.hue)[1]}%,70%,.25)`; ctx.lineWidth = cell*.25; ctx.beginPath(); ctx.moveTo(tr[0][0],tr[0][1]); tr.forEach(q=>ctx.lineTo(q[0],q[1])); ctx.stroke(); ctx.restore(); }
        strokeGlass(ctx, p, a.line.hue, lit>0);
        if (Math.random() < .6){ const h = p[p.length-1]; parts.push({ x:h[0], y:h[1], vx:(Math.random()-.5)*cell*2, vy:(Math.random()-.5)*cell*2, life:.5, hue: Math.random()<.5 ? skinHS(a.line.hue)[0] : skinHS(a.line.hue)[2] }); }
      }
      if (S.pack === 'satis') while (a.ticks < a.ncell && a.s > a.edge0 + a.ticks*cell){ zipTick(a.ticks + (a.step%5)*2, a.pan); a.ticks++; }
      if (!a.popped && a.s > a.edge0 + a.len*.92){ a.popped = true; if (S.pack === 'satis') popOut(a.step, a.pan); gainLumen(a.ex, a.ey, a.line); vib(8); }
      const tail = a.pts.length ? subPath(a.pts, a.s, a.s+1) : [];
      if (a.s > pathLen(a.pts) - a.len || (tail.length && offBoard(tail[0]))){ anims.splice(i,1); if (!a.popped){ a.popped = true; gainLumen(a.ex, a.ey, a.line); } checkWin(); }
    } else if (a.type==='bump'){
      const T = .38; const u = Math.min(1,k/T);
      const off = (u < .4 ? (u/.4) : (1-(u-.4)/.6)) * a.bump; const e = off*(u<.4 ? 1 : 1);
      const p = subPath(a.pts, e, e+a.len);
      strokeGlass(ctx, p, a.line.hue, true, 1, u<.85 ? 1 : 0);
      if (u >= 1){ anims.splice(i,1); drawStatic(); }
    }
  }
  }
  // +1 lumen qui monte
  for (let i=floats.length-1;i>=0;i--){ const f = floats[i]; const k = (now-f.t)/900; if (k>=1){ floats.splice(i,1); continue; }
    const y = f.y - k*cell*1.6, a = 1-k*k; ctx.save(); ctx.globalAlpha = a; ctx.font = `700 ${Math.round(cell*.52)}px Orbitron, Outfit, sans-serif`; ctx.textAlign = 'center';
    ctx.shadowColor = `hsl(${f.hue},100%,60%)`; ctx.shadowBlur = cell*.4; ctx.fillStyle = '#fff'; ctx.fillText('+1', Math.max(cell*.6, Math.min(cv.width/dpr-cell*.6, f.x)), Math.max(cell*.6, y)); ctx.restore(); }
  // particles
  for (let i=parts.length-1;i>=0;i--){ const q = parts[i]; q.life -= dt; if (q.life<=0){ parts.splice(i,1); continue; }
    q.x += q.vx*dt; q.y += q.vy*dt; ctx.fillStyle = `hsla(${q.hue},100%,75%,${q.life*1.6})`; ctx.beginPath(); ctx.arc(q.x,q.y,cell*.06*(q.life*2),0,7); ctx.fill(); }
}
function offBoard([x,y]){ const s = cv.width/dpr; return x < -cell || y < -cell || x > s+cell || y > s+cell; }

function stars(){
  let s = G.errors===0 ? 3 : G.errors===1 ? 2 : 1;
  if (G.chrono && s===3 && (G.limit-G.time)/G.limit < .3) s = 2;
  return s;
}
function checkWin(){
  if (G.over) return;
  if (G.dim3 ? (L3D.remaining() > 0 || L3D.animating()) : (G.lines.some(l=>l.alive) || anims.length)) return;
  G.over = true; const s = stars();
  const key = G.kind==='daily' ? 'd'+G.dkey : G.kind==='shape' ? 's'+G.n : 'l'+G.n;
  const first = !S.stars[key];
  let bonus = [0,4,8,15][s] + (first ? 10 : 0) + (G.chrono ? 5 : 0); if (G.kind === 'daily') bonus *= 2;
  G.bonus = bonus; G.first = first; S.lumens += bonus;
  S.stars[key] = Math.max(S.stars[key]||0, s);
  if (G.kind==='level' && G.n >= S.level) S.level = G.n+1;
  if (G.kind==='shape' && G.n >= S.level3) S.level3 = G.n+1;
  save();
  // finale: arpeggio + ignition
  finale();
  play('menu_ignite', .45); SKY.kick(2); duck(.4, 2.2);
  vib([20,60,20,60,40]);
  setTimeout(()=>endModal(true, s), 700);
}
function lose(why){
  if (G.over) return; G.over = true; save(); play('heart_lost', .6, .8);
  setTimeout(()=>endModal(false, 0, why), 500);
}
function endModal(win, s, why){
  $('endT').textContent = win ? (G.kind==='daily' ? 'DÉFI RÉUSSI' : 'BRAVO') : 'PERDU';
  $('endStars').innerHTML = [0,1,2].map(i=>`<svg viewBox="0 0 24 24" class=""><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z" fill="url(#sg${i})" stroke="#fff" stroke-width=".8"/><defs><linearGradient id="sg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${['#ff4d6d','#ffe66d','#4dd8ff'][i]}"/><stop offset="1" stop-color="${['#ffb347','#5dfc8d','#7b6dff'][i]}"/></linearGradient></defs></svg>`).join('');
  $('endN').textContent = win ? (G.errors ? G.errors + (G.errors>1?' erreurs':' erreur') : 'Sans faute') + (G.chrono ? ' · ' + fmt(G.time) : '') : why;
  $('endNext').style.display = win && G.kind!=='daily' ? '' : 'none';
  const ear = G.earned||0, bon = win ? G.bonus : 0;
  $('endGain').innerHTML = `<div class="gl"><span>Tubes libérés</span><b>+${ear}</b></div>` + (win ? `<div class="gl"><span>Bonus étoiles${G.first?' · 1re fois':''}${G.chrono?' · chrono':''}${G.kind==='daily'?' · défi ×2':''}</span><b>+${bon}</b></div>` : `<div class="gl"><span>Tes lumens ramassés sont gardés</span><b></b></div>`)
    + `<div class="wallet big">${LUMEN_SVG}<b>${S.lumens - bon}</b></div>`;
  $('mEnd').classList.add('on');
  if (win) [...$('endStars').children].forEach((el,i)=>{ if (i<s) setTimeout(()=>{ el.classList.add('on'); arrowOk(i*2, 0); pluck(i*2, .25, 0, 0, 1.1); }, 250+i*260); });
  if (win && bon > 0){ const w = $('endGain').querySelector('.wallet b'); let v = S.lumens - bon, n = 0; const start = 300 + s*260;
    setTimeout(function step(){ const inc = Math.max(1, Math.round(bon/18)); v = Math.min(S.lumens, v+inc); w.textContent = v; w.parentNode.classList.remove('bump'); void w.offsetWidth; w.parentNode.classList.add('bump'); coinTick(n++); if (v < S.lumens) setTimeout(step, 55); else updWallet(); }, start); }
  else updWallet();
}

// ---------- Screens & UI ----------
function show(id){ if (id !== 'game' && window.L3D) { L3D.stop(); cv.classList.remove('fx'); } document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on', s.id===id)); if (id==='game') requestAnimationFrame(layout); if (id==='menu') menuMeta(); }
function menuMeta(){
  const total = Object.values(S.stars).reduce((a,b)=>a+b,0);
  $('menuMeta').textContent = `Niveau ${S.level} · ${total} étoile${total>1?'s':''}`; updWallet();
  $('mZen').classList.toggle('on', S.mode==='zen'); $('mChrono').classList.toggle('on', S.mode==='chrono');
}
const tap = (id, fn, snd='ui_tap') => $(id).addEventListener('click', () => { initAudio(); if (snd) play(snd, .5); fn(); });
tap('bPlay', () => { play('menu_ignite', .45); newGame('level', S.level); }, null);
tap('bDaily', () => { play('menu_ignite', .45); newGame('daily', 0); }, null);
tap('mZen', () => { S.mode='zen'; save(); menuMeta(); });
tap('mChrono', () => { S.mode='chrono'; save(); menuMeta(); });
tap('bSet', () => $('mSet').classList.add('on'));
tap('bShop', () => { $('shopMsg').textContent = ''; renderShop(); $('mShop').classList.add('on'); });
tap('shopClose', () => { $('mShop').classList.remove('on'); menuMeta(); });
document.querySelectorAll('#shopTabs button').forEach(b => b.addEventListener('click', () => { initAudio(); tok(0); shopTab = b.dataset.t; $('shopMsg').textContent=''; renderShop(); }));
tap('setClose', () => $('mSet').classList.remove('on'));
tap('gBack', () => { G.paused = true; $('mPause').classList.add('on'); });
tap('gPause', () => { G.paused = true; $('mPause').classList.add('on'); });
tap('pResume', () => { G.paused = false; $('mPause').classList.remove('on'); });
tap('pRestart', () => { $('mPause').classList.remove('on'); anims.length = 0; newGame(G.kind, G.n); });
tap('pSet', () => $('mSet').classList.add('on'));
tap('pMenu', () => { $('mPause').classList.remove('on'); anims.length = 0; G = null; show('menu'); });
tap('gHint', hint, null);
tap('gUndo', undo, null);
tap('endNext', () => { $('mEnd').classList.remove('on'); newGame('level', G.n+1); });
tap('endRetry', () => { $('mEnd').classList.remove('on'); newGame(G.kind, G.n); });
tap('endMenu', () => { $('mEnd').classList.remove('on'); G = null; show('menu'); });

$('track').innerHTML = TRACKS.map((t,i)=>`<option value="${i}">${t.t}</option>`).join('');
$('track').value = S.track; $('pack').value = S.pack; $('vMus').value = S.mus; $('vSfx').value = S.sfx;
$('swVib').setAttribute('aria-checked', S.vib); $('swCb').setAttribute('aria-checked', S.cb);
$('pack').addEventListener('change', e => { S.pack = e.target.value; save(); initAudio(); setTimeout(()=>{ [0,1,2].forEach((s,i)=>setTimeout(()=>arrowOk(s, 0), i*180)); }, 60); });
$('track').addEventListener('change', e => { S.track = +e.target.value; save(); initAudio(); startMusic(); });
$('vMus').addEventListener('input', e => { S.mus = +e.target.value; save(); initAudio(); applyVolumes(); });
$('vSfx').addEventListener('input', e => { S.sfx = +e.target.value; save(); initAudio(); applyVolumes(); });
$('vSfx').addEventListener('change', () => arrowOk(2, 0));
$('swVib').addEventListener('click', e => { S.vib = !S.vib; save(); e.currentTarget.setAttribute('aria-checked', S.vib); initAudio(); play(S.vib?'ui_toggle_on':'ui_toggle_off', .5); vib(20); });
$('swCb').addEventListener('click', e => { S.cb = !S.cb; save(); e.currentTarget.setAttribute('aria-checked', S.cb); initAudio(); play(S.cb?'ui_toggle_on':'ui_toggle_off', .5); drawStatic(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G && !G.over && $('game').classList.contains('on')) { G.paused = true; $('mPause').classList.add('on'); } if (musicEl) document.hidden ? musicEl.pause() : (AC && musicEl.play().catch(()=>{})); });
addEventListener('resize', () => { layout(); SKY.size(); });
window.__lumen3 = { newShape };

// AWE Games : bouton de retour à l'appli quand le jeu est lancé depuis elle
let HUB=false; try{ HUB=/\/lumen\/(index\.html)?$/.test(location.pathname)||location.hash==='#awe'; }catch(e){}
const toHub = () => { save(); if (musicEl) musicEl.pause(); location.href = '../index.html'; };
if (HUB){ $('bHub').classList.remove('gone'); $('pHub').classList.remove('gone'); }
tap('bHub', toHub); tap('pHub', toHub);
AIDE.init({ id:'lumen', title:'Lumen', idle:45,
  playing:()=>!!G && !G.over && !G.paused && $('game').classList.contains('on'),
  theme:{ bg:'rgba(16,13,36,.96)', fg:'#eeeaff', ac:'#4dd8ff', on:'#0a0918', line:'rgba(180,160,255,.45)', r:'22px', top:118 },
  rules:['Chaque tube de verre se termine par une flèche : touche-le pour l\'allumer.',
    'Si rien ne se trouve entre sa flèche et le bord, il glisse le long de son tracé et sort de la grille.',
    'S\'il est bloqué par un autre tube, il cogne et tu perds un cœur. Tu en as trois par niveau.',
    'Vide toute la grille. Sans faute, c\'est trois étoiles. En mode Chrono, finis avant la fin du temps.'],
  tips:['Commence par les tubes au bord dont la flèche pointe vers l\'extérieur.',
    'Suis la ligne droite devant une flèche : si un autre tube la coupe, libère-le d\'abord.',
    'Bloqué ? L\'ampoule fait clignoter un tube qui peut sortir.',
    'La grille a toujours une solution, quel que soit l\'ordre que tu as suivi jusque-là.',
    '« Annuler » remet le dernier tube sorti.'] });
tap('pRules', () => { $('mPause').classList.remove('on'); G.paused = false; AIDE.rules(); });
SKY.init(); applyTheme();
menuMeta();
requestAnimationFrame(frame);
window.__lumen = { generate, newGame, get G(){ return G; }, rayInfo, tapAt, cx, cy };
}
