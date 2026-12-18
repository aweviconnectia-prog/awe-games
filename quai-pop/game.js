// Quai Pop · présentation, navigation, progression locale.
// La logique vit dans engine.js : ici on ne fait qu'afficher l'état et rejouer, en animation, la liste d'événements d'un coup.
(function(){
'use strict';
const VERSION='2.0';
const D=window.QP_DATA, E=window.QP_ENGINE;
const $=id=>document.getElementById(id);
const app=$('app'), cv=$('cv'), ctx=cv.getContext('2d');
const bg=document.createElement('canvas');
const COL=D.COLORS;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const easeOut=t=>1-(1-t)*(1-t), easeIn=t=>t*t, easeBack=t=>{const s=1.5;return 1+(s+1)*Math.pow(t-1,3)+s*Math.pow(t-1,2);};
const WORLD={riviera:{name:'Riviera',sub:'Le port au soleil',cls:'wr'},sakura:{name:'Sakura',sub:'La gare des cerisiers',cls:'ws'},alpes:{name:'Alpes',sub:'La station au coucher du soleil',cls:'wa'},neon:{name:'Néon',sub:'La sortie du festival',cls:'wn'}};
const DIRN={E:'l’est',O:'l’ouest',S:'le sud',N:'le nord'};
let HUB=false; try{ HUB=/\/quai-pop\/(index\.html)?$/.test(location.pathname)||location.hash==='#awe'||sessionStorage.getItem('awe')==='1'; }catch(e){}

// ---------- symboles de couleur (24×24) ----------
const SYM={cercle:'M12 4a8 8 0 1 0 0.01 0Z',triangle:'M12 3.2L21.2 19.4H2.8Z',
  'cœur':'M12 20.6C5.2 15.8 2.6 12.2 2.6 8.8 2.6 6 4.8 3.9 7.4 3.9c2 0 3.5 1.1 4.6 2.8 1.1-1.7 2.6-2.8 4.6-2.8 2.6 0 4.8 2.1 4.8 4.9 0 3.4-2.6 7-9.4 11.8Z',
  losange:'M12 2L21.5 12 12 22 2.5 12Z',feuille:'M4 20C4 10.5 10 4 20.2 3.8 20.2 14 14 20 4 20Z',
  'étoile':'M12 2.2l3 6.3 6.8.8-5 4.7 1.3 6.8L12 17.4l-6.1 3.4 1.3-6.8-5-4.7 6.8-.8Z'};
const SYMP={}; for(const k in SYM) try{ SYMP[k]=new Path2D(SYM[k]); }catch(e){}
const LOCK='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="vertical-align:middle"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const symSvg=(ck)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+SYM[COL[ck].symbol]+'"/></svg>';
function drawSym(c,ck,x,y,r,fill){ const p=SYMP[COL[ck].symbol]; if(!p) return; c.save(); c.translate(x-r,y-r); c.scale(r/12,r/12); c.fillStyle=fill; c.fill(p); c.restore(); }

// ---------- couleurs ----------
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function mix(h,f){ const [r,g,b]=rgb(h), m=f<0?0:255, t=Math.abs(f); return 'rgb('+Math.round(r+(m-r)*t)+','+Math.round(g+(m-g)*t)+','+Math.round(b+(m-b)*t)+')'; }
const PAL={}; for(const k in COL){ const h=COL[k].hex; PAL[k]={base:h,light:mix(h,.35),hi:mix(h,.6),dark:mix(h,-.3),side:mix(h,-.18),deep:mix(h,-.5)}; }
const SKIN=['#f6cfa9','#dca47b','#b07650','#7d4b2f','#efd6bd','#c98d63'];

// ---------- sauvegarde ----------
const KEY='quaipop.save', SAVE_V=1;
function loadSave(){
  const def={v:SAVE_V,done:[],last:0,settings:{sound:true,vib:true,sym:false,calm:matchMedia('(prefers-reduced-motion: reduce)').matches},tuto:{},active:null};
  let o=null; try{ o=JSON.parse(localStorage.getItem(KEY)||'null'); }catch(e){ o=null; }
  if(!o||typeof o!=='object') return def;
  if(Array.isArray(o.done)) def.done=[...new Set(o.done.filter(n=>Number.isInteger(n)&&n>=1&&n<=20))].sort((a,b)=>a-b);
  if(Number.isInteger(o.last)&&o.last>=1&&o.last<=20) def.last=o.last;
  if(o.settings&&typeof o.settings==='object') for(const k in def.settings) if(typeof o.settings[k]==='boolean') def.settings[k]=o.settings[k];
  if(o.tuto&&typeof o.tuto==='object') for(const k in o.tuto) if(o.tuto[k]===true) def.tuto[k]=true;
  if(o.active&&Number.isInteger(o.active.id)&&o.active.id>=1&&o.active.id<=20&&Array.isArray(o.active.moves))
    def.active={id:o.active.id,moves:o.active.moves.filter(v=>Number.isInteger(v)&&v>=0&&v<31).slice(0,31)};
  return def;
}
let SV=loadSave();
function save(){ try{ localStorage.setItem(KEY,JSON.stringify(SV)); }catch(e){} }
const maxDone=()=>SV.done.length?Math.max(...SV.done):0;
const unlocked=()=>Math.min(20,maxDone()+1);
const isDone=id=>SV.done.includes(id);

// ---------- son et vibrations ----------
const AU={c:null,m:null,nb:null};
const canVib=typeof navigator.vibrate==='function';
function ac(){ if(!SV.settings.sound||document.hidden) return null;
  if(!AU.c){ try{ AU.c=new (window.AudioContext||window.webkitAudioContext)(); AU.m=AU.c.createGain(); AU.m.gain.value=.55; AU.m.connect(AU.c.destination); }catch(e){ AU.c=null; return null; } }
  if(AU.c.state==='suspended') AU.c.resume().catch(()=>{}); return AU.c; }
function tone(f,t0,dur,type,vol,f2){ const a=ac(); if(!a) return; const o=a.createOscillator(), g=a.createGain(), t=a.currentTime+t0;
  o.type=type||'sine'; o.frequency.setValueAtTime(f,t); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(vol||.1,t+.012); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g); g.connect(AU.m); o.start(t); o.stop(t+dur+.03); }
function swish(dur,vol,f0,f1){ const a=ac(); if(!a) return;
  if(!AU.nb){ const n=a.sampleRate*.5|0; AU.nb=a.createBuffer(1,n,a.sampleRate); const d=AU.nb.getChannelData(0); let s=1; for(let i=0;i<n;i++){ s=(s*16807)%2147483647; d[i]=(s/2147483647)*2-1; } }
  const src=a.createBufferSource(), f=a.createBiquadFilter(), g=a.createGain(), t=a.currentTime;
  src.buffer=AU.nb; f.type='bandpass'; f.Q.value=1.4; f.frequency.setValueAtTime(f0,t); f.frequency.exponentialRampToValueAtTime(f1,t+dur);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+.04); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  src.connect(f); f.connect(g); g.connect(AU.m); src.start(t); src.stop(t+dur+.02); }
