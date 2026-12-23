/* AWE Games — sauvegarde en ligne des parties (v12). Chargé par l'accueil seulement, après awe-core.js.
   Un code de 12 caractères ouvre toute la partie. Le téléphone garde toujours sa copie : sans réseau, rien ne change pour le joueur.
   Base : supabase/sauvegardes.sql. Tests : tests/lancer.sh.

   AJOUTER UN JEU = UNE LIGNE DANS « JEUX » (ses clés localStorage). « * » à la fin = toutes les clés qui commencent ainsi.
   « ~ » au début = réglage : il est enregistré, mais ne compte pas comme une avancée quand on compare deux téléphones. */
(function(){
'use strict';
var W=window,D=document,C=W.AWEC;
var JEUX={
  astromine:['astromine3d-save-v1*','~astromine3d-options'],
  karcher:['karcher.save'],
  prisme:['prisme.save','prisme.best'],
  elixir:['elixir.save'],
  maquette:['maquette.save'],
  argile:['argile.save'],
  ricochet:['ricochet2.save'],
  lumen:['lumen_settings','~lumen_*'],
  megajump:['pleinciel.v1'],
  helios:['helios.save'],
  petitbac:['petitbac.save','pbac_record','~pbac_cats','~pbac_players','~pbac_time'],
  g2048:['g2048.save'],
  sudoku:['sudoku.save'],
  morpion:['morpion.save'],
  motscroises:['motscroises.save'],
  contretype:['contretype.save']};
/* awe.profile porte l'identité du joueur (classement, groupes, retours, jetons) : ne jamais l'afficher. awe.achats va avec, sinon le Vestiaire redevient gratuit. */
var APPLI=['awe.stats','awe.achats','~awe.profile','~awe.badges','~awe.look','~awe.outfits.v1','~awe.fav','~awe.retour.ids','~awe.retour.vu','~awe.regles.*'];
/* Propres au téléphone, jamais envoyées (la liste sert au test qui repère une clé oubliée). */
var LOCAL=['awe.save','awe.secours','awe.tel','awe.save.prop','awe.errs','awe.gains','awe.last','awe.sel','awe.night','awe.vol','awe.entered','awe.retour.brouillon','awe.retour.rappel','awe.retour.jeu','prisme.mute','pbac_onid','pbac_onname','pbac_onrounds','contretype.salle'];
var REGLES=[].concat.apply(APPLI,Object.keys(JEUX).map(function(k){ return JEUX[k]; })).map(function(r){ var doux=r[0]==='~'; if(doux)r=r.slice(1); var et=r.slice(-1)==='*'; return {k:et?r.slice(0,-1):r,et:et,doux:doux}; });
function regle(k){ for(var i=0;i<REGLES.length;i++){ var r=REGLES[i]; if(r.et?k.indexOf(r.k)===0:k===r.k)return r; } return null; }

/* ---------- mémoire du téléphone ---------- */
function J(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } }
function put(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); return true; }catch(e){ return false; } }
function del(k){ try{ localStorage.removeItem(k); }catch(e){} }
function cles(){ var L=[]; try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(regle(k))L.push(k); } }catch(e){} return L.sort(); }
function photo(){ var o={}; cles().forEach(function(k){ o[k]=localStorage.getItem(k); }); return o; }
function hash(s){ var a=0xdeadbeef,b=0x41c6ce57,i,c; for(i=0;i<s.length;i++){ c=s.charCodeAt(i); a=Math.imul(a^c,2654435761); b=Math.imul(b^c,1597334677); }
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909); b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909); return (4294967296*(2097151&b)+(a>>>0)).toString(36); }
function sig(o,dur){ return hash(Object.keys(o).sort().filter(function(k){ return !dur||!regle(k).doux; }).map(function(k){ return k+'\u0001'+o[k]; }).join('\u0002')); }
function resume(){ var x=C.snapshot(),last=0; C.ALL.forEach(function(k){ last=Math.max(last,x.R[k].last||0); });
  return {stars:x.stars,time:x.time|0,level:x.level.n,games:x.started,name:(x.profile.name||'').slice(0,18),avatar:x.profile.avatar|0,last:last||null}; }
function tel(){ var t=J('awe.tel'); if(!t){ t=crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,function(){ return (crypto.getRandomValues(new Uint8Array(1))[0]&15).toString(16); }); put('awe.tel',t); } return t; }

