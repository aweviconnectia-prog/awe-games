// Quai Pop · présentation, navigation, progression locale.
// La logique vit dans engine.js : ici on ne fait qu'afficher l'état et rejouer, en animation, la liste d'événements d'un coup.
(function(){
'use strict';
const VERSION='1.2';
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
const V={mask:0,dock:[],qpos:0,qTarget:0,boarded:0,movers:[],flyers:[],fx:[]};
let hintId=null, hintTok=0, insp=null, focus=null, tipKey=null, tipTimer=0;
function syncView(){ const s=G.state; V.mask=s.mask; V.dock=s.dock.map(d=>d?{id:d.id,load:d.load,yo:0}:null);
  V.qpos=V.qTarget=V.boarded=s.pos; V.movers=[]; V.flyers=[]; dirty=true; }

// ---------- mise en page ----------
let Wd=0,Hd=0,dpr=1; const R={}; let GEO=null, Q=null, ST=null;
function layout(){
  if(use3D) return layout3D();
  const r=app.getBoundingClientRect(); Wd=r.width; Hd=r.height; dpr=Math.min(window.devicePixelRatio||1,3);
  cv.width=Math.round(Wd*dpr); cv.height=Math.round(Hd*dpr);
  const cs=getComputedStyle($('safe')); const sT=parseFloat(cs.paddingTop)||0, sB=parseFloat(cs.paddingBottom)||0;
  const U=Hd-sT-sB; let y=sT;
  const hTop=Math.max(54,U*.09), hSt=Math.max(92,U*.18), hQ=Math.max(70,U*.10), hCtl=Math.max(66,U*.10);
  const hG=U-hTop-hSt-hQ-hCtl;
  R.top={y,h:hTop}; y+=hTop; R.st={y,h:hSt}; y+=hSt; R.q={y,h:hQ}; y+=hQ; R.g={y,h:hG}; y+=hG; R.ctl={y,h:hCtl};
  // plateau : cases carrées avant projection, taille calculée sur la largeur ET la hauteur
  const [gw,gh]=G.level.grid, K=.84, ZL=.3;
  const c=Math.max(8,Math.floor(Math.min(Wd*.9/gw,(hG-10)/(gh*K+ZL+.12))));
  const Z=c*ZL, H=gh*K*c;
  GEO={c,K,Z,gw,gh,ox:Math.round((Wd-gw*c)/2),oy:Math.round(R.g.y+(hG-H-Z)/2+Z)};
  // quai
  const n=G.P.bays, qx=Wd*.06, qw=Wd*.88, sw=qw/n;
  const bw=Math.min(sw*.46,hQ*.44), zq=bw*.28;
  Q={n,qx,qw,sw,bw,zq,L3:(hQ-zq-14)*.98,L2:(hQ-zq-14)*.74,base:R.q.y+hQ-9};
  // station et file en serpentin
  const head=Math.max(30,hSt*.2+6), bot=R.st.y+hSt-12, s=clamp((bot-R.st.y-head)/2.3,13,Math.max(24,Wd*.045)), top=R.st.y+head+s*.95;
  const rows=Math.max(1,Math.floor((bot-top)/(s*1.08))+1);
  const x0=Wd*.12, x1=Wd*.93, per=clamp(Math.floor((x1-x0)/(s*.8)),4,Wd<520?12:16), sp=Math.min(s*1.25,(x1-x0)/(per-1));
  ST={s,rows,per,sp,x0,x1:x0+(per-1)*sp,yb:bot,rg:(bot-top)/Math.max(1,rows-1||1),vis:rows*per};
  if(rows===1) ST.rg=0;
  const px=v=>v+'px';
  Object.assign($('top').style,{top:px(R.top.y),height:px(R.top.h),left:'0',right:'0',width:'auto',paddingRight:'70px'}); Object.assign($('bPause').style,{top:px(R.top.y+(R.top.h-46)/2),right:'12px'});
  Object.assign($('next').style,{top:px(R.st.y+4),height:px(24)});
  Object.assign($('qHit').style,{top:px(R.st.y),height:px(R.st.h)});
  Object.assign($('ctl').style,{top:px(R.ctl.y),height:px(R.ctl.h)});
  placeTip(); $('toast').style.top=px(Math.max(R.g.y+2,GEO.oy-Z-36));
  for(const b of ['lose','help']) $(b).style.bottom=px(Hd-R.ctl.y+6);
  SPR.clear(); layerKey=''; buildBg(); dirty=true;
}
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
  const small=U<700, hSt=U*(small?.24:.32), hQ=small?Math.max(74,U*.13):Math.max(82,U*.145), hCtl=Math.max(small?74:80,U*.11), hG=U-hSt-hQ-hCtl;
  R.top={y:sT,h:0}; R.st={y,h:hSt}; y+=hSt; R.q={y,h:hQ}; y+=hQ; R.g={y,h:hG}; y+=hG; R.ctl={y,h:hCtl};
  const [gw,gh]=G.level.grid, K=M3.K, LIFT=M3.LIFT;
  const c=Math.max(8,Math.floor(Math.min(Wd*.92/gw,(hG-14)/(gh*K+LIFT+.15)))), H=gh*K*c, Z=LIFT*c;
  GEO={c,K,Z,gw,gh,ox:Math.round((Wd-gw*c)/2),oy:Math.round(R.g.y+Math.min((hG-H-Z)/2,16)+Z),pw:(1-M3.BUS_W)/2*c,pl:M3.BUS_GAP/2*c};
  Q={n:G.P.bays}; ST=null;
  B3.layout({W:Wd,H:Hd,dpr,k:c,ox:GEO.ox,oy:GEO.oy});
  B3.build({level:G.level,P:G.P,world:G.level.world,R,bays:G.P.bays});
  const is=B3.ring.island, hp=B3.ring.pS*1.25, px=v=>v+'px';   // les têtes de la voie du bas dépassent vers le haut
  const top=is.y0+4, bot=is.y1-hp; document.body.classList.toggle('compact',bot-top<120||Hd<640); G.chipMax=Math.max(1,Math.floor((is.x1-is.x0-112)/44));
  Object.assign($('top').style,{left:px(is.x0),right:'auto',width:px(is.x1-is.x0),top:px(top),height:px(Math.max(40,bot-top-28)),paddingRight:'0'});
  Object.assign($('next').style,{left:px(is.x0),right:'auto',width:px(is.x1-is.x0),top:px(bot-26),height:px(24)});
  Object.assign($('bPause').style,{top:px(sT+8),right:'10px'});
  Object.assign($('qHit').style,{top:px(R.st.y),height:px(R.st.h)});
  Object.assign($('ctl').style,{top:px(R.ctl.y),height:px(R.ctl.h)});
  placeTip(); $('toast').style.top=px(Math.max(R.g.y+2,GEO.oy-Z-36));
  for(const b of ['lose','help']) $(b).style.bottom=px(Hd-R.ctl.y+6);
  layerKey=''; dirty=true;
}
// rectangle au sol (projeté) d'un bus du parking, déjà réduit à 90 % de la voie
function busRect(b){ const {c,K,ox,oy}=GEO, pw=GEO.pw!=null?GEO.pw:c*.07, pl=GEO.pl!=null?GEO.pl:c*.06, horiz=b.dir==='E'||b.dir==='O';
  const x=ox+b.x*c+(horiz?pl:pw), y=oy+b.y*c*K+(horiz?pw:pl)*K;
  const w=(horiz?b.len:1)*c-2*(horiz?pl:pw), h=((horiz?1:b.len)*c-2*(horiz?pw:pl))*K; return {x,y,w,h}; }
function cellCenter(x,y){ return {x:GEO.ox+(x+.5)*GEO.c,y:GEO.oy+(y+.5)*GEO.c*GEO.K}; }
function slotRect(k,len){ const L=len===3?Q.L3:Q.L2, cx=Q.qx+Q.sw*(k+.5); return {x:cx-Q.bw/2,y:Q.base-L,w:Q.bw,h:L}; }
function doorPt(k,len){ const r=slotRect(k,len); return {x:r.x+r.w*.5,y:r.y-Q.zq+2}; }
function queuePt(u){ // u = 0 : tête de file (en bas à gauche, côté quai), puis serpentin
  const {per,sp,x0,x1,yb,rg}=ST; let row=Math.floor(u/per), k=u-row*per;
  if(k>per-1){ const f=k-(per-1); const xe=row%2?x0:x1; return {x:xe+(row%2?-1:1)*Math.sin(f*Math.PI)*sp*.35,y:yb-(row+f)*rg}; }
  return {x:row%2?x1-k*sp:x0+k*sp,y:yb-row*rg}; }

// ---------- primitives ----------
function rr(c,x,y,w,h,r){ r=Math.max(0,Math.min(r,w/2,h/2)); c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
function ell(c,x,y,rx,ry){ c.beginPath(); c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2); }

// Un minibus en relief : ombre de contact, roues, flanc, vitres, toit, flèche blanche épaisse cerclée de foncé.
function drawBus(c,x,y,w,h,z,dir,ck,o){
  o=o||{}; const p=PAL[ck], horiz=dir==='E'||dir==='O', world=o.world||'riviera', K=o.K||.84;
  const r=Math.min(w,h+z)*.22;
  c.save(); if(o.alpha!=null) c.globalAlpha=o.alpha;
  // ombre de contact
  c.fillStyle='rgba(10,20,35,.16)'; rr(c,x-2,y+1,w+4,h+3,r+2); c.fill();
  c.fillStyle='rgba(10,20,35,.22)'; rr(c,x,y+2,w,h,r); c.fill();
  // roues
  c.fillStyle='#1c2331'; const wt=Math.max(2.5,z*.55);
  if(horiz){ const ww=Math.max(4,w*.16); for(const f of [.2,.8]){ rr(c,x+w*f-ww/2,y+h-wt*.55,ww,wt,wt*.45); c.fill(); } }
  else { const wl=Math.max(4,h*.15); for(const f of [.2,.8]){ const yy=y+h*f-z*.35; rr(c,x-2,yy-wl/2,w+4,wl,2); c.fill(); } }
  // flanc visible (face sud)
  const sy=y+h-z;
  c.fillStyle=p.side; rr(c,x,sy-r*.5,w,z+r*.5,r*.7); c.fill();
  if(world==='riviera'){ c.fillStyle='#fff3dc'; rr(c,x+1,sy+z*.45,w-2,z*.55,r*.5); c.fill(); }
  if(horiz){ // fenêtres latérales
    const n=Math.max(2,Math.round(w/(z*1.6))), gx=x+w*.1, gw=w*.8, wh=z*.42, step=gw/n;
    for(let i=0;i<n;i++){ const wx=gx+i*step+1, wwid=step-2; const g=c.createLinearGradient(0,sy+2,0,sy+2+wh); g.addColorStop(0,'#24435d'); g.addColorStop(1,'#5f8fb0'); c.fillStyle=g; rr(c,wx,sy+z*.12,wwid,wh,1.5); c.fill(); }
    c.fillStyle='rgba(255,255,255,.35)'; c.fillRect(gx+2,sy+z*.15,gw*.35,Math.max(1,wh*.18));
  } else if(dir==='S'){ // pare-brise et phares
    const g=c.createLinearGradient(0,sy,0,sy+z); g.addColorStop(0,'#203d57'); g.addColorStop(1,'#6a9cbf'); c.fillStyle=g; rr(c,x+w*.12,sy+z*.1,w*.76,z*.48,2); c.fill();
    c.fillStyle='#fff7cf'; ell(c,x+w*.2,sy+z*.78,w*.07,z*.1); c.fill(); ell(c,x+w*.8,sy+z*.78,w*.07,z*.1); c.fill();
  } else { // lunette arrière et feux
    c.fillStyle='#2c4a63'; rr(c,x+w*.24,sy+z*.12,w*.52,z*.36,2); c.fill();
    c.fillStyle='#ff6b5a'; rr(c,x+w*.1,sy+z*.62,w*.12,z*.2,1.5); c.fill(); rr(c,x+w*.78,sy+z*.62,w*.12,z*.2,1.5); c.fill();
  }
  if(world==='alpes'){ c.fillStyle='#ffffff'; ell(c,x+w*.12,y+h-1,w*.1,z*.16); c.fill(); ell(c,x+w*.88,y+h-1,w*.1,z*.16); c.fill(); }
  // toit
  const ty=y-z, g=c.createLinearGradient(x,ty,x+w*.4,ty+h); g.addColorStop(0,p.light); g.addColorStop(.55,p.base); g.addColorStop(1,p.side);
  c.fillStyle=g; rr(c,x,ty,w,h,r); c.fill();
  c.lineWidth=1; c.strokeStyle=p.dark; c.stroke();
  // vitrage le long du toit (filets sombres) et pare-brise côté nez
  const M=horiz?w:h, m=horiz?h:w, wl=Math.min(M*.2,m*.55), inset=Math.max(1.5,m*.09);
  c.fillStyle='rgba(20,40,60,.28)';
  if(horiz){ c.fillRect(x+M*.12,ty+inset*.6,M*.76,Math.max(1,inset*.45)); c.fillRect(x+M*.12,ty+h-inset*1.05,M*.76,Math.max(1,inset*.45)); }
  else { c.fillRect(x+inset*.6,ty+M*.12,Math.max(1,inset*.45),M*.76); c.fillRect(x+w-inset*1.05,ty+M*.12,Math.max(1,inset*.45),M*.76); }
  let gx,gy,gw2,gh2,rx,ry,rw,rh;
  if(dir==='E'){ gx=x+w-wl-inset*.5; gy=ty+inset; gw2=wl; gh2=h-2*inset; rx=x+inset*.6; ry=gy+gh2*.2; rw=wl*.35; rh=gh2*.6; }
  else if(dir==='O'){ gx=x+inset*.5; gy=ty+inset; gw2=wl; gh2=h-2*inset; rx=x+w-inset*.6-wl*.35; ry=gy+gh2*.2; rw=wl*.35; rh=gh2*.6; }
  else if(dir==='S'){ gx=x+inset; gy=ty+h-wl-inset*.5; gw2=w-2*inset; gh2=wl; rx=gx+gw2*.2; ry=ty+inset*.6; rw=gw2*.6; rh=wl*.35; }
  else { gx=x+inset; gy=ty+inset*.5; gw2=w-2*inset; gh2=wl; rx=gx+gw2*.2; ry=ty+h-inset*.6-wl*.35; rw=gw2*.6; rh=wl*.35; }
  const gg=c.createLinearGradient(gx,gy,gx+gw2,gy+gh2); gg.addColorStop(0,'#1a3550'); gg.addColorStop(.6,'#3f6f92'); gg.addColorStop(1,'#8cc3e0');
  c.fillStyle=gg; rr(c,gx,gy,gw2,gh2,Math.min(gw2,gh2)*.3); c.fill();
  c.save(); rr(c,gx,gy,gw2,gh2,Math.min(gw2,gh2)*.3); c.clip(); c.strokeStyle='rgba(255,255,255,.55)'; c.lineWidth=Math.max(1,m*.07);
  c.beginPath(); c.moveTo(gx+gw2*.15,gy+gh2*1.1); c.lineTo(gx+gw2*.75,gy-gh2*.1); c.stroke(); c.restore();
  c.fillStyle='rgba(30,55,80,.55)'; rr(c,rx,ry,rw,rh,1.5); c.fill();
  // détails de monde (jamais sur la flèche)
  if(world==='sakura'){ c.strokeStyle='rgba(60,20,10,.13)'; c.lineWidth=1; c.beginPath();
    for(let i=1;i<4;i++){ if(horiz){ const yy=ty+h*i/4; c.moveTo(x+4,yy); c.bezierCurveTo(x+w*.3,yy-2,x+w*.6,yy+2,x+w-4,yy); } else { const xx=x+w*i/4; c.moveTo(xx,ty+4); c.bezierCurveTo(xx-2,ty+h*.3,xx+2,ty+h*.6,xx,ty+h-4); } } c.stroke(); }
  if(world==='riviera'){ c.fillStyle='rgba(255,246,226,.9)';
    if(horiz){ c.fillRect(dir==='E'?x+w-wl-inset*1.8:x+wl+inset*1.3,ty+inset,Math.max(1.5,m*.06),h-2*inset); }
    else { c.fillRect(x+inset,dir==='S'?ty+h-wl-inset*1.8:ty+wl+inset*1.3,w-2*inset,Math.max(1.5,m*.06)); } }
  if(world==='alpes'){ c.strokeStyle='rgba(30,30,40,.5)'; c.lineWidth=Math.max(1,m*.05); c.beginPath();
    const rear=dir==='E'?x+inset*2.2:dir==='O'?x+w-inset*2.2:0;
    if(horiz){ for(const d of [0,m*.16]){ const xx=dir==='E'?rear+wl*.35+d:rear-wl*.35-d; c.moveTo(xx,ty+inset); c.lineTo(xx,ty+h-inset); } }
    else { const yy0=dir==='S'?ty+inset*2.2+wl*.35:ty+h-inset*2.2-wl*.35; for(const d of [0,m*.16]){ const yy=dir==='S'?yy0+d:yy0-d; c.moveTo(x+inset,yy); c.lineTo(x+w-inset,yy); } } c.stroke(); }
  if(world==='neon'){ c.strokeStyle=p.hi; c.lineWidth=1.2; c.globalAlpha*=.8; rr(c,x+1.5,ty+1.5,w-3,h-3,r*.8); c.stroke(); c.globalAlpha=o.alpha!=null?o.alpha:1; }
  // reflet doux
  c.fillStyle='rgba(255,255,255,.18)'; rr(c,x+w*.08,ty+h*.08,w*.5,h*.22,r*.6); c.fill();
  // flèche : dessinée à plat sur le toit (dé-projection verticale)
  const cxr=x+w/2, cyr=ty+h/2; const mU=horiz?h/K:w, MU=horiz?w:h/K, wlU=horiz?wl:wl/K;
  const symR=o.sym?mU*.24:0;
  let al=Math.min(MU-wlU-mU*.32-symR*2.2,mU*1.5); al=Math.max(al,mU*.7);
  const shift=(o.sym?symR*1.1:0)-wlU*.5;
  const ang={E:0,S:Math.PI/2,O:Math.PI,N:-Math.PI/2}[dir];
  c.save(); c.translate(cxr,cyr); c.scale(1,K); c.rotate(ang); c.translate(shift+wlU*0,0);
  const hw=mU*.66, hl=Math.min(al*.52,mU*.5), sw=mU*.27;
  const arrow=()=>{ c.beginPath(); c.moveTo(-al/2,-sw/2); c.lineTo(al/2-hl,-sw/2); c.lineTo(al/2-hl,-hw/2); c.lineTo(al/2,0); c.lineTo(al/2-hl,hw/2); c.lineTo(al/2-hl,sw/2); c.lineTo(-al/2,sw/2); c.closePath(); };
  if(!o.noArrow){ c.lineJoin='round'; arrow(); c.lineWidth=Math.max(2.2,mU*.12); c.strokeStyle='#0d2236'; c.stroke(); c.fillStyle='#ffffff'; c.fill(); }
  if(o.sym){ c.rotate(-ang); c.scale(1,1/K); c.restore(); c.save();
    const rx2=cxr-(dir==='E'?1:dir==='O'?-1:0)*(MU/2-symR-mU*.12), ry2=cyr-(dir==='S'?1:dir==='N'?-1:0)*(MU/2-symR-mU*.12)*K;
    c.fillStyle='#ffffff'; ell(c,rx2,ry2,symR,symR*K); c.fill(); c.strokeStyle='#0d2236'; c.lineWidth=1.2; c.stroke();
    drawSym(c,ck,rx2,ry2,symR*.72,p.deep); }
  c.restore();
  if(o.ring){ c.strokeStyle=o.ring; c.lineWidth=o.ringW||3; rr(c,x-4,ty-4,w+8,h+z+8,r+4); c.stroke(); }
  c.restore();
}

// Un voyageur expressif : accessoire selon le monde, symbole de couleur en mode accessible.
function drawPerson(c,x,y,s,ck,idx,world,sym,a){
  const p=PAL[ck]; c.save(); if(a!=null) c.globalAlpha=a;
  c.fillStyle='rgba(0,0,0,.2)'; ell(c,x,y,s*.3,s*.09); c.fill();
  if(world==='sakura'){ c.fillStyle='#b98552'; ell(c,x,y-s*.03,s*.3,s*.09); c.fill(); }
  const bw=s*.54, bh=s*.56, bx=x-bw/2, by=y-bh-(world==='sakura'?s*.05:0);
  const g=c.createLinearGradient(bx,0,bx+bw,0); g.addColorStop(0,p.light); g.addColorStop(.5,p.base); g.addColorStop(1,p.dark);
  c.fillStyle=g; rr(c,bx,by,bw,bh,bw*.42); c.fill();
  const hr=s*.21, hy=by-hr*.72;
  c.fillStyle=world==='sakura'?'#ecc995':SKIN[(idx*7+3)%SKIN.length]; ell(c,x,hy,hr,hr); c.fill();
  c.strokeStyle='rgba(60,30,20,.25)'; c.lineWidth=.8; c.stroke();
  if(s>11){
    if(world==='riviera'){ c.fillStyle='#14202e'; rr(c,x-hr*.82,hy-hr*.28,hr*1.64,hr*.42,hr*.2); c.fill(); }
    else { c.fillStyle='#2a1c18'; ell(c,x-hr*.36,hy-hr*.08,hr*.11,hr*.14); c.fill(); ell(c,x+hr*.36,hy-hr*.08,hr*.11,hr*.14); c.fill(); }
    c.strokeStyle='#6a2b1e'; c.lineWidth=Math.max(.8,hr*.12); c.beginPath(); c.arc(x,hy+hr*.2,hr*.34,.2*Math.PI,.8*Math.PI); c.stroke();
  }
  if(world==='alpes'){ c.fillStyle=p.dark; c.beginPath(); c.arc(x,hy-hr*.15,hr*1.02,Math.PI,0); c.fill(); c.fillStyle='#fff'; ell(c,x,hy-hr*1.15,hr*.3,hr*.3); c.fill(); c.fillRect(x-hr*1.02,hy-hr*.22,hr*2.04,hr*.22); }
  if(world==='sakura'){ c.fillStyle='#3b2618'; ell(c,x,hy-hr*.95,hr*.32,hr*.26); c.fill(); }
  if(world==='neon'){ c.strokeStyle=p.hi; c.lineWidth=Math.max(1.5,s*.07); c.shadowColor=p.base; c.shadowBlur=6; c.beginPath(); c.moveTo(x+bw*.55,by+bh*.3); c.lineTo(x+bw*.85,by-bh*.15); c.stroke(); c.shadowBlur=0; }
  if(sym) drawSym(c,ck,x,by+bh*.5,bw*.33,'#ffffff');
  c.restore();
}

// Sprites de voyageurs mis en cache (couleur × teint × monde × symbole × taille) : un drawImage par personne.
const SPR=new Map();
function personSprite(ck,skin,world,sym,s){ const k=ck+skin+world+(sym?1:0)+'|'+s.toFixed(1)+'|'+dpr; let sp=SPR.get(k);
  if(!sp){ const W=Math.ceil(s*1.3), H=Math.ceil(s*1.45); sp=document.createElement('canvas'); sp.width=Math.ceil(W*dpr); sp.height=Math.ceil(H*dpr);
    const c=sp.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0); drawPerson(c,W/2,H-s*.14,s,ck,skin,world,sym,1); sp.W=W; sp.H=H; sp.fy=H-s*.14; SPR.set(k,sp); }
  return sp; }