const SFX={
  exit(){ swish(.26,.10,500,1600); tone(120,0,.2,'sine',.05,190); },
  board(k){ tone(560+k*55,0,.08,'sine',.085); tone(1120+k*110,.005,.05,'triangle',.02); },
  depart(){ tone(659,0,.13,'sine',.07); tone(880,.1,.2,'sine',.07); swish(.3,.05,1200,400); },
  blocked(){ tone(160,0,.13,'sine',.12,105); tone(90,0,.08,'triangle',.05); },
  win(){ [523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.1,.32,'sine',.085)); },
  lose(){ tone(392,0,.22,'sine',.07); tone(311,.17,.34,'sine',.07); },
  ui(){ tone(720,0,.05,'sine',.04); }
};
function vib(p){ if(SV.settings.vib&&canVib) try{ navigator.vibrate(p); }catch(e){} }

// ---------- état de la partie et état affiché ----------
let G=null;            // {id, level, P, moves, states, state}
let B3=null, M3=null, use3D=false, lastBlocked=null;   // rendu 3D (three.js local) ; repli 2D si WebGL indisponible
// État affiché : il court derrière l'état logique. Chaque place de la boucle porte la file de ses opérations en attente
// ({hop} : sauter vers un bus quand elle passe devant la sortie ; {fill} : accueillir quelqu'un en passant sous un bras).
const V={mask:0,dock:[],loop:[],rot:0,speed:0,sup:0,supF:0,boarded:0,movers:[],flyers:[],fx:[],conf:[]};
let arrivals=[], pendingEnd=false, busyT=0, lastBoardSfx=0;
let hintId=null, hintTok=0, insp=null, focus=null, tipKey=null, tipTimer=0;
function syncView(){ const s=G.state; V.mask=s.mask; V.dock=s.dock.map(d=>d?{id:d.id,load:d.load,yo:0}:null);
  V.loop=s.slots.map(c=>({c,ops:[]})); V.sup=V.supF=s.pos; V.boarded=s.boarded; V.movers=[]; V.flyers=[]; arrivals=[]; anims=[]; pendingEnd=false; busyT=0; dirty=true; }

// ---------- mise en page ----------
let Wd=0,Hd=0,dpr=1; const R={}; let GEO=null, Q=null, ST=null;
function layout(){ return layout3D(); }
// Bulle de conseil : jamais sur un bus. Sous le plateau, sinon au-dessus, sinon sur le quai (ou sur la station si le conseil montre le quai).
function placeTip(){ if(!GEO) return; const {c,Z,oy,gh,K}=GEO, H=gh*K*c, th=$('tip').offsetHeight||48;
  const below=R.g.y+R.g.h-(oy+H+c*.2), above=oy-Z-c*.2-R.g.y; let y;
  if(below>=th+4) y=oy+H+c*.2+(below-th)/2; else if(above>=th+4) y=R.g.y+(above-th)/2;
  else y=focus==='bay4'?R.st.y+R.st.h-th-14:R.q.y+(R.q.h-th)/2;
  $('tip').style.top=y+'px'; }
function layout3D(){
  const r=app.getBoundingClientRect(); Wd=r.width; Hd=r.height; dpr=Math.min(window.devicePixelRatio||1,3);
  cv.width=Math.round(Wd*dpr); cv.height=Math.round(Hd*dpr);
  const cs=getComputedStyle($('safe')); const sT=parseFloat(cs.paddingTop)||0, sB=parseFloat(cs.paddingBottom)||0;
  const U=Hd-sT-sB; let y=sT;
  const small=U<700, hSt=U*(small?.33:.37), hQ=small?Math.max(70,U*.12):Math.max(80,U*.13), hCtl=Math.max(small?72:80,U*.105), hG=U-hSt-hQ-hCtl;
  R.top={y:sT,h:0}; R.st={y,h:hSt}; y+=hSt; R.q={y,h:hQ}; y+=hQ; R.g={y,h:hG}; y+=hG; R.ctl={y,h:hCtl};
  const [gw,gh]=G.level.grid, K=M3.K, LIFT=M3.LIFT;
  const c=Math.max(8,Math.floor(Math.min(Wd*.92/gw,(hG-14)/(gh*K+LIFT+.15)))), H=gh*K*c, Z=LIFT*c;
  GEO={c,K,Z,gw,gh,ox:Math.round((Wd-gw*c)/2),oy:Math.round(R.g.y+Math.min((hG-H-Z)/2,16)+Z),pw:(1-M3.BUS_W)/2*c,pl:M3.BUS_GAP/2*c};
  Q={n:G.P.bays}; ST=null;
  B3.layout({W:Wd,H:Hd,dpr,k:c,ox:GEO.ox,oy:GEO.oy});
  B3.build({level:G.level,P:G.P,world:G.level.world,R,bays:G.P.bays});
  const ti=B3.ring.title, px=v=>v+'px', th=ti.y1-ti.y0-sT;   // le titre tient entre les deux bras, au-dessus de la boucle
  document.body.classList.toggle('compact',th<120||ti.x1-ti.x0<190);
  Object.assign($('top').style,{left:px(ti.x0),right:'auto',width:px(ti.x1-ti.x0),top:px(ti.y0+sT+2),height:px(Math.max(40,th-4)),paddingRight:'0'});
  Object.assign($('bPause').style,{top:px(sT+8),right:'10px'});
  Object.assign($('qHit').style,{top:px(R.st.y),height:px(R.st.h)});
  Object.assign($('ctl').style,{top:px(R.ctl.y),height:px(R.ctl.h)});
  placeTip(); $('toast').style.top=px(Math.max(R.g.y+2,GEO.oy-Z-36));
  for(const b of ['lose','help']) $(b).style.bottom=px(Hd-R.ctl.y+6);
  dirty=true;
}
// rectangle au sol (projeté) d'un bus du parking, déjà réduit à 90 % de la voie
function busRect(b){ const {c,K,ox,oy}=GEO, pw=GEO.pw!=null?GEO.pw:c*.07, pl=GEO.pl!=null?GEO.pl:c*.06, horiz=b.dir==='E'||b.dir==='O';
  const x=ox+b.x*c+(horiz?pl:pw), y=oy+b.y*c*K+(horiz?pw:pl)*K;
  const w=(horiz?b.len:1)*c-2*(horiz?pl:pw), h=((horiz?1:b.len)*c-2*(horiz?pw:pl))*K; return {x,y,w,h}; }
function cellCenter(x,y){ return {x:GEO.ox+(x+.5)*GEO.c,y:GEO.oy+(y+.5)*GEO.c*GEO.K}; }
// ---------- primitives ----------
function rr(c,x,y,w,h,r){ r=Math.max(0,Math.min(r,w/2,h/2)); c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
function ell(c,x,y,rx,ry){ c.beginPath(); c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2); }

