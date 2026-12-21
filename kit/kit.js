/* Mécanique commune des petits jeux AWE Games : sauvegarde, son, vibrations, boutons à choix, mise en page, écran de fin.
   Aucun habillage ici : chaque jeu garde son univers (CSS, sons, polices). À charger après awe-base.js. */
(function(){
'use strict';
let O={};
const D=document,$=i=>D.getElementById(i),RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const fmt=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'\u202f');
const time=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const load=(k,d)=>Object.assign(d,(()=>{ try{ return JSON.parse(localStorage.getItem(k))||{}; }catch(e){ return {}; } })());
const save=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };

/* son */
const AU={ctx:null,buf:{},mi:0};
function audio(){ if(AU.ctx){ if(AU.ctx.state!=='running')AU.ctx.resume(); return; }
  try{ AU.ctx=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return; }
  const c=AU.ctx,lim=c.createDynamicsCompressor(); lim.threshold.value=-8; lim.ratio.value=8; lim.attack.value=.002; lim.release.value=.12; lim.connect(c.destination);
  AU.vs=c.createGain(); AU.vs.gain.value=AWE.gain('s'); AU.vs.connect(lim); AU.vm=c.createGain(); AU.vm.gain.value=AWE.gain('m'); AU.vm.connect(lim); AU.mg=c.createGain(); AU.mg.gain.value=0; AU.mg.connect(AU.vm);
  O.sfx.forEach(n=>AWE.asset('audio/'+n+'.mp3').then(a=>c.decodeAudioData(a)).then(b=>{ AU.buf[n]=b; }).catch(()=>{})); AU.mi=Math.floor(Math.random()*3); track(); }
function track(){ const c=AU.ctx,a=new Audio('audio/'+O.music[AU.mi++%O.music.length]+'.mp3'); try{ c.createMediaElementSource(a).connect(AU.mg); }catch(e){}
  a.onended=track; a.onerror=()=>setTimeout(track,5000); AU.mus=a; a.play().catch(()=>{}); const g=AU.mg.gain,t=c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(0,t); g.linearRampToValueAtTime(.5,t+2.5); }
function duck(v,s){ if(!AU.ctx)return; const g=AU.mg.gain,t=AU.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v,t,s||.3); }
function play(n,vol=1,rate=1,delay=0){ const c=AU.ctx,b=AU.buf[n]; if(!c||!b||c.state!=='running')return; const s=c.createBufferSource(),g=c.createGain(); s.buffer=b; s.playbackRate.value=rate*(1+(Math.random()-.5)*.05); g.gain.value=vol; s.connect(g); g.connect(AU.vs); s.start(c.currentTime+delay); }
D.addEventListener('visibilitychange',()=>{ if(!AU.mus)return; if(D.hidden)AU.mus.pause(); else AU.mus.play().catch(()=>{}); });

const canVib=typeof navigator.vibrate==='function'&&matchMedia('(pointer:coarse)').matches;
function vib(p){ if(canVib&&O.sv.vib!==false)try{ navigator.vibrate(p); }catch(e){} }
let mt=0; function msg(x,ms){ clearTimeout(mt); $('msg').textContent=x; if(ms)mt=setTimeout(()=>{ $('msg').textContent=''; },ms); }
const show=(id,on)=>$(id).classList.toggle('hide',!on), hush=()=>{ const t=$('astuce'); if(t)t.classList.add('off'); };
const pips=(e,n,m)=>{ e.innerHTML='<u class="on"></u>'.repeat(n)+'<u></u>'.repeat(Math.max(0,m-n)); };
function radio(host,items,get,set){ host.innerHTML=''; host.setAttribute('role','radiogroup'); items.forEach(([v,t,s])=>{ const b=D.createElement('button'); b.type='button'; b.className='btn rk'; b.setAttribute('role','radio'); b.innerHTML='<span>'+t+(s!=null?'<small>'+s+'</small>':'')+'</span>'; const up=()=>{ const on=get()===v; b.classList.toggle('on',on); b.setAttribute('aria-checked',on); }; b._up=up; b.onclick=()=>{ audio(); play('key',.7,get()===v?.9:1.1); vib(12); set(v); [...host.children].forEach(x=>x._up()); }; host.appendChild(b); up(); }); }