function person(c,x,y,s,ck,idx,world,sym,a){ const sp=personSprite(ck,(idx*7+3)%SKIN.length,world,sym,s);
  if(a!=null&&a<1) c.globalAlpha=a; c.drawImage(sp,x-sp.W/2,y-sp.fy,sp.W,sp.H); c.globalAlpha=1; }
// Calque des bus garés : redessiné seulement quand un bus quitte le parking (ou au changement de réglage).
const layer=document.createElement('canvas'); let layerKey='';
function busLayer(skip){ const key=V.mask+'|'+skip.join(',')+'|'+SV.settings.sym+'|'+cv.width+'x'+cv.height+'|'+G.id;
  if(key===layerKey) return layer; layerKey=key; layer.width=cv.width; layer.height=cv.height;
  const c=layer.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0); const P=G.P, w=G.level.world, {K,Z}=GEO;
  for(const id of parkedOrder()){ if(skip.includes(id)) continue; const b=P.buses[id], r=busRect(b); drawBus(c,r.x,r.y,r.w,r.h,Z,b.dir,b.color,{world:w,sym:SV.settings.sym,K}); }
  return layer; }
function parkedOrder(){ const P=G.P, out=[]; for(let i=0;i<P.n;i++) if((V.mask>>>i)&1) out.push(i);
  return out.sort((a,b)=>{ const A=P.buses[a],B=P.buses[b]; return (A.y+(A.dir==='S'||A.dir==='N'?A.len:1))-(B.y+(B.dir==='S'||B.dir==='N'?B.len:1)); }); }