function ringAround(c,id,col){ const b=G.P.buses[id], r=busRect(b), Z=GEO.Z, rad=Math.min(r.w,r.h+Z)*.22; c.strokeStyle=col; c.lineWidth=3; rr(c,r.x-4,r.y-Z-4,r.w+8,r.h+Z+8,rad+4); c.stroke(); }

// ---------- rendu image par image ----------
let dirty=true, raf=0, lastT=0;
function draw(now){ return draw3D(now); }
// Rendu 3D + calque 2D transparent (badges, anneaux, indices, marques de contact, trajet inspecté)
function draw3D(now){
  const c=ctx, P=G.P, {c:cs,K,Z,ox,oy}=GEO, pulse=.5+.5*Math.sin(now/220), calm=SV.settings.calm, sh={};
  for(const f of V.fx) if(f.type==='shake'&&now-f.t0<f.dur){ const p=(now-f.t0)/f.dur, a=Math.sin(p*Math.PI*6)*(1-p)*cs*.09; sh[f.id]={dx:f.dir==='E'||f.dir==='O'?a:0,dy:f.dir==='S'||f.dir==='N'?a*K:0}; }
  B3.update(V,now,sh); B3.render();
  c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cv.width,cv.height); c.setTransform(dpr,0,0,dpr,0,0);
  if(insp!=null&&E.has(G.state,insp)){ const b=P.buses[insp], ob=E.firstObstacle(P,G.state,insp);
    for(const [x,y] of b.ray){ const hit=ob&&ob.cell[0]===x&&ob.cell[1]===y; c.fillStyle=hit?'rgba(255,88,85,.5)':'rgba(255,255,255,.55)'; rr(c,ox+x*cs+3,oy+y*cs*K+3,cs-6,cs*K-6,6); c.fill(); if(hit) break; } }
  for(const f of V.fx) if(f.type==='block'&&now-f.t0<f.dur&&((V.mask>>>f.id)&1)) ringAround(c,f.id,'rgba(255,88,85,'+(1-(now-f.t0)/f.dur)+')');
  if(hintId!=null&&((V.mask>>>hintId)&1)){ ringAround(c,hintId,'rgba(255,191,60,'+(.55+.45*pulse)+')'); const r=busRect(P.buses[hintId]), x=r.x+r.w/2, y=r.y-Z-8-(calm?0:pulse*5);
    c.fillStyle='#ffbf3c'; c.strokeStyle='#14294b'; c.lineWidth=2; c.beginPath(); c.moveTo(x-9,y-12); c.lineTo(x+9,y-12); c.lineTo(x,y); c.closePath(); c.fill(); c.stroke(); }
  if(focus&&focus.startsWith('bus')){ const id=+focus.slice(3); if((V.mask>>>id)&1) ringAround(c,id,'rgba(255,255,255,'+(.55+.45*pulse)+')'); }
  if(insp!=null&&((V.mask>>>insp)&1)) ringAround(c,insp,'#ffffff');
  if(focus==='bay4'&&Q.n>3){ const p=B3.slotPx(3), w=Wd*.88/Q.n*.8, h=R.q.h*.9; c.strokeStyle='rgba(255,191,60,'+(.5+.5*pulse)+')'; c.lineWidth=4; rr(c,p.x-w/2,p.y-h/2,w,h,12); c.stroke(); }
  if(focus==='queue'){ c.strokeStyle='rgba(255,191,60,'+(.45+.5*pulse)+')'; c.lineWidth=4; rr(c,6,R.st.y+2,Wd-12,R.st.h-8,26); c.stroke(); }
  for(const f of V.fx) if(f.type==='contact'){ const p=(now-f.t0)/f.dur; if(p>=1) continue; c.strokeStyle='rgba(255,88,85,'+(1-p)+')'; c.lineWidth=3;
    for(let i=0;i<6;i++){ const a=i*Math.PI/3, r1=cs*(.12+.12*p), r2=cs*(.26+.16*p); c.beginPath(); c.moveTo(f.x+Math.cos(a)*r1,f.y+Math.sin(a)*r1*K); c.lineTo(f.x+Math.cos(a)*r2,f.y+Math.sin(a)*r2*K); c.stroke(); }
    c.fillStyle='rgba(255,255,255,'+(1-p)+')'; ell(c,f.x,f.y,cs*.1,cs*.1*K); c.fill(); }
  V.fx=V.fx.filter(f=>now-f.t0<f.dur);
  // places restantes de chaque bus à quai, dans sa couleur
  c.font='700 14px Fredoka,system-ui'; c.textAlign='center';
  V.dock.forEach((d,k)=>{ if(!d||d.leaving||d.yo>.6) return; const b=P.buses[d.id], p=B3.badgePx(k,b.len), txt=String(b.cap-d.load), tw=Math.max(30,c.measureText(txt).width+16), by=p.y+(d.bump||0);
    c.fillStyle=PAL[b.color].base; rr(c,p.x-tw/2,by-10,tw,21,8); c.fill(); c.strokeStyle='#ffffff'; c.lineWidth=2; c.stroke();
    c.lineWidth=3; c.strokeStyle=PAL[b.color].deep; c.strokeText(txt,p.x,by+5.5); c.fillStyle='#ffffff'; c.fillText(txt,p.x,by+5.5); });
  // confettis au départ d'un bus plein
  for(const f of V.conf){ const t=(now-f.t0)/1000; if(t>f.life) continue; const x=f.x+f.vx*t, y=f.y+f.vy*t+420*t*t; c.save(); c.translate(x,y); c.rotate(f.r+t*f.w); c.globalAlpha=Math.min(1,(f.life-t)*3); c.fillStyle=f.c; c.fillRect(-3,-2,6,4); c.restore(); }
  V.conf=V.conf.filter(f=>(now-f.t0)/1000<f.life);
  return true;
}
function frame(t){
  raf=requestAnimationFrame(frame); const dt=Math.min(250,t-(lastT||t)); lastT=t;
  stepAnims(t); stepCrowd(t,dt);
  for(const d of V.dock) if(d&&d.bump){ d.bump*=.8; if(Math.abs(d.bump)<.2) d.bump=0; }
  draw(t);
}
const crossed=(a0,d,target,per)=>((target-a0)%per+per)%per<d;
// La boucle tourne toute seule ; elle accélère tant qu'il reste des montées ou des arrivées à montrer.
function stepCrowd(now,dt){
  if(!B3||!B3.ring||!G) return;
  const r=B3.ring, P=G.P, calm=SV.settings.calm, busy=locked();
  V.speed+=((busy?r.perim/(calm?1.2:1.9):r.perim/30)-V.speed)*Math.min(1,dt/200);
  const prev=V.rot, d=V.speed*dt/1000; V.rot=(V.rot+d)%r.perim;
  for(let i=0;i<V.loop.length;i++){ const sl=V.loop[i], op=sl.ops[0]; if(!op) continue; const a0=B3.slotArc(i,prev);
    if(op.hop){ const dk=V.dock[op.hop.slot]; if(!dk||dk.id!==op.hop.id||dk.yo!==0||dk.leaving||!sl.c) continue;
      if(crossed(a0,d,0,r.perim)&&V.flyers.length<M3.FLY){ const px=B3.loopPx(i,V.rot);
        V.flyers.push({id:op.hop.id,slot:op.hop.slot,color:sl.c,sx:px.x,sy:px.y,p:0,t0:now,dur:calm?220:430}); sl.c=null; sl.ops.shift(); } }
    else if(!sl.c&&(crossed(a0,d,r.junc[0],r.perim)||crossed(a0,d,r.junc[1],r.perim))){ sl.c=op.fill; sl.t0=now; sl.ops.shift(); V.sup++; } }
  V.supF+=(V.sup-V.supF)*Math.min(1,dt/160);
  // atterrissages : le compteur du bus décompte, un bus plein s'en va
  for(const f of V.flyers){ f.p=(now-f.t0)/f.dur; if(f.p<1) continue; f.done=true; const dk=V.dock[f.slot]; V.boarded++;
    if(dk&&dk.id===f.id){ dk.load++; dk.bump=-4; if(!calm) B3.kick(f.id,0,-.3); if(now-lastBoardSfx>55){ lastBoardSfx=now; SFX.board(dk.load%8); }
      if(dk.load>=P.buses[f.id].cap) depart(f.slot,dk,now); } }
  if(V.flyers.some(f=>f.done)){ V.flyers=V.flyers.filter(f=>!f.done); hud(); }
  // arrivées au quai, dans l'ordre des coups, dès que la place est visuellement libre
  for(const a of arrivals){ if(!a.ready||a.done||V.dock[a.slot]) continue; if(arrivals.some(b=>b!==a&&!b.done&&b.slot===a.slot&&b.n<a.n)) continue;
    a.done=true; const dk=V.dock[a.slot]={id:a.id,load:0,yo:1};
    addAnim(now,calm?120:200,{frame:p=>{ dk.yo=1-(calm?easeOut(p):easeBack(p)); },end:()=>{ dk.yo=0; if(!calm) B3.kick(a.id,-1.3,-.25); if(!P.buses[a.id].cap) depart(a.slot,dk,now); }}); }
  arrivals=arrivals.filter(a=>!a.done);
  // fin du coup : tout est posé
  if(busy){ busyT+=dt; if(busyT>20000) fastForward(); } else { busyT=0; if(pendingEnd){ syncView(); hud(); endOfMove(false); } }
}
function depart(k,dk,now){ if(dk.leaving) return; dk.leaving=true; const calm=SV.settings.calm, P=G.P, b=P.buses[dk.id];
  SFX.depart(); vib(10); if(!calm){ B3.kick(dk.id,1,0); const p=B3.badgePx(k,b.len), cols=[PAL[b.color].base,PAL[b.color].hi,'#ffffff','#ffd24a'];
    for(let i=0;i<26;i++){ const a=Math.random()*Math.PI*2, v=60+Math.random()*170; V.conf.push({x:p.x,y:p.y-30,vx:Math.cos(a)*v,vy:Math.sin(a)*v-140,c:cols[i%4],r:a,w:(Math.random()-.5)*14,t0:now,life:.7+Math.random()*.5}); } }
  addAnim(now+(calm?0:90),calm?140:240,{frame:p=>{ dk.yo=-easeIn(p); },end:()=>{ if(V.dock[k]===dk) V.dock[k]=null; }}); }
