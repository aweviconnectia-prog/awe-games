/* AWE Games — couche commune de l'accueil (v1)
   Catalogue des jeux, étoiles AWE calculées depuis la sauvegarde de chaque jeu, niveau joueur,
   série de jours, succès, profil (pseudo + avatar) et classement entre potes (Supabase).
   Tout est lu sur le téléphone : aucun jeu n'a besoin d'être modifié pour rapporter ses étoiles. */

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

(function(){
'use strict';
var W=window;
function J(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } }
function put(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
function sum(o){ var n=0; if(o)for(var k in o)n+=(+o[k]||0); return n; }
function steps(v,t){ var n=0; t.forEach(function(x){ if(v>=x)n++; }); return n; }
function fmt(m){ return (m>=1e9?(m/1e9).toFixed(1)+' Md':m>=1e6?(m/1e6).toFixed(1)+' M':m>=1e3?(m/1e3).toFixed(1)+' k':Math.round(m)+'').replace('.0','').replace('.',','); }

/* ---------- catalogue ---------- */
var G={
  astromine:{genre:'Gestion · Survie',name:'ASTROMINE',title:'Astromine',sub:'Minage lunaire',short:'Minage lunaire',c:'#4F7CFF',url:'astromine/index.html#awe'},
  karcher:{genre:'Détente',name:'HAUTE PRESSION',title:'Haute Pression',sub:'Nettoyage au jet',short:'Nettoyage',c:'#F5B301',url:'karcher/index.html#awe'},
  prisme:{genre:'Adresse',name:'PRISME',title:'Prisme',sub:'Jeu de lumière',short:'Lumière',c:'linear-gradient(90deg,#ff4d6d,#ffb020,#3ddc84,#3aa0ff,#a46bff)',dot:'#ff4d6d',url:'prisme/index.html#awe'},
  elixir:{genre:'Casse-tête',name:'ÉLIXIR',title:'Élixir',sub:'Alchimie des couleurs',short:'Alchimie',c:'#9B5CFF',url:'elixir/index.html#awe'},
  maquette:{genre:'Arcade',name:'MAQUETTE',title:'Maquette',sub:'Trou noir urbain',short:'Trou noir',c:'#7C8798',url:'maquette/index.html#awe'},
  argile:{genre:'Créatif',name:'ARGILE',title:'Argile',sub:'Atelier de poterie',short:'Poterie',c:'#C9703D',url:'argile/index.html#awe'},
  ricochet:{genre:'Casse-tête',name:'RICOCHET',title:'Ricochet',sub:'Parcours nocturne',short:'Parcours néon',c:'#FF4FA3',url:'ricochet/index.html#awe'},
  lumen:{genre:'Casse-tête',name:'LUMEN',title:'Lumen',sub:'Puzzle de néons',short:'Néons',c:'#22D3EE',url:'lumen/index.html#awe'},
  megajump:{genre:'Arcade · Saut',name:'PLEIN CIEL',title:'Plein Ciel',sub:'Du sol aux étoiles',short:'Saut infini',c:'#9B6BFF',url:'megajump/index.html#awe'},
  helios:{genre:'Arcade · Flipper',name:'HÉLIOS',title:'Hélios',sub:'Flipper · 4 tables',short:'Flipper',c:'#FF6A2B',url:'helios/index.html#awe'},
  petitbac:{genre:'Jeu de mots',name:'PETIT BAC',title:'Petit Bac',sub:'Une lettre, un chrono',short:'Jeu de mots',c:'#1F3A9A',url:'petitbac/index.html#awe'},
  g2048:{genre:'Casse-tête',name:'2048',title:'2048',sub:'Volets mécaniques',short:'Fusion',c:'#E2431E',url:'2048/index.html#awe'},
  sudoku:{genre:'Casse-tête',name:'SUDOKU',title:'Sudoku',sub:'Jardin zen',short:'Jardin zen',c:'#5F7A3A',url:'sudoku/index.html#awe'},
  morpion:{genre:'Casse-tête',name:'MORPION',title:'Morpion',sub:'Croix et boutons',short:'Mercerie',c:'#E3A32B',url:'morpion/index.html#awe'},
  motscroises:{genre:'Jeu de mots',name:'MOTS CROISÉS',title:'Mots croisés',sub:'Prochaine station',short:'Métro',c:'#123C86',url:'motscroises/index.html#awe'},
  contretype:{genre:'Bluff · En ligne',name:'PAS NET',title:'Pas net',sub:'4 à 10 joueurs',short:'Bluff entre potes',c:'#E5322B',url:'contretype/index.html#awe'}};
var ALL=Object.keys(G);

/* ---------- lecture des sauvegardes : progression affichée, étoiles AWE, record, « parfaits » (niveaux à 3 étoiles) ---------- */
function read(){
  var R={},s;
  ALL.forEach(function(k){ R[k]={prog:null,stars:0,max:null,best:null,perfect:0}; });
  if((s=J('astromine3d-save-v1'))&&s.up&&(s.v|0)>=33){ var q=Math.min(25,s.q|0); R.astromine.prog=s.money>=1?'Partie en cours · '+fmt(s.money):'Partie en cours'; R.astromine.stars=q+(q>=25?5:0); R.astromine.max=30; R.astromine.best=q; R.astromine.rocket=q>=25; }
  if((s=J('karcher.save'))&&s.m){ var n=s.m.filter(function(x){ return x&&x.stars>0; }).length; if(n>0)R.karcher.prog=n>=s.m.length?'Toutes les missions finies':'Mission '+(n+1)+' sur '+s.m.length;
    R.karcher.stars=s.m.reduce(function(a,x){ return a+(x&&x.stars|0); },0); R.karcher.max=s.m.length*3; R.karcher.perfect=s.m.filter(function(x){ return x&&x.stars>=3; }).length; }
  if((s=J('prisme.save'))&&s.best>0){ R.prisme.prog='Record · '+s.best+' étages'; R.prisme.best=s.best; R.prisme.stars=steps(s.best,[5,10,20,30,45,60,80,100]); R.prisme.max=8; }
  if((s=J('elixir.save'))){ if(s.lvl>1)R.elixir.prog='Fiole n° '+s.lvl; R.elixir.stars=sum(s.stars); R.elixir.perfect=Object.values(s.stars||{}).filter(function(v){ return v>=3; }).length; R.elixir.best=s.max||s.lvl; }
  if((s=J('maquette.save'))){ if(s.best&&s.best[s.q])R.maquette.prog='Quartier '+s.q+' · '+s.best[s.q]+' %'; var b=s.best||{}; R.maquette.stars=Object.keys(b).reduce(function(a,k){ return a+steps(b[k],[30,55,80]); },0); R.maquette.perfect=Object.values(b).filter(function(v){ return v>=80; }).length; }
  if((s=J('argile.save'))){ if(s.order>1)R.argile.prog='Commande n° '+s.order; var a=s.best||{}; R.argile.stars=Object.keys(a).reduce(function(t,k){ return t+steps(a[k],[62,78,90]); },0); R.argile.perfect=Object.values(a).filter(function(v){ return v>=90; }).length; }
  if((s=J('ricochet2.save'))){ if(s.lvl>1)R.ricochet.prog='Niveau '+s.lvl+' sur 12'; var cr=Object.values(s.crown||{}).filter(Boolean).length; R.ricochet.stars=sum(s.stars)+cr; R.ricochet.max=48; R.ricochet.perfect=Object.values(s.stars||{}).filter(function(v){ return v>=3; }).length; }
  if((s=J('petitbac.save'))&&s.best>0){ R.petitbac.prog='Record · '+s.best+' pts'; R.petitbac.best=s.best; R.petitbac.stars=steps(s.best,[30,60,90,120,160,200]); R.petitbac.max=6; }
  if((s=J('pleinciel.v1'))&&s.best>0){ R.megajump.prog='Record · '+Math.round(s.best)+' m'; R.megajump.best=Math.round(s.best); R.megajump.stars=steps(s.best,[100,250,500,1000,2000,3500,5000,8000]); R.megajump.max=8; }
  if((s=J('helios.save'))){ var ft=s.tables||{helios:{best:s.best}},fb=0; Object.keys(ft).forEach(function(k){ var v=ft[k]&&ft[k].best||0; fb=Math.max(fb,v); R.helios.stars+=steps(v,[500000,1000000,2000000,4000000,8000000,15000000,30000000,60000000]); }); if(fb>0){ R.helios.prog='Record · '+fmt(fb)+' pts'; R.helios.best=fb; } R.helios.max=32; }
  if((s=J('lumen_settings'))){ if(s.level>1)R.lumen.prog='Niveau '+s.level+(s.lumens?' · '+s.lumens+' lumens':''); R.lumen.stars=sum(s.stars); R.lumen.perfect=Object.values(s.stars||{}).filter(function(v){ return v>=3; }).length; R.lumen.best=s.level; }
  if((s=J('g2048.save'))&&(s.best>0||s.run)){ R.g2048.prog=s.run?'En cours · '+fmt(s.run.score)+' pts':'Record · '+fmt(s.best)+' pts'; R.g2048.best=s.best; R.g2048.stars=steps(s.top||0,[128,256,512,1024,2048,4096,8192]); R.g2048.max=7; }
  if((s=J('sudoku.save'))&&s.done){ var sn=sum(s.done); if(s.run)R.sudoku.prog='Grille en cours'; else if(sn>0)R.sudoku.prog=sn+(sn>1?' grilles terminées':' grille terminée'); R.sudoku.stars=sum(s.stars); R.sudoku.max=12; R.sudoku.best=sn||null; R.sudoku.perfect=(s.stars||[]).filter(function(v){ return v>=3; }).length; }
  if((s=J('morpion.save'))&&s.win){ var mw=sum(s.win); if(mw>0){ R.morpion.prog=mw+(mw>1?' matchs gagnés':' match gagné'); R.morpion.best=mw; } R.morpion.stars=s.win.reduce(function(a,v,i){ return a+steps(v,i<2?[1,5]:[1,3]); },0); R.morpion.max=6; }
  if((s=J('motscroises.save'))&&s.done){ var ma=[].concat.apply([],s.done),mn=ma.filter(Boolean).length; if(mn>0||s.run)R.motscroises.prog=mn>0?'Station '+mn+' sur 36':'Grille en cours'; R.motscroises.stars=sum(ma); R.motscroises.max=108; R.motscroises.best=mn||null; R.motscroises.perfect=ma.filter(function(v){ return v>=3; }).length; }
  if((s=J('contretype.save'))&&s.parties>0){ R.contretype.prog=s.parties+(s.parties>1?' parties jouées':' partie jouée'); R.contretype.best=s.gagnees||null; R.contretype.stars=steps(s.gagnees|0,[1,3,6,10,15,25]); R.contretype.max=6; }
  return R;
}

/* ---------- temps de jeu et jours joués (écrits par le socle commun de chaque jeu) ---------- */
function dayKey(d){ d=d||new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function stats(){ var s=J('awe.stats'); if(!s||typeof s!=='object')s={}; s.g=s.g||{}; s.days=s.days||{}; return s; }
function streak(st){ var d=st.days,ok=function(k){ return (d[k]||0)>=60; },t=new Date(),cur=0,i,day;
  day=new Date(t); if(!ok(dayKey(day)))day.setDate(day.getDate()-1);
  while(ok(dayKey(day))){ cur++; day.setDate(day.getDate()-1); }
  var ks=Object.keys(d).filter(ok).sort(),best=0,run=0,prev=null;
  ks.forEach(function(k){ var x=new Date(k+'T12:00:00'); run=(prev&&Math.round((x-prev)/864e5)===1)?run+1:1; prev=x; if(run>best)best=run; });
  var week=[]; for(i=6;i>=0;i--){ day=new Date(t); day.setDate(day.getDate()-i); week.push({k:dayKey(day),on:ok(dayKey(day)),today:i===0,l:'DLMMJVS'[day.getDay()]}); }
  return {cur:cur,best:Math.max(best,cur),today:ok(dayKey(t)),week:week}; }

/* ---------- niveau joueur : chaque niveau demande un peu plus d'étoiles que le précédent ---------- */
var TITLES=[[1,'Débutant'],[3,'Apprenti'],[6,'Joueur'],[10,'Habitué'],[15,'Expert'],[22,'Maître'],[30,'Légende']];
function level(st){ var L=1,need=5,left=st; while(left>=need){ left-=need; L++; need=5+3*(L-1); }
  var t='Débutant'; TITLES.forEach(function(x){ if(L>=x[0])t=x[1]; }); return {n:L,into:left,need:need,title:t}; }

/* ---------- succès ---------- */
var BADGES=[
  {id:'debut',name:'Premier pas',d:'Commencer un premier jeu',ico:'step',ok:function(x){ return x.started>=1; }},
  {id:'touche',name:'Touche-à-tout',d:'Commencer 5 jeux différents',ico:'grid',ok:function(x){ return x.started>=5; }},
  {id:'collec',name:'Collectionneur',d:'Commencer tous les jeux',ico:'crown',ok:function(x){ return x.started>=ALL.length; }},
  {id:'e25',name:'Bonne étoile',d:'Gagner 25 étoiles AWE',ico:'star',ok:function(x){ return x.stars>=25; }},
  {id:'e100',name:'Constellation',d:'Gagner 100 étoiles AWE',ico:'stars',ok:function(x){ return x.stars>=100; }},
  {id:'e250',name:'Galaxie',d:'Gagner 250 étoiles AWE',ico:'galaxy',ok:function(x){ return x.stars>=250; }},
  {id:'s3',name:'Ça chauffe',d:'Jouer 3 jours d\'affilée',ico:'flame',ok:function(x){ return x.streak.best>=3; }},
  {id:'s7',name:'Semaine de feu',d:'Jouer 7 jours d\'affilée',ico:'flame2',ok:function(x){ return x.streak.best>=7; }},
  {id:'s30',name:'Inarrêtable',d:'Jouer 30 jours d\'affilée',ico:'flame3',ok:function(x){ return x.streak.best>=30; }},
  {id:'h1',name:'Une bonne heure',d:'Jouer 1 heure au total',ico:'clock',ok:function(x){ return x.time>=3600; }},
  {id:'h10',name:'Marathon',d:'Jouer 10 heures au total',ico:'medal',ok:function(x){ return x.time>=36000; }},
  {id:'parfait',name:'Sans faute',d:'Réussir 10 niveaux parfaits',ico:'diamond',ok:function(x){ return x.perfect>=10; }},
  {id:'nuit',name:'Noctambule',d:'Jouer entre minuit et 5 h',ico:'moon',ok:function(x){ return !!x.st.night; }},
  {id:'fusee',name:'Décollage',d:'Finir toutes les missions d\'Astromine',ico:'rocket',ok:function(x){ return !!x.R.astromine.rocket; }},
  {id:'bug',name:'Chasseur de bugs',d:'Signaler un bug qui est confirmé',ico:'bug',ok:function(x){ return (x.gains.bugs|0)>=1; }},
  {id:'bac',name:'Dictionnaire',d:'Marquer 100 points au Petit Bac',ico:'book',ok:function(x){ return (x.R.petitbac.best||0)>=100; }}];

/* ---------- profil ---------- */
var AVATARS=[
  {n:'Bille',c1:'#FF7A5C',c2:'#C92E16',acc:'none'},{n:'Astro',c1:'#8FB0FF',c2:'#3A5BD9',acc:'helmet'},
  {n:'Néon',c1:'#7DF3FF',c2:'#0FA3C2',acc:'antenna'},{n:'Potier',c1:'#F2B184',c2:'#B0582A',acc:'beret'},
  {n:'Alchimiste',c1:'#C9A2FF',c2:'#6B2FD6',acc:'hat'},{n:'Jet',c1:'#FFE07A',c2:'#D99A00',acc:'cap'},
  {n:'Prisme',c1:'#FFB3C7',c2:'#E0386A',acc:'crystal'},{n:'Encre',c1:'#8FA6FF',c2:'#1F3A9A',acc:'glasses'}];
function uid(){ try{ if(crypto.randomUUID)return crypto.randomUUID(); }catch(e){} return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){ var r=Math.random()*16|0; return (c==='x'?r:(r&3|8)).toString(16); }); }
function profile(){ var p=J('awe.profile'); if(!p||!p.id){ p={id:uid(),name:'',avatar:Math.floor(Math.random()*AVATARS.length),group:'',created:Date.now()}; put('awe.profile',p); }
  if(!p.secret){ p.secret=uid()+uid(); put('awe.profile',p); } // clé privée du joueur : reste sur le téléphone, prouve au classement que la ligne est la sienne
  // v13.1 : la liste des groupes existe toujours (sans elle, rejoindre ou créer un groupe plantait après un passage par le Profil)
  if(!Array.isArray(p.groups))p.groups=[];
  if(p.group&&!p.groups.some(function(g){ return g.c===p.group; }))p.groups.push({c:p.group,n:''});
  p.name=String(p.name||'').trim();
  return p; }
function saveProfile(p){ put('awe.profile',p); }
function avatarSVG(i,size){ var a=AVATARS[((i|0)%AVATARS.length+AVATARS.length)%AVATARS.length],id='av'+i+'_'+Math.random().toString(36).slice(2,6),s=size||48,acc='';
  if(a.acc==='helmet')acc='<path d="M10 30a22 22 0 0 1 44 0" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3.5" stroke-linecap="round"/><circle cx="50" cy="16" r="3.4" fill="#fff" fill-opacity=".85"/>';
  else if(a.acc==='antenna')acc='<path d="M32 13V3" stroke="'+a.c2+'" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="3.5" r="3.6" fill="#E8FFFF"/>';
  else if(a.acc==='beret')acc='<ellipse cx="30" cy="14" rx="17" ry="7" fill="#2B2F3A"/><circle cx="31" cy="7" r="2.4" fill="#2B2F3A"/>';
  else if(a.acc==='hat')acc='<path d="M17 17 L32 -2 L47 17 Z" fill="#2E1A5C"/><circle cx="38" cy="8" r="1.8" fill="#FFE07A"/><ellipse cx="32" cy="17" rx="19" ry="4" fill="#2E1A5C"/>';
  else if(a.acc==='cap')acc='<path d="M14 19a18 13 0 0 1 36 0z" fill="#E8442A"/><path d="M46 18h12a3 3 0 0 1-3 3H46z" fill="#B8301B"/>';
  else if(a.acc==='crystal')acc='<path d="M32 1 L39 11 L32 16 L25 11 Z" fill="#fff" fill-opacity=".9"/><path d="M32 1 L39 11 L32 16Z" fill="#B8E6FF"/>';
  else if(a.acc==='glasses')acc='<g fill="none" stroke="#11183A" stroke-width="2.4"><circle cx="24" cy="33" r="6.5"/><circle cx="40" cy="33" r="6.5"/><path d="M30.5 33h3"/></g>';
  return '<svg class="ava" width="'+s+'" height="'+s+'" viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="'+id+'" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".18" stop-color="'+a.c1+'"/><stop offset="1" stop-color="'+a.c2+'"/></radialGradient></defs>'
    +'<ellipse cx="32" cy="60" rx="17" ry="3" fill="#000" opacity=".16"/><circle cx="32" cy="34" r="24" fill="url(#'+id+')"/>'
    +'<ellipse cx="24" cy="34" rx="3" ry="4" fill="#141826"/><ellipse cx="40" cy="34" rx="3" ry="4" fill="#141826"/><circle cx="25" cy="32.6" r="1.1" fill="#fff"/><circle cx="41" cy="32.6" r="1.1" fill="#fff"/>'
    +'<path d="M28 43q4 3.2 8 0" fill="none" stroke="#141826" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="19" cy="41" rx="3.2" ry="2" fill="#fff" opacity=".22"/><ellipse cx="45" cy="41" rx="3.2" ry="2" fill="#fff" opacity=".22"/>'
    +acc+'</svg>'; }

/* ---------- vue d'ensemble ---------- */
function snapshot(){ var R=read(),st=stats(),stars=0,perfect=0,started=0,time=0;
  ALL.forEach(function(k){ var r=R[k],g=st.g[k]; r.time=g?g.t|0:0; r.sessions=g?g.n|0:0; r.last=g?g.last:0; stars+=r.stars; perfect+=r.perfect; time+=r.time; if(r.prog||r.stars>0||r.sessions>0)started++; r.started=!!(r.prog||r.stars>0||r.sessions>0); });
  var x={R:R,st:st,stars:stars,perfect:perfect,started:started,time:time,streak:streak(st),level:level(stars),profile:profile(),gains:J('awe.gains')||{j:0,bugs:0}};
  x.badges=BADGES.map(function(b){ return {id:b.id,name:b.name,d:b.d,ico:b.ico,on:!!b.ok(x)}; });
  // succès nouvellement débloqués depuis la dernière visite de l'accueil
  var seen=J('awe.badges')||[],now=x.badges.filter(function(b){ return b.on; }).map(function(b){ return b.id; });
  x.fresh=now.filter(function(id){ return seen.indexOf(id)<0; }); x.markSeen=function(){ put('awe.badges',now); };
  return x; }

/* ---------- classement entre potes (Supabase) ----------
   Renseigner l'adresse du projet et sa clé publique « anon » pour activer le classement. */
var CLOUD={url:'https://flionnmzsnhqkeluhwxn.supabase.co',key:'sb_publishable_xESQuHB_cXT9RWQjDYcltA_RHCRxAw4'}; // clé publique (publishable) : faite pour être dans le navigateur
function cloudOn(){ return !!(CLOUD.url&&CLOUD.key); }
function api(path,opt){ opt=opt||{}; var h={apikey:CLOUD.key,Authorization:'Bearer '+CLOUD.key,'Content-Type':'application/json'}; for(var k in opt.headers||{})h[k]=opt.headers[k];
  return fetch(CLOUD.url.replace(/\/$/,'')+'/rest/v1/'+path,{method:opt.method||'GET',headers:h,body:opt.body?JSON.stringify(opt.body):undefined}).then(function(r){ if(!r.ok)throw new Error('HTTP '+r.status); return r.status===204?null:r.text().then(function(t){ return t?JSON.parse(t):null; }); }); }
function newCode(){ var A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',s=''; for(var i=0;i<5;i++)s+=A[Math.floor(Math.random()*A.length)]; return s; }
function push(x){ var p=x.profile; if(!cloudOn()||!p.group||!p.name)return Promise.resolve(false);
  var per={}; ALL.forEach(function(k){ per[k]={s:x.R[k].stars,b:x.R[k].best,t:x.R[k].time|0}; });
  return api('rpc/submit_score',{method:'POST',
    body:{p_id:p.id,p_secret:p.secret,p_group:p.group,p_name:p.name.slice(0,18),p_avatar:p.avatar|0,p_stars:x.stars,p_level:x.level.n,p_streak:x.streak.cur,p_play_time:x.time|0,p_per_game:per}}).then(function(){ return true; }); }
/* groupes (v10.2, supabase/groupes.sql) : un joueur peut en avoir 5 ; envoyer son score avec un code = y entrer */
function rpc(fn,body){ if(!cloudOn())return Promise.reject(new Error('off')); return api('rpc/'+fn,{method:'POST',body:body}); }
function me(o){ var p=profile(),r={p_id:p.id,p_secret:p.secret}; for(var k in o||{})r[k]=o[k]; return r; }
function board(code){ return rpc('group_board',{p_code:code}); }
function groupExists(code){ return rpc('group_exists',{p_code:code}); }
function myGroups(){ return rpc('my_groups',me()); }
function renameGroup(code,name){ return rpc('group_rename',me({p_code:code,p_name:name})); }
function wipe(){ return rpc('player_delete',me()); }
function leaveGroup(code){ return rpc('group_leave',me({p_code:code})); }

W.AWEC={G:G,ALL:ALL,read:read,snapshot:snapshot,profile:profile,saveProfile:saveProfile,AVATARS:AVATARS,avatarSVG:avatarSVG,BADGES:BADGES,fmt:fmt,dayKey:dayKey,
  cloud:{on:cloudOn,push:push,board:board,exists:groupExists,mine:myGroups,rename:renameGroup,leave:leaveGroup,wipe:wipe,newCode:newCode,config:CLOUD}};
})();
