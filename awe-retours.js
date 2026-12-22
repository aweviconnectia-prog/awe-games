/* AWE Games — retours des joueurs (v1) : signaler un bug, proposer un mini-jeu, écrire un message.
   Un seul module, affiché dans l'onglet « Retours » de l'accueil et, depuis la pause d'un jeu, par la page retours/.
   Base : supabase/retours.sql (table reports + dossier de fichiers « retours »). */
(function(){
'use strict';
var W=window,D=document,C=W.AWEC,CL=C.cloud.config,VERSION='11.5';
var MAX=50*1048576,NMAX=4;
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function J(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } }
function put(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
function uid(){ try{ if(crypto.randomUUID)return crypto.randomUUID(); }catch(e){} return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){ var r=Math.random()*16|0; return (c==='x'?r:(r&3|8)).toString(16); }); }
function mo(n){ return n<1048576?Math.max(1,Math.round(n/1024))+' Ko':(n/1048576).toFixed(n<1e7?1:0).replace('.',',')+' Mo'; }
var IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
var I={
 bug:'<path d="M8.5 7.5a3.5 3.5 0 0 1 7 0M7 10.500a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3V15a5 5 0 0 1-10 0zM12 11v9M3.5 8l3.5 2.500M20.5 8 17 10.500M3 14.500h4M17 14.500h4M4 20l3.3-2.500M20 20l-3.3-2.5"/>',
 idee:'<path d="M9 17.500h6M10 20.500h4M8.7 14.700a6 6 0 1 1 6.6 0c-.500.4-.800 1-.800 1.600v1.200h-5v-1.200c0-.600-.300-1.2-.800-1.600z"/>',
 message:'<path d="M4 6.500a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6.500L7 20.500v-4H6a2 2 0 0 1-2-2z"/>',
 clip:'<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="m4 17 5-4 3.5 2.500L16.5 11l4 4"/>',
 chev:'<path d="m7 10 5 5 5-5"/>', x:'<path d="M7 7l10 10M17 7 7 17"/>', play:'<path fill="currentColor" d="M9 7.500v9l7.5-4.500z"/>'};
function ic(n){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+I[n]+'</svg>'; }