let live=false;
function startLoop(){ if(!raf){ lastT=0; raf=requestAnimationFrame(frame); } }
function stopLoop(){ if(raf){ cancelAnimationFrame(raf); raf=0; } }

// ---------- chronologie des animations (sans effet sur la logique) ----------
let anims=[], arrN=0;
function addAnim(start,dur,h){ anims.push({start,dur,h,st:false}); }
// Vrai tant que l'affichage n'a pas rattrapé l'état logique. Ne bloque pas les taps : on peut enchaîner les bus.
function locked(){ return anims.length>0||arrivals.length>0||V.flyers.length>0||V.loop.some(s=>s.ops.length>0)||V.dock.some(d=>d&&(d.leaving||d.yo!==0)); }
function stepAnims(now){
  if(!anims.length) return;
  for(const a of anims.slice()){ if(now<a.start) continue; if(!a.st){ a.st=true; a.h.start&&a.h.start(); }
    const p=a.dur>0?Math.min(1,(now-a.start)/a.dur):1; a.h.frame&&a.h.frame(p); if(p>=1){ a.done=true; a.h.end&&a.h.end(); } }
  anims=anims.filter(a=>!a.done);
}
// Rattrape instantanément l'état logique (pause, arrière-plan, annulation, changement d'écran…).
function fastForward(){ const end=pendingEnd; syncView(); hud(); if(end) endOfMove(true); }
function exitDistance(b,r){ const {ox,oy,c,K,Z,gw,gh}=GEO;
  if(use3D){ const g=M3.BUS_GAP/2, m=.32; return (b.dir==='E'?gw+m-(b.x+g):b.dir==='O'?b.x+b.len-g+m:b.dir==='S'?(gh+m-(b.y+g))*K:(b.y+b.len-g+m)*K)*c; }
  if(b.dir==='E') return ox+gw*c-r.x+4; if(b.dir==='O') return r.x+r.w-ox+4;
  if(b.dir==='S') return oy+gh*c*K-(r.y-Z)+4; return r.y+r.h-(oy-Z)+4; }
function playEvents(evs){
  const now=performance.now(), calm=SV.settings.calm, P=G.P;
  const ex=evs[0], b=P.buses[ex.id], r=busRect(b);
  const dist=exitDistance(b,r), vx=b.dir==='E'?1:b.dir==='O'?-1:0, vy=b.dir==='S'?1:b.dir==='N'?-1:0;
  const tb=calm?0:80, dd=calm?140:clamp(180+dist*.35,180,360);
  const m={id:ex.id,dx:0,dy:0,scale:1}, arr={id:ex.id,slot:ex.slot,ready:false,n:arrN++};
  V.mask=(V.mask&~(1<<ex.id))>>>0; V.movers.push(m); arrivals.push(arr); SFX.exit(); vib(8);
  addAnim(now,tb,{frame:p=>{ m.scale=1+Math.sin(p*Math.PI)*.07; },end:()=>{ if(!calm) B3.kick(ex.id,1.1,0); }});
  addAnim(now+tb,dd,{frame:p=>{ const e=easeIn(p); m.dx=vx*dist*e; m.dy=vy*dist*e; m.scale=1; },end:()=>{ V.movers=V.movers.filter(x=>x!==m); arr.ready=true; }});
  for(const e of evs){
    if(e.type==='take') for(const i of e.idx) V.loop[i].ops.push({hop:{id:e.id,slot:e.slot}});
    else if(e.type==='refill') for(const [i,c] of e.items) V.loop[i].ops.push({fill:c}); }
  pendingEnd=true; startLoop();
}