/* ---------- code : 31 signes, sans 0 O 1 I L ---------- */
var ALPHA='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function nouveauCode(){ var s=''; while(s.length<12){ var v=crypto.getRandomValues(new Uint8Array(1))[0]; if(v<248)s+=ALPHA[v%31]; } return s; }
function propre(t){ return String(t).toUpperCase().replace(/[^A-Z0-9]/g,''); }
function valide(c){ return /^[A-HJKMNP-Z2-9]{12}$/.test(c); }
function joli(c){ return c.replace(/(.{4})(?=.)/g,'$1-'); }

/* ---------- base ---------- */
function rpc(fn,body,garde){ var c=C.cloud.config,s=JSON.stringify(body),fini,ab=W.AbortController?new AbortController():null; if(ab)fini=setTimeout(function(){ ab.abort(); },20000);
  return fetch(c.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+c.key,'Content-Type':'application/json'},body:s,keepalive:!!garde&&s.length<60000,signal:ab?ab.signal:undefined})
    .then(function(r){ if(!r.ok)throw new Error('HTTP '+r.status); return r.json(); }).then(function(r){ clearTimeout(fini); return r; },function(e){ clearTimeout(fini); throw e; }); }

/* ---------- état : S = { code, rev, tout, dur, at } ; tout / dur = empreintes de la dernière partie enregistrée ---------- */
var S=J('awe.save'),etat='',occupe=null,fige=false,attente=null;
function garde(){ if(S)put('awe.save',S); else del('awe.save'); }
function dit(e){ etat=e; dessine(); }
function lie(r,o){ S.rev=r.rev; S.at=Date.parse(r.at)||Date.now(); S.tout=sig(o); S.dur=sig(o,true); garde(); }
function envoie(o,force,cache){ return rpc('save_put',{p_code:S.code,p_device:tel(),p_rev:S.rev,p_data:{v:1,k:o},p_meta:resume(),p_force:!!force},cache); }

/* Vérifie, envoie ou reçoit. quand : 'ouvre' (accueil affiché, réseau revenu) ou 'cache' (appli mise en arrière-plan : on envoie seulement). */
function passe(quand){
  if(!S||fige||occupe||attente||!C.cloud.on())return Promise.resolve();
  var code=S.code,o=photo(),change=sig(o)!==S.tout;
  if(quand==='cache'&&!change)return Promise.resolve();
  if(navigator.onLine===false){ dit('reseau'); return Promise.resolve(); }
  dit('envoi');
  var p=quand==='cache'||!S.rev?envoie(o,false,quand==='cache'):rpc('save_head',{p_code:code}).then(function(h){
    if(!h.ok||(h.rev>S.rev&&h.device!==tel()))return h.ok?{err:'conflit',rev:h.rev,at:h.at,meta:h.meta}:h;
    return change?envoie(o):{ok:true,rev:h.rev,at:h.at}; });
  occupe=p.then(function(r){ occupe=null; if(!S||S.code!==code||fige)return;
    if(r.ok){ lie(r,o); return dit('ok'); }
    if(r.err==='conflit'){ if(quand==='cache')return dit(''); return autre(r); }
    if(r.err==='inconnu'){ S=null; garde(); return dit('effacee'); }
    dit(r.err); },function(){ occupe=null; dit('reseau'); });
  return occupe; }

/* Un autre téléphone a enregistré. Si celui-ci n'a pas avancé, on prend la suite. Sinon, le joueur choisit. */
function autre(r){ var avance=sig(photo(),true)!==S.dur;
  return rpc('save_get',{p_code:S.code}).then(function(g){ if(!g.ok)return dit(g.err==='inconnu'?'reseau':g.err);
    if(sig(photo(),true)===S.dur&&!avance){ if(!libre())return dit(''); return pose(g,S.code,false)||dit('plein'); }
    attente=g; dit('choix'); quandLibre(function(){ if(attente===g)choix(g); }); },function(){ dit('reseau'); }); }

