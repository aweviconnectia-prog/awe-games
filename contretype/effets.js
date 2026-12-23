/* Pas net : son, vibrations, papier qui brûle, développement du selfie, fumée. */
(function(){
'use strict';
const W=window,D=document; const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* ---------- son ---------- */
const SFX=['goutte','bain','pince','retire','declic','lampe','cordon','enveloppe','craie','brule','tic','boum'];
let c=null,buf={},vs,vm,mg,lp,mus=null,piste='',gen=1,noir=false,bas=1,voix=null,vg;
function audio(){ if(c){ if(c.state!=='running')c.resume().catch(()=>{}); return; }
  try{ c=new (W.AudioContext||W.webkitAudioContext)(); }catch(e){ return; }
  const lim=c.createDynamicsCompressor(); lim.threshold.value=-6; lim.ratio.value=10; lim.attack.value=.002; lim.release.value=.12; lim.connect(c.destination);
  const g=x=>{ const n=c.createGain(); n.gain.value=x; return n; }; vs=g(0); vm=g(0); mg=g(0); vg=g(0); lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=18000;
  vs.connect(lim); vg.connect(lim); mg.connect(lp); lp.connect(vm); vm.connect(lim); volume();
  SFX.forEach(n=>AWE.asset('audio/'+n+'.mp3').then(a=>c.decodeAudioData(a)).then(b=>{ buf[n]=b; }).catch(()=>{})); if(piste){ const p=piste; piste=''; musique(p); } }
function volume(){ if(!c)return; const t=c.currentTime; vs.gain.setTargetAtTime(AWE.gain('s')*gen,t,.05); vm.gain.setTargetAtTime(AWE.gain('m')*gen,t,.05); vg.gain.setTargetAtTime(Math.max(AWE.gain('s'),AWE.gain('m'))*gen,t,.05); }
function son(n,v=1,r=1,d=0){ if(!c||!buf[n]||c.state!=='running'||D.hidden)return null; const s=c.createBufferSource(),g=c.createGain(); s.buffer=buf[n]; s.playbackRate.value=r*(1+(Math.random()-.5)*.06); g.gain.value=v; s.connect(g); g.connect(vs); s.start(c.currentTime+d); return s; }
function musique(n){ if(piste===n)return; piste=n; if(!c)return; const a=mus; if(a){ a.g.gain.setTargetAtTime(0,c.currentTime,.7); setTimeout(()=>{ a.e.pause(); a.e.removeAttribute('src'); },2600); } mus=null; if(!n)return;
  const e=new Audio('audio/'+n+'.mp3'),g=c.createGain(); e.loop=true; g.gain.value=0; try{ c.createMediaElementSource(e).connect(g); }catch(x){ return; } g.connect(mg); g.gain.setTargetAtTime(1,c.currentTime+.2,1.1); e.play().catch(()=>{}); mus={e,g}; nappe(); }
/* la nappe : pleine au salon, étouffée dans le noir, très basse sous la voix */
function nappe(){ if(!c)return; const t=c.currentTime; mg.gain.cancelScheduledValues(t); mg.gain.setTargetAtTime(.8*bas,t,bas<1?.12:.6); lp.frequency.setTargetAtTime(noir?260:18000,t,.25); }
function ambiance(o){ if('noir' in o)noir=o.noir; if('bas' in o)bas=o.bas; nappe(); }
/* voix du tuto, sur chaque téléphone. Elle passe par le son déjà débloqué du jeu : iOS refuse un lecteur <audio> lancé sans toucher.
   L'image donne l'heure (celle de la base) ; la voix démarre au bon endroit et y revient après une coupure. */
const voc={}; function charge(n){ if(c&&!voc[n])voc[n]=AWE.asset('audio/voix-'+n+'.mp3').then(a=>c.decodeAudioData(a)).catch(()=>{ delete voc[n]; return null; }); return voc[n]; }
function parle(n,de){ tais(); if(!c)return; const V=voix={n,s:null}; ambiance({bas:.48});
  const stop=()=>{ if(V.s){ V.s.onended=null; try{ V.s.stop(); }catch(e){} V.s=null; } },go=b=>{ if(voix!==V||V.s||!b||c.state!=='running')return; const d=de()+(c.outputLatency||c.baseLatency||0); if(d>=b.duration)return; const s=V.s=c.createBufferSource(); s.buffer=b; s.connect(vg); s.start(c.currentTime+Math.max(0,-d),Math.max(0,d)); V.pos=()=>d+c.currentTime-V.t; V.t=c.currentTime; };
  V.etat=()=>{ if(c.state==='running')Promise.resolve(charge(n)).then(go); else stop(); }; V.fin=()=>{ c.removeEventListener('statechange',V.etat); stop(); delete voc[n]; }; c.addEventListener('statechange',V.etat); V.etat(); }
function tais(){ if(voix){ const V=voix; voix=null; V.fin(); ambiance({bas:1}); } }
/* ---------- vibrations ---------- */
let vibOn=true; const canVib=typeof navigator.vibrate==='function'&&matchMedia('(pointer:coarse)').matches; function vib(p){ if(canVib&&vibOn)try{ navigator.vibrate(p); }catch(e){} }

/* ---------- selfie argentique : noir et blanc, contraste, grain, 320 × 400, 25 Ko au plus ---------- */
function argentique(src,w,h,miroir){ const cv=D.createElement('canvas'); cv.width=320; cv.height=400; const x=cv.getContext('2d',{willReadFrequently:true}),r=Math.max(320/w,400/h),dw=w*r,dh=h*r; x.save(); if(miroir){ x.translate(320,0); x.scale(-1,1); } x.drawImage(src,(320-dw)/2,(400-dh)*.42,dw,dh); x.restore();
  const im=x.getImageData(0,0,320,400),p=im.data,H=new Uint32Array(256); let i,L; for(i=0;i<p.length;i+=4){ L=(p[i]*.42+p[i+1]*.46+p[i+2]*.12)|0; p[i]=L; H[L]++; }
  let a=0,b=255,n=0; while(a<90&&(n+=H[a])<128000*.01)a++; n=0; while(b>165&&(n+=H[b])<128000*.01)b--; const k=1/Math.max(60,b-a);
  for(let y=0;y<400;y++)for(let X=0;X<320;X++){ i=(y*320+X)*4; let v=Math.max(0,Math.min(1,(p[i]-a)*k)); v=v*v*(3-2*v)*.55+v*.45; const dx=X/160-1,dy=y/200-1; v*=1-.26*(dx*dx+dy*dy)*.8; v=14+v*226+(Math.random()+Math.random()-1)*15; p[i]=p[i+1]=p[i+2]=v; }
  x.putImageData(im,0,0); let q=.72,u; do{ u=cv.toDataURL('image/jpeg',q); q-=.08; }while(u.length>33300&&q>.1); return u.length>34500?null:u; }

/* ---------- papier qui brûle : un front irrégulier part d'un coin ---------- */
const N=(()=>{ const s=64,a=new Float32Array(s*s); for(let i=0;i<a.length;i++)a[i]=Math.random(); const at=(x,y)=>a[(y&63)*s+(x&63)]; const l=(x,y)=>{ const X=Math.floor(x),Y=Math.floor(y),f=x-X,g=y-Y,u=f*f*(3-2*f),v=g*g*(3-2*g); return (at(X,Y)*(1-u)+at(X+1,Y)*u)*(1-v)+(at(X,Y+1)*(1-u)+at(X+1,Y+1)*u)*v; }; return (x,y)=>l(x,y)*.56+l(x*2.1,y*2.1)*.28+l(x*4.3,y*4.3)*.16; })();
function brule(cv,o){ const w=cv.width,h=cv.height,x=cv.getContext('2d',{willReadFrequently:true}); let src; try{ src=x.getImageData(0,0,w,h); }catch(e){ return {pose(){}}; }
  const out=x.createImageData(w,h),F=new Float32Array(w*h),gx=o&&o.x!=null?o.x:.86,gy=o&&o.y!=null?o.y:1; let mx=0; for(let j=0;j<h;j++)for(let i=0;i<w;i++){ const dx=(i/w-gx),dy=(j/h-gy)*h/w,v=Math.sqrt(dx*dx+dy*dy)+(N(i/w*7+3,j/w*7)-.5)*.62; F[j*w+i]=v; if(v>mx)mx=v; }
  const pose=t=>{ const T=-.35+t*(mx+.5),s=src.data,d=out.data; for(let i=0,k=0;i<F.length;i++,k+=4){ const e=F[i]-T; let r=s[k],g=s[k+1],b=s[k+2],al=s[k+3]; if(e<0){ al=0; } else if(e<.018){ const f=e/.018; r=255; g=190-120*f; b=70-60*f; } else if(e<.05){ const f=(e-.018)/.032; r=235-215*f; g=66-56*f; b=12-6*f; } else if(e<.2){ const f=(e-.05)/.15,m=f*f; r=20+(r-20)*m; g=10+(g*.86-10)*m; b=6+(b*.7-6)*m; } d[k]=r; d[k+1]=g; d[k+2]=b; d[k+3]=al; } x.putImageData(out,0,0); };
  return {pose}; }
function anime(ms,f,fin){ let id=0,stop=false; const t0=performance.now(); (function pas(){ if(stop)return; const t=Math.min(1,(performance.now()-t0)/ms); f(t); if(t<1)id=requestAnimationFrame(pas); else if(fin)fin(); })(); return ()=>{ stop=true; cancelAnimationFrame(id); }; }
/* ---------- fumée : peu de volutes, lentes ---------- */
function fumee(cv,ms){ if(RM)return ()=>{}; const x=cv.getContext('2d'),w=cv.width,h=cv.height,P=[]; let n=0; return anime(ms,t=>{ x.clearRect(0,0,w,h); if(t<.62&&++n%4===0)P.push({x:w*(.62+Math.random()*.2),y:h*.86,r:5+Math.random()*7,a:.13,v:.7+Math.random()*.8,d:Math.random()*6}); for(const p of P){ p.y-=p.v; p.x+=Math.sin(p.y/26+p.d)*.6; p.r+=.22; p.a*=.985; const g=x.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r); g.addColorStop(0,'rgba(232,214,206,'+p.a+')'); g.addColorStop(1,'rgba(232,214,206,0)'); x.fillStyle=g; x.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2); } },()=>x.clearRect(0,0,w,h)); }
W.FX={RM,audio,volume,son,musique,ambiance,parle,tais,charge,vib,argentique,brule,anime,fumee,bruit:N,set general(v){ gen=v*v; volume(); },set vibre(v){ vibOn=v; },get etat(){ return c?c.state:'aucun'; },get niveaux(){ return {mus:mg&&mg.gain.value,voix:vg&&vg.gain.value,pos:voix&&voix.s?voix.pos():null}; }};
})();