// ---------- saisie ----------
function pt(e){ const r=cv.getBoundingClientRect(); return {x:e.clientX-r.left,y:e.clientY-r.top}; }
// Case touchée d'abord, puis silhouette la plus proche dans une faible marge, sans ambiguïté.
function hitBus(x,y){
  const P=G.P, {c,K,Z,ox,oy,gw,gh}=GEO, s=G.state;
  const gx=Math.floor((x-ox)/c), gy=Math.floor((y-oy)/(c*K));
  // 1) toit visible : les toits sont tous à la même hauteur et ne se chevauchent jamais
  for(let i=0;i<P.n;i++){ if(!E.has(s,i)) continue; const r=busRect(P.buses[i]); if(x>=r.x&&x<=r.x+r.w&&y>=r.y-Z&&y<=r.y+r.h-Z) return i; }
  // 2) flancs : le bus le plus proche de la caméra masque ceux de derrière
  const cand=[];
  for(let i=0;i<P.n;i++){ if(!E.has(s,i)) continue; const r=busRect(P.buses[i]);
    if(x>=r.x&&x<=r.x+r.w&&y>=r.y-Z&&y<=r.y+r.h) cand.push({i,front:r.y+r.h}); }
  if(cand.length){ cand.sort((a,b)=>b.front-a.front); return cand[0].i; }
  if(gx>=0&&gy>=0&&gx<gw&&gy<gh) for(let i=0;i<P.n;i++) if(E.has(s,i)&&P.buses[i].cells.some(([cx,cy])=>cx===gx&&cy===gy)) return i;
  const ds=[]; for(let i=0;i<P.n;i++){ if(!E.has(s,i)) continue; const r=busRect(P.buses[i]);
    const dx=Math.max(r.x-x,0,x-r.x-r.w), dy=Math.max(r.y-Z-y,0,y-r.y-r.h); ds.push({i,d:Math.hypot(dx,dy)}); }
  ds.sort((a,b)=>a.d-b.d); const m=c*.28;
  if(ds.length&&ds[0].d<=m&&(ds.length<2||ds[1].d-ds[0].d>c*.14)) return ds[0].i;
  return null;
}
let pd=null;
cv.addEventListener('pointerdown',e=>{ if(modal()||pd) return; ac(); const p=pt(e);
  pd={pid:e.pointerId,x:p.x,y:p.y,id:hitBus(p.x,p.y),long:false};
  if(pd.id!=null) pd.timer=setTimeout(()=>{ if(pd&&!locked()){ pd.long=true; inspect(pd.id); } },380); });
cv.addEventListener('pointermove',e=>{ if(!pd||e.pointerId!==pd.pid) return; const p=pt(e); if(!pd.long&&Math.hypot(p.x-pd.x,p.y-pd.y)>14){ clearTimeout(pd.timer); pd.id=null; } });
const up=e=>{ if(!pd||e.pointerId!==pd.pid) return; clearTimeout(pd.timer); const q=pd; pd=null;
  if(q.long){ endInspect(); return; } if(e.type==='pointerup'&&q.id!=null) tapBus(q.id); };
cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',up);
cv.addEventListener('contextmenu',e=>e.preventDefault());
function inspect(id){ insp=id; const b=G.P.buses[id], ob=E.firstObstacle(G.P,G.state,id);
  const t=COL[b.color].name.replace(/^./,m=>m.toUpperCase())+' · '+b.cap+' places · vers '+DIRN[b.dir]+' · '+(ob?'bloqué':'voie libre');
  toast(t,0); say(t); vib(5); dirty=true; }
function endInspect(){ insp=null; toast('',-1); dirty=true; }

// ---------- actions de jeu ----------
function tapBus(id){
  if(modal()||!G||G.state.status!=='play') return;
  const r=E.apply(G.P,G.state,id);
  if(!r.ok){
    if(r.reason==='blocked'){ const ev=r.events[0], b=G.P.buses[id], now=performance.now();
      const prev=(()=>{ const ray=b.ray; const k=ray.findIndex(([x,y])=>x===ev.cell[0]&&y===ev.cell[1]); return k>0?ray[k-1]:b.nose; })();
      const a=cellCenter(prev[0],prev[1]), z=cellCenter(ev.cell[0],ev.cell[1]);
      V.fx.push({type:'shake',id,dir:b.dir,t0:now,dur:SV.settings.calm?1:260},{type:'block',id:ev.blocker,t0:now,dur:650},{type:'contact',x:(a.x+z.x)/2,y:(a.y+z.y)/2-GEO.Z*.5,t0:now,dur:SV.settings.calm?350:450});
      lastBlocked={id,blocker:ev.blocker,fx:V.fx.filter(f=>f.t0===now).map(f=>f.type)}; if(B3&&!SV.settings.calm){ B3.kick(id,-.9,0); B3.kick(ev.blocker,.5,-.2); } SFX.blocked(); vib(14); say('Bloqué par le bus '+COL[G.P.buses[ev.blocker].color].name+'.');
      if(G.id===2) showTip('l2',{bus:ev.blocker});
      dirty=true; startLoop(); }
    return;
  }
  // coup accepté : transaction unique sauvegardée avant les animations
  G.moves.push(id); G.states.push(r.state); G.state=r.state;
  if(r.state.status==='won'&&!isDone(G.id)){ SV.done.push(G.id); SV.done.sort((a,b)=>a-b); }
  SV.active=r.state.status==='won'?null:{id:G.id,moves:G.moves.slice()}; SV.last=G.id; save();
  hintId=null; hintTok++; hideHelp(); if(tipKey&&tipKey!=='l2') hideTip(); focus=null;
  updateButtons(); srList(); playEvents(r.events);
  const nb=r.events.filter(e=>e.type==='take').reduce((a,e)=>a+e.idx.length,0), nd=r.events.filter(e=>e.type==='depart').length;
  say('Le bus '+COL[G.P.buses[id].color].name+' rejoint la place '+(r.events[0].slot+1)+'. '+(nb?nb+' voyageurs montent. ':'')+(nd?nd+(nd>1?' bus repartent.':' bus repart.'):''));
}
function endOfMove(ff){
  srList(); updateButtons(); const s=G.state;
  if(s.status==='won'){ setTimeout(showWin,ff?0:SV.settings.calm?150:420); }
  else if(s.status==='lost'){ showLose(); if(!ff){ SFX.lose(); vib([20,60,20]); } }
  else tutoAfterMove();
}
function undo(){ if(!G) return; if(!G.moves.length) return;
  G.moves.pop(); G.states.pop(); G.state=G.states[G.states.length-1];
  SV.active={id:G.id,moves:G.moves.slice()}; save(); hintId=null; hintTok++; hideLose(); hideHelp();
  syncView(); hud(); srList(); updateButtons(); SFX.ui(); say('Dernière sortie annulée.'); }
function restart(force){ if(!G) return;
  const go=()=>{ startLevel(G.id,[]); say('Niveau recommencé.'); };
  if(!force&&G.moves.length&&G.state.status!=='won') confirmBox('Recommencer le niveau ?','La partie en cours sera effacée.',go); else go(); }