/* Remplace la partie du téléphone, puis recharge. Avec « secours », l'ancienne est gardée de côté. Renvoie false si rien n'a changé (mémoire pleine). */
function pose(g,code,secours){
  var neuf={},avant=photo(),m=g.meta||{},ok=false,vieux=localStorage.getItem('awe.secours'); if(!g.data||g.data.v!==1)return false;
  Object.keys(g.data.k).forEach(function(k){ if(regle(k)&&typeof g.data.k[k]==='string')neuf[k]=g.data.k[k]; });
  if(!Object.keys(neuf).length)return false;
  // lien = le code auquel la partie écartée était reliée ('meme' = le même) : y revenir ne doit jamais écraser la partie d'un autre code
  var filet={at:Date.now(),meta:resume(),k:avant,lien:(S?S.code:null)===code?'meme':S};
  var pleine=filet.meta.games>0; // un téléphone neuf n'a rien à mettre de côté
  try{ if(secours&&pleine)localStorage.setItem('awe.secours',JSON.stringify(filet));
    Object.keys(avant).forEach(function(k){ if(!(k in neuf))localStorage.removeItem(k); });
    Object.keys(neuf).forEach(function(k){ localStorage.setItem(k,neuf[k]); }); if(secours&&!pleine)localStorage.removeItem('awe.secours'); ok=true;
  }catch(e){ // mémoire pleine : on remet tout comme avant
    Object.keys(neuf).forEach(del); if(secours)del('awe.secours'); try{ Object.keys(avant).forEach(function(k){ localStorage.setItem(k,avant[k]); }); if(vieux&&secours)localStorage.setItem('awe.secours',vieux); }catch(x){} return false; }
  if(code){ S={code:code}; lie(g,neuf); if(g.local){ S.tout=''; garde(); } } else { S=null; garde(); }
  del('awe.gains'); try{ sessionStorage.setItem('awe.save.msg',g.local?'retour':secours?'reprise':'suite'); }catch(e){}
  fige=true; Storage.prototype.setItem=Storage.prototype.removeItem=function(){}; // plus rien ne doit réécrire l'ancienne partie avant le rechargement
  location.reload(); return ok; }

/* ---------- textes ---------- */
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function duree(s){ s=s|0; return s<60?'moins d\'1 min':s<3600?Math.round(s/60)+' min':Math.floor(s/3600)+' h '+String(Math.floor(s%3600/60)).padStart(2,'0'); }
function quand(t){ if(!t)return 'date inconnue'; var d=new Date(t),n=Date.now()-d; if(n<9e4)return 'à l\'instant'; if(n<36e5)return 'il y a '+Math.round(n/6e4)+' min';
  var j=C.dayKey(d),h=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}); return j===C.dayKey()?'aujourd\'hui à '+h:j===C.dayKey(new Date(Date.now()-864e5))?'hier à '+h:'le '+d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'})+' à '+h; }
var ERR={reseau:'Pas de connexion. Réessaie dans un instant.',inconnu:'Aucune partie avec ce code. Vérifie chaque caractère.',patiente:'Trop d\'essais. Réessaie dans une heure.',plein:'La mémoire du téléphone est pleine. Rien n\'a été changé.',donnees:'Cette partie est illisible. Rien n\'a été changé.',taille:'Ta partie est trop lourde pour être enregistrée en ligne. Signale-le dans Retours.',code:'Ce code n\'est pas valable.'};
function fiche(t,m,at){ m=m||{}; return '<b>'+esc(t)+'</b><span class="svQ">'+(m.last||at?'Jouée '+esc(quand(m.last||at)):'Date inconnue')+'</span><dl><div><dt>Étoiles</dt><dd>'+(+m.stars||0)+'</dd></div><div><dt>Temps de jeu</dt><dd>'+duree(m.time)+'</dd></div><div><dt>Niveau</dt><dd>'+(+m.level||1)+'</dd></div></dl>'; }