function ringAround(c,id,col){ const b=G.P.buses[id], r=busRect(b), Z=GEO.Z, rad=Math.min(r.w,r.h+Z)*.22; c.strokeStyle=col; c.lineWidth=3; rr(c,r.x-4,r.y-Z-4,r.w+8,r.h+Z+8,rad+4); c.stroke(); }

// ---------- décors (pré-rendus, uniquement le monde actif) ----------
const TH={
  riviera:{sky:['#8ed8f3','#cdeefa'],ground:'#efe3c9',plat:'#f6eedc',platE:'#e2d2b0',quay:'#cfc7b7',qline:'#fff6e4',park:'#f6eedb',grout:'#e3d4b6',curb:'#fffaf0',curbS:'#d8c49e',dash:'#9a8b6c'},
  sakura:{sky:['#ffd9e3','#fff0f3'],ground:'#d9b48a',plat:'#ead0ad',platE:'#c29b6c',quay:'#b7a089',qline:'#fff3e6',park:'#ecd1a6',grout:'#d6b688',curb:'#c2462f',curbS:'#86281a',dash:'#7b5b3b'},
  alpes:{sky:['#ff9f6b','#f6c8a0'],ground:'#e9eef5',plat:'#d9c2a3',platE:'#a8855e',quay:'#a9b4c4',qline:'#ffffff',park:'#c7d2df',grout:'#b3c0cf',curb:'#f4f7fb',curbS:'#9eabbd',dash:'#5d6a80'},
  neon:{sky:['#140f35','#2a1f62'],ground:'#1d1846',plat:'#2f2866',platE:'#1a1540',quay:'#262052',qline:'#ff6fd8',park:'#2c2658',grout:'#3a3370',curb:'#3c3480',curbS:'#130f2f',dash:'#a59cff'}};