/* mise en page : le plateau prend toute la place que laissent les autres rangées */
function fit(){ const r=D.documentElement.style,app=$('app'),cs=getComputedStyle(app),h=innerHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom),w=Math.min(innerWidth-28,460); r.setProperty('--B',w+'px');
  const o=[...app.children].filter(e=>e.id!=='tray'&&getComputedStyle(e).display!=='none'),H=o.reduce((a,e)=>a+e.offsetHeight,0),n=o.length,g=Math.max(6,Math.min(18,(h-H-w)/n)),B=Math.floor(Math.max(200,Math.min(w,h-H-n*g))); r.setProperty('--B',B+'px'); r.setProperty('--g',g+'px');
  const a=$('msg').getBoundingClientRect().top,k=$('msg').nextElementSibling; r.setProperty('--tip',Math.round(a)+'px'); r.setProperty('--tiph',Math.round((k?k.getBoundingClientRect().bottom:a+60)-a)+'px'); if(O.layout)O.layout(B); }

/* écran de fin : lignes [libellé, valeur], boutons [texte, action] */
function ending(o){ const T=$('end'); T.innerHTML='<div class="card"><h2 id="eT"></h2><div class="sc"></div><div class="rec"></div><dl></dl></div><div class="stack"></div><button class="lnk">Menu principal</button>';
  T.querySelector('h2').textContent=o.title; T.querySelector('.sc').textContent=o.big; T.querySelector('.rec').innerHTML=o.rec||''; const dl=T.querySelector('dl'); o.rows.forEach(r=>{ const a=D.createElement('dt'),b=D.createElement('dd'); a.textContent=r[0]; b.textContent=r[1]; dl.append(a,b); });
  const st=T.querySelector('.stack'); o.btns.forEach((b,i)=>{ const k=D.createElement('button'); k.className=i?'btn':'btn v xl'; k.innerHTML='<span></span>'; k.firstChild.textContent=b[0]; k.onclick=()=>{ audio(); play('key',.8); shut(); b[1](); }; st.appendChild(k); });
  T.querySelector('.lnk').onclick=()=>{ play('key',.7); shut(); O.title(); }; hush(); show('end',true); void T.offsetWidth; T.classList.add('go'); }
function shut(){ show('end',false); $('end').classList.remove('go'); duck(.5,.4); }

function init(o){ O=o; let hub=false; try{ hub=new RegExp('/'+o.id+'/(index\\.html)?$').test(location.pathname)&&/\/awe-games\//.test(location.pathname)||location.hash==='#awe'; }catch(e){}
  if(hub){ $('bHub').classList.remove('gone'); $('bHub').onclick=()=>{ o.persist(); location.replace('../index.html'); }; }
  $('bMenu').onclick=()=>{ audio(); play('key',.6); AWE.open(); }; D.addEventListener('pointerdown',audio,{capture:true,passive:true}); addEventListener('contextmenu',e=>e.preventDefault()); addEventListener('pagehide',o.persist); addEventListener('resize',fit);
  AWE.init({id:o.id,title:o.name,idle:o.idle||45,hub,preload:O.sfx.map(n=>'audio/'+n+'.mp3'),warm:O.music.map(n=>'audio/'+n+'.mp3'),audioInit:audio,playing:o.playing,isTitle:o.isTitle,onTitle:o.title,beforeLeave:o.persist,
   onPause:()=>{ duck(.22); if(o.onPause)o.onPause(); },onResume:()=>{ duck(.5); if(o.onResume)o.onResume(); },onVolume:(m,s)=>{ if(AU.vm){ AU.vm.gain.value=m; AU.vs.gain.value=s; } },testSound:()=>play(o.sfx[1],.8),
   settings:[{type:'button',label:'Recommencer',action:o.restart}].concat(o.settings||[],canVib?[{type:'toggle',label:'Vibrations',get:()=>o.sv.vib!==false,set:v=>{ o.sv.vib=v; o.persist(); vib(20); }}]:[]),rules:o.rules,tips:o.tips,
   theme:o.theme,panel:o.panel});
  fit(); if(D.fonts)D.fonts.ready.then(fit); }
window.K={$,RM,fmt,time,load,save,play,duck,audio,vib,msg,show,hush,pips,radio,fit,ending,shut,init,AU};
})();