/* ---------- carte du Profil ---------- */
var hote=null;
function dessine(){ if(!hote)return; var sec=J('awe.secours'),h;
  if(!C.cloud.on()){ hote.innerHTML=''; return; }
  if(!S)h='<b class="svT">'+(etat==='effacee'?'La copie en ligne a été effacée':'Ta partie n\'est que sur ce téléphone')+'</b><p>'+(etat==='effacee'?'Ta partie est toujours sur ce téléphone. Crée un nouveau code pour la protéger.':'Avec un code, tu la retrouves si tu changes de téléphone ou réinstalles l\'appli.')+'</p><button type="button" class="svB" data-a="cree">Créer mon code</button><button type="button" class="svB fin" data-a="entre">J\'ai déjà un code</button>';
  else { var e=etat==='envoi'?['','Enregistrement…']:etat==='choix'?['al','Deux parties différentes']:etat==='reseau'?['at',S.at?'Hors ligne. Dernier enregistrement '+quand(S.at):'En attente de connexion']:ERR[etat]?['al',ERR[etat]]:S.at?['ok','Enregistrée '+quand(S.at)]:['at','Pas encore enregistrée'];
    h='<small class="svS '+e[0]+'" role="status"><i></i>'+esc(e[1])+'</small><output class="svC" aria-label="Mon code de récupération">'+joli(S.code)+'</output><p>Garde-le pour toi : il ouvre toute ta partie.</p><div class="svD"><button type="button" class="svB" data-a="copie">Copier</button><button type="button" class="svB fin" data-a="partage">Partager</button></div>'
      +(etat==='choix'?'<button type="button" class="svB" data-a="choix">Choisir ma partie</button>':etat==='reseau'||ERR[etat]?'<button type="button" class="svB fin" data-a="reessaie">Réessayer</button>':'')
      +'<div class="svL"><button type="button" data-a="entre">Utiliser un autre code</button><button type="button" data-a="efface">Effacer la copie en ligne</button></div>'; }
  if(sec&&sec.k)h+='<div class="svL"><button type="button" data-a="secours">Revenir à la partie d\'avant ('+(+(sec.meta||{}).stars||0)+' étoiles)</button></div>';
  hote.innerHTML='<div class="card" id="svCard">'+h+'</div>'; }
function clic(e){ var b=e.target.closest('[data-a]'); if(!b)return; var a=b.dataset.a;
  if(a==='cree')cree(); else if(a==='entre')entre(); else if(a==='efface')efface(); else if(a==='secours')revient(); else if(a==='choix'){ if(attente)choix(attente); }
  else if(a==='reessaie')passe('ouvre'); else if(a==='copie')copie(b); else if(a==='partage')partage(b); }
function cree(){ if(!S){ S={code:nouveauCode(),rev:0}; garde(); put('awe.save.prop',{n:9,t:Date.now()}); } etat=''; dessine(); return passe('ouvre'); }
function copie(b){ var ok=function(){ b.textContent='Copié'; setTimeout(function(){ if(b.isConnected)b.textContent='Copier'; },1600); },t=joli(S.code);
  var selec=function(){ var o=D.querySelector('.svC'),r=D.createRange(); if(!o)return; r.selectNodeContents(o); var s=getSelection(); s.removeAllRanges(); s.addRange(r); };
  if(navigator.clipboard)navigator.clipboard.writeText(t).then(ok,selec); else selec(); }
function partage(b){ var t='Mon code de récupération AWE Games : '+joli(S.code); if(navigator.share)navigator.share({title:'AWE Games',text:t}).catch(function(){}); else copie(b.parentNode.querySelector('[data-a=copie]')); }

/* ---------- feuille du bas ---------- */
var dlg=null;
function feuille(titre,corps,fixe){ if(!dlg){ dlg=D.createElement('dialog'); dlg.id='svF'; dlg.setAttribute('aria-labelledby','svFT'); D.body.appendChild(dlg);
    dlg.addEventListener('cancel',function(e){ if(dlg.dataset.fixe)e.preventDefault(); });
    dlg.addEventListener('click',function(e){ if((e.target===dlg&&!dlg.dataset.fixe)||e.target.closest('[data-x]'))ferme(); }); }
  dlg.dataset.fixe=fixe?'1':''; dlg.innerHTML='<div class="svIn"><h3 id="svFT" tabindex="-1">'+titre+'</h3>'+corps+'</div>'; if(!dlg.open)dlg.showModal(); return dlg; }
function ferme(){ if(dlg&&dlg.open)dlg.close(); }
function q(s){ return dlg.querySelector(s); }
function erreur(t){ q('.svE').textContent=t; }
function libre(){ return !D.hidden&&!D.body.classList.contains('launching')&&!D.querySelector('dialog[open]')&&!D.getElementById('rtNews')&&!D.querySelector('#gs.on,#sheet.on'); }
function quandLibre(f){ if(libre())f(); else setTimeout(function(){ quandLibre(f); },1200); }