let seed=1; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
function buildBg(){
  bg.width=cv.width; bg.height=cv.height; const c=bg.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0);
  const w=G.level.world, t=TH[w]; seed=G.id*97+13;
  // ciel et fond
  let g=c.createLinearGradient(0,0,0,R.st.y+R.st.h); g.addColorStop(0,t.sky[0]); g.addColorStop(1,t.sky[1]); c.fillStyle=g; c.fillRect(0,0,Wd,R.q.y);
  c.fillStyle=t.ground; c.fillRect(0,R.q.y,Wd,Hd-R.q.y);
  SCENE[w].back(c,t);
  // station : quai piéton + auvent
  const py=R.st.y+R.st.h*.2;
  c.fillStyle=t.plat; c.fillRect(0,py,Wd,R.st.y+R.st.h-py);
  c.fillStyle=t.platE; c.fillRect(0,R.st.y+R.st.h-6,Wd,6);
  c.fillStyle=w==='neon'?'#ffd84a':'#f2c443'; c.fillRect(0,R.st.y+R.st.h-11,Wd,4);
  c.fillStyle='rgba(0,0,0,.05)'; for(let x=0;x<Wd;x+=22) c.fillRect(x,py,1,R.st.y+R.st.h-py-11);
  SCENE[w].canopy(c,t,R.st.y,R.st.h*.2);
  // tête de file : portillon côté embarquement
  const hp=queuePt(0), gx=hp.x-ST.sp*.9;
  c.fillStyle=w==='neon'?'#ff6fd8':'#14294b'; rr(c,gx-3,hp.y-ST.s*1.15,6,ST.s*1.15,3); c.fill();
  c.fillStyle='#ffffff'; c.font='700 10px Fredoka,system-ui'; c.textAlign='center';
  c.save(); c.translate(gx-11,hp.y-ST.s*.55); c.rotate(-Math.PI/2); c.fillStyle=w==='neon'?'#ffd1f2':'#14294b'; c.fillText('TÊTE',0,3); c.restore();
  // quai routier
  c.fillStyle=t.quay; c.fillRect(0,R.q.y,Wd,R.q.h);
  c.fillStyle=t.qline; c.fillRect(0,R.q.y+R.q.h-4,Wd,2);
  c.fillStyle='rgba(0,0,0,.12)'; c.fillRect(0,R.q.y,Wd,3);
  // parking
  const {c:cs,K,Z,gw,gh,ox,oy}=GEO, pw=gw*cs, ph=gh*cs*K, pad=Math.max(5,cs*.16);
  c.fillStyle='rgba(0,0,0,.18)'; rr(c,ox-pad,oy-pad*K+pad*.5,pw+2*pad,ph+2*pad*K+pad*.6,pad*1.4); c.fill();
  c.fillStyle=t.curbS; rr(c,ox-pad,oy-pad*K,pw+2*pad,ph+2*pad*K+pad*.5,pad*1.4); c.fill();
  c.fillStyle=t.curb; rr(c,ox-pad,oy-pad*K,pw+2*pad,ph+2*pad*K,pad*1.4); c.fill();
  c.fillStyle=t.park; rr(c,ox,oy,pw,ph,pad*.6); c.fill();
  SCENE[w].floor(c,t,ox,oy,pw,ph,cs,K);
  c.strokeStyle=t.grout; c.lineWidth=1; c.beginPath();
  for(let i=1;i<gw;i++){ c.moveTo(ox+i*cs+.5,oy+2); c.lineTo(ox+i*cs+.5,oy+ph-2); }
  for(let j=1;j<gh;j++){ c.moveTo(ox+2,oy+j*cs*K+.5); c.lineTo(ox+pw-2,oy+j*cs*K+.5); } c.stroke();
  SCENE[w].periph(c,t,ox-pad,oy-pad*K,pw+2*pad,ph+2*pad*K);
}
function palm(c,x,y,s,flip){ c.save(); c.translate(x,y); if(flip) c.scale(-1,1);
  c.strokeStyle='#9a6a3e'; c.lineWidth=s*.12; c.lineCap='round'; c.beginPath(); c.moveTo(0,0); c.quadraticCurveTo(s*.15,-s*.5,s*.05,-s); c.stroke();
  c.fillStyle='#3fa45a'; for(let i=0;i<6;i++){ c.save(); c.translate(s*.05,-s); c.rotate(-Math.PI*.95+i*Math.PI*.36); ell(c,s*.32,0,s*.36,s*.09); c.fill(); c.restore(); }
  c.fillStyle='#2f8048'; ell(c,s*.05,-s,s*.1,s*.1); c.fill(); c.restore(); }
function parasol(c,x,y,r){ for(let i=0;i<8;i++){ c.fillStyle=i%2?'#ffffff':'#ff5a55'; c.beginPath(); c.moveTo(x,y); c.arc(x,y,r,i*Math.PI/4,(i+1)*Math.PI/4); c.closePath(); c.fill(); } c.fillStyle='#e8d3a8'; ell(c,x,y,r*.12,r*.12); c.fill(); }
function blossom(c,x,y,r){ for(let i=0;i<7;i++){ c.fillStyle=['#ffc2d4','#ff9fbd','#ffe0ea'][i%3]; ell(c,x+Math.cos(i*.9)*r*.55,y+Math.sin(i*1.3)*r*.4,r*.55,r*.45); c.fill(); } }
function lantern(c,x,y,s){ c.fillStyle='rgba(255,140,80,.25)'; ell(c,x,y,s*1.1,s*1.1); c.fill(); c.fillStyle='#d8352a'; ell(c,x,y,s*.5,s*.62); c.fill(); c.fillStyle='#2a1a14'; c.fillRect(x-s*.3,y-s*.7,s*.6,s*.12); c.fillRect(x-s*.3,y+s*.58,s*.6,s*.12); c.fillStyle='rgba(255,230,150,.6)'; ell(c,x-s*.12,y-s*.1,s*.12,s*.3); c.fill(); }
function pine(c,x,y,s){ c.fillStyle='#2c5a4a'; for(let i=0;i<3;i++){ c.beginPath(); c.moveTo(x,y-s+i*s*.28); c.lineTo(x+s*.38-i*0,y-s*.42+i*s*.28); c.lineTo(x-s*.38,y-s*.42+i*s*.28); c.closePath(); c.fill(); }
  c.fillStyle='#ffffff'; for(let i=0;i<3;i++){ c.beginPath(); c.moveTo(x,y-s+i*s*.28); c.lineTo(x+s*.12,y-s*.82+i*s*.28); c.lineTo(x-s*.12,y-s*.82+i*s*.28); c.closePath(); c.fill(); }
  c.fillStyle='#5b3b26'; c.fillRect(x-s*.05,y-s*.42+2*s*.28,s*.1,s*.14); }