/* ---------- style : reprend les couleurs de l'accueil (ivoire / Nuit paisible) ---------- */
var CSS='.rt{--k:#191816;--s:#625e59;--r:#cf301c;--c:#ffffffb8;--l:#24180817;--f:#fff;--on:#fff;--soft:#edeae4;--hot:#ffede5;color:var(--k);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;letter-spacing:-.01em;text-align:left}'
+'.night .rt{--k:#f6f1e7;--s:#bcc6d9;--r:#ffa18f;--c:#ffffff10;--l:#c7daff26;--f:#dae7ff14;--on:#111a2b;--soft:#dae7ff18;--hot:#ffab8c1f}'
+'.rt *{box-sizing:border-box}.rt [hidden]{display:none!important}.rt svg{width:22px;height:22px;flex:none}.rt button{font-family:inherit;letter-spacing:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}'
+'.rt button:focus-visible,.rt label:focus-within,.rt summary:focus-visible{outline:2px solid var(--k);outline-offset:2px}'
+'.rt .kinds{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}'
+'.rt .kinds button{display:flex;flex-direction:column;align-items:center;gap:7px;min-height:84px;justify-content:center;border:0;border-radius:20px;background:var(--c);box-shadow:inset 0 0 0 1px var(--l);font-size:14px;font-weight:600;padding:10px 4px;transition:background .2s,color .2s}'
+'.rt .kinds svg{width:26px;height:26px;color:var(--r)}.rt .kinds [aria-pressed=true]{background:var(--k);color:var(--on)}.rt .kinds [aria-pressed=true] svg{color:inherit}'
+'.rt .box{background:var(--c);border-radius:22px;box-shadow:inset 0 0 0 1px var(--l);padding:16px;margin-bottom:16px}'
+'.rt summary{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:17px;font-weight:650;letter-spacing:-.03em;cursor:pointer;list-style:none;min-height:28px}.rt summary::-webkit-details-marker{display:none}.rt details[open] summary svg{transform:rotate(180deg)}.rt summary svg{transition:transform .25s}'
+'.rt ol{list-style:none;margin:14px 0 0;padding:0;display:flex;flex-direction:column;gap:15px}.rt li{display:flex;gap:12px;font-size:15px;line-height:1.4}.rt li>i{flex:none;width:26px;height:26px;border-radius:50%;background:var(--k);color:var(--on);font:600 13px/26px inherit;font-style:normal;text-align:center;font-size:13px;line-height:26px}.rt li b{display:block;font-weight:650}.rt li div{flex:1;min-width:0}.rt li span{color:var(--s)}'
+'.rt .how{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.rt .how figure{margin:0;border-radius:16px;background:var(--soft);padding:12px 10px 11px;text-align:center;font-size:13px;line-height:1.3;color:var(--s)}.rt .how figure b{color:var(--k);font-size:14px;margin:8px 0 2px}.rt .how svg{width:74px;height:84px}'
+'.rt .os{border:0;background:none;padding:10px 0 0;font-size:13px;font-weight:600;text-decoration:underline;text-underline-offset:3px;min-height:36px}'
+'.rt .fl{display:block;font-size:15px;font-weight:650;letter-spacing:-.02em;margin:18px 2px 8px}.rt .fl small{font-weight:450;color:var(--s);font-size:13px;margin-left:5px;letter-spacing:0}'
+'.rt .chips{display:flex;flex-wrap:wrap;gap:7px}.rt .chips button{min-height:42px;padding:0 14px;border:0;border-radius:99px;background:var(--c);box-shadow:inset 0 0 0 1px var(--l);font-size:14px;font-weight:550}.rt .chips [aria-pressed=true]{background:var(--k);color:var(--on)}'
+'#app .rt textarea,#app .rt input[type=text],.rt textarea,.rt input[type=text]{display:block;width:100%;border:0;border-radius:18px;background:var(--f);color:var(--k);box-shadow:inset 0 0 0 1px var(--l);font:450 16px/1.45 inherit;font-family:inherit;font-size:16px;padding:13px 15px;outline:none;-webkit-user-select:text;user-select:text;-webkit-appearance:none;appearance:none}'
+'.rt textarea{min-height:128px;resize:vertical}.rt textarea:focus,.rt input[type=text]:focus{box-shadow:inset 0 0 0 2px var(--k)!important}.rt ::placeholder{color:var(--s);opacity:.85}'
+'.rt .add{position:relative;display:flex;align-items:center;gap:13px;border-radius:20px;border:1.5px dashed var(--s);padding:14px 15px;cursor:pointer}.rt .add svg{width:30px;height:30px;color:var(--r)}.rt .add b{display:block;font-size:15px;font-weight:650}.rt .add span{font-size:13px;color:var(--s);line-height:1.3}.rt .add input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:0}'
+'.rt .ths{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}.rt .ths:empty{display:none}.rt .th{position:relative;aspect-ratio:3/4;border-radius:14px;overflow:hidden;background:#16181f;color:#fff}.rt .th img,.rt .th video{width:100%;height:100%;object-fit:cover;display:block}.rt .th em{position:absolute;left:6px;bottom:6px;font:600 11px inherit;font-style:normal;font-size:11px;background:#000a;border-radius:8px;padding:2px 6px}.rt .th>svg{position:absolute;left:50%;top:50%;translate:-50% -50%;width:34px;height:34px;background:#0009;border-radius:50%}'
+'.rt .th button{position:absolute;right:0;top:0;width:44px;height:44px;border:0;background:none;color:#fff;display:grid;place-items:start end;padding:5px}.rt .th button svg{width:24px;height:24px;background:#000b;border-radius:50%;padding:2px}.rt .th i{position:absolute;left:0;bottom:0;height:4px;background:#ff5742;width:var(--p,0%);transition:width .2s}'
+'.rt .err{color:var(--r);font-size:14px;font-weight:550;line-height:1.4;margin:12px 2px 0}.rt .err:empty{display:none}'
+'.rt .go{position:relative;overflow:hidden;display:block;width:100%;min-height:54px;margin-top:20px;border:0;border-radius:99px;background:var(--k);color:var(--on);font-size:17px;font-weight:650}.rt .go:disabled{cursor:default}.rt .go i{position:absolute;inset:0 auto 0 0;width:var(--p,0%);background:var(--r);opacity:.55;transition:width .25s}.rt .go span{position:relative}'
+'.rt .alt{display:block;margin:10px auto 0;border:0;background:var(--soft);border-radius:99px;min-height:46px;padding:0 20px;font-size:15px;font-weight:600}'
+'.rt .fine{font-size:12.500px;line-height:1.4;color:var(--s);text-align:center;margin:12px 6px 0}'
+'.rt .ok{text-align:center;padding:10px 0 4px}.rt .ok img{height:min(34vh,250px);display:block;margin:0 auto 10px}.night .rt .ok img{filter:brightness(.88)}.rt .ok h3{font-size:30px;letter-spacing:-.055em;line-height:1.08;margin:0 0 8px;font-weight:680}.rt .ok p{color:var(--s);font-size:15px;line-height:1.45;margin:0 auto;max-width:320px}'
+'@media(prefers-reduced-motion:no-preference){.rt .ok img{animation:rtin .6s cubic-bezier(.2,1.3,.4,1)}@keyframes rtin{from{transform:translateY(26px) scale(.92);opacity:0}}.rt .pulse{animation:rtp 1.8s ease-in-out infinite}@keyframes rtp{50%{opacity:.25}}}'
+'.rt .mine{margin-bottom:16px}.rt .mine .it{padding:13px 0;border-top:1px solid var(--l)}.rt .mine .it:first-of-type{margin-top:8px}.rt .mine .h{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;font-weight:650}.rt .mine .st{flex:none;font-size:12.5px;font-weight:600;border-radius:99px;padding:4px 10px;background:var(--soft)}.rt .mine .st.regle{background:var(--k);color:var(--on)}.rt .mine p{margin:5px 0 0;font-size:14px;line-height:1.4;color:var(--s);overflow-wrap:anywhere}.rt .mine p.re{color:var(--k)}.rt .tk{display:inline-flex;align-items:center;gap:6px;font-weight:650;color:var(--k);font-size:14px;margin-top:8px}.rt .tk .coin{width:20px;height:20px}#rtNews .it small{display:flex;justify-content:space-between;gap:8px;font-size:13px;font-weight:650;margin-bottom:6px}#rtNews .it small i{font-style:normal;font-weight:500;color:var(--s)}#rtNews .bg{text-align:center;font-size:14px;font-weight:600;margin:12px 0 0}'
+'#rtNews{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:#0b0e14a6;padding:14px 14px calc(env(safe-area-inset-bottom) + 14px)}#rtNews .sh{width:min(420px,100%);max-height:88vh;overflow:auto;background:#f6f3ed;border-radius:30px;padding:20px 20px 18px;box-shadow:0 24px 60px #0007}.night #rtNews .sh{background:#18233a}#rtNews img{display:block;height:min(24vh,170px);margin:0 auto 8px}#rtNews h3{font-size:28px;letter-spacing:-.055em;line-height:1.08;font-weight:680;margin:0 0 14px;text-align:center}#rtNews .it{background:var(--c);box-shadow:inset 0 0 0 1px var(--l);border-radius:18px;padding:13px 15px;margin-bottom:8px;font-size:15px;line-height:1.42}#rtNews .it b{display:block;font-weight:650}#rtNews .it q{display:block;color:var(--s);font-size:13.5px;margin-bottom:5px;overflow-wrap:anywhere}#rtNews .go{margin-top:12px}'
+'@media(prefers-reduced-motion:no-preference){#rtNews{animation:rtf .25s}#rtNews .sh{animation:rts .5s cubic-bezier(.2,1.15,.4,1)}@keyframes rtf{from{opacity:0}}@keyframes rts{from{transform:translateY(60px)}}}'
+'@media(max-width:350px){.rt .kinds button{font-size:12.500px}}';
function style(){ if(D.getElementById('rt-css'))return; var s=D.createElement('style'); s.id='rt-css'; s.textContent=CSS; D.head.appendChild(s); }