function entre(){ feuille('Reprendre ma partie','<p>Entre le code affiché dans le Profil de ton autre téléphone.</p><input id="svI" aria-label="Code de récupération" placeholder="XXXX-XXXX-XXXX" maxlength="20" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go"><p class="svE" role="alert"></p><button type="button" class="svB" id="svOk">Continuer</button><button type="button" class="svB fin" data-x>Annuler</button>');
  var i=q('#svI'),b=q('#svOk'); i.focus();
  i.oninput=function(){ var fin=i.selectionStart===i.value.length; if(fin)i.value=joli(propre(i.value).slice(0,12)); erreur(''); };
  i.onkeydown=function(e){ if(e.key==='Enter')b.click(); };
  b.onclick=function(){ var c=propre(i.value); if(c.length!==12)return erreur('Le code fait 12 caractères.'); if(!valide(c))return erreur('Le code ne contient jamais 0, O, 1, I ou L.'); if(S&&S.code===c)return erreur('C\'est déjà le code de ce téléphone.');
    b.disabled=true; b.textContent='Recherche…'; var fin=function(t){ if(!b.isConnected)return; b.disabled=false; b.textContent='Continuer'; erreur(t); };
    rpc('save_get',{p_code:c}).then(function(g){ if(!b.isConnected||!dlg.open)return; if(!g.ok)return fin(ERR[g.err]||ERR.reseau); if(!g.data||g.data.v!==1)return fin(ERR.donnees);
      if(resume().games>0)remplace(g,c); else if(!pose(g,c,true))fin(ERR.plein); },function(){ fin(ERR.reseau); }); }; }
function remplace(g,c){ feuille('Reprendre cette partie ?','<div class="svP"><div class="svK">'+fiche('Partie du code',g.meta,g.at)+'</div><div class="svK pale">'+fiche('Sur ce téléphone',resume())+'</div></div><p>Celle de ce téléphone sera mise de côté. Tu pourras y revenir depuis ton Profil.</p><p class="svE" role="alert"></p><button type="button" class="svB" id="svOk">Reprendre la partie du code</button><button type="button" class="svB fin" data-x>Garder ce téléphone</button>'); q('#svFT').focus();
  q('#svOk').onclick=function(){ if(!pose(g,c,true))erreur(ERR.plein); }; }

/* Les deux téléphones ont avancé : jamais d'addition, jamais de choix à la place du joueur. */
function choix(g){ feuille('Quelle partie gardes-tu ?','<p>Tu as joué sur deux téléphones. Touche celle que tu veux continuer.</p><div class="svP"><button type="button" class="svK" id="svA">'+fiche('Ce téléphone',resume())+'</button><button type="button" class="svK" id="svB">'+fiche('Autre téléphone',g.meta,g.at)+'</button></div><p>L\'autre est mise de côté dans ton Profil.</p><p class="svE" role="alert"></p><button type="button" class="svB fin" data-x>Décider plus tard</button>'); q('#svFT').focus();
  q('#svB').onclick=function(){ if(!pose(g,S.code,true))erreur(ERR.plein); };
  q('#svA').onclick=function(){ var A=q('#svA'),B=q('#svB'),o=photo(),av=S.rev; A.disabled=B.disabled=true; S.rev=g.rev;
    envoie(o,true).then(function(r){ if(r.ok){ put('awe.secours',{at:Date.now(),meta:g.meta,k:g.data.k,lien:'meme'}); attente=null; lie(r,o); ferme(); return dit('ok'); }
      S.rev=av; if(r.err==='conflit'){ attente=null; ferme(); return passe('ouvre'); } A.disabled=B.disabled=false; erreur(ERR[r.err]||ERR.reseau); },function(){ S.rev=av; A.disabled=B.disabled=false; erreur(ERR.reseau); }); }; }
function revient(){ var s=J('awe.secours'); if(!s)return; feuille('Revenir à la partie d\'avant ?','<div class="svP"><div class="svK">'+fiche('Partie d\'avant',s.meta,s.at)+'</div><div class="svK pale">'+fiche('Partie actuelle',resume())+'</div></div><p>La partie actuelle prendra sa place de côté : tu peux changer d\'avis.</p><p class="svE" role="alert"></p><button type="button" class="svB" id="svOk">Revenir à cette partie</button><button type="button" class="svB fin" data-x>Annuler</button>'); q('#svFT').focus();
  q('#svOk').onclick=function(){ var l=s.lien==='meme'?S:s.lien; if(!pose({data:{v:1,k:s.k},meta:s.meta,rev:l?l.rev:0,at:l&&l.at?new Date(l.at).toISOString():0,local:true},l?l.code:null,true))erreur(ERR.plein); }; }