const SCENE={
  riviera:{
    back(c,t){ const y0=R.top.y+R.top.h*.55, y1=R.st.y+R.st.h*.22;
      c.fillStyle='#ffe9a8'; ell(c,Wd*.82,R.top.y+R.top.h*.3,22,22); c.fill();
      const g=c.createLinearGradient(0,y0,0,y1); g.addColorStop(0,'#3aa7d8'); g.addColorStop(1,'#1f7fb5'); c.fillStyle=g; c.fillRect(0,y0,Wd,y1-y0);
      c.strokeStyle='rgba(255,255,255,.45)'; c.lineWidth=1.2; for(let i=0;i<9;i++){ const x=rnd()*Wd, y=lerp(y0+4,y1-4,rnd()); c.beginPath(); c.arc(x,y,6,Math.PI*1.1,Math.PI*1.9); c.stroke(); }
      for(const [fx,s] of [[.2,1],[.62,.8]]){ const x=Wd*fx, y=y0+(y1-y0)*.55; c.fillStyle='#fff'; c.beginPath(); c.moveTo(x,y-16*s); c.lineTo(x+10*s,y); c.lineTo(x,y); c.closePath(); c.fill(); c.fillStyle='#ff5855'; c.beginPath(); c.moveTo(x-2,y-12*s); c.lineTo(x-9*s,y); c.lineTo(x-2,y); c.closePath(); c.fill(); c.fillStyle='#8a5a3a'; rr(c,x-12*s,y,24*s,4*s,2); c.fill(); } },
    canopy(c,t,y,h){ const n=Math.ceil(Wd/26); for(let i=0;i<n;i++){ c.fillStyle=i%2?'#ffffff':'#ff5855'; c.fillRect(i*26,y,26,h); c.beginPath(); c.arc(i*26+13,y+h,13,0,Math.PI); c.fill(); } c.fillStyle='rgba(0,0,0,.08)'; c.fillRect(0,y+h+11,Wd,3); },
    floor(c,t,x,y,w,h,cs,K){ c.fillStyle='rgba(230,214,180,.35)'; for(let j=0;j<GEO.gh;j++) for(let i=0;i<GEO.gw;i++) if((i+j)%2) c.fillRect(x+i*cs,y+j*cs*K,cs,cs*K); },
    periph(c,t,x,y,w,h){ palm(c,x-4,y+h*.28,Math.min(70,GEO.c*1.6),false); palm(c,x+w+4,y+h*.62,Math.min(70,GEO.c*1.6),true);
      parasol(c,Math.max(16,x*.5),R.ctl.y+R.ctl.h*.55,18); parasol(c,Wd-Math.max(16,(Wd-x-w)*.5),y+h+10,16); }
  },
  sakura:{
    back(c,t){ const y0=R.top.y+R.top.h*.4, y1=R.st.y+R.st.h*.22;
      c.fillStyle='#e9b8c6'; c.beginPath(); c.moveTo(Wd*.3,y1); c.lineTo(Wd*.55,y0); c.lineTo(Wd*.8,y1); c.closePath(); c.fill();
      c.fillStyle='#fff'; c.beginPath(); c.moveTo(Wd*.5,y0+(y1-y0)*.2); c.lineTo(Wd*.55,y0); c.lineTo(Wd*.6,y0+(y1-y0)*.2); c.closePath(); c.fill();
      c.strokeStyle='#d0352a'; c.lineWidth=5; c.beginPath(); c.arc(Wd*.18,y1+40,52,Math.PI*1.2,Math.PI*1.8); c.stroke();
      blossom(c,Wd*.04,y0,26); blossom(c,Wd*.96,y0+10,30); },
    canopy(c,t,y,h){ c.fillStyle='#3d4458'; c.beginPath(); c.moveTo(-10,y+h); c.quadraticCurveTo(Wd*.5,y-h*.3,Wd+10,y+h); c.lineTo(Wd+10,y+h+6); c.lineTo(-10,y+h+6); c.closePath(); c.fill();
      c.fillStyle='#c2462f'; c.fillRect(0,y+h+4,Wd,4); for(const fx of [.04,.96]) c.fillRect(Wd*fx-3,y+h+4,6,R.st.h*.7); },
    floor(c,t,x,y,w,h,cs,K){ c.strokeStyle='rgba(120,80,40,.12)'; c.lineWidth=1; for(let j=0;j<GEO.gh*3;j++){ const yy=y+j*cs*K/3; c.beginPath(); c.moveTo(x,yy); c.lineTo(x+w,yy); c.stroke(); } },
    periph(c,t,x,y,w,h){ blossom(c,x-6,y+h*.15,GEO.c*.7); blossom(c,x+w+6,y+h*.7,GEO.c*.7); lantern(c,x-2,y+h*.55,Math.min(16,GEO.c*.35)); lantern(c,x+w+2,y+h*.3,Math.min(16,GEO.c*.35));
      c.fillStyle='#ffb3c8'; for(let i=0;i<18;i++){ const px=rnd()<.5?rnd()*x:x+w+rnd()*(Wd-x-w), py=R.q.y+rnd()*(Hd-R.q.y); ell(c,px,py,2.5,1.6); c.fill(); } }
  },
  alpes:{
    back(c,t){ const y1=R.st.y+R.st.h*.22, y0=R.top.y+R.top.h*.3;
      c.fillStyle='#7d76ad'; c.beginPath(); c.moveTo(0,y1); for(let i=0;i<=6;i++){ c.lineTo(Wd*i/6,i%2?y0+8:y0+(y1-y0)*.55); } c.lineTo(Wd,y1); c.closePath(); c.fill();
      c.fillStyle='#ffffff'; for(let i=1;i<6;i+=2){ const x=Wd*i/6; c.beginPath(); c.moveTo(x,y0+8); c.lineTo(x+Wd*.05,y0+(y1-y0)*.3); c.lineTo(x-Wd*.05,y0+(y1-y0)*.3); c.closePath(); c.fill(); }
      c.strokeStyle='#3b3550'; c.lineWidth=1.2; c.beginPath(); c.moveTo(0,y0+4); c.lineTo(Wd,y0+(y1-y0)*.6); c.stroke();
      for(const f of [.3,.72]){ const x=Wd*f, y=y0+4+(y0+(y1-y0)*.6-y0-4)*f; c.fillStyle='#e8423a'; rr(c,x-7,y+3,14,10,3); c.fill(); c.fillStyle='#bfe3ff'; c.fillRect(x-5,y+5,10,4); c.fillStyle='#3b3550'; c.fillRect(x-.5,y,1,3); } },
    canopy(c,t,y,h){ c.fillStyle='#6b4a32'; c.beginPath(); c.moveTo(-10,y+h+4); c.lineTo(Wd*.5,y-2); c.lineTo(Wd+10,y+h+4); c.closePath(); c.fill();
      c.fillStyle='#ffffff'; c.beginPath(); c.moveTo(-10,y+h-1); c.lineTo(Wd*.5,y-6); c.lineTo(Wd+10,y+h-1); c.lineTo(Wd+10,y+h-6); c.lineTo(Wd*.5,y-10); c.lineTo(-10,y+h-6); c.closePath(); c.fill(); },
    floor(c,t,x,y,w,h,cs,K){ c.fillStyle='rgba(255,255,255,.18)'; for(let i=0;i<GEO.gw;i++) c.fillRect(x+i*cs+cs*.45,y,cs*.1,h); },
    periph(c,t,x,y,w,h){ c.fillStyle='#ffffff'; for(const [px,py,r] of [[x-6,y+h*.2,GEO.c*.6],[x+w+6,y+h*.5,GEO.c*.7],[x-8,y+h+6,GEO.c*.5],[x+w+6,y+h+4,GEO.c*.55]]){ ell(c,px,py,r,r*.45); c.fill(); }
      pine(c,Math.max(12,x*.5),y+h*.55,Math.min(52,GEO.c*1.2)); pine(c,Wd-Math.max(12,(Wd-x-w)*.5),y+h*.92,Math.min(46,GEO.c*1.1)); }
  },
  neon:{
    back(c,t){ const y1=R.st.y+R.st.h*.22, y0=R.top.y;
      c.fillStyle='rgba(255,255,255,.7)'; for(let i=0;i<30;i++){ c.fillRect(rnd()*Wd,y0+rnd()*(y1-y0)*.6,1.2,1.2); }
      for(let x=0;x<Wd;){ const bw=18+rnd()*30, bh=(y1-y0)*(.25+rnd()*.45); c.fillStyle='#0f0b2a'; c.fillRect(x,y1-bh,bw,bh);
        for(let wy=y1-bh+5;wy<y1-4;wy+=7) for(let wx=x+4;wx<x+bw-4;wx+=6) if(rnd()<.35){ c.fillStyle=['#ffd36e','#7ff0ff','#ff8ad8'][Math.floor(rnd()*3)]; c.globalAlpha=.7; c.fillRect(wx,wy,2.5,3); c.globalAlpha=1; }
        x+=bw+2; }
      for(const [fx,col] of [[.04,'rgba(255,90,210,.16)'],[.96,'rgba(80,220,255,.16)']]){ c.fillStyle=col; c.beginPath(); c.moveTo(Wd*fx,y0); c.lineTo(Wd*fx+(fx<.5?60:-60),y1+20); c.lineTo(Wd*fx+(fx<.5?10:-10),y1+20); c.closePath(); c.fill(); } },
    canopy(c,t,y,h){ c.fillStyle='#120e2c'; c.fillRect(0,y,Wd,h); c.strokeStyle='#ff6fd8'; c.lineWidth=2; c.shadowColor='#ff6fd8'; c.shadowBlur=8; c.beginPath(); c.moveTo(0,y+h-2); c.lineTo(Wd,y+h-2); c.stroke(); c.shadowBlur=0;
      for(let i=0;i<Wd;i+=18){ c.fillStyle=['#ffd36e','#7ff0ff','#ff8ad8','#b6ff7a'][(i/18)%4]; ell(c,i+9,y+h*.5,2.2,2.2); c.fill(); } },
    floor(c,t,x,y,w,h,cs,K){ const g=c.createLinearGradient(x,y,x+w,y+h); g.addColorStop(0,'rgba(120,100,255,.10)'); g.addColorStop(.5,'rgba(255,110,220,.05)'); g.addColorStop(1,'rgba(80,220,255,.10)'); c.fillStyle=g; c.fillRect(x,y,w,h);
      c.strokeStyle='rgba(255,255,255,.05)'; c.lineWidth=3; for(let i=0;i<5;i++){ const xx=x+rnd()*w; c.beginPath(); c.moveTo(xx,y+4); c.lineTo(xx+6,y+h-4); c.stroke(); } },
    periph(c,t,x,y,w,h){ c.shadowBlur=10; for(const [col,dx] of [['#ff6fd8',-3],['#7ff0ff',w+3]]){ c.strokeStyle=col; c.shadowColor=col; c.lineWidth=2; c.beginPath(); c.moveTo(x+dx,y+12); c.lineTo(x+dx,y+h-12); c.stroke(); } c.shadowBlur=0; }
  }
};