// Indice : un seul bus surligné, jamais joué. Calcul par tranches, invalidé si l'état change.
function hint(){
  if(!G||modal()) return; if(locked()) fastForward(); hideHelp();
  const s=G.state, hist=G.moves.slice(), tok=++hintTok, P=G.P, sol=G.level.solution;
  if(s.status==='won') return;
  if(s.status==='play'&&hist.length<sol.length&&hist.every((v,i)=>v===sol[i])) return showHint(sol[hist.length]);
  if(s.status==='lost') return rewindOffer('none');
  const dead=new Set(); let spent=0; const t0=performance.now();
  const step=()=>{ if(tok!==hintTok) return;
    const r=E.solve(P,s,{budget:6000,dead}); spent+=r.nodes||6000;
    if(r.status==='win') return showHint(r.path[0]);
    if(r.status==='none') return rewindOffer('none');
    if(spent>240000||performance.now()-t0>4000) return rewindOffer('budget');
    if(performance.now()-t0>150) toast('Je cherche…',900);
    setTimeout(step,0); };
  step();
}
function showHint(id){ hintId=id; const b=G.P.buses[id]; toast('Essaie ce bus',1600); say('Indice : le bus '+COL[b.color].name+' vers '+DIRN[b.dir]+'.'); vib(6); dirty=true; startLoop(); }
function rewindOffer(kind){
  const P=G.P, n=G.moves.length; let k=-1;
  if(kind==='none'){ for(let j=n-1;j>=0;j--){ const s=G.states[j]; const sp=E.solutionPrefix(P,G.moves.slice(0,j))===j;
      if(sp||E.solve(P,s,{budget:30000}).status==='win'){ k=j; break; } }
    help('Plus aucune issue depuis ici',k>=0?'En annulant '+(n-k)+' sortie'+(n-k>1?'s':'')+', tu reviens au dernier moment où la victoire était encore possible.':'Recommence le niveau pour repartir de zéro.',k>=0?n-k:0); }
  else { k=E.solutionPrefix(P,G.moves);
    help('Calcul trop long','Je n’ai pas trouvé de piste assez vite, ce qui ne veut pas dire qu’il n’y en a pas. Tu peux revenir sur un chemin connu en annulant '+(n-k)+' sortie'+(n-k>1?'s':'')+'.',n-k); }
}
let helpN=0;
function help(t,p,n){ helpN=n; $('helpT').textContent=t; $('helpP').textContent=p; $('hYes').textContent=n>0?'Annuler '+n+' coup'+(n>1?'s':''):'Recommencer';
  hideLose(); $('help').classList.add('on'); say(t+'. '+p); }
function hideHelp(){ $('help').classList.remove('on'); }
$('hNo').onclick=()=>{ hideHelp(); if(G.state.status==='lost') showLose(); };
$('hYes').onclick=()=>{ hideHelp(); if(helpN>0){ for(let i=0;i<helpN;i++){ G.moves.pop(); G.states.pop(); } G.state=G.states[G.states.length-1];
    SV.active={id:G.id,moves:G.moves.slice()}; save(); syncView(); hud(); srList(); updateButtons(); hideLose(); say('Retour en arrière effectué.'); }
  else restart(true); };

// ---------- niveaux ----------
function startLevel(id,moves){
  anims=[]; arrivals=[]; pendingEnd=false;
  const level=D.LEVELS[id-1], P=E.prepare(level);
  const rp=E.replay(P,moves||[]);  // rejeu silencieux : ni son ni animation, aucune victoire rejouée
  G={id,level,P,moves:rp.moves.slice(),states:rp.states,state:rp.state};
  if(G.state.status==='won'){ G.moves=[]; G.states=[E.initial(P)]; G.state=G.states[0]; }
  SV.active={id,moves:G.moves.slice()}; SV.last=id; save();
  document.body.className='w-'+level.world+(SV.settings.calm?' calm':'')+(use3D?' r3d':'')+(document.body.classList.contains('compact')?' compact':'');
  hintId=null; hintTok++; insp=null; focus=null; hideTip(); hideLose(); hideHelp();
  layout(); syncView(); hud(); srList(); updateButtons();
  if(G.state.status==='lost') showLose();
  say('Niveau '+id+' : '+level.title+'.');
  tutoStart(); startLoop();
}
function hud(){
  const l=G.level; $('lvlN').textContent='NIVEAU '+String(l.id).padStart(2,'0');
  $('lvlT').textContent=l.title+(l.finale?' · Défi':'');
  const P=G.P, b=Math.min(V.boarded,P.total), t=P.total; $('progF').style.width=(100*b/t)+'%'; $('progT').textContent=b+' / '+t;
  const pr=$('prog'); pr.setAttribute('aria-valuemax',t); pr.setAttribute('aria-valuenow',b);
  $('qHit').setAttribute('aria-label','Voir la foule : '+E.waiting(P,G.state)+' personnes attendent encore');
}
function updateButtons(){ $('bUndo').disabled=!G||!G.moves.length; $('bHint').disabled=!G||G.state.status==='won'; }
function srList(){ const box=$('srBus'), P=G.P, s=G.state; box.innerHTML='';
  for(let i=0;i<P.n;i++){ if(!E.has(s,i)) continue; const b=P.buses[i], ob=E.firstObstacle(P,s,i); const bt=document.createElement('button');
    bt.type='button'; bt.textContent='Bus '+COL[b.color].name+', '+b.cap+' places, vers '+DIRN[b.dir]+', '+(ob?'bloqué par le bus '+COL[P.buses[ob.id].color].name:'voie libre');
    bt.onclick=()=>tapBus(i); box.appendChild(bt); } }
function say(t){ const l=$('live'); l.textContent=''; setTimeout(()=>l.textContent=t,30); }
let toastT=0;
function toast(t,ms){ const el=$('toast'); clearTimeout(toastT); if(ms<0||!t){ el.classList.remove('on'); return; } el.textContent=t; el.classList.add('on'); if(ms>0) toastT=setTimeout(()=>el.classList.remove('on'),ms); }

// ---------- fin de partie ----------
function showLose(){ const s=G.state, w=E.waiting(G.P,s);
  $('loseT').textContent=s.reason==='full'?'Quai saturé':'Plus aucune sortie';
  $('loseP').textContent=w+' personne'+(w>1?'s':'')+' attend'+(w>1?'ent':'')+' encore. Annule la dernière sortie ou recommence.';
  $('lose').classList.add('on'); say($('loseT').textContent+'. '+$('loseP').textContent); }
function hideLose(){ $('lose').classList.remove('on'); }
function showWin(){ if(!G||G.state.status!=='won') return; SFX.win(); vib([10,40,10,40,30]);
  if(G.id===20){ return showEnd(); }
  $('wName').textContent='Niveau '+G.id+' · '+G.level.title; $('wCount').textContent=G.P.total;
  $('win').classList.add('on'); say('Quai vidé ! '+G.P.total+' voyageurs transportés.'); $('wNext').focus(); }