function efface(){ feuille('Effacer la copie en ligne ?','<p>Ton code ne marchera plus, sur aucun téléphone. Ta partie reste ici, sur ce téléphone.</p><p class="svE" role="alert"></p><button type="button" class="svB" id="svOk">Effacer la copie en ligne</button><button type="button" class="svB fin" data-x>Annuler</button>'); q('#svFT').focus();
  var b=q('#svOk'); b.onclick=function(){ b.disabled=true; rpc('save_delete',{p_code:S.code}).then(function(r){ if(!r.ok&&r.err!=='inconnu'){ b.disabled=false; return erreur(ERR[r.err]||ERR.reseau); } S=null; attente=null; garde(); etat=''; ferme(); dessine(); },function(){ b.disabled=false; erreur(ERR.reseau); }); }; }

/* ---------- proposition : après une vraie progression, 3 fois au plus, espacées d'une semaine ---------- */
function propose(){ if(S||!C.cloud.on())return false; var p=J('awe.save.prop')||{n:0,t:0},r=resume(); if(p.n>=3||Date.now()-p.t<7*864e5||(r.stars<15&&r.time<1800))return false;
  setTimeout(function(){ quandLibre(function(){ if(S||!D.body.classList.contains('home'))return; put('awe.save.prop',{n:p.n+1,t:Date.now()});
    feuille('Protège ta partie','<p>Tu as déjà '+(r.stars>=15?r.stars+' étoiles':duree(r.time)+' de jeu')+'. Avec un code, tu retrouves tout si tu changes de téléphone.</p><button type="button" class="svB" id="svOk">Créer mon code</button><button type="button" class="svB fin" data-x>Plus tard</button>'); q('#svFT').focus();
    q('#svOk').onclick=function(){ cree(); montre(); }; }); },2500); return true; }
function montre(){ feuille('Voici ton code','<output class="svC">'+joli(S.code)+'</output><p>Note-le ou envoie-le-toi. Il reste visible dans ton Profil. Garde-le pour toi : il ouvre toute ta partie.</p><div class="svD"><button type="button" class="svB" id="svCo">Copier</button><button type="button" class="svB fin" id="svPa" data-a="partage">Partager</button></div><button type="button" class="svB fin" data-x>C\'est noté</button>'); q('#svFT').focus();
  q('#svCo').dataset.a='copie'; q('#svCo').onclick=function(){ copie(this); }; q('#svPa').onclick=function(){ partage(this); }; }

function message(){ var m=null; try{ m=sessionStorage.getItem('awe.save.msg'); sessionStorage.removeItem('awe.save.msg'); }catch(e){} if(!m)return; var t=D.createElement('div'); t.id='svM'; t.setAttribute('role','status');
  t.textContent=m==='suite'?'Partie reprise de ton autre téléphone':m==='retour'?'Partie d\'avant retrouvée':'Partie retrouvée'; D.body.appendChild(t); setTimeout(function(){ t.classList.add('on'); },400); setTimeout(function(){ t.classList.remove('on'); },4200); setTimeout(function(){ t.remove(); },4900); }

var st=D.createElement('style'); st.textContent=
 '#svCard p,#svF p{font-size:14px;line-height:1.45;color:var(--sub);margin:6px 0 0;text-wrap:pretty}#svCard .svT{font-size:18px;font-weight:680;letter-spacing:-.03em}'