// ---------- rendu image par image ----------
let dirty=true, raf=0, lastT=0;
function draw(now){
  if(use3D) return draw3D(now);
  const c=ctx; c.setTransform(1,0,0,1,0,0); c.drawImage(bg,0,0); c.setTransform(dpr,0,0,dpr,0,0);
  const w=G.level.world, sym=SV.settings.sym, calm=SV.settings.calm, P=G.P;
  const pulse=.5+.5*Math.sin(now/220);
  // places du quai
  for(let k=0;k<Q.n;k++){ const r=slotRect(k,3);
    c.setLineDash([5,4]); c.lineWidth=1.6; c.strokeStyle=TH[w].dash; rr(c,r.x-5,r.y-Q.zq-5,r.w+10,r.h+Q.zq+10,8); c.stroke(); c.setLineDash([]);
    if(focus==='bay4'&&k===3){ c.strokeStyle='rgba(255,191,60,'+(.5+.5*pulse)+')'; c.lineWidth=4; rr(c,r.x-8,r.y-Q.zq-8,r.w+16,r.h+Q.zq+16,10); c.stroke(); }
    c.fillStyle=TH[w].dash; c.font='600 10px Fredoka,system-ui'; c.textAlign='center'; c.globalAlpha=.8; c.fillText(String(k+1),r.x+r.w/2,R.q.y+12); c.globalAlpha=1; }
  // bus au quai
  c.save(); c.beginPath(); c.rect(0,R.q.y-Q.zq-4,Wd,R.q.h+Q.zq+4); c.clip();
  for(let k=0;k<Q.n;k++){ const d=V.dock[k]; if(!d) continue; const b=P.buses[d.id], r=slotRect(k,b.len);
    const yo=d.yo*(R.q.h+Q.zq+10);
    drawBus(c,r.x,r.y+yo,r.w,r.h,Q.zq,'N',b.color,{world:w,sym,K:1,noArrow:true});
    if(d.yo>-.3){ const txt=d.load+'/'+b.cap; c.font='700 12px Fredoka,system-ui'; const tw=Math.max(r.w+4,c.measureText(txt).width+10), bx=r.x+r.w/2-tw/2, by=r.y+r.h-14+yo+(d.bump||0);
      c.fillStyle='#ffffff'; rr(c,bx,by,tw,16,8); c.fill(); c.strokeStyle=PAL[b.color].dark; c.lineWidth=1.2; c.stroke();
      c.fillStyle='#14294b'; c.textAlign='center'; c.fillText(txt,r.x+r.w/2,by+12.5); } }
  c.restore();
  // file en serpentin
  const s=ST.s, first=Math.max(0,Math.ceil(V.qTarget-.001)), moving=Math.abs(V.qTarget-V.qpos)>.01;
  if(focus==='queue'){ c.strokeStyle='rgba(255,191,60,'+(.45+.5*pulse)+')'; c.lineWidth=3; rr(c,6,R.st.y+28,Wd-12,R.st.h-32,12); c.stroke(); }
  c.save(); c.beginPath(); c.rect(0,R.st.y+26,Wd,R.st.h); c.clip();
  const list=[]; for(let i=first;i<P.total&&i-V.qpos<ST.vis+1;i++) list.push(i);
  for(let j=list.length-1;j>=0;j--){ const i=list[j], u=i-V.qpos, pt=queuePt(u); const hop=moving&&!calm?Math.abs(Math.sin((u+now/90)*1.3))*2.2:0;
    const a=u>ST.vis-1?clamp(ST.vis-u,0,1):1; person(c,pt.x,pt.y-hop,s,P.queue[i],i,w,sym,a); }
  c.restore();
  if(first<P.total){ const h=queuePt(Math.max(0,first-V.qpos)); c.fillStyle='#ffffff'; c.strokeStyle='#14294b'; c.lineWidth=2; c.beginPath(); c.moveTo(h.x-6,h.y+3); c.lineTo(h.x+6,h.y+3); c.lineTo(h.x,h.y+10); c.closePath(); c.fill(); c.stroke(); }
  // plateau
  const {c:cs,K,Z,ox,oy,gw,gh}=GEO;
  if(insp!=null&&E.has(G.state,insp)){ const b=P.buses[insp], ob=E.firstObstacle(P,G.state,insp);
    for(const [x,y] of b.ray){ const hit=ob&&ob.cell[0]===x&&ob.cell[1]===y; c.fillStyle=hit?'rgba(255,88,85,.45)':'rgba(255,255,255,.55)'; rr(c,ox+x*cs+3,oy+y*cs*K+3,cs-6,cs*K-6,6); c.fill(); if(hit) break; } }
  const shaking=V.fx.filter(f=>f.type==='shake'&&now-f.t0<f.dur&&((V.mask>>>f.id)&1)).map(f=>f.id);
  c.setTransform(1,0,0,1,0,0); c.drawImage(busLayer(shaking),0,0); c.setTransform(dpr,0,0,dpr,0,0);
  for(const f of V.fx) if(f.type==='shake'&&shaking.includes(f.id)){ const b=P.buses[f.id], r=busRect(b), p=(now-f.t0)/f.dur, a=Math.sin(p*Math.PI*6)*(1-p)*cs*.09;
    const dx=f.dir==='E'||f.dir==='O'?a:0, dy=f.dir==='S'||f.dir==='N'?a*K:0; drawBus(c,r.x+dx,r.y+dy,r.w,r.h,Z,b.dir,b.color,{world:w,sym,K}); }
  for(const f of V.fx) if(f.type==='block'&&now-f.t0<f.dur&&((V.mask>>>f.id)&1)) ringAround(c,f.id,'rgba(255,88,85,'+(1-(now-f.t0)/f.dur)+')');
  if(hintId!=null&&((V.mask>>>hintId)&1)) ringAround(c,hintId,'rgba(255,191,60,'+(.55+.45*pulse)+')');
  if(focus&&focus.startsWith('bus')){ const id=+focus.slice(3); if((V.mask>>>id)&1) ringAround(c,id,'rgba(255,255,255,'+(.55+.45*pulse)+')'); }
  if(insp!=null&&((V.mask>>>insp)&1)) ringAround(c,insp,'#ffffff');
  // bus en train de sortir : masque au cadre du parking
  if(V.movers.length){ c.save(); c.beginPath(); c.rect(ox-1,oy-Z-2,gw*cs+2,gh*cs*K+Z+3); c.clip();
    for(const m of V.movers){ const b=P.buses[m.id], r=busRect(b); const sc=m.scale||1; const cx=r.x+r.w/2, cy=r.y+r.h/2;
      c.save(); c.translate(cx+m.dx,cy+m.dy); c.scale(sc,sc); drawBus(c,-r.w/2,-r.h/2,r.w,r.h,Z,b.dir,b.color,{world:w,sym,K}); c.restore(); }
    c.restore(); }
  // effets : marque de contact
  for(const f of V.fx) if(f.type==='contact'){ const p=(now-f.t0)/f.dur; if(p>=1) continue; c.strokeStyle='rgba(255,88,85,'+(1-p)+')'; c.lineWidth=3;
    for(let i=0;i<6;i++){ const a=i*Math.PI/3, r1=cs*(.12+.12*p), r2=cs*(.26+.16*p); c.beginPath(); c.moveTo(f.x+Math.cos(a)*r1,f.y+Math.sin(a)*r1*K); c.lineTo(f.x+Math.cos(a)*r2,f.y+Math.sin(a)*r2*K); c.stroke(); }
    c.fillStyle='rgba(255,255,255,'+(1-p)+')'; ell(c,f.x,f.y,cs*.1,cs*.1*K); c.fill(); }
  V.fx=V.fx.filter(f=>now-f.t0<f.dur);
  // indice : petit repère au-dessus du bus
  if(hintId!=null&&((V.mask>>>hintId)&1)){ const r=busRect(P.buses[hintId]), x=r.x+r.w/2, y=r.y-Z-8-(calm?0:pulse*5);
    c.fillStyle='#ffbf3c'; c.strokeStyle='#14294b'; c.lineWidth=2; c.beginPath(); c.moveTo(x-9,y-12); c.lineTo(x+9,y-12); c.lineTo(x,y); c.closePath(); c.fill(); c.stroke(); }
  // voyageurs en vol vers la porte de leur bus
  for(const f of V.flyers){ const p=f.p||0, a=queuePt(0), d=V.dock[f.slot], b=P.buses[f.id], dp=doorPt(f.slot,b.len);
    const x=lerp(a.x,dp.x,easeOut(p)), y=lerp(a.y,dp.y,p)-Math.sin(p*Math.PI)*s*1.3; const sc=p>.8?1-(p-.8)*2.5:1;
    if(d){ const sp=personSprite(f.color,(f.person*7+3)%SKIN.length,w,sym,s); c.drawImage(sp,x-sp.W*sc/2,y-sp.fy*sc,sp.W*sc,sp.H*sc); } }
  return !!(V.fx.length||hintId!=null||focus||insp!=null);
}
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
  // compteurs des bus à quai
  c.font='700 13px Fredoka,system-ui'; c.textAlign='center';
  V.dock.forEach((d,k)=>{ if(!d||d.yo<-.25||d.yo>.6) return; const b=P.buses[d.id], p=B3.badgePx(k,b.len), txt=d.load+'/'+b.cap, tw=c.measureText(txt).width+14, by=p.y+(d.bump||0);
    c.fillStyle='#ffffff'; rr(c,p.x-tw/2,by-9,tw,19,9.5); c.fill(); c.strokeStyle=PAL[b.color].dark; c.lineWidth=1.5; c.stroke(); c.fillStyle='#14294b'; c.fillText(txt,p.x,by+5); });
  return !!(V.fx.length||hintId!=null||focus||insp!=null||Math.abs(V.qTarget-V.qpos)>.01||B3.active());
}
function frame(t){
  raf=requestAnimationFrame(frame); const dt=Math.min(64,t-(lastT||t)); lastT=t;
  const busy=stepAnims(t);
  if(V.qpos!==V.qTarget){ const sp=SV.settings.calm?1:Math.min(1,dt/85); V.qpos+=(V.qTarget-V.qpos)*sp; if(Math.abs(V.qTarget-V.qpos)<.01) V.qpos=V.qTarget; dirty=true; }
  for(const d of V.dock) if(d&&d.bump){ d.bump*=.8; if(Math.abs(d.bump)<.2) d.bump=0; dirty=true; }
  if(busy||dirty||live){ live=draw(t); dirty=false; }
}
let live=false;
function startLoop(){ if(!raf){ lastT=0; raf=requestAnimationFrame(frame); } }
function stopLoop(){ if(raf){ cancelAnimationFrame(raf); raf=0; } }

