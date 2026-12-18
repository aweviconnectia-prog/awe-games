// Quai Pop : moteur de règles déterministe et pur, et solveur.
// Aucune dépendance au rendu, au temps ou au hasard : un état + un identifiant de bus → un nouvel état + une liste d'événements.
// Utilisé tel quel par le jeu, par le solveur (indices) et par les tests Node.
(function(root){
'use strict';

const DIR={E:[1,0],O:[-1,0],S:[0,1],N:[0,-1]};
const DIR_NAME={E:'est',O:'ouest',S:'sud',N:'nord'};
const CAPACITY={2:4,3:6}, SCALE=6;

// ---------- géométrie ----------
function footprint(b){ const [x,y,d,len]=b, out=[];
  for(let i=0;i<len;i++) out.push(d==='E'||d==='O'?[x+i,y]:[x,y+i]); return out; }
function noseCell(b){ const [x,y,d,len]=b;
  return d==='E'?[x+len-1,y]:d==='S'?[x,y+len-1]:[x,y]; }
// Cases balayées depuis celle juste devant le nez jusqu'au bord inclus.
function rayCells(b,W,H){ const [dx,dy]=DIR[b[2]]; let [x,y]=noseCell(b); const out=[];
  for(;;){ x+=dx; y+=dy; if(x<0||y<0||x>=W||y>=H) break; out.push([x,y]); } return out; }

// ---------- validation du schéma ----------
function validateLevel(l, COLORS){
  const err=[], C=COLORS||{T:1,J:1,C:1,V:1,G:1,B:1};
  const t=(c,m)=>{ if(!c) err.push('niveau '+l.id+' : '+m); };
  t(Number.isInteger(l.id)&&l.id>=1&&l.id<=20,'id invalide');
  t(typeof l.title==='string'&&l.title.length>0,'titre manquant');
  t(['riviera','sakura','alpes','neon'].includes(l.world),'monde inconnu');
  t(typeof l.finale==='boolean','finale non booléen');
  t(Array.isArray(l.grid)&&l.grid.length===2&&l.grid.every(v=>Number.isInteger(v)&&v>0),'grille invalide');
  const [W,H]=l.grid;
  t(l.bays===(l.id<=5?3:4),'nombre de places inattendu');
  const occ=new Map(); const cap={}, need={};
  l.buses.forEach((b,i)=>{
    t(Array.isArray(b)&&b.length===5,'bus '+i+' mal formé');
    const [x,y,d,len,c]=b;
    t(Number.isInteger(x)&&Number.isInteger(y),'bus '+i+' coordonnées');
    t(d in DIR,'bus '+i+' orientation '+d);
    t(len===2||len===3,'bus '+i+' longueur '+len);
    t(c in C,'bus '+i+' couleur '+c);
    for(const [cx,cy] of footprint(b)){
      t(cx>=0&&cy>=0&&cx<W&&cy<H,'bus '+i+' hors grille');
      const k=cx+','+cy; t(!occ.has(k),'bus '+i+' chevauche le bus '+occ.get(k)); occ.set(k,i); }
    cap[c]=(cap[c]||0)+(CAPACITY[len]||0); });
  let sum=0;
  l.queue.forEach((g,j)=>{ t(Array.isArray(g)&&g.length===2&&(g[0] in C)&&Number.isInteger(g[1])&&g[1]>0,'groupe '+j+' invalide');
    need[g[0]]=(need[g[0]]||0)+g[1]; sum+=g[1]; });
  t(sum===l.passengers,'somme des groupes '+sum+' ≠ passengers '+l.passengers);
  const capTot=Object.values(cap).reduce((a,b)=>a+b,0);
  t(capTot===l.passengers,'capacité totale '+capTot+' ≠ passengers '+l.passengers);
  for(const c of new Set([...Object.keys(cap),...Object.keys(need)])) t((cap[c]||0)===(need[c]||0),'couleur '+c+' : places '+(cap[c]||0)+' ≠ voyageurs '+(need[c]||0));
  t(Array.isArray(l.solution)&&l.solution.length===l.buses.length&&new Set(l.solution).size===l.buses.length&&l.solution.every(v=>Number.isInteger(v)&&v>=0&&v<l.buses.length),'solution : identifiants invalides');
  t(Number.isInteger(l.minBays)&&l.minBays>=1&&l.minBays<=l.bays,'minBays invalide');
  return err;
}

// ---------- préparation d'un niveau ----------
// Précalcule empreintes, rayons, identifiants bloquants par rayon (ordonnés par distance) et la file aplatie.
function prepare(level, opts){
  opts=opts||{};
  const [W,H]=level.grid, n=level.buses.length;
  if(n>31) throw new Error('31 bus au plus par niveau');
  const owner=new Int16Array(W*H).fill(-1);
  level.buses.forEach((b,i)=>footprint(b).forEach(([x,y])=>owner[y*W+x]=i));
  const buses=level.buses.map((b,i)=>{
    const ray=rayCells(b,W,H), blockers=[]; let bmask=0;
    for(const [x,y] of ray){ const o=owner[y*W+x]; if(o>=0&&!blockers.some(q=>q.id===o)){ blockers.push({id:o,cell:[x,y]}); bmask|=(1<<o); } }
    return {id:i,x:b[0],y:b[1],dir:b[2],len:b[3],color:b[4],cap:CAPACITY[b[3]],cells:footprint(b),nose:noseCell(b),ray,blockers,bmask:bmask>>>0};
  });
  // Règle « boucle » : chaque voyageur du niveau compte pour SCALE personnes (bus de 16 et 24 places).
  // `loop` personnes tournent dans la boucle ; les suivantes attendent dans les bras, dans l'ordre de la file.
  const scale=opts.scale||SCALE;
  for(const b of buses) b.cap*=scale;
  const queue=[]; for(const [c,k] of level.queue) for(let j=0;j<k*scale;j++) queue.push(c);
  const groupEnds=[]; let acc=0; for(const [,k] of level.queue){ acc+=k*scale; groupEnds.push(acc); }
  const loop=Math.min(queue.length,opts.loop||level.loop||64);
  return {level,W,H,n,buses,queue,groupEnds,total:queue.length,scale,loop,solution:opts.solution||level.solutionLoop||level.solution,
    bays:opts.bays!=null?opts.bays:level.bays,full:n===31?0x7fffffff:((1<<n)-1)>>>0};
}

// ---------- état ----------
// slots[i] : couleur de la personne à la place i de la boucle, ou null. pos : nombre de personnes déjà entrées dans la boucle.
function initial(P){ const slots=new Array(P.loop).fill(null); for(let i=0;i<P.loop;i++) slots[i]=P.queue[i];
  return {mask:P.full,pos:P.loop,slots,dock:new Array(P.bays).fill(null),arr:0,boarded:0,status:'play',reason:null}; }
function clone(s){ return {mask:s.mask,pos:s.pos,slots:s.slots.slice(),dock:s.dock.map(d=>d?{id:d.id,load:d.load,arr:d.arr}:null),arr:s.arr,boarded:s.boarded,status:s.status,reason:s.reason}; }
const has=(s,id)=>((s.mask>>>id)&1)===1;
function freeSlot(s){ return s.dock.indexOf(null); }
function isClear(P,s,id){ return (P.buses[id].bmask & s.mask)===0; }
function firstObstacle(P,s,id){ for(const b of P.buses[id].blockers) if(has(s,b.id)) return b; return null; }
function legalMoves(P,s){ if(s.status!=='play'||freeSlot(s)<0) return [];
  const out=[]; for(let i=0;i<P.n;i++) if(has(s,i)&&isClear(P,s,i)) out.push(i); return out; }
function loopCounts(s){ const c={}; for(const x of s.slots) if(x) c[x]=(c[x]||0)+1; return c; }
function waiting(P,s){ return P.total-s.boarded; }

// Tant que quelque chose bouge : chaque bus à quai (le plus ancien d'abord) prend les personnes de sa couleur présentes
// dans la boucle, les bus pleins partent, puis les places libérées se remplissent depuis les bras, dans l'ordre de la file.
function cascade(P,s,ev){
  for(;;){ let changed=false;
    const order=[]; for(let k=0;k<s.dock.length;k++) if(s.dock[k]) order.push(k); order.sort((a,b)=>s.dock[a].arr-s.dock[b].arr);
    for(const k of order){ const d=s.dock[k], b=P.buses[d.id], need=b.cap-d.load, idx=[];
      for(let i=0;i<s.slots.length&&idx.length<need;i++) if(s.slots[i]===b.color) idx.push(i);
      if(!idx.length) continue;
      for(const i of idx) s.slots[i]=null; d.load+=idx.length; s.boarded+=idx.length; changed=true;
      if(ev) ev.push({type:'take',id:d.id,slot:k,color:b.color,idx,load:d.load,cap:b.cap});
      if(d.load===b.cap){ s.dock[k]=null; if(ev) ev.push({type:'depart',id:d.id,slot:k}); } }
    if(s.pos<P.total){ const items=[];
      for(let i=0;i<s.slots.length&&s.pos<P.total;i++) if(s.slots[i]===null){ s.slots[i]=P.queue[s.pos]; items.push([i,s.slots[i]]); s.pos++; }
      if(items.length){ changed=true; if(ev) ev.push({type:'refill',items,pos:s.pos}); } }
    if(!changed) break; }
}
function evaluate(P,s){
  if(s.mask===0&&s.boarded===P.total&&s.dock.every(d=>!d)){ s.status='won'; s.reason=null; return; }
  if(freeSlot(s)<0){ s.status='lost'; s.reason='full'; return; }
  for(let i=0;i<P.n;i++) if(has(s,i)&&isClear(P,s,i)){ s.status='play'; s.reason=null; return; }
  s.status='lost'; s.reason='stuck';
}

// Un coup : sortie demandée du bus `id`. Ne modifie jamais `s`.
function apply(P,s,id,withEvents){
  const ev=withEvents===false?null:[];
  if(s.status!=='play') return {ok:false,reason:'over',state:s,events:[]};
  if(!(id>=0&&id<P.n)||!has(s,id)) return {ok:false,reason:'absent',state:s,events:[]};
  const ob=firstObstacle(P,s,id);
  if(ob) return {ok:false,reason:'blocked',state:s,events:[{type:'blocked',id,blocker:ob.id,cell:ob.cell}]};
  const slot=freeSlot(s);
  if(slot<0) return {ok:false,reason:'noBay',state:s,events:[]};
  const t=clone(s);
  t.mask=(t.mask & ~(1<<id))>>>0;
  t.dock[slot]={id,load:0,arr:t.arr++};
  if(ev) ev.push({type:'exit',id,slot,dir:P.buses[id].dir});
  cascade(P,t,ev);
  evaluate(P,t);
  if(ev) ev.push({type:t.status==='won'?'win':t.status==='lost'?'lose':'stable',reason:t.reason});
  return {ok:true,state:t,events:ev||[]};
}

// Rejoue une liste de sorties depuis le début. S'arrête au premier coup illégal (données corrompues).
function replay(P,moves){
  let s=initial(P); const states=[s], ok=[];
  for(const id of moves||[]){ const r=apply(P,s,id,false); if(!r.ok) break; s=r.state; states.push(s); ok.push(id); }
  return {state:s,states,moves:ok,complete:ok.length===(moves||[]).length};
}
function boardedCount(s){ return s.boarded; }

// ---------- solveur ----------
function key(s){ let k=s.mask+'|'+s.pos; const d=s.dock.filter(Boolean).sort((a,b)=>a.arr-b.arr);
  for(const x of d) k+='|'+x.id+':'+x.load; return k; }
// Recherche en profondeur, mémoïsation des états sans issue.
// Renvoie {status:'win',path} | {status:'none'} | {status:'budget'}.
function solve(P,s,opts){
  opts=opts||{}; const budget=opts.budget||Infinity, dead=opts.dead||new Set();
  let nodes=0, out=false; const path=[];
  function dfs(st){
    if(st.status==='won') return true;
    if(st.status!=='play') return false;
    const k=key(st); if(dead.has(k)) return false;
    if(++nodes>budget){ out=true; return false; }
    const lc=loopCounts(st), mv=legalMoves(P,st);   // d'abord les bus dont la couleur est la plus présente dans la boucle
    mv.sort((a,b)=>(lc[P.buses[b].color]||0)-(lc[P.buses[a].color]||0));
    for(const id of mv){ const r=apply(P,st,id,false); path.push(id);
      if(dfs(r.state)) return true; path.pop(); if(out) return false; }
    dead.add(k); return false;
  }
  const win=dfs(s);
  if(win) return {status:'win',path:path.slice(),nodes};
  return {status:out?'budget':'none',nodes};
}

// Indice : si l'historique est un préfixe exact de la solution témoin, son coup suivant ; sinon recherche depuis l'état réel.
function hint(P,s,history,opts){
  const sol=P.solution;
  if(s.status!=='play') return {status:s.status==='won'?'won':'none'};
  if(history.length<sol.length&&history.every((v,i)=>v===sol[i])) return {status:'win',id:sol[history.length],source:'solution'};
  const r=solve(P,s,opts);
  if(r.status==='win') return {status:'win',id:r.path[0],source:'search',path:r.path};
  return r;
}
// Longueur du plus long préfixe commun entre l'historique et la solution témoin.
function solutionPrefix(P,history){ const sol=P.solution; let k=0; while(k<history.length&&k<sol.length&&history[k]===sol[k]) k++; return k; }

const api={DIR,DIR_NAME,CAPACITY,footprint,noseCell,rayCells,validateLevel,prepare,initial,clone,has,freeSlot,isClear,firstObstacle,
  legalMoves,loopCounts,waiting,SCALE,apply,replay,boardedCount,key,solve,hint,solutionPrefix};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.QP_ENGINE=api;
})(typeof self!=='undefined'?self:this);