+'.svB{display:block;width:100%;min-height:48px;margin-top:12px;border:0;border-radius:99px;background:var(--ink);color:var(--bg);font:600 15px var(--font);letter-spacing:-.01em;cursor:pointer;transition:scale .16s,opacity .2s}.svB.fin{background:var(--track);color:var(--ink)}.svB:active,.svK:is(button):active{scale:.98}.svB:disabled,.svK:disabled{opacity:.5;cursor:default}'
+'@media(hover:hover){.svB:hover{opacity:.88}}.svB:focus-visible,.svL button:focus-visible,.svK:focus-visible{outline:2px solid var(--red);outline-offset:2px}#svF h3:focus{outline:none}'
+'.svC{display:block;margin:10px 0 0;padding:14px 4px;border-radius:16px;background:var(--track);color:var(--ink);text-align:center;font:700 clamp(18px,6.1vw,25px)/1.2 ui-monospace,Menlo,monospace;letter-spacing:.03em;white-space:nowrap;-webkit-user-select:all;user-select:all}'
+'.svD{display:grid;grid-template-columns:1fr 1fr;gap:8px}.svS{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--ink)}.svS i{flex:none;width:9px;height:9px;border-radius:50%;background:var(--sub)}.svS.ok i{background:#2f9e5b}.svS.at i{background:#d99a00}.svS.al i{background:var(--red)}'
+'.svL{display:flex;flex-wrap:wrap;justify-content:center;gap:0 18px;margin-top:8px}.svL button{min-height:44px;border:0;background:none;color:var(--sub);font:550 13px var(--font);text-decoration:underline;text-underline-offset:3px;cursor:pointer}'
+'#svF{position:fixed;inset:auto 0 0;width:min(100%,520px);max-width:none;max-height:90dvh;margin:0 auto;padding:0;border:0;overflow:auto;border-radius:30px 30px 0 0;background:var(--bg);color:var(--ink);font-family:var(--font);box-shadow:0 -10px 60px #2c20152a}#svF::backdrop{background:#241c1566;-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px)}'
+'.svIn{padding:26px 22px calc(env(safe-area-inset-bottom) + 20px)}#svF h3{margin:0;font-size:28px;line-height:1.08;font-weight:680;letter-spacing:-.05em}'
+'#svI{display:block;width:100%;margin-top:16px;padding:14px 6px;border:0;border-radius:16px;background:var(--track);color:var(--ink);text-align:center;font:700 clamp(18px,6vw,24px) ui-monospace,Menlo,monospace;letter-spacing:.03em;text-transform:uppercase;outline:none;-webkit-user-select:text;user-select:text}#svI:focus{box-shadow:0 0 0 2px var(--ink) inset}#svI::placeholder{color:var(--sub);opacity:.6}'
+'#svF .svE{color:var(--red);font-weight:600;min-height:20px}.svP{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}.svK{min-width:0;padding:14px 12px;border:0;border-radius:18px;background:var(--track);box-shadow:inset 0 0 0 1.5px var(--ink);color:var(--ink);font-family:var(--font);text-align:left;transition:scale .16s}.svK:is(button){cursor:pointer}.svK.pale{box-shadow:none}'
+'.svK>b{display:block;font-size:15px;font-weight:680;letter-spacing:-.03em}.svQ{display:block;min-height:34px;margin-top:3px;font-size:12px;line-height:1.35;color:var(--sub)}.svK dl{margin:8px 0 0}.svK dl div{padding:6px 0 0}.svK dt{font-size:11.5px;color:var(--sub)}.svK dd{margin:0;font-size:18px;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums}'
+'#svM{position:fixed;z-index:9;left:50%;top:calc(env(safe-area-inset-top) + 66px);translate:-50% 0;width:max-content;max-width:calc(100% - 28px);padding:13px 18px;border-radius:99px;background:var(--ink);color:var(--bg);font:600 14px var(--font);opacity:0;transform:translateY(-14px);transition:opacity .3s,transform .45s cubic-bezier(.2,1.25,.4,1)}#svM.on{opacity:1;transform:none}'
+'@media(prefers-reduced-motion:no-preference){#svF[open]{animation:svIn .38s cubic-bezier(.2,.9,.3,1)}@keyframes svIn{from{transform:translateY(40%);opacity:0}}}@media(prefers-reduced-motion:reduce){#svM,.svB,.svK{transition:none}}';
D.head.appendChild(st);

/* ---------- quand ---------- */
D.addEventListener('visibilitychange',function(){ passe(D.hidden?'cache':'ouvre'); });
W.addEventListener('online',function(){ passe('ouvre'); });
W.addEventListener('pageshow',function(e){ if(e.persisted)passe('ouvre'); });
W.AWESave={mount:function(h){ hote=h; h.onclick=clic; dessine(); },entre:entre,propose:propose,start:function(){ message(); setTimeout(function(){ passe('ouvre'); },900); },
  JEUX:JEUX,LOCAL:LOCAL,connue:function(k){ return !!regle(k)||LOCAL.indexOf(k)>=0; },etat:function(){ return {S:S,etat:etat}; },passe:passe};
})();
