/* Pas net : le lien avec la base. Toute la partie vit dans supabase/contretype.sql ; ici, on demande SA vue et on envoie des gestes.
   Le temps réel ne transporte aucun contenu : juste « ça a changé », et chaque téléphone relit sa propre vue. */
(function(){
'use strict';
const CL={url:'https://flionnmzsnhqkeluhwxn.supabase.co',key:'sb_publishable_xESQuHB_cXT9RWQjDYcltA_RHCRxAw4'}; // clé publique, faite pour être ici
const W=window,CLE='contretype.salle';
let S=lis(),V=null,ecart=0,ch=null,sb=null,relie=false,tPoll=0,enCours=null,encore=false,rate=0,surVue=()=>{},surPerte=()=>{};
function lis(){ try{ const s=JSON.parse(localStorage.getItem(CLE)); return s&&s.jeton?s:null; }catch(e){ return null; } }
function garde(){ try{ S?localStorage.setItem(CLE,JSON.stringify(S)):localStorage.removeItem(CLE); }catch(e){} }
function jeton(){ const a=crypto.getRandomValues(new Uint8Array(24)); return Array.from(a,b=>b.toString(16).padStart(2,'0')).join(''); }
async function rpc(fn,body,ms=12000){ if(!CL.url)throw new Error('off'); const ab=new AbortController(),t=setTimeout(()=>ab.abort(),ms);
  try{ const r=await fetch(CL.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:CL.key,Authorization:'Bearer '+CL.key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:ab.signal}); if(!r.ok)throw new Error('HTTP '+r.status); return await r.json(); }finally{ clearTimeout(t); } }

/* une vue plus ancienne que celle affichée est ignorée : les réponses peuvent se croiser */
function recoit(v,t0){ if(!v)return v; if(v.err){ if(v.err==='fermee'||v.err==='dehors'){ const e=v.err; quitte(); surPerte(e); } return v; }
  if(!v.ok||!v.phase||!S)return v; const t=Date.now(); if(!V||t-t0<900)ecart=v.heure-(t0+t)/2; if(V&&V.code===v.code&&v.heure<V.heure)return v; V=v; rate=0; surVue(v); return v; }
function voir(){ if(!S||!S.code)return Promise.resolve(null); if(enCours){ encore=true; return enCours; } const t0=Date.now(),c=S.code;
  enCours=rpc('ct_voir',{p_code:c,p_jeton:S.jeton},8000).then(v=>{ if(S&&S.code===c)recoit(v,t0); return v; },()=>{ if(++rate===2)surPerte('reseau'); return null; }).finally(()=>{ enCours=null; if(encore){ encore=false; voir(); } else plan(); }); return enCours; }
/* filet de sécurité : même sans temps réel, on relit souvent. Sert aussi à dire « je suis là ». */
function plan(){ clearTimeout(tPoll); if(!S||!S.code||document.hidden)return; let d=rate?2500:relie?5000:2000; if(V&&V.fin){ const r=V.fin-heure()+180; if(r>0&&r<d)d=r; else if(r<=0)d=Math.min(d,1000); } tPoll=setTimeout(voir,Math.max(120,d)); }
async function agir(quoi,p,cle){ if(!S||!S.code)return null; const c=S.code,b={p_code:c,p_jeton:S.jeton,p_quoi:quoi,p_cle:cle||(V&&V.cle)||'',p:p||{}},t0=Date.now(); let v=null;
  for(let i=0;i<3&&!v;i++){ try{ v=await rpc('ct_agir',b); }catch(e){ if(i===2){ surPerte('reseau'); return null; } await new Promise(r=>setTimeout(r,500*(i+1))); } }
  signale(); if(S&&S.code===c&&!v.sorti)recoit(v,t0); plan(); return v; }
function signale(){ if(ch&&relie)try{ ch.send({type:'broadcast',event:'maj',payload:{}}); }catch(e){} }

function biblio(){ return new Promise((ok,ko)=>{ if(W.supabase)return ok(); const s=document.createElement('script'); s.src='../petitbac/supabase.js'; s.onload=ok; s.onerror=ko; document.head.appendChild(s); }); }
async function branche(){ if(!S||!S.code||ch||!CL.url)return; const c=S.code; try{ await biblio(); if(!S||S.code!==c||ch)return; sb=sb||W.supabase.createClient(CL.url,CL.key,{auth:{persistSession:false}});
    ch=sb.channel('contretype-'+c,{config:{broadcast:{self:false}}}); ch.on('broadcast',{event:'maj'},()=>voir()); ch.subscribe(st=>{ relie=st==='SUBSCRIBED'; if(relie){ signale(); voir(); } }); }catch(e){} }
function debranche(){ if(ch){ try{ sb.removeChannel(ch); }catch(e){} } ch=null; relie=false; }

async function entre(code,moi,reglages){ const s=S&&!S.code&&S.pour===(code||'')?S:{jeton:jeton(),pour:code||''}; S=s; garde(); const t0=Date.now(),b={p_jeton:s.jeton,p_nom:moi.nom,p_avatar:moi.avatar|0,p_portrait:moi.portrait||null,p_tutos:moi.tutos||[]}; let v;
  try{ v=code?await rpc('ct_rejoindre',{p_code:code,...b}):await rpc('ct_creer',{...b,p_reglages:reglages||{}}); }catch(e){ return {err:'reseau'}; } // le même jeton sera renvoyé : jamais deux salles
  if(v.err){ S=null; garde(); return v; } S={code:v.code,jeton:s.jeton}; V=null; garde(); recoit(v,t0); branche(); plan(); setTimeout(signale,900); return v; }
function reprend(){ if(!S||!S.code)return Promise.resolve(null); branche(); return voir(); }
function quitte(){ clearTimeout(tPoll); debranche(); S=null; V=null; garde(); portraits.clear(); attente.clear(); }
async function sort(){ const a=S&&S.code?agir('sortir'):null; if(a)await Promise.race([a,new Promise(r=>setTimeout(r,2500))]); quitte(); }

/* selfies : gardés en mémoire vive seulement, jamais écrits sur le téléphone */
const portraits=new Map(),attente=new Map();
function portrait(j){ if(!j||!j.ph)return null; const k=j.n+'.'+j.ph; if(portraits.has(k))return portraits.get(k); if(!attente.has(k)&&S&&S.code)attente.set(k,rpc('ct_portrait',{p_code:S.code,p_jeton:S.jeton,p_num:j.n}).then(r=>{ if(r&&r.p&&/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(r.p)){ portraits.set(k,r.p); if(V)surVue(V,true); } },()=>setTimeout(()=>attente.delete(k),3000))); return null; }

const heure=()=>Date.now()+ecart;
document.addEventListener('visibilitychange',()=>{ if(document.hidden)clearTimeout(tPoll); else if(S&&S.code){ if(!relie){ debranche(); branche(); } voir(); } });
addEventListener('online',()=>voir()); addEventListener('pageshow',e=>{ if(e.persisted)voir(); });
W.Salle={entre,reprend,voir,agir,sort,quitte,portrait,heure,en:()=>!!(S&&S.code),dispo:()=>!!CL.url,get code(){ return S&&S.code; },get v(){ return V; },get relie(){ return relie; },ecoute(a,b){ surVue=a; surPerte=b; }};
})();