// ---------- chronologie des animations (sans effet sur la logique) ----------
let anims=[], moveDone=null;
function addAnim(start,dur,h){ anims.push({start,dur,h,st:false}); }
function locked(){ return anims.length>0||moveDone!=null; }
function stepAnims(now){
  if(!anims.length&&!moveDone) return false;
  anims.sort((a,b)=>a.start-b.start);
  for(const a of anims){ if(now<a.start) break; if(!a.st){ a.st=true; a.h.start&&a.h.start(false); }
    const p=a.dur>0?Math.min(1,(now-a.start)/a.dur):1; a.h.frame&&a.h.frame(p); if(p>=1){ a.done=true; a.h.end&&a.h.end(false); } }
  anims=anims.filter(a=>!a.done);
  if(!anims.length&&moveDone){ const f=moveDone; moveDone=null; f(false); }
  return true;
}
// Termine instantanément les animations en cours, dans l'ordre (pause, arrière-plan, annulation…).
function fastForward(){
  anims.sort((a,b)=>a.start-b.start);
  for(const a of anims){ if(!a.st){ a.st=true; a.h.start&&a.h.start(true); } a.h.frame&&a.h.frame(1); a.h.end&&a.h.end(true); }
  anims=[]; if(moveDone){ const f=moveDone; moveDone=null; f(true); } dirty=true;
}
function exitDistance(b,r){ const {ox,oy,c,K,Z,gw,gh}=GEO;
  if(use3D){ const g=M3.BUS_GAP/2, m=.32; return (b.dir==='E'?gw+m-(b.x+g):b.dir==='O'?b.x+b.len-g+m:b.dir==='S'?(gh+m-(b.y+g))*K:(b.y+b.len-g+m)*K)*c; }
  if(b.dir==='E') return ox+gw*c-r.x+4; if(b.dir==='O') return r.x+r.w-ox+4;
  if(b.dir==='S') return oy+gh*c*K-(r.y-Z)+4; return r.y+r.h-(oy-Z)+4; }
function playEvents(evs){
  const now=performance.now(), calm=SV.settings.calm, P=G.P;
  const ex=evs.find(e=>e.type==='exit'), b=P.buses[ex.id], r=busRect(b);
  const dist=exitDistance(b,r), vx=b.dir==='E'?1:b.dir==='O'?-1:0, vy=b.dir==='S'?1:b.dir==='N'?-1:0;
  const tb=calm?0:80, dd=calm?140:clamp(180+dist*.35,180,360), da=calm?120:200, fl=calm?120:210, dp=calm?120:200;
  const m={id:ex.id,dx:0,dy:0,scale:1};
  addAnim(now,tb,{start:ff=>{ V.mask=(V.mask&~(1<<ex.id))>>>0; V.movers.push(m); if(!ff){ SFX.exit(); vib(8); } },frame:p=>{ m.scale=1+Math.sin(p*Math.PI)*.07; },end:ff=>{ if(!ff&&B3&&!calm) B3.kick(ex.id,1.1,0); }});
  addAnim(now+tb,dd,{frame:p=>{ const e=easeIn(p); m.dx=vx*dist*e; m.dy=vy*dist*e; m.scale=1; },end:()=>{ V.movers=V.movers.filter(x=>x!==m); }});
  const tA=now+tb+dd;
  addAnim(tA,da,{start:()=>{ V.dock[ex.slot]={id:ex.id,load:0,yo:1}; },frame:p=>{ const d=V.dock[ex.slot]; if(d) d.yo=1-(calm?easeOut(p):easeBack(p)); },end:ff=>{ const d=V.dock[ex.slot]; if(d) d.yo=0; if(!ff&&B3&&!calm) B3.kick(ex.id,-1.3,-.25); }});
  const boards=evs.filter(e=>e.type==='board'), n=boards.length, tB=tA+da;
  const iv=n?clamp((1250-(tB-now)-fl-dp)/n,calm?12:18,60):0;
  let i=0; const land={};
  for(const e of evs){
    if(e.type==='board'){ const st=tB+i*iv; i++; const f={id:e.id,slot:e.slot,color:e.color,person:e.person,p:0};
      addAnim(st,fl,{start:ff=>{ V.qTarget=e.person+1; if(!ff) V.flyers.push(f); },frame:p=>{ f.p=p; },
        end:ff=>{ V.flyers=V.flyers.filter(x=>x!==f); const d=V.dock[e.slot]; if(d&&d.id===e.id){ d.load=e.load; d.bump=-4; } V.boarded=e.person+1; hud(); if(!ff){ SFX.board(e.load); if(B3&&!calm) B3.kick(e.id,0,-.35); } }});
      land[e.id]=st+fl; }
    else if(e.type==='depart'){ const st=(land[e.id]||tB)+40;
      addAnim(st,dp,{start:ff=>{ if(!ff){ SFX.depart(); if(B3&&!calm) B3.kick(e.id,1.0,0); } },frame:p=>{ const d=V.dock[e.slot]; if(d&&d.id===e.id) d.yo=-easeIn(p); },end:()=>{ const d=V.dock[e.slot]; if(d&&d.id===e.id) V.dock[e.slot]=null; }}); }
  }
  moveDone=ff=>{ syncView(); afterMove(evs,ff); };
  startLoop();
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
  if(locked()||modal()||!G||G.state.status!=='play') return;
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
  updateButtons(); playEvents(r.events);
}
function afterMove(evs,ff){
  hud(); srList(); updateButtons();
  const ex=evs.find(e=>e.type==='exit'), nb=evs.filter(e=>e.type==='board').length, nd=evs.filter(e=>e.type==='depart').length;
  let msg='Le bus '+COL[G.P.buses[ex.id].color].name+' rejoint la place '+(ex.slot+1)+'. ';
  if(nb) msg+=nb+(nb>1?' voyageurs montent. ':' voyageur monte. '); if(nd) msg+=nd+(nd>1?' bus repartent.':' bus repart.');
  say(msg);
  const s=G.state;
  if(s.status==='won'){ setTimeout(showWin,ff?0:SV.settings.calm?150:420); }
  else if(s.status==='lost'){ showLose(); if(!ff){ SFX.lose(); vib([20,60,20]); } }
  else tutoAfterMove();
}
function undo(){ if(!G) return; if(locked()) fastForward(); if(!G.moves.length) return;
  G.moves.pop(); G.states.pop(); G.state=G.states[G.states.length-1];
  SV.active={id:G.id,moves:G.moves.slice()}; save(); hintId=null; hintTok++; hideLose(); hideHelp();
  syncView(); hud(); srList(); updateButtons(); SFX.ui(); say('Dernière sortie annulée.'); }
