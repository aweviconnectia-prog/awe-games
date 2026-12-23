/* AWE Games — socle commun (v6 : un seul fichier à la racine, partagé par tous les jeux ; suivi du temps de jeu et des jours joués)
   Un seul fichier pour tous les jeux : panneau Pause / Réglages (musique, effets, réglages propres au jeu),
   fiche « Règles du jeu », astuces quand le joueur peine, retour au menu du jeu et à AWE Games.
   Chaque jeu appelle AWE.init({...}) avec son habillage, ses textes et ses réglages maison. */

/* ---------- v8.3 : bloque le « retour » d'iOS (glisser depuis le bord gauche) qui faisait sortir du jeu ou de l'accueil ----------
   Une entrée d'historique « garde » est posée sur la page ; si le geste retour la consomme, on la repose aussitôt.
   Les allers-retours accueil ↔ jeux passent par location.replace, donc l'historique ne s'empile plus. */
(function(){ var W=window,H=W.history; if(W.__aweGuard||!H||!H.pushState)return; W.__aweGuard=1; var on=false;
  function arm(){ if(on)return; try{ H.pushState({aweGuard:1},''); on=true; }catch(e){} }
  W.addEventListener('popstate',function(){ on=false; arm(); });
  W.addEventListener('pageshow',function(e){ if(e.persisted){ on=!!(H.state&&H.state.aweGuard); } });
  var act=false; function gest(){ if(act)return; act=true; on=false; arm(); } /* une garde posée après un vrai geste, que Safari ne saute pas */
  ['pointerdown','touchstart','keydown'].forEach(function(t){ W.addEventListener(t,gest,{capture:true,passive:true}); });
  arm();
})();

/* ---------- v11.5 : plein écran sur iOS 26 et + (WebKit 301108), même correctif que l'accueil ----------
   Appli installée : l'écran est raccourci de la barre d'état tant que le document est plus court que lui (bande vide en bas).
   On donne au document toute la hauteur, puis on prévient le jeu si l'écran grandit sans que « resize » soit parti. */
(function(){ var W=window,D=document,s=D.createElement('style'),h=W.innerHeight,n=0;
  s.textContent='@media (display-mode:standalone){html{min-height:min(100lvh,calc(100% + env(safe-area-inset-top)))}}'; D.head.appendChild(s);
  W.addEventListener('resize',function(){ h=W.innerHeight; });
  (function look(){ if(W.innerHeight!==h){ h=W.innerHeight; W.dispatchEvent(new Event('resize')); } if(++n<12)setTimeout(look,150); })();
})();

/* ---------- v11.1 : son audible même en mode silencieux (iPhone) ----------
   Par défaut, iOS range le son d'un jeu web avec la sonnerie : l'interrupteur silencieux le coupe. La catégorie « playback »
   (celle des applis de musique et de vidéo) l'en sort : seules les touches de volume et les réglages du jeu comptent.
   Musique et effets à 0 : on repasse en « ambient », pour ne pas couper la musique d'une autre appli.
   Contrepartie de « playback » : le son pourrait continuer hors de l'appli. On coupe donc tout quand elle est cachée, et on relance au retour. */
(function(){ var W=window,D=document,N=W.AudioContext,ctxs=[],els=new Set(),back=[],S=navigator.audioSession,mute=false;
  function apply(){ if(!S)return; var t=mute?'ambient':'playback'; try{ if(S.type!==t)S.type=t; }catch(e){} }
  W.__aweSound=function(m){ mute=!!m; apply(); };
  apply();
  if(N){ W.AudioContext=class AudioContext extends N{ constructor(o){ super(o); ctxs.push(this); } }; }
  var P=W.HTMLMediaElement&&HTMLMediaElement.prototype,play=P&&P.play;
  if(play)P.play=function(){ if(!D.hidden){ els.forEach(function(e){ if(e.paused)els.delete(e); }); els.add(this); } return play.apply(this,arguments); };
  function wake(){ ctxs.forEach(function(c){ if(c.state!=='running'&&c.state!=='closed')c.resume().catch(function(){}); }); }
  function hide(){ els.forEach(function(e){ if(!e.paused){ if(back.indexOf(e)<0)back.push(e); e.pause(); } }); ctxs.forEach(function(c){ if(c.state==='running')c.suspend().catch(function(){}); }); }
  function show(){ apply(); wake(); back.splice(0).forEach(function(e){ var r=e.play(); if(r&&r.catch)r.catch(function(){}); }); }
  D.addEventListener('visibilitychange',function(){ if(D.hidden)hide(); else show(); });
  W.addEventListener('pagehide',hide); W.addEventListener('pageshow',function(e){ if(e.persisted)show(); });
  /* après un appel ou une alarme, iOS laisse parfois le son interrompu : le toucher suivant le relance */
  ['touchend','click'].forEach(function(t){ W.addEventListener(t,function(){ if(!D.hidden){ apply(); wake(); } },{capture:true,passive:true}); });
})();