/* ---------- tutoriel : les bons boutons selon le téléphone ---------- */
function phone(kind,ios){ var hot='fill="var(--r)" class="pulse"',off='fill="var(--s)" opacity=".5"',shot=kind==='shot';
  return '<svg viewBox="0 0 74 84" aria-hidden="true"><rect x="16" y="3" width="42" height="78" rx="9" fill="var(--k)"/><rect x="19" y="6" width="36" height="72" rx="6.5" fill="var(--c)"/><rect x="19" y="6" width="36" height="72" rx="6.5" fill="var(--soft)"/>'
   +(ios?'<rect x="12.5" y="20" width="3" height="10" rx="1.5" '+(shot?hot:off)+'/><rect x="12.5" y="33" width="3" height="10" rx="1.5" '+off+'/><rect x="58.5" y="24" width="3" height="15" rx="1.5" '+(shot?hot:off)+'/>'
        :'<rect x="58.5" y="18" width="3" height="8" rx="1.5" '+off+'/><rect x="58.5" y="27" width="3" height="8" rx="1.5" '+(shot?hot:off)+'/><rect x="58.5" y="40" width="3" height="10" rx="1.5" '+(shot?hot:off)+'/>')
   +(shot?'<path d="M27 31v-5h5M47 31v-5h-5M27 47v5h5M47 47v5h-5" fill="none" stroke="var(--k)" stroke-width="2" stroke-linecap="round"/>'
        :'<path d="'+(ios?'M51 11 40 24':'M37 10v13')+'" stroke="var(--k)" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 4"/><circle cx="37" cy="42" r="10" fill="none" stroke="var(--k)" stroke-width="2"/><circle cx="37" cy="42" r="5.5" '+hot+'/>')+'</svg>'; }