function restart(force){ if(!G) return; if(locked()) fastForward();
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
  if(locked()) fastForward();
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
  const b=V.boarded, t=l.passengers; $('progF').style.width=(100*b/t)+'%'; $('progT').textContent=b+' / '+t;
  const pr=$('prog'); pr.setAttribute('aria-valuemax',t); pr.setAttribute('aria-valuenow',b);
  // tête de file et couleurs suivantes
  const P=G.P, pos=V.qTarget, nx=$('next'); let h='';
  if(pos<P.total){ let gi=P.groupEnds.findIndex(e=>e>pos); const left=P.groupEnds[gi]-pos, ck=P.queue[pos];
    h+='<span class="lb">TÊTE</span><span class="chip head" style="--c:'+COL[ck].hex+'"><i>'+(SV.settings.sym?symSvg(ck):'')+'</i>'+left+'</span><span class="lb">PUIS</span>';
    for(let g=gi+1;g<Math.min(P.groupEnds.length,gi+1+(use3D?G.chipMax||3:6));g++){ const c2=l.queue[g][0]; h+='<span class="chip" style="--c:'+COL[c2].hex+'"><i>'+(SV.settings.sym?symSvg(c2):'')+'</i>'+l.queue[g][1]+'</span>'; }
  } else h='<span class="lb">Tout le monde est à bord !</span>';
  nx.innerHTML=h;
  $('qHit').setAttribute('aria-label','Voir toute la file : '+(P.total-pos)+' personnes en attente');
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
function showLose(){ const s=G.state, w=G.P.total-s.pos;
  $('loseT').textContent=s.reason==='full'?'Quai saturé':'Plus aucune sortie';
  $('loseP').textContent=w+' personne'+(w>1?'s':'')+' attend'+(w>1?'ent':'')+' encore. Annule la dernière sortie ou recommence.';
  $('lose').classList.add('on'); say($('loseT').textContent+'. '+$('loseP').textContent); }
function hideLose(){ $('lose').classList.remove('on'); }
function showWin(){ if(!G||G.state.status!=='won') return; SFX.win(); vib([10,40,10,40,30]);
  if(G.id===20){ return showEnd(); }
  $('wName').textContent='Niveau '+G.id+' · '+G.level.title; $('wCount').textContent=G.level.passengers;
  $('win').classList.add('on'); say('Quai vidé ! '+G.level.passengers+' voyageurs transportés.'); $('wNext').focus(); }
function showEnd(){ const n=SV.done.length; $('eSub').textContent=n+' niveau'+(n>1?'x':'')+' terminé'+(n>1?'s':'')+' sur 20 · '+G.level.passengers+' voyageurs pour ce dernier départ';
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
$('qHit').onclick=()=>{ if(!G||locked()) return; const P=G.P, pos=G.state.pos; let h='', first=true, n=1;
  let gi=P.groupEnds.findIndex(e=>e>pos);
  if(gi<0) h='<p>Tout le monde est à bord !</p>';
  else for(let g=gi;g<G.level.queue.length;g++){ const [ck,cnt]=G.level.queue[g], k=g===gi?P.groupEnds[g]-pos:cnt;
    h+=(first?'':'<span class="ar" aria-hidden="true">›</span>')+'<span class="chip'+(first?' head':'')+'" role="listitem" style="--c:'+COL[ck].hex+'" aria-label="'+(first?'En tête : ':'Groupe '+n+' : ')+k+' '+COL[ck].name+'"><i>'+symSvg(ck)+'</i>'+k+'</span>'; first=false; n++; }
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
  l3:{text:'Un bus peut attendre au quai. Garde une place pour la prochaine couleur.'},
  l5:{text:'Premier défi. Les trois places seront utiles.'},
  l6:{text:'Les grands bus ont six sièges. Les petits en ont quatre. Un bus incomplet attend au quai.'},
  l7:{text:'Une couleur peut revenir plus tard. Touche la file pour voir la suite.'},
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
function cleanup(){ stopLoop(); anims=[]; moveDone=null; try{ if(B3) B3.dispose(); }catch(e){} try{ if(AU.c){ AU.c.close(); AU.c=null; } }catch(e){} }
document.addEventListener('visibilitychange',()=>{ if(document.hidden){ if(locked()) fastForward(); stopLoop(); if(AU.c&&AU.c.state==='running') AU.c.suspend().catch(()=>{}); save(); }
  else { dirty=true; startLoop(); } });
addEventListener('pagehide',()=>{ save(); cleanup(); });
addEventListener('pageshow',e=>{ if(e.persisted&&G){ dirty=true; startLoop(); } });
let rsT=0; addEventListener('resize',()=>{ clearTimeout(rsT); rsT=setTimeout(()=>{ if(G){ if(locked()) fastForward(); layout(); } },60); });
addEventListener('keydown',e=>{ if(e.key==='Escape'&&stack.length){ closeOv(stack[stack.length-1]); } });

// ---------- démarrage ----------
function boot(){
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
function try3D(){ if(/[?&]2d\b/.test(location.search)) return Promise.resolve();
  return import('./render3d.js').then(m=>{ const gl=$('gl'); M3=m; B3=new m.Board3D(gl,COL); use3D=true; document.body.classList.add('r3d'); gl.hidden=false; }).catch(e=>{ use3D=false; B3=null; console.warn('Quai Pop : rendu 3D indisponible, repli 2D', e&&e.message); }); }
Promise.race([Promise.all([ready,try3D()]),new Promise(r=>setTimeout(r,4000))]).then(boot);

// Petite interface de test (uniquement avec ?test dans l'adresse)
if(/[?&]test\b/.test(location.search)) window.QP_TEST={calls:()=>{ if(!B3) return null; B3.render(); return B3.r.info.render.calls; },hit:(x,y)=>hitBus(x,y),get lastBlocked(){return lastBlocked;},get use3D(){return use3D;},get B3(){return B3;},get G(){return G;},get hintId(){return hintId;},get V(){return V;},SV:()=>SV,tapBus,undo,restart:()=>restart(true),hint,startLevel,fastForward,locked,openMap,busRect:i=>busRect(G.P.buses[i]),draw:{drawBus,drawPerson,palm,parasol,rr,ell},drawCost:n=>{ const t0=performance.now(); for(let i=0;i<n;i++) draw(t0+i*16); return (performance.now()-t0)/n; },GEO:()=>GEO,R,Q:()=>Q,VERSION};
})();