(function(){
'use strict';
var W=window,D=document,C=null,T=null,panel=null,box=null,toast=null,isOpen=false,tm=0,ti=0,lastTip=-1e9,idle=0,wait=40,misses=0,seen=false;
var VOL=(function(){ try{ var v=JSON.parse(localStorage.getItem('awe.vol')); if(v&&v.m>=0&&v.m<=1&&v.s>=0&&v.s<=1)return {m:+v.m,s:+v.s,g:v.g>=0&&v.g<=1?+v.g:1,v:v.v===0?0:1}; }catch(e){} return {m:.8,s:1,g:1,v:1}; })();
function now(){ return performance.now()/1000; }
function gain(k){ return VOL[k]*VOL[k]*VOL.g*VOL.g; }
function q(id){ return D.getElementById(id); }
function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }

/* ---------- chargement : les sons sont téléchargés avant le premier geste, derrière un court écran d'attente ---------- */
var ASSET={};
function pull(u){ return fetch(u).then(function(r){ if(!r.ok)throw new Error(u); return r.arrayBuffer(); }); }
function grab(u){ return ASSET[u]||(ASSET[u]=pull(u)); }
function asset(u){ var p=ASSET[u]; if(!p)return pull(u); return p.then(function(b){ return b.slice(0); },function(){ delete ASSET[u]; return pull(u); }); }
/* musiques mises de côté pour le hors-ligne : une par une, après 12 s de jeu, jamais en mode « économie de données » (v14).
   Avant, chaque jeu téléchargeait toutes ses musiques dès l'ouverture, même pour une visite de 5 secondes. */
function warmUp(){ var L=(C.warm||[]).slice(),k=navigator.connection; if(C.keepWarm){ L.forEach(function(u){ grab(u).catch(function(){}); }); return; } if(k&&k.saveData)return;
  (function next(d){ setTimeout(function(){ if(D.hidden)return next(4000); var u=L.shift(); if(!u)return; fetch(u).then(function(r){ return r.blob(); }).catch(function(){}).then(function(){ next(1500); }); },d); })(12000); }
function preload(){ var L=C.preload||[]; if(W.__KTEST&&!W.__AWELOAD){ L.forEach(function(u){ grab(u).catch(function(){}); }); return; } if(!L.length)return warmUp();
  var r=T.rules,ov=D.createElement('div'),n=0,total=L.length+1,done=false,t0=now(); ov.id='awe-load'; ov.setAttribute('role','status');
  ov.innerHTML='<div class="lt">'+C.title+'</div><div class="lb"><i></i></div><div class="ls">Chargement des sons…</div>'; D.body.appendChild(ov);
  function end(){ if(done)return; done=true; setTimeout(function(){ ov.classList.add('off'); setTimeout(function(){ ov.remove(); },450); warmUp(); },Math.max(0,.45-(now()-t0))*1000); }
  function one(){ n++; ov.querySelector('i').style.width=Math.round(n/total*100)+'%'; if(n>=total)end(); }
  L.forEach(function(u){ grab(u).then(one,one); }); if(D.fonts&&D.fonts.ready)D.fonts.ready.then(one,one); else one(); setTimeout(end,6000); }

/* ---------- mise à jour : quand le site a livré une nouvelle version pendant que le jeu est ouvert, un bandeau propose de recharger ---------- */
function banner(){ if(q('awe-maj'))return; var b=D.createElement('button'); b.id='awe-maj'; b.type='button'; b.innerHTML='<b>Nouvelle version</b> · toucher pour recharger'; b.onclick=function(){ if(C.beforeLeave)C.beforeLeave(); location.reload(); }; D.body.appendChild(b); }
function updateWatch(){ var sw=navigator.serviceWorker; if(!sw||location.protocol!=='https:'||W.__KTEST)return; var had=!!sw.controller;
  sw.addEventListener('controllerchange',function(){ if(had)banner(); });
  function chk(){ try{ sw.getRegistration().then(function(r){ if(r)r.update().catch(function(){}); }).catch(function(){}); }catch(e){} }
  D.addEventListener('visibilitychange',function(){ if(!D.hidden)chk(); }); chk(); }

function css(t){ var r=t.rules||{};
  return 'html{touch-action:manipulation}#set{position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:22px;background:'+t.veil+';-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);transition:opacity .3s;pointer-events:auto}'
  +'#set.hide{opacity:0;pointer-events:none}#set.hide *{pointer-events:none!important}#set .gone{display:none!important}'
  +'.setc{display:flex;flex-direction:column;align-items:stretch;width:min(320px,100%);max-height:92vh;overflow:auto;text-align:center;'+(t.card||'')+'}'
  +'.setk{'+(t.title||'')+';margin:0 0 14px}'
  +'.setr{display:flex;align-items:center;gap:12px;padding:5px 0;color:'+t.fg+';font-size:14px;letter-spacing:.05em;cursor:pointer;text-transform:none}'
  +'.setr span{width:66px;text-align:left}.setr.wide span{width:auto;flex:1}'
  +'.setr output{width:50px;white-space:nowrap;text-align:right;font-size:13px;opacity:.75;font-variant-numeric:tabular-nums}'
  +'.setr input{flex:1;min-width:0;height:34px;margin:0;padding:0;background:transparent;-webkit-appearance:none;appearance:none;touch-action:pan-x;pointer-events:auto;cursor:pointer;--p:50%}'
  +'.setr input:focus{outline:none}.setr input:focus-visible,.awe-sw:focus-visible{outline:2px solid '+t.ac+';outline-offset:2px}'
  +'.setr input::-webkit-slider-runnable-track{height:6px;border-radius:'+t.tr+';background:linear-gradient(to right,'+t.ac+' var(--p),'+t.track+' var(--p))}'
  +'.setr input::-moz-range-track{height:6px;border-radius:'+t.tr+';background:linear-gradient(to right,'+t.ac+' var(--p),'+t.track+' var(--p))}'
  +'.setr input::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-10px;border-radius:'+t.thr+';background:'+t.thumb+';border:'+t.thb+';box-shadow:0 2px 8px rgba(0,0,0,.4)}'
  +'.setr input::-moz-range-thumb{width:24px;height:24px;border-radius:'+t.thr+';background:'+t.thumb+';border:'+t.thb+';box-shadow:0 2px 8px rgba(0,0,0,.4)}'
  +'.awe-sw{flex:none;width:52px;height:30px;border-radius:30px;border:0;padding:0;background:'+t.track+';position:relative;cursor:pointer;transition:background .2s;pointer-events:auto}'
  +'.awe-sw::after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:'+t.thumb+';box-shadow:0 1px 5px rgba(0,0,0,.4);transition:transform .2s}'
  +'.awe-sw[aria-checked="true"]{background:'+t.ac+'}.awe-sw[aria-checked="true"]::after{transform:translateX(22px)}'
  +'.awe-ch{flex:none;min-height:36px;padding:6px 14px;border-radius:20px;border:1px solid '+t.ac+';background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer;pointer-events:auto}'
  +'#set.reg:not(.tit) .act,#set.reg:not(.tit) .agi,#set:not(.reg) .setr{display:none!important}#set.tit #sSet{display:none!important}#set.reg:not(.tit) .seti{display:none}'
  +'.setb{display:flex;flex-direction:column;align-items:center;margin-top:'+(t.bm||'10px')+';'+(t.bx||'')+'}'
  +(t.extra||'')
  +'#awe-maj{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 14px);transform:translateX(-50%);z-index:70;max-width:calc(100% - 28px);white-space:nowrap;background:'+r.ac+';color:'+r.on+';border:0;border-radius:30px;padding:11px 18px;font:inherit;font-size:13px;letter-spacing:.02em;text-transform:none;box-shadow:0 8px 26px rgba(0,0,0,.45);cursor:pointer;pointer-events:auto}#awe-maj b{font-weight:700}'
  +'#awe-load{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:'+(t.loadBg||r.bg)+';color:'+r.fg+';transition:opacity .4s;pointer-events:auto}#awe-load.off{opacity:0;pointer-events:none}'
  +'#awe-load .lt{'+(t.title||'font-size:30px;font-weight:700')+';margin:0}#awe-load .lb{width:min(220px,60%);height:5px;border-radius:5px;background:'+(t.track||'rgba(128,128,128,.3)')+';overflow:hidden}#awe-load .lb i{display:block;height:100%;width:0;background:'+(t.ac||r.ac)+';border-radius:5px;transition:width .25s}#awe-load .ls{font-size:12px;letter-spacing:.2em;text-transform:uppercase;opacity:.7}'
  +'#regles{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:22px;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transition:opacity .25s}#regles.off{opacity:0;pointer-events:none}#regles.off *{pointer-events:none!important}'
  +'#regles .rc{width:min(340px,100%);max-height:86vh;overflow:auto;background:'+r.bg+';color:'+r.fg+';border:1px solid '+r.line+';border-radius:'+r.r+';padding:22px 20px 18px;text-align:left;box-shadow:0 20px 60px rgba(0,0,0,.5);pointer-events:auto}'
  +'#regles .rk{font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:'+r.ac+';text-align:center}#regles .rt{font-size:26px;font-weight:700;text-align:center;margin:4px 0 14px;line-height:1.1}'
  +'#regles ol{margin:0;padding:0;list-style:none;counter-reset:r;display:flex;flex-direction:column;gap:11px}#regles li{counter-increment:r;position:relative;padding-left:36px;font-size:15px;line-height:1.38;letter-spacing:0;text-transform:none}'
  +'#regles li::before{content:counter(r);position:absolute;left:0;top:-1px;width:25px;height:25px;border-radius:50%;background:'+r.ac+';color:'+r.on+';font-size:13px;font-weight:700;display:grid;place-items:center}'
  +'#regles .rok{display:block;width:100%;margin-top:18px;min-height:48px;border:0;border-radius:30px;background:'+r.ac+';color:'+r.on+';font:inherit;font-size:16px;font-weight:700;letter-spacing:.06em;cursor:pointer;pointer-events:auto}'
  +'#astuce{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + '+r.top+'px);transform:translateX(-50%);z-index:25;width:max-content;max-width:min(340px,calc(100% - 28px));box-sizing:border-box;background:'+r.bg+';color:'+r.fg+';border:1px solid '+r.line+';border-radius:14px;padding:9px 14px 10px;font-size:14px;line-height:1.32;letter-spacing:0;text-transform:none;text-align:left;box-shadow:0 8px 26px rgba(0,0,0,.4);transition:opacity .3s,transform .3s;pointer-events:auto;cursor:pointer}'
  +'#astuce.off{opacity:0;transform:translate(-50%,-10px);pointer-events:none}#astuce b{display:block;font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:'+r.ac+';margin-bottom:2px;font-weight:700}';
}

function volUI(){ if(!panel)return; [['vG','oG',VOL.g],['vM','oM',VOL.m],['vS','oS',VOL.s]].forEach(function(a){ var p=Math.round(a[2]*100),i=q(a[0]); if(!i)return; i.value=p; i.style.setProperty('--p',p+'%'); q(a[1]).textContent=p+' %'; }); }
/* les jeux qui ont leur propre panneau (noPanel) gardent leurs volumes ; seul le volume général les coupe */
function sound(){ W.__aweSound(VOL.g===0||!(C&&C.noPanel)&&VOL.m===0&&VOL.s===0); }
function volSave(){ try{ localStorage.setItem('awe.vol',JSON.stringify(VOL)); }catch(e){} }
function volSet(k,v){ VOL[k]=Math.max(0,Math.min(1,v)); sound(); if(C&&C.onVolume)C.onVolume(gain('m'),gain('s')); volUI(); volSave(); }
/* vibrations : un seul réglage pour tous les jeux. L'iPhone ne laisse pas un site vibrer : l'interrupteur n'y est pas montré. */
var vibre=navigator.vibrate&&navigator.vibrate.bind(navigator),canVib=!!vibre&&W.matchMedia('(pointer:coarse)').matches;
if(vibre)try{ navigator.vibrate=function(p){ return VOL.v===0?false:vibre(p); }; }catch(e){}
function vibSet(on){ VOL.v=on?1:0; volSave(); if(on&&vibre)vibre(20); }

/* deux vues dans le même panneau (v14) : « Pause » (les actions) et « Réglages » (sons, vibrations, réglages du jeu) */
var vue='pause';
function onTitle(){ return C.isTitle?!!C.isTitle():false; }
function refresh(){ if(!panel)return; var t=onTitle(),reg=t||vue==='reglages'; panel.classList.toggle('reg',reg); panel.classList.toggle('tit',t);
  q('setk').textContent=reg?'Réglages':'Pause'; q('sResume').textContent=t?'Fermer':reg?'Retour':'Reprendre';
  if(q('sTitle'))q('sTitle').classList.toggle('gone',t||!C.onTitle); if(C.info)q('seti').innerHTML=C.info(); if(q('awe-vib'))q('awe-vib').setAttribute('aria-checked',VOL.v?'true':'false');
  if(q('sAgain')){ q('sAgain').textContent='Recommencer'; q('sAgain').dataset.sur=''; q('sAgain').classList.toggle('gone',t||!!C.canRestart&&!C.canRestart()); }
  (C.settings||[]).forEach(function(s,i){ var e=q('awe-s'+i); if(!e)return; if(s.type==='toggle')e.setAttribute('aria-checked',s.get()?'true':'false'); else if(s.type==='choice')e.textContent=s.get(); else if(s.type==='button'){ if(typeof s.label==='function')e.textContent=s.label(); if(s.show)e.classList.toggle('gone',!s.show()); } else if(s.type==='range'){ var v=s.get(),p=(v-(s.min||0))/((s.max||100)-(s.min||0))*100; e.value=v; e.style.setProperty('--p',p+'%'); q('awe-o'+i).textContent=s.format?s.format(v):v; } }); }

function build(){ var t=T,b1=t.b1||'',b2=t.b2||'',S=C.settings||[],rows='',btns='';
  S.forEach(function(s,i){ if(s.type==='toggle')rows+='<div class="setr wide"><span id="awe-l'+i+'">'+esc(s.label)+'</span><button type="button" class="awe-sw" id="awe-s'+i+'" role="switch" aria-labelledby="awe-l'+i+'"></button></div>';
    else if(s.type==='range')rows+='<label class="setr"><span>'+esc(s.label)+'</span><input type="range" id="awe-s'+i+'" min="'+(s.min||0)+'" max="'+(s.max||100)+'" step="'+(s.step||1)+'"><output id="awe-o'+i+'"></output></label>';
    else if(s.type==='choice')rows+='<div class="setr wide"><span id="awe-l'+i+'">'+esc(s.label)+'</span><button type="button" class="awe-ch '+(t.chcls||'')+'" id="awe-s'+i+'" aria-describedby="awe-l'+i+'"></button></div>';
    else if(s.type==='button')btns+='<button type="button" class="'+b2+' agi" id="awe-s'+i+'">'+esc(typeof s.label==='function'?s.label():s.label)+'</button>'; });
  if(!C.noPanel){ panel=D.createElement('div'); panel.id='set'; panel.className='hide'; panel.setAttribute('role','dialog'); panel.setAttribute('aria-modal','true'); panel.setAttribute('aria-labelledby','setk');
  panel.innerHTML='<div class="setc '+(t.cardcls||'')+'"><div class="setk" id="setk">Pause</div>'+(C.info?'<div class="seti" id="seti"></div>':'')
   +'<label class="setr"><span>Général</span><input type="range" id="vG" min="0" max="100" step="5" aria-label="Volume général"><output id="oG"></output></label>'
   +'<label class="setr"><span>Musique</span><input type="range" id="vM" min="0" max="100" step="5" aria-label="Volume de la musique"><output id="oM"></output></label>'
   +'<label class="setr"><span>Effets</span><input type="range" id="vS" min="0" max="100" step="5" aria-label="Volume des effets"><output id="oS"></output></label>'
   +(canVib?'<div class="setr wide"><span id="awe-lvib">Vibrations</span><button type="button" class="awe-sw" id="awe-vib" role="switch" aria-labelledby="awe-lvib"></button></div>':'')+rows
   +'<div class="setb"><button type="button" class="'+b1+'" id="sResume">Reprendre</button>'
   +(C.restart?'<button type="button" class="'+b2+' act" id="sAgain">Recommencer</button>':'')
   +'<button type="button" class="'+b2+' act" id="sSet">Réglages</button>'+btns
   +(C.rules?'<button type="button" class="'+b2+' agi" id="sRules">Règles du jeu</button>':'')
   +(C.hub?'<button type="button" class="'+b2+' agi" id="sBug">Signaler un bug</button>':'')
   +'<button type="button" class="'+b2+' act" id="sTitle">Menu principal</button><button type="button" class="'+b2+' agi gone" id="sHub">← AWE Games</button></div></div>';
  D.body.appendChild(panel);
  q('vM').oninput=function(){ volSet('m',this.value/100); }; q('vS').oninput=function(){ volSet('s',this.value/100); }; q('vS').onchange=function(){ if(C.testSound)C.testSound(); };
  q('vG').oninput=function(){ volSet('g',this.value/100); }; q('vG').onchange=function(){ if(C.testSound)C.testSound(); };
  if(q('awe-vib'))q('awe-vib').onclick=function(){ vibSet(!VOL.v); refresh(); };
  q('sSet').onclick=function(){ vue='reglages'; refresh(); panel.firstChild.scrollTop=0; };
  // recommencer efface la partie en cours : il faut toucher deux fois
  if(q('sAgain'))q('sAgain').onclick=function(){ var b=this; if(!b.dataset.sur){ b.dataset.sur='1'; b.textContent='Toucher encore pour confirmer'; setTimeout(function(){ if(b.dataset.sur){ b.dataset.sur=''; b.textContent='Recommencer'; } },3500); return; } b.dataset.sur=''; close(); C.restart(); };
  q('sResume').onclick=function(){ if(vue==='reglages'&&!onTitle()&&!direct){ vue='pause'; refresh(); panel.firstChild.scrollTop=0; } else close(); }; q('sTitle').onclick=function(){ close(); if(C.onTitle)C.onTitle(); };
  if(C.rules)q('sRules').onclick=function(){ close(); rules(); };
  if(q('sBug'))q('sBug').onclick=report;
  if(C.hub){ q('sHub').classList.remove('gone'); q('sHub').onclick=function(){ if(C.beforeLeave)C.beforeLeave(); location.replace(C.hubUrl||'../index.html'); }; }
  S.forEach(function(s,i){ var e=q('awe-s'+i); if(!e)return; if(s.type==='toggle')e.onclick=function(){ s.set(!s.get()); refresh(); }; else if(s.type==='range')e.oninput=function(){ s.set(+this.value); refresh(); }; else if(s.type==='choice')e.onclick=function(){ s.next(); refresh(); }; else if(s.type==='button')e.onclick=function(){ if(s.close!==false)close(); s.action(); }; });
  panel.addEventListener('pointerdown',function(e){ if(e.target===panel)close(); }); }
  if(C.rules){ box=D.createElement('div'); box.id='regles'; box.className='off'; box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','Règles du jeu');
    box.innerHTML='<div class="rc"><div class="rk">Règles du jeu</div><div class="rt">'+C.title+'</div><ol>'+C.rules.map(function(r){ return '<li>'+r+'</li>'; }).join('')+'</ol><button type="button" class="rok">Compris</button></div>';
    D.body.appendChild(box); box.querySelector('.rok').onclick=rulesClose; box.addEventListener('pointerdown',function(e){ if(e.target===box)rulesClose(); }); }
  toast=D.createElement('div'); toast.id='astuce'; toast.className='off'; toast.setAttribute('role','status'); toast.innerHTML='<b>Astuce</b><span></span>'; toast.onclick=function(){ toast.classList.add('off'); }; D.body.appendChild(toast);
}

var direct=false;
function openSound(){ direct=true; open('reglages'); } // bouton « son » d'un jeu : droit aux réglages, et « Retour » ramène au jeu
function open(v){ if(!C||!panel||isOpen)return; if(v!=='reglages')direct=false; vue=v==='reglages'?v:'pause'; if(C.audioInit)C.audioInit(); isOpen=true; if(C.onPause)C.onPause(); volUI(); refresh(); panel.classList.remove('hide'); }
function cover(b){ if(panel&&isOpen)panel.classList.toggle('hide',!!b); }
function close(){ if(!isOpen)return; isOpen=false; panel.classList.add('hide'); if(C.onResume)C.onResume(); degele(); }
/* ---------- retours : la page « Signaler un bug » s'ouvre par-dessus le jeu, la partie reste en pause dessous ---------- */
var rep=null;
function report(){ if(rep||!C)return; rep=D.createElement('iframe'); rep.id='awe-retour'; rep.title='Signaler un bug'; rep.src='../retours/index.html?jeu='+encodeURIComponent(C.id);
  rep.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483000;background:#f6f3ed;opacity:0;transition:opacity .22s'; rep.onload=function(){ if(rep)rep.style.opacity=1; }; D.body.appendChild(rep); }
function reportClose(){ if(!rep)return; rep.remove(); rep=null; idle=0; W.focus(); degele(); }
/* les dernières erreurs du jeu sont gardées sur le téléphone et jointes au retour */
(function(){ var last='';
  function log(m,src){ m=String(m||'').slice(0,300); if(!m||m===last||W.__KTEST)return; last=m; try{ var L=JSON.parse(localStorage.getItem('awe.errs')||'[]'); L.push({g:C?C.id:'',t:new Date().toISOString(),m:m,s:String(src||'').split('/').slice(-2).join('/').slice(0,90)}); localStorage.setItem('awe.errs',JSON.stringify(L.slice(-10))); }catch(e){} }
  W.addEventListener('error',function(e){ if(e.message)log(e.message,(e.filename||'')+':'+e.lineno); });
  W.addEventListener('unhandledrejection',function(e){ var r=e.reason; if(r&&r.name==='AbortError')return; log('Promesse : '+(r&&r.message||r),r&&r.stack?String(r.stack).split('\n')[1]:''); }); })();
/* petit rappel en pleine partie, après 2 min 30 de jeu, au plus tous les 3 jours */
var played=0,asked=false;
function remind(){ if(asked||!C.hub&&!C.retours||++played<150||now()-lastTip<20)return; asked=true; try{ var r=JSON.parse(localStorage.getItem('awe.retour.jeu')||'0'); if(Date.now()-r<3*864e5)return; localStorage.setItem('awe.retour.jeu',Date.now()); }catch(e){ return; }
  say('Quelque chose cloche ? Fais une capture d\'écran, puis Pause › Signaler un bug.'); }

function rulesOpen(){ return !!box&&!box.classList.contains('off'); }
function rules(){ if(!box)return; box.classList.remove('off'); toast.classList.add('off'); seen=true; try{ localStorage.setItem('awe.regles.'+C.id,'1'); }catch(e){} }
function rulesClose(){ box.classList.add('off'); idle=0; if(C.onResume)C.onResume(); degele(); }
function first(){ if(!C)return; idle=0; misses=0; if(!seen&&!W.__KTEST)rules(); }
function say(txt){ if(!toast)return; toast.lastChild.textContent=txt; toast.classList.remove('off'); clearTimeout(tm); tm=setTimeout(function(){ toast.classList.add('off'); },8000); lastTip=now(); }
function tip(i,force){ if(!C||!C.tips||!C.tips.length||rulesOpen()||isOpen||(!force&&now()-lastTip<20))return false; if(i===undefined){ i=ti%C.tips.length; ti++; } say(C.tips[i]); return true; }
function act(){ idle=0; wait=C?C.idle||40:40; }
function miss(n){ if(!C)return; if(++misses>=(n||3)){ misses=0; tip(); } }
function tick(){ if(!C||!C.playing||!C.playing()||rulesOpen()||isOpen||D.hidden)return; remind(); if(++idle>=wait){ idle=0; wait=Math.min(wait*1.6,180); tip(); } }


/* ---------- suivi : temps de jeu par jeu, nombre de parties ouvertes, jours joués (lu par l'accueil : profil, série, succès) ---------- */
function dayKey(d){ d=d||new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function stats(){ var s=null; try{ s=JSON.parse(localStorage.getItem('awe.stats')); }catch(e){} if(!s||typeof s!=='object')s={}; s.g=s.g||{}; s.days=s.days||{}; return s; }
function track(id){ if(W.__KTEST||!id)return; var s=stats(),g=s.g[id]||(s.g[id]={t:0,n:0,first:Date.now()}); g.n++; g.last=Date.now(); try{ localStorage.setItem('awe.stats',JSON.stringify(s)); }catch(e){}
  var pend=0;
  function flush(){ if(pend<=0)return; var s=stats(),g=s.g[id]||(s.g[id]={t:0,n:1,first:Date.now()}),k=dayKey(),h=new Date().getHours();
    g.t=(g.t||0)+pend; g.last=Date.now(); s.days[k]=(s.days[k]||0)+pend; if(h<5)s.night=1; if(h>=5&&h<8)s.early=1;
    var ks=Object.keys(s.days).sort(); while(ks.length>400)delete s.days[ks.shift()];
    pend=0; try{ localStorage.setItem('awe.stats',JSON.stringify(s)); }catch(e){} }
  setInterval(function(){ if(D.hidden||isOpen||rulesOpen())return; if(C.playing&&!C.playing()&&!(C.isTitle&&C.isTitle()))return; pend+=5; if(pend>=15)flush(); },5000);
  D.addEventListener('visibilitychange',function(){ if(D.hidden)flush(); }); addEventListener('pagehide',flush); }

function init(c){ C=c; T=c.panel||{}; T.rules=c.theme||{}; wait=c.idle||40; sound(); var s=D.createElement('style'); s.id='awe-base-css'; s.textContent=css(T); D.head.appendChild(s); build(); preload(); updateWatch(); track(c.id); tourne();
  try{ seen=localStorage.getItem('awe.regles.'+c.id)==='1'; }catch(e){}
  if(!W.__KTEST)setInterval(tick,1000);
  addEventListener('keydown',function(e){ if(e.key==='Escape'){ if(rulesOpen())rulesClose(); else if(isOpen)close(); else open(); } });
  D.addEventListener('visibilitychange',function(){ if(D.hidden&&!W.__KTEST&&!isOpen&&(c.pauseWhen?c.pauseWhen():(c.playing&&c.playing())))open(); }); }

/* ---------- batterie (v14) : en pause, le jeu arrête de dessiner ----------
   Les images demandées pendant la pause sont mises de côté et rendues à la reprise. Un jeu à écrans maison donne « still » (vrai = pause).
   Un toucher dans le panneau, ou un écran qui change de taille, laisse passer quelques images : un réglage graphique se voit tout de suite. */
var raf=W.requestAnimationFrame.bind(W),caf=W.cancelAnimationFrame.bind(W),garde=[],gid=0,depuis=0,libre=0,veille=0;
function pose(){ return !!C&&!W.__KTEST&&(rulesOpen()||!!rep||!!tour||isOpen&&panel&&!panel.classList.contains('hide')||!!C.still&&!!C.still()); }
function gele(){ var t=performance.now(); if(!pose()){ depuis=0; return false; } if(!depuis)depuis=t; return t-depuis>600&&t>libre; }
function degele(){ clearInterval(veille); veille=0; depuis=0; garde.splice(0).forEach(function(g){ raf(g[1]); }); }
function laisse(){ libre=performance.now()+400; if(garde.length)garde.splice(0).forEach(function(g){ raf(g[1]); }); }
W.requestAnimationFrame=function(f){ if(!gele())return raf(f); garde.push([--gid,f]); if(!veille)veille=setInterval(function(){ if(!gele())degele(); },150); return gid; };
W.cancelAnimationFrame=function(i){ if(i<0)garde=garde.filter(function(g){ return g[0]!==i; }); else caf(i); };
W.addEventListener('resize',laisse); D.addEventListener('input',laisse,true); D.addEventListener('click',laisse,true);

/* ---------- téléphone couché (v13.2) : ces jeux sont dessinés pour l'écran droit ; couchés, ils perdaient des boutons ---------- */
var DROIT=['megajump','helios','ricochet','contretype','g2048','sudoku','morpion','motscroises','elixir'],tour=null;
function couche(){ var o=W.screen&&screen.orientation&&screen.orientation.type; // le sens réel de l'appareil : un clavier ouvert ne doit pas compter comme un écran couché
  return D.documentElement.clientHeight<480&&W.matchMedia('(pointer:coarse)').matches&&(o?o.indexOf('landscape')===0:Math.abs(W.orientation||0)===90); }
function tourne(){ if(!C||DROIT.indexOf(C.id)<0)return; var c=couche(); if(!c){ if(tour){ tour.remove(); tour=null; } return; } if(tour)return;
  if(!isOpen&&!rulesOpen()&&C.playing&&C.playing())open(); // la partie attend
  var r=T.rules; tour=D.createElement('div'); tour.id='awe-tour'; tour.setAttribute('role','alertdialog'); tour.setAttribute('aria-label','Tourne ton téléphone');
  tour.innerHTML='<style>#awe-tour{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;gap:26px;padding:20px;background:'+(T.loadBg||r.bg||'#151412')+';color:'+(r.fg||'#fff')+';font-size:19px;line-height:1.3;pointer-events:auto}#awe-tour i{flex:none;width:44px;height:76px;border:4px solid '+(r.ac||'currentColor')+';border-radius:11px;transform:rotate(-90deg)}#awe-tour b{display:block;font-size:24px}@media(prefers-reduced-motion:no-preference){#awe-tour i{animation:aweT 2.2s cubic-bezier(.5,0,.2,1) infinite}}@keyframes aweT{0%,25%{transform:rotate(-90deg)}65%,100%{transform:none}}</style><i></i><div><b>Tourne ton téléphone</b>'+C.title+' se joue à la verticale.</div>';
  D.body.appendChild(tour); }
W.addEventListener('resize',tourne); W.addEventListener('orientationchange',function(){ setTimeout(tourne,250); });

W.AWE={version:9,openSound:openSound,vibSet:vibSet,get vib(){ return !!VOL.v; },get canVib(){ return canVib; },get gele(){ return garde.length>0; },report:report,reportClose:reportClose,dayKey:dayKey,banner:banner,init:init,asset:asset,refresh:refresh,cover:cover,open:open,close:close,rules:rules,first:first,tip:tip,say:say,act:act,miss:miss,tick:tick,gain:gain,volSet:volSet,
  get vol(){ return {m:VOL.m*VOL.g,s:VOL.s*VOL.g,g:VOL.g}; }, get isOpen(){ return isOpen; }, get paused(){ return isOpen||rulesOpen()||!!rep; },
  get state(){ return {idle:idle,wait:wait,misses:misses,ti:ti,tipOn:!!toast&&!toast.classList.contains('off'),txt:toast?toast.lastChild.textContent:'',rulesOn:rulesOpen(),open:isOpen}; }};
})();