function tuto(ios){ return '<ol><li><i>1</i><div><b>Garde une preuve</b><span>Dès que ça bugue, fais une capture. Si ça bouge, filme l\'écran.</span><div class="how">'
   +'<figure>'+phone('shot',ios)+'<b>Capture</b>'+(ios?'Bouton de droite + volume haut, en même temps':'Marche/arrêt + volume bas, en même temps')+'</figure>'
   +'<figure>'+phone('rec',ios)+'<b>Vidéo</b>'+(ios?'Glisse depuis le coin en haut à droite, puis touche le rond ●':'Glisse deux fois depuis le haut, puis « Enregistreur d\'écran »')+'</figure></div>'
   +'<button type="button" class="os">'+(ios?'J\'ai un Android':'J\'ai un iPhone')+'</button></div></li>'
   +'<li><i>2</i><div><b>Raconte en deux phrases</b><span>Ce que tu faisais, puis ce qui s\'est passé. Par exemple : « Niveau 8, j\'ai versé la fiole bleue et plus rien ne répondait. »</span></div></li>'
   +'<li><i>3</i><div><b>Ajoute ta capture et envoie</b><span>Une vidéo de 10 à 20 secondes suffit. Coupe tes notifs avant de filmer. En plein jeu, passe par Pause, puis « Signaler un bug » : ta partie t\'attend.</span></div></li></ol>'; }

/* ---------- fichiers ---------- */
var EXT={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/heic':'heic','image/heif':'heif','video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','video/3gpp':'3gp','video/x-matroska':'mkv'};
function typeOf(f){ if(EXT[f.type])return f.type; var e=(f.name.split('.').pop()||'').toLowerCase(); for(var t in EXT)if(EXT[t]===e)return t; return e==='jpeg'?'image/jpeg':e==='m4v'?'video/mp4':''; }
function shrink(f){ return new Promise(function(ok){ if(!/^image\/(jpeg|png|webp|heic|heif)$/.test(typeOf(f)))return ok(f); // captures : 2000 px de haut au plus, en JPEG léger
  var u=URL.createObjectURL(f),im=new Image(); im.onerror=function(){ URL.revokeObjectURL(u); ok(f); };
  im.onload=function(){ var s=Math.min(1,2000/Math.max(im.naturalWidth,im.naturalHeight)),c=D.createElement('canvas'); c.width=Math.round(im.naturalWidth*s); c.height=Math.round(im.naturalHeight*s);
    var x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u);
    c.toBlob(function(b){ ok(b&&b.size<f.size?new File([b],f.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):f); },'image/jpeg',.85); }; im.src=u; }); }

/* ---------- envoi ---------- */
function rpc(fn,body){ var ctl=W.AbortController?new AbortController():null,t=setTimeout(function(){ if(ctl)ctl.abort(); },20000);
  return fetch(CL.url+'/rest/v1/rpc/'+fn,{method:'POST',signal:ctl?ctl.signal:undefined,headers:{apikey:CL.key,Authorization:'Bearer '+CL.key,'Content-Type':'application/json'},body:JSON.stringify(body)})
   .then(function(r){ clearTimeout(t); return r.text().then(function(x){ var j=null; try{ j=x?JSON.parse(x):null; }catch(e){} if(!r.ok){ var er=new Error((j&&j.message)||('HTTP '+r.status)); er.http=r.status; throw er; } return j; }); },function(e){ clearTimeout(t); throw e; }); }
function upload(path,file,type,prog){ return new Promise(function(ok,ko){ var x=new XMLHttpRequest(); x.open('POST',CL.url+'/storage/v1/object/retours/'+path);
  x.setRequestHeader('apikey',CL.key); x.setRequestHeader('Authorization','Bearer '+CL.key); x.setRequestHeader('Content-Type',type); x.setRequestHeader('x-upsert','false');
  x.upload.onprogress=function(e){ if(e.lengthComputable)prog(e.loaded/e.total); };
  x.onload=function(){ if(x.status<300||/Duplicate|already exists/i.test(x.responseText))ok(); else ko(new Error('HTTP '+x.status)); }; x.onerror=x.ontimeout=function(){ ko(new Error('réseau')); }; x.send(file); }); }
function tech(game){ var st=J('awe.stats')||{},g=(st.g||{})[game]||{};
  return {v:VERSION,ua:navigator.userAgent.slice(0,300),ecran:screen.width+'x'+screen.height+' @'+(W.devicePixelRatio||1),vue:innerWidth+'x'+innerHeight,appli:!!(navigator.standalone||matchMedia('(display-mode: standalone)').matches),nuit:D.documentElement.classList.contains('night'),
    langue:navigator.language,joue_s:g.t||0,parties:g.n||0,erreurs:(J('awe.errs')||[]).filter(function(e){ return !game||e.g===game; }).slice(-5)}; }