function showEnd(){ const n=SV.done.length; $('eSub').textContent=n+' niveau'+(n>1?'x':'')+' terminé'+(n>1?'s':'')+' sur 20 · '+G.P.total+' voyageurs pour ce dernier départ';
  $('sumList').innerHTML=D.LEVELS.map(l=>'<span class="'+(isDone(l.id)?'ok':'')+'" aria-label="Niveau '+l.id+(isDone(l.id)?' terminé':' à faire')+'">'+l.id+'</span>').join('');
  $('end').classList.add('on'); say('Fin du festival ! '+n+' niveaux terminés sur 20.'); }
$('wReplay').onclick=()=>{ $('win').classList.remove('on'); startLevel(G.id,[]); };
$('wMap').onclick=()=>{ $('win').classList.remove('on'); openMap(); };
$('wNext').onclick=()=>{ $('win').classList.remove('on'); const nx=G.id+1; if(nx>20) return openMap();
  if(D.LEVELS[nx-1].world!==G.level.world) return newWorld(nx); startLevel(nx,[]); };
$('eReplay').onclick=()=>{ $('end').classList.remove('on'); startLevel(20,[]); };
$('eMap').onclick=()=>{ $('end').classList.remove('on'); openMap(); };
function newWorld(id){ const w=WORLD[D.LEVELS[id-1].world], el=$('world'), card=$('worldCard');
  card.className=w.cls; $('wcN').textContent=w.name; $('wcS').textContent=w.sub; el.classList.add('on'); say('Nouvelle destination : '+w.name+'.');
  let done=false; const go=()=>{ if(done) return; done=true; el.classList.remove('on'); startLevel(id,[]); };
  el.onclick=go; setTimeout(go,SV.settings.calm?1000:1800); }

// ---------- superpositions et bouton retour système ----------
const stack=[]; let ignorePop=0;
const modal=()=>!!document.querySelector('.ov.on');
function openOv(id){ if(locked()) fastForward(); endInspect(); const el=$(id); el.classList.add('on'); stack.push(id); try{ history.pushState({qp:id},''); }catch(e){}
  const f=el.querySelector('button:not([disabled])'); if(f) setTimeout(()=>f.focus({preventScroll:true}),30); }
function closeOv(id){ const i=stack.lastIndexOf(id); $(id).classList.remove('on'); if(i<0) return; stack.splice(i,1); ignorePop++; history.back(); }
function closeAll(){ const n=stack.length; while(stack.length) $(stack.pop()).classList.remove('on'); if(n){ ignorePop++; history.go(-n); } }
addEventListener('popstate',()=>{ if(ignorePop>0){ ignorePop--; return; } const id=stack.pop(); if(id) $(id).classList.remove('on'); });
function confirmBox(t,p,yes){ $('cT').textContent=t; $('cP').textContent=p; openOv('confirm');
  $('cYes').onclick=()=>{ closeOv('confirm'); setTimeout(yes,0); }; $('cNo').onclick=()=>closeOv('confirm'); }
const inProgress=()=>G&&G.moves.length>0&&G.state.status!=='won';

// pause et réglages
$('bPause').onclick=()=>{ SFX.ui(); paintSettings(); openOv('pause'); };
$('pResume').onclick=()=>closeOv('pause');
function paintSettings(){ const S=SV.settings; const set=(id,v)=>{ const b=$(id); b.setAttribute('aria-pressed',String(v)); b.querySelector('.st').textContent=v?'OUI':'NON'; };
  set('pSound',S.sound); set('pVib',S.vib); set('pSym',S.sym); set('pCalm',S.calm); $('pVib').hidden=!canVib; $('pQuit').hidden=!HUB; }
const toggle=k=>()=>{ SV.settings[k]=!SV.settings[k]; save(); paintSettings(); if(k==='sound'&&SV.settings.sound) SFX.ui();
  if(k==='calm') document.body.classList.toggle('calm',SV.settings.calm); if(k==='sym'){ hud(); dirty=true; } };
$('pSound').onclick=toggle('sound'); $('pVib').onclick=toggle('vib'); $('pSym').onclick=toggle('sym'); $('pCalm').onclick=toggle('calm');
$('pMap').onclick=()=>{ openMap(); };
$('pTips').onclick=()=>{ const seen=Object.keys(TIPS).filter(k=>SV.tuto[k]);
  $('tipsList').innerHTML=seen.length?seen.map(k=>'<p>'+TIPS[k].text+'</p>').join(''):'<p>Les conseils apparaîtront ici au fil des niveaux.</p>'; openOv('tips'); };
$('tClose').onclick=()=>closeOv('tips');
$('pQuit').onclick=()=>{ save(); cleanup(); location.href='../index.html'; };
// carte des destinations
function openMap(){ const box=$('mWorlds'), u=unlocked(); let h='';
  for(const k of ['riviera','sakura','alpes','neon']){ const w=WORLD[k], ids=D.LEVELS.filter(l=>l.world===k).map(l=>l.id);
    h+='<section class="world '+w.cls+'"><h3>'+w.name+'</h3><small>'+w.sub+' · '+ids.filter(isDone).length+'/5</small><div class="lv">';
    for(const id of ids){ const l=D.LEVELS[id-1], lock=id>u, d=isDone(id), cur=!lock&&!d&&id===u;
      h+='<button type="button" data-id="'+id+'" class="'+(lock?'lock':d?'done':'')+(cur?' cur':'')+(l.finale?' fin':'')+'" '+(lock?'aria-disabled="true"':'')+' aria-label="Niveau '+id+', '+l.title+(lock?', verrouillé':d?', terminé':', disponible')+(l.finale?', défi':'')+'">'+(lock?LOCK:id)+'</button>'; }
    h+='</div></section>'; }
  box.innerHTML=h; $('mSub').textContent=SV.done.length+' niveau'+(SV.done.length>1?'x':'')+' terminé'+(SV.done.length>1?'s':'')+' sur 20';
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{ const id=+b.dataset.id; if(id>unlocked()) return; SFX.ui();
    const go=()=>{ closeAll(); setTimeout(()=>startLevel(id,G&&G.id===id&&G.state.status!=='won'?G.moves:[]),0); };
    if(inProgress()&&id!==G.id) confirmBox('Changer de niveau ?','La partie en cours du niveau '+G.id+' sera effacée.',go); else go(); });
  if(!$('map').classList.contains('on')) openOv('map'); }
$('mClose').onclick=()=>closeAll();
// aperçu de toute la file
$('qHit').onclick=()=>{ if(!G) return; const P=G.P, st=G.state, lc=E.loopCounts(st);
  const chip=(ck,k,lab)=>'<span class="chip" role="listitem" style="--c:'+COL[ck].hex+'" aria-label="'+lab+k+' '+COL[ck].name+'"><i>'+symSvg(ck)+'</i>'+k+'</span>';
  let h='<p class="qh">Dans la boucle</p>'+(Object.keys(lc).length?Object.keys(lc).sort((a,b)=>lc[b]-lc[a]).map(ck=>chip(ck,lc[ck],'Dans la boucle : ')).join(''):'<span>Personne</span>');
  h+='<p class="qh">Arrivent ensuite, dans cet ordre</p>'; let n=0;
  for(let i=st.pos;i<P.total&&n<40;){ let j=i; while(j<P.total&&P.queue[j]===P.queue[i]) j++; h+=(n?'<span class="ar" aria-hidden="true">›</span>':'')+chip(P.queue[i],j-i,'Groupe '+(n+1)+' : '); n++; i=j; }
  if(!n) h+='<span>Plus personne dans les bras</span>';
  $('qList').innerHTML=h; openOv('queue'); };