/* ---------- écran ---------- */
var LBL={bug:{q:'Que s\'est-il passé ?',ph:'Je faisais… et là…',f:'Capture ou vidéo',send:'Envoyer le bug'},
 idee:{q:'C\'est quoi, ton idée ?',ph:'Le but du jeu, ce qu\'on fait avec le doigt, un jeu qui y ressemble…',f:'Image ou vidéo d\'exemple',send:'Envoyer mon idée'},
 message:{q:'Ton message',ph:'Une question, un avis, un mot doux…',f:'Image ou vidéo',send:'Envoyer'}};
function mount(el,o){ o=o||{}; style(); if(el._rt){ el._rt.set(o); return el._rt; }
  var dr=J('awe.retour.brouillon')||{},S={kind:o.kind||dr.kind||'bug',game:o.game||dr.game||'',freq:dr.freq||'',files:[],busy:false,id:uid(),sent:false},ios=IOS;
  el.classList.add('rt');
  el.innerHTML='<details class="box mine" hidden><summary><span class="mt"></span>'+ic('chev')+'</summary><div class="ml"></div></details><div class="form"><div class="kinds" role="group" aria-label="Type de retour">'+[['bug','Un bug'],['idee','Une idée de jeu'],['message','Un message']].map(function(k){ return '<button type="button" data-k="'+k[0]+'">'+ic(k[0])+k[1]+'</button>'; }).join('')+'</div>'
   +'<details class="box tuto"><summary>Comment signaler un bug '+ic('chev')+'</summary><div class="tt"></div></details>'
   +'<div class="gm"><div class="fl">Dans quel jeu ?</div><div class="chips gs"></div></div>'
   +'<label class="fl lq" for="rtB"></label><textarea id="rtB" maxlength="3500"></textarea>'
   +'<div class="fq"><div class="fl">Ça arrive</div><div class="chips frq"><button type="button" data-f="une">Une seule fois</button><button type="button" data-f="parfois">Parfois</button><button type="button" data-f="toujours">À chaque fois</button></div></div>'
   +'<div class="fl"><span class="lf"></span><small>jusqu\'à 4 fichiers</small></div><div class="ths"></div><label class="add">'+ic('clip')+'<div><b>Ajouter depuis le téléphone</b><span>Photo, capture ou vidéo de 50 Mo maximum</span></div><input type="file" accept="image/*,video/*" multiple aria-label="Ajouter une capture ou une vidéo"></label><div class="err fe" role="alert"></div>'
   +'<label class="fl" for="rtN">Ton prénom ou pseudo</label><input type="text" id="rtN" maxlength="40" autocomplete="nickname">'
   +'<div class="ct"><label class="fl" for="rtC">Où te répondre ?<small>facultatif</small></label><input type="text" id="rtC" maxlength="120" autocomplete="off" autocapitalize="none" placeholder="Insta, mail ou téléphone"></div>'
   +'<div class="err ge" role="alert"></div><button type="button" class="go"><i></i><span></span></button><button type="button" class="alt" hidden>Envoyer par message à la place</button>'
   +'<p class="fine">Ton modèle de téléphone et les dernières erreurs du jeu sont joints pour aider à trouver le bug.</p></div><div class="ok" hidden></div>';
  var $=function(s){ return el.querySelector(s); },all=function(s){ return [].slice.call(el.querySelectorAll(s)); };
  var B=$('#rtB'),N=$('#rtN'),CT=$('#rtC'),go=$('.go');
  B.value=dr.body||''; N.value=dr.name||C.profile().name||''; CT.value=dr.contact||'';
  $('.gs').innerHTML=C.ALL.map(function(k){ return '<button type="button" data-g="'+k+'">'+esc(C.G[k].title)+'</button>'; }).join('')+'<button type="button" data-g="accueil">L\'accueil</button>';
  function drawTuto(){ $('.tt').innerHTML=tuto(ios); $('.os').onclick=function(){ ios=!ios; drawTuto(); }; }
  drawTuto(); $('.tuto').open=!J('awe.retour.vu');
  function fresh(){ S.id=uid(); S.files.forEach(function(f){ f.done=false; f.p=0; }); }
  function draft(){ put('awe.retour.brouillon',{kind:S.kind,game:S.game,freq:S.freq,body:B.value,name:N.value,contact:CT.value}); }
  function ui(){ var L=LBL[S.kind],bug=S.kind==='bug';
    all('[data-k]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.k===S.kind); }); all('[data-g]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.g===S.game); }); all('[data-f]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.f===S.freq); });
    $('.tuto').hidden=$('.gm').hidden=$('.fq').hidden=$('.fine').hidden=!bug; $('.lq').textContent=L.q; B.placeholder=L.ph; $('.lf').textContent=L.f; if(!S.busy)$('.go span').textContent=L.send; $('.add').hidden=S.files.length>=NMAX; }
  function thumbs(){ var t=$('.ths'); t.innerHTML=''; S.files.forEach(function(f,i){ var d=D.createElement('div'); d.className='th'; d.innerHTML=(f.video?'<video muted playsinline preload="metadata" src="'+f.url+'#t=0.1"></video>'+ic('play'):'<img alt="" src="'+f.url+'">')+'<em>'+mo(f.file.size)+'</em><i></i><button type="button" aria-label="Retirer ce fichier">'+ic('x')+'</button>';
      d.querySelector('button').onclick=function(){ if(S.busy)return; URL.revokeObjectURL(f.url); S.files.splice(i,1); fresh(); thumbs(); ui(); }; f.el=d; t.appendChild(d); }); }
  el.addEventListener('click',function(e){ var b=e.target.closest('[data-k],[data-g],[data-f]'); if(!b||S.busy)return; if(b.dataset.k)S.kind=b.dataset.k; if(b.dataset.g)S.game=b.dataset.g; if(b.dataset.f)S.freq=S.freq===b.dataset.f?'':b.dataset.f; $('.ge').textContent=''; ui(); draft(); });
  [B,N,CT].forEach(function(i){ i.addEventListener('input',function(){ $('.ge').textContent=''; draft(); }); });
  $('.add input').onchange=function(){ var inp=this,L=[].slice.call(inp.files),bad=[]; inp.value=''; if(S.busy)return; $('.fe').textContent='';
    Promise.all(L.map(shrink)).then(function(R){ R.forEach(function(f){ var ty=typeOf(f); if(!ty){ bad.push('« '+f.name+' » n\'est ni une image ni une vidéo.'); return; }
        if(f.size>MAX){ bad.push('Cette vidéo pèse '+mo(f.size)+', la limite est de 50 Mo. Ouvre-la dans '+(IOS?'Photos, touche Modifier':'ta galerie, touche Modifier')+' et garde seulement les 10 à 20 secondes du bug.'); return; }
        if(S.files.length>=NMAX){ if(bad.indexOf('4 fichiers maximum.')<0)bad.push('4 fichiers maximum.'); return; }
        S.files.push({file:f,type:ty,video:/^video/.test(ty),url:URL.createObjectURL(f),done:false}); fresh(); });
      $('.fe').textContent=bad.join(' '); thumbs(); ui(); }); };
  function fail(m,f){ $('.ge').textContent=m; if(f)f.focus(); }
  function busy(b){ S.busy=b; go.disabled=b; [B,N,CT].forEach(function(i){ i.disabled=b; }); $('.add input').disabled=b; if(!b){ go.style.setProperty('--p','0%'); ui(); } }
  function prog(){ var tot=0,n=0; S.files.forEach(function(f){ tot+=f.file.size; n+=f.file.size*(f.done?1:(f.p||0)); if(f.el)f.el.style.setProperty('--p',(f.done?100:(f.p||0)*100)+'%'); }); var p=tot?Math.round(n/tot*100):100; go.style.setProperty('--p',p+'%'); $('.go span').textContent=tot?'Envoi… '+p+' %':'Envoi…'; }
  function text(){ return B.value.trim(); }
  go.onclick=function(){ if(S.busy)return; $('.ge').textContent=''; $('.alt').hidden=true;
    if(S.kind==='bug'&&!S.game){ fail('Choisis le jeu concerné.'); $('.gm').scrollIntoView({block:'center',behavior:'smooth'}); return; }
    if(text().length<3){ fail(S.kind==='bug'?'Raconte en une phrase ce qui s\'est passé.':'Écris quelques mots avant d\'envoyer.',B); return; }
    if(!N.value.trim()){ fail('Mets ton prénom, pour savoir à qui répondre.',N); return; }
    busy(true); prog(); var bug=S.kind==='bug';
    rpc('submit_report',{p_id:S.id,p_kind:S.kind,p_game:bug?S.game:'',p_name:N.value.trim(),p_contact:CT.value.trim(),p_body:text(),p_freq:bug?S.freq:'',p_files:S.files.map(function(f){ return {n:f.file.name.slice(0,80),t:f.type,s:f.file.size}; }),p_tech:tech(bug?S.game:''),p_player:C.profile().id})
    .then(function(){ var L=J('awe.retour.ids')||[]; if(L.indexOf(S.id)<0)put('awe.retour.ids',L.concat(S.id).slice(-60)); return S.files.reduce(function(p,f,i){ return p.then(function(){ if(f.done)return; return upload(S.id+'/'+i+'.'+EXT[f.type],f.file,f.type,function(x){ f.p=x; prog(); }).then(function(){ f.done=true; prog(); }); }); },Promise.resolve()); })
    .then(done,function(e){ busy(false); var m=/trop de retours/.test(e.message)?'Tu as déjà envoyé beaucoup de retours. Réessaie dans une heure.':navigator.onLine===false?'Pas de réseau. Ton texte est gardé, réessaie quand tu es connecté.':'L\'envoi n\'a pas abouti. Ton texte et tes fichiers sont toujours là : réessaie.';
      fail(m); $('.alt').hidden=!navigator.share; }); };
  $('.alt').onclick=function(){ var d={text:'[AWE Games · '+({bug:'Bug',idee:'Idée',message:'Message'})[S.kind]+(S.kind==='bug'&&S.game?' · '+(C.G[S.game]?C.G[S.game].title:'Accueil'):'')+'] '+text()},F=S.files.map(function(f){ return f.file; }); try{ if(F.length&&navigator.canShare&&navigator.canShare({files:F}))d.files=F; }catch(e){} navigator.share(d).catch(function(){}); };
  function done(){ var k=S.kind; busy(false); put('awe.retour.vu',1); put('awe.retour.rappel',{t:Date.now(),d:5}); try{ localStorage.removeItem('awe.retour.brouillon'); }catch(e){} S.files.forEach(function(f){ URL.revokeObjectURL(f.url); });
    $('.form').hidden=true; var ok=$('.ok'); ok.hidden=false; ok.innerHTML='<img alt="" src="'+(o.root||'')+'img/awe-merci.webp"><h3>'+(k==='bug'?'Bien reçu, merci !':k==='idee'?'Idée notée, merci !':'Message envoyé !')+'</h3><p>'+(k==='bug'?'Le bug est dans la pile. S\'il est confirmé, tu gagnes des jetons AWE. Tu verras la réponse ici, à l\'ouverture de l\'appli.':k==='idee'?'Elle rejoint la liste des idées à étudier. Tu verras la réponse ici, à l\'ouverture de l\'appli.':'Il est bien arrivé.')+'</p>'+'<p class="okr" data-id="'+S.id+'" style="margin-top:10px;font-weight:650;color:var(--k)"></p>'+(o.onClose?'<button type="button" class="go bk"><span>Reprendre ma partie</span></button>':'')+'<button type="button" class="alt ag">Envoyer un autre retour</button>';
    list(); var bk=$('.bk'); if(bk)bk.onclick=o.onClose; $('.ag').onclick=reset; var sc=el.closest('#sc'); if(sc)sc.scrollTop=0; else scrollTo(0,0); }
  function reset(){ S.files=[]; S.id=uid(); S.freq=''; B.value=''; thumbs(); $('.tuto').open=false; $('.ok').hidden=true; $('.form').hidden=false; ui(); }
  B.addEventListener('change',function(){ if(!S.busy)fresh(); }); // texte modifié après un échec : nouveau retour
  function list(){ mine().then(function(L){ var m=$('.mine'); m.hidden=!L.length; if(!L.length)return; $('.mt').textContent='Tes retours · '+L.length;
    $('.ml').innerHTML=L.map(function(r){ return '<div class="it"><div class="h"><span>'+about(r)+'</span><span class="st '+esc(r.status)+'">'+etat(r)+'</span></div><p>'+esc(r.body)+'</p>'+(r.replied_at?'<p class="re">'+esc(answer(r))+'</p>':'')+(r.jetons>0?coins(r.jetons):'')+'</div>'; }).join(''); if(L.some(function(r){ return r.neuf; })){ m.open=true; seen(); gains(); } var last=$('.okr'); if(last){ var me=L.filter(function(r){ return r.id===last.dataset.id; })[0]; if(me)last.textContent='Ta référence : '+ref(me); } },function(){}); }
  list(); ui(); var api={set:function(p){ list(); if(S.busy)return; if(p.kind)S.kind=p.kind; if(p.game)S.game=p.game; ui(); }}; el._rt=api; return api; }

/* ---------- suivi : ce que deviennent les retours du joueur (supabase/suivi.sql) ---------- */
var ETAT={nouveau:'Reçu',encours:'En cours',regle:'Réglé',ecarte:'Pas retenu'};
function who(){ var p=C.profile(); return {p_id:p.id,p_secret:p.secret,p_ids:J('awe.retour.ids')||[]}; }
function sent(){ return !!(J('awe.retour.vu')||(J('awe.retour.ids')||[]).length); }
function mine(){ return sent()?rpc('my_reports',who()).then(function(L){ return L||[]; }):Promise.resolve([]); }
function seen(){ return rpc('my_reports_seen',who()).catch(function(){}); }
ETAT.idee={regle:'Retenue',ecarte:'Pas retenue'}; function etat(r){ return (r.kind==='idee'&&ETAT.idee[r.status])||ETAT[r.status]||'Reçu'; }
function ref(r){ return ({bug:'BUG-',idee:'IDÉE-',message:'MSG-'})[r.kind]+r.num; }
function about(r){ return ref(r)+(r.kind==='idee'?' · Ton idée':r.kind==='message'?' · Ton message':' · '+esc(C.G[r.game]?C.G[r.game].title:'Accueil')); }
var COIN='<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.500" fill="#e2432b"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#ffb9a8" stroke-width="1.3"/><path d="M8.300 16 11.200 8h1.600l2.900 8M9.600 13.300h4.800" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'; function coins(n){ return '<span class="tk">'+COIN+'+'+n+' jetons AWE</span>'; }
/* jetons gagnés et bugs confirmés : total tenu par la base, copie sur le téléphone pour le Vestiaire et le badge */
function gains(){ return sent()?rpc('my_gains',who()).then(function(g){ if(g&&g.j>=0){ put('awe.gains',{j:g.j|0,bugs:g.bugs|0}); D.dispatchEvent(new CustomEvent('awe:gains')); } },function(){}):Promise.resolve(); }
function answer(r){ return r.reply||(r.status==='ecarte'?'On ne l\'a pas retenu cette fois, mais merci d\'y avoir pensé.':r.kind==='idee'?'Ton idée est retenue.':r.kind==='bug'?'C\'est corrigé'+(r.version?' dans la v'+r.version:'')+'.':'C\'est pris en compte.'); }
/* à l'ouverture de l'accueil : une seule fois par réponse. Renvoie le nombre de réponses nouvelles. */
function news(o){ var had=(J('awe.gains')||{}).bugs|0; return Promise.all([mine(),gains()]).then(function(A){ var L=A[0],won=!had&&((J('awe.gains')||{}).bugs|0)>0,N=L.filter(function(r){ return r.neuf; }).slice(0,4); if(!N.length)return 0; style();
  (function pop(){ if(!o.ready())return void setTimeout(pop,1500); var good=N.some(function(r){ return r.status==='regle'; }),jet=N.reduce(function(a,r){ return a+(r.jetons|0); },0),n=(N[0].name||'').trim(),back=D.activeElement,d=D.createElement('div'); d.id='rtNews'; d.className='rt'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true'); d.setAttribute('aria-labelledby','rtNewsT');
    d.innerHTML='<div class="sh"><img alt="" src="img/awe-merci.webp"><h3 id="rtNewsT">'+(good?'Merci':'Des nouvelles')+(n?(good?' ':', ')+esc(n):'')+(good?' !':'')+'</h3>'+N.map(function(r){ return '<div class="it"><small>'+about(r)+'<i>'+etat(r)+'</i></small><q>'+esc(r.body.length>90?r.body.slice(0,88)+'…':r.body)+'</q><b>'+esc(answer(r))+'</b>'+(r.jetons>0?coins(r.jetons):'')+'</div>'; }).join('')+(won?'<p class="bg">Nouveau succès : Chasseur de bugs</p>':'')+'<button type="button" class="go"><span>'+(good?'Super':'D\'accord')+'</span></button><button type="button" class="alt">'+(jet&&o.shop?'Dépenser au Vestiaire':'Voir mes retours')+'</button></div>';
    function close(){ removeEventListener('keydown',key); d.remove(); if(back&&back.focus)back.focus({preventScroll:true}); seen(); } function key(e){ if(e.key==='Escape')close(); else if(e.key==='Tab'){ var B=d.querySelectorAll('button'),i=D.activeElement===B[0]?1:0; e.preventDefault(); B[i].focus(); } }
    d.querySelector('.go').onclick=close; d.querySelector('.alt').onclick=function(){ close(); if(jet&&o.shop)o.shop(); else o.open(); }; d.addEventListener('click',function(e){ if(e.target===d)close(); }); addEventListener('keydown',key); D.body.appendChild(d); d.querySelector('.go').focus({preventScroll:true}); })();
  return N.length; }).catch(function(){ return 0; }); }

/* ---------- rappel régulier sur l'accueil : au plus un tous les 3 jours, plus espacé si on le ferme ---------- */
function due(){ var st=J('awe.stats')||{},n=0; for(var k in st.g||{})n+=(st.g[k].n||0); var r=J('awe.retour.rappel'); if(n<3)return false; return !r||Date.now()-r.t>(r.d||3)*864e5; }
function later(d){ put('awe.retour.rappel',{t:Date.now(),d:d}); }
W.AWERetours={news:news,answer:answer,ref:ref,gains:gains,COIN:COIN,mount:mount,due:due,later:later,rpc:rpc,version:VERSION};
})();