$('qClose').onclick=()=>closeOv('queue');
// commandes
$('bUndo').onclick=undo; $('bHint').onclick=hint; $('bRestart').onclick=()=>restart(false);
$('lUndo').onclick=undo; $('lRestart').onclick=()=>restart(true);

// ---------- apprentissage : conseils courts, non bloquants, une seule fois ----------
const TIPS={
  l1a:{text:'Touche le bus turquoise pour faire monter les voyageurs.'},
  l1b:{text:'Sa voie est libre !'},
  l2:{text:'La flèche indique la sortie. Libère d’abord le passage.'},
  l3:{text:'Seuls les voyageurs de la boucle peuvent monter. Un bus sans sa couleur attend au quai.'},
  l5:{text:'Premier défi. Les trois places seront utiles.'},
  l6:{text:'Les grands bus ont 36 sièges. Les petits en ont 24. Un bus incomplet attend au quai.'},
  l7:{text:'Une couleur peut revenir plus tard. Touche la foule pour voir qui arrive.'},
  l9:{text:'Nouvelle couleur : le vert pomme, avec sa feuille. Les symboles de couleur s’activent dans la pause.'},
  l15:{text:'Nouvelle couleur : le bleu roi, avec son étoile. Les symboles de couleur s’activent dans la pause.'}};
function showTip(k,o){ if(SV.tuto[k]) return; SV.tuto[k]=true; save(); tipKey=k; $('tipT').textContent=TIPS[k].text; $('tip').classList.add('on'); say(TIPS[k].text);
  focus=o&&o.bus!=null?'bus'+o.bus:o&&o.focus||null; placeTip(); clearTimeout(tipTimer); tipTimer=setTimeout(hideTip,o&&o.ms||7000); dirty=true; startLoop(); }
function hideTip(){ $('tip').classList.remove('on'); tipKey=null; focus=null; clearTimeout(tipTimer); dirty=true; }
$('tipX').onclick=hideTip;
function tutoStart(){ const id=G.id, s=G.state, P=G.P;
  if(id===1&&!G.moves.length&&E.has(s,0)&&E.isClear(P,s,0)) showTip('l1a',{bus:0,ms:12000});
  else if(id===3) showTip('l3'); else if(id===5) showTip('l5'); else if(id===6) showTip('l6',{focus:'bay4',ms:9000});
  else if(id===7) showTip('l7',{focus:'queue',ms:9000}); else if(id===9) showTip('l9'); else if(id===15) showTip('l15'); }
function tutoAfterMove(){ const s=G.state, P=G.P;
  if(G.id===1&&!E.has(s,0)&&!s.dock.some(d=>d&&d.id===0)&&E.has(s,1)&&E.isClear(P,s,1)) showTip('l1b',{bus:1}); }

// ---------- cycle de vie ----------
function cleanup(){ stopLoop(); anims=[]; try{ if(B3) B3.dispose(); }catch(e){} try{ if(AU.c){ AU.c.close(); AU.c=null; } }catch(e){} }
document.addEventListener('visibilitychange',()=>{ if(document.hidden){ if(locked()) fastForward(); stopLoop(); if(AU.c&&AU.c.state==='running') AU.c.suspend().catch(()=>{}); save(); }
  else { dirty=true; startLoop(); } });
addEventListener('pagehide',()=>{ save(); cleanup(); });
addEventListener('pageshow',e=>{ if(e.persisted&&G){ dirty=true; startLoop(); } });
let rsT=0; addEventListener('resize',()=>{ clearTimeout(rsT); rsT=setTimeout(()=>{ if(G){ if(locked()) fastForward(); layout(); } },60); });
addEventListener('keydown',e=>{ if(e.key==='Escape'&&stack.length){ closeOv(stack[stack.length-1]); } });

// ---------- démarrage ----------
function boot(){
  if(!use3D){ const d=document.createElement('div'); d.className='ov on'; d.innerHTML='<div class="card"><h2>3D indisponible</h2><div class="sub">Quai Pop a besoin de l’affichage 3D (WebGL) de ton navigateur. Mets-le à jour ou essaie sur un autre appareil.</div>'+(HUB?'<div class="row"><button class="cta" type="button" onclick="location.href=\'../index.html\'">Retour à AWE Games</button></div>':'')+'</div>'; app.appendChild(d); return; }
  try{ history.replaceState({qp:'base'},''); }catch(e){}
  let id=1, moves=[], map=false;
  const a=SV.active;
  if(a&&a.id<=unlocked()){ id=a.id; moves=a.moves; }
  else if(SV.done.length){ const u=unlocked(); if(isDone(u)&&SV.done.length>=20){ id=20; map=true; } else { id=u; for(let k=1;k<=u;k++) if(!isDone(k)){ id=k; break; } } }
  startLevel(id,moves);
  if(map) openMap();
}
const ready=document.fonts&&document.fonts.load?Promise.all(['500 12px Fredoka','600 12px Fredoka','700 12px Fredoka'].map(f=>document.fonts.load(f))).catch(()=>{}):Promise.resolve();
// La 3D se charge depuis les fichiers du jeu (aucun réseau). Sans WebGL ou avec ?2d, on garde le rendu 2D.
function try3D(){
  return import('./render3d.js').then(m=>{ const gl=$('gl'); M3=m; B3=new m.Board3D(gl,COL); use3D=true; document.body.classList.add('r3d'); gl.hidden=false; }).catch(e=>{ use3D=false; B3=null; console.warn('Quai Pop : rendu 3D indisponible', e&&e.message); }); }
Promise.race([Promise.all([ready,try3D()]),new Promise(r=>setTimeout(r,4000))]).then(boot);

// Petite interface de test (uniquement avec ?test dans l'adresse)
if(/[?&]test\b/.test(location.search)) window.QP_TEST={get hintIdX(){return hintId;},snap:()=>{ syncView(); hud(); },calls:()=>{ if(!B3) return null; B3.render(); return B3.r.info.render.calls; },hit:(x,y)=>hitBus(x,y),get lastBlocked(){return lastBlocked;},get use3D(){return use3D;},get B3(){return B3;},get G(){return G;},get hintId(){return hintId;},get V(){return V;},SV:()=>SV,tapBus,undo,restart:()=>restart(true),hint,startLevel,fastForward,locked,openMap,busRect:i=>busRect(G.P.buses[i]),drawCost:n=>{ const t0=performance.now(); for(let i=0;i<n;i++) draw(t0+i*16); return (performance.now()-t0)/n; },GEO:()=>GEO,R,Q:()=>Q,VERSION};
})();
