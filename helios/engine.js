/* AWE Flipper — moteur commun : physique, règles, missions. Aucun affichage (testable seul dans Node).
   Repère : x 0→100 vers la droite, y 0→190 vers le joueur. Chaque table (tables.js) décrit son plan et ses mécanismes. */
(function(root){
'use strict';
const R=2.4, G=205, VMAX=440, DT=1/960, PI=Math.PI;
const mir=p=>p.map(q=>[95-q[0],q[1]].concat(q.slice(2)));
const ARC=[]; for(let i=0;i<=48;i++){ const a=PI+i/48*PI; ARC.push([51+47*Math.cos(a),51+47*Math.sin(a)]); }
const INL=[[12,136],[12,148],[27,157.6]], INR=mir(INL);
const SL=[[20,128],[20,143.5],[29.5,149.6]], SR=mir(SL);
const REST=28*PI/180, UP=-29*PI/180, FL=16, FLIP=[{x:28,y:160,side:1},{x:67,y:160,side:-1}];
/* pièces de plan réutilisables */
const K={
  bankL:[[4,51],[4,86],[9.5,95],[9.5,119],[4,128],[4,186]], standL:[[4,51],[4,98],[9.5,107],[9.5,121],[4,129],[4,186]],
  standR:[[91,98],[85.5,107],[85.5,121],[91,129]], bankR:[[91,86],[85.5,95],[85.5,119],[91,128]],
  guideL:[[14.5,43],[12.4,50],[12,58],[12,82]], guideR:[[80.5,43],[82.6,50],[83,58],[83,82]],
  rampR:[[64,101],[69.5,90],[72,64],[76.5,58],[82,64],[84,98]], boxR:[69,83.5], boxL:[11.5,26],
  hairR:[[76.5,90,0],[76.5,82,3],[76.5,72,8],[77,62,12.5],[79,54,14.5],[82.4,51,15],[85.6,54,14.8],[87,62,14.2],[87.2,80,12.4],[86.8,98,10.4],[84.5,114,8.2],[80.5,125,6],[79,133,3.2]],
  dropsL:[0,1,2,3].map(i=>[10.6,97+i*5.6,10.6,101.4+i*5.6]), dropsR:[0,1,2,3].map(i=>[84.4,97+i*5.6,84.4,101.4+i*5.6]),
  stR:[0,1,2].map(i=>[84.6,108.2+i*4.4,84.6,111.4+i*4.4]), stL:[0,1,2].map(i=>[10.4,108.2+i*4.4,10.4,111.4+i*4.4])};
K.rampL=mir(K.rampR); K.hairL=mir(K.hairR);
const RANKS=['Étincelle','Braise','Lueur','Flamme','Brasier','Aurore','Astre','Géante','Supernova','Légende'];

function railOf(RP){ const out=[],n=RP.length,c=(a,b,d,e,t)=>.5*((2*b)+(-a+d)*t+(2*a-5*b+4*d-e)*t*t+(-a+3*b-3*d+e)*t*t*t); let s=0,prev=null;
  for(let i=0;i<n-1;i++)for(let j=0;j<(i===n-2?17:16);j++){ const t=j/16,A=RP[Math.max(0,i-1)],B=RP[i],C=RP[i+1],D=RP[Math.min(n-1,i+2)],p=[0,1,2].map(k=>c(A[k],B[k],C[k],D[k],t)); if(prev)s+=Math.hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2]); out.push({x:p[0],y:p[1],h:Math.max(0,p[2]),s}); prev=p; }
  return {L:s,at(s){ let a=0,b=out.length-1; while(b-a>1){ const m=(a+b)>>1; if(out[m].s<=s)a=m; else b=m; } const P=out[a],Q=out[b],d=Q.s-P.s||1,t=(s-P.s)/d; return {x:P.x+(Q.x-P.x)*t,y:P.y+(Q.y-P.y)*t,h:P.h+(Q.h-P.h)*t,dy:(Q.y-P.y)/d,dh:(Q.h-P.h)/d,dx:(Q.x-P.x)/d}; }}; }

/* plan + murs communs (arc, couloir de lancement, tringles, flippers) */
function compile(T){ if(T.W)return T; const W=T.W=[],seg=(ax,ay,bx,by,o)=>W.push(Object.assign({ax,ay,bx,by,r:.5,e:.42,k:'wall'},o)),poly=(p,o)=>{ for(let i=0;i<p.length-1;i++)seg(...p[i],...p[i+1],o); };
  poly(ARC,{e:.2}); poly(INL,{e:.25}); poly(INR,{e:.25}); seg(98,51,98,186,{e:.2}); seg(91,50,91,186,{e:.2}); seg(91,50,95.5,36,{k:'gate'});
  T.walls.forEach(p=>poly(p)); (T.extra||[]).forEach(p=>seg(...p.s,p.o));
  if(T.lanes)T.lanes.posts.forEach(x=>seg(x,T.lanes.y-3.5,x,T.lanes.y+3,{r:.6}));
  [SL,SR].forEach((s,i)=>{ seg(...s[0],...s[1],{r:1}); seg(...s[1],...s[2],{r:1}); seg(...s[0],...s[2],{r:1,k:'sling',id:i}); });
  T.banks.forEach((b,i)=>b.s.forEach((s,j)=>seg(...s,{r:.7,e:b.drop?.35:.5,k:'bank',bank:i,id:j})));
  T.rails.forEach(r=>{ r.R=railOf(r.p); }); return T; }

class Game{
  constructor(T,seed){ this.ev=[]; this.rs=(seed|0)||12345; this.load(T); }
  load(T){ this.T=compile(T); this.reset(); this.ev=[]; }
  rnd(){ this.rs=(this.rs*1664525+1013904223)|0; return ((this.rs>>>0)%100000)/100000; }
  emit(t,d){ this.ev.push(Object.assign({t},d)); }
  reset(){ const T=this.T; Object.assign(this,{t:0,score:0,ball:1,extra:0,balls:[],over:false,mult:1,rank:0,done:0,mi:0,loop:0,prog:0,save:0,hold:[false,false],fa:[REST,REST],fw:[0,0],pull:0,pulling:false,combo:0,comboT:0,held:null,caught:[],tilt:0,tilted:false,queue:0,queueT:0,multi:false,heat:0,frenzy:0,jack:0,way:0,wayT:0,kb:true,armSave:false,wantMulti:false,jet:0,beat:0});
    this.lanes=T.lanes?T.lanes.x.map(()=>0):[]; this.bk=T.banks.map(b=>({on:b.s.map(()=>1),t:0})); this.spin=T.orbits.map(()=>({a:0,v:0})); this.orbT=T.orbits.map(()=>0); this.bp=T.bumps.map(b=>({x:b.x,y:b.y,vx:0,vy:0})); if(T.init)T.init(this); if(T.tick)T.tick(this,0); this.serve(); }
  mission(){ const m=this.T.missions[this.mi]; return {id:m.id,name:m.name,txt:m.txt,n:m.fix?m.n:m.n+this.loop*(m.up||1),p:this.prog}; }
  mk(o){ return Object.assign({x:94.5,y:170,vx:0,vy:0,h:0,lane:true,rail:-1,rk:0,rv:0,still:0,cd:{}},o); }
  serve(){ this.balls=[this.mk()]; this.tilted=false; this.tilt=0; this.multi=false; this.fresh=true; this.kb=true; this.emit('serve'); }
  warm(n){ if(this.frenzy>0||this.tilted)return; this.heat+=n||1; if(this.heat>=30){ this.frenzy=18; this.emit('frenzy'); } }
  add(p){ if(!this.tilted)this.score+=this.val(p); }
  val(p){ return p*10*this.mult*(this.frenzy>0?2:1); }
  shot(x,y){ this.way=this.wayT>0?this.way+1:1; this.wayT=4.5; if(this.way>1){ const p=2500*Math.min(this.way,8); this.add(p); this.emit('combo',{n:this.way,x,y,p:this.val(p)}); } }
  shield(s,x,y){ this.save=Math.max(this.save,s||12); this.emit('shield',{x,y}); }
  waiting(){ return this.balls.some(b=>b.lane&&b.y>165&&Math.abs(b.vy)<20); }
  flip(i,on){ if(this.tilted||this.over)on=false; if(on&&!this.hold[i]){ this.emit('flip',{i}); const L=this.lanes; if(L.length){ if(i)L.unshift(L.pop()); else L.push(L.shift()); } } else if(!on&&this.hold[i])this.emit('unflip',{i}); this.hold[i]=on; }
  launch(p){ let ok=false; this.balls.forEach(b=>{ if(b.lane&&b.y>165&&Math.abs(b.vy)<20){ b.vy=-(226+p*142); ok=true; } }); this.pull=0; if(ok){ this.emit('launch',{p}); if(this.fresh){ this.fresh=false; this.armSave=true; } } return ok; }
  nudge(dx){ if(this.over||this.tilted||this.waiting())return; this.tilt+=1; if(this.tilt>3.2){ this.tilted=true; this.flip(0,false); this.flip(1,false); this.emit('tilt'); return; }
    this.balls.forEach(b=>{ if(b.rail<0&&!b.lane){ b.vy-=42; b.vx+=dx*26; } }); this.emit('nudge',{dx}); }
  hit(tag,n){ if(this.tilted)return; const m=this.mission(); if(m.id!==tag)return; this.prog=Math.min(m.n,this.prog+(n||1)); if(this.prog>=m.n)this.complete(m); else this.emit('prog',{p:this.prog,n:m.n}); }
  complete(m){ this.done++; const pts=20000*this.done; this.add(pts); const old=this.rank; this.rank=Math.min(RANKS.length-1,this.done); this.prog=0; this.mi++; if(this.mi>=this.T.missions.length){ this.mi=0; this.loop++; }
    this.emit('mission',{name:m.name,pts:this.val(pts),rank:RANKS[this.rank],up:this.rank>old}); if(this.done%4===3){ this.extra++; this.emit('extra'); }
    if(m.id==='core')this.wantMulti=true; }
  jackpot(){ this.jack++; const j=20000+10000*Math.min(this.jack,8); this.add(j); this.emit('jackpot',{p:this.val(j)}); }
  bump(){ this.combo=this.comboT>0?this.combo+1:1; this.comboT=1.1; return this.combo; }
  swallow(b){ b.gone=true; this.held={t:1.6}; this.wantMulti=false; this.emit('eclipse'); }

  step(dt){ if(this.over)return; let n=Math.max(1,Math.round(dt/DT)); while(n--)this.sub(DT); }
  sub(dt){ const T=this.T;
    this.t+=dt; if(T.tick)T.tick(this,dt); if(this.comboT>0)this.comboT-=dt; if(this.wayT>0)this.wayT-=dt; if(this.frenzy>0&&(this.frenzy-=dt)<=0){ this.frenzy=0; this.heat=0; this.emit('frenzyend'); } if(this.tilt>0&&!this.tilted)this.tilt=Math.max(0,this.tilt-dt*.55); if(this.save>0)this.save-=dt;
    this.bk.forEach((b,i)=>{ if(b.t>0&&(b.t-=dt)<=0){ b.on.fill(1); this.emit('bankreset',{b:i}); } });
    this.spin.forEach((s,i)=>{ if(s.v){ s.a+=s.v*dt; s.v*=1-1.1*dt; if(Math.abs(s.v)<1.5)s.v=0; const k=Math.floor(Math.abs(s.a)/PI); if(k!==s.k){ if(s.k!==undefined){ this.add(120); this.emit('spin',{i}); } s.k=k; } } if(this.orbT[i]>0)this.orbT[i]-=dt; });
    for(let i=0;i<2;i++){ const tgt=this.hold[i]?UP:REST,sp=this.hold[i]?22:14,a=this.fa[i],d=tgt-a,m=sp*dt; if(Math.abs(d)<=m){ this.fa[i]=tgt; this.fw[i]=0; } else { this.fa[i]=a+Math.sign(d)*m; this.fw[i]=Math.sign(d)*sp; } }
    if(this.pulling)this.pull=Math.min(1,this.pull+dt*.95);
    if(this.queue>0&&(this.queueT-=dt)<=0){ this.queue--; this.queueT=.55; const o=T.eject(this); this.balls.push(this.mk(Object.assign({lane:false},o))); this.emit('eject',{x:o.x,y:o.y}); }
    if(this.held&&(this.held.t-=dt)<=0){ this.held=null; this.queue=3; this.queueT=0; this.multi=true; this.jack=0; this.save=Math.max(this.save,14); this.emit('multi'); }
    for(let i=this.caught.length-1;i>=0;i--){ const c=this.caught[i]; if((c.t-=dt)<=0){ this.caught.splice(i,1); const h=T.holes[c.i],b=this.mk({x:h.out[0],y:h.out[1],vx:h.out[2]+(this.rnd()-.5)*30,vy:h.out[3],lane:false}); b.cd['h'+c.i]=this.t+1; this.balls.push(b); this.emit('spit',{i:c.i,x:b.x,y:b.y}); if(h.after)h.after(this); } }
    let gone=null; for(const b of this.balls){ this.move(b,dt); if(b.y>181||b.gone)(gone=gone||[]).push(b); }
    for(let i=0;i<this.balls.length;i++)for(let j=i+1;j<this.balls.length;j++)this.pair(this.balls[i],this.balls[j]);
    if(gone)gone.forEach(b=>this.lost(b)); }
  lost(b){ this.balls.splice(this.balls.indexOf(b),1); if(b.gone)return;
    if(this.save>0&&!this.tilted){ const nb=this.mk(); this.balls.push(nb); this.emit('saved'); if(this.multi||this.balls.length>1)nb.auto=.5; else this.save=0; return; }
    this.emit('drain'); if(this.multi&&this.balls.length===1&&!this.queue)this.multi=false; if(this.balls.length||this.queue||this.held||this.caught.length)return;
    this.pulling=false; this.pull=0; const bonus=this.tilted?0:this.val(this.done*2000+1000); this.score+=bonus; this.emit('endball',{bonus}); this.mult=1; this.lanes.fill(0); if(this.mission().id==='lanes')this.prog=0; this.save=0; this.frenzy=0; this.heat=0; this.way=0;
    if(this.extra>0){ this.extra--; this.serve(); } else if(this.ball<3){ this.ball++; this.serve(); } else { this.over=true; this.emit('over'); } }
  pair(a,b){ if(a.rail>=0||b.rail>=0)return; const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy); if(d>=2*R||d<1e-6)return; const nx=dx/d,ny=dy/d,o=(2*R-d)/2; a.x-=nx*o; a.y-=ny*o; b.x+=nx*o; b.y+=ny*o; const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny; if(v<0){ const j=-.95*v; a.vx-=j*nx; a.vy-=j*ny; b.vx+=j*nx; b.vy+=j*ny; if(-v>40)this.emit('clack',{x:a.x,y:a.y}); } }
  bounce(b,nx,ny,e,svx,svy){ const vn=(b.vx-(svx||0))*nx+(b.vy-(svy||0))*ny; if(vn<0){ b.vx-=(1+e)*vn*nx; b.vy-=(1+e)*vn*ny; } return -vn; }
  move(b,dt){ const T=this.T;
    if(b.auto!==undefined&&(b.auto-=dt)<=0){ if(b.lane&&b.y>165){ b.vy=-362; this.emit('launch',{p:.8}); } delete b.auto; }
    if(b.rail>=0){ const r=T.rails[b.rk],q=r.R.at(b.rail); b.rv+=(G*q.dy-1000*q.dh)*dt; b.rv*=1-.12*dt; b.rail+=b.rv*dt; if(b.rail<=0){ b.x=r.p[0][0]; b.y=90.5; b.h=0; b.vx=0; b.vy=Math.max(20,Math.abs(b.rv)); b.rail=-1; return; }
      if(b.rail>=r.R.L){ const e=r.R.at(r.R.L); b.x=e.x; b.y=e.y; b.h=0; b.vx=0; b.vy=45; b.rail=-1; return; } const p=r.R.at(b.rail); b.vx=p.dx*b.rv; b.vy=p.dy*b.rv; b.x=p.x; b.y=p.y; b.h=p.h;
      if(!b.top&&b.rail>r.R.L*(r.mid||.42)){ b.top=true; this.add(5000); this.emit('ramp',{i:b.rk,x:b.x,y:b.y,p:this.val(5000)}); this.hit('ramp'); this.shot(b.x,b.y); if(this.multi)this.jackpot(); } return; }
    b.top=false; b.vy+=G*dt; const f=1-.10*dt; b.vx*=f; b.vy*=f; if(T.force&&!b.lane)T.force(this,b,dt); let v=Math.hypot(b.vx,b.vy); if(v>VMAX){ b.vx*=VMAX/v; b.vy*=VMAX/v; }
    const oy=b.y; b.x+=b.vx*dt; b.y+=b.vy*dt;
    if(b.lane){ if(b.x<89){ b.lane=false; if(this.armSave){ this.armSave=false; this.save=Math.max(this.save,15); this.emit('saveon'); } } else if(b.y>170+this.pull*5){ b.y=170+this.pull*5; if(b.vy>0)b.vy=b.vy>30?-b.vy*.25:0; } }
    if(b.y<90&&b.y>66&&b.vy<0&&!b.lane)for(let i=0;i<T.rails.length;i++){ const r=T.rails[i]; if(b.x>r.box[0]&&b.x<r.box[1]){ b.rk=i; b.rail=.01; b.rv=Math.hypot(b.vx,b.vy); this.emit('rampin',{i}); return; } }
    const W=T.W; for(let i=0;i<W.length;i++){ const s=W[i]; if(s.k==='gate'&&b.lane)continue; if(s.k==='bank'&&T.banks[s.bank].drop&&!this.bk[s.bank].on[s.id])continue; if(s.when&&!s.when(this))continue;
      const rr=R+s.r; if((b.x<(s.ax<s.bx?s.ax:s.bx)-rr)||(b.x>(s.ax>s.bx?s.ax:s.bx)+rr)||(b.y<(s.ay<s.by?s.ay:s.by)-rr)||(b.y>(s.ay>s.by?s.ay:s.by)+rr))continue;
      const dx=s.bx-s.ax,dy=s.by-s.ay; let t=((b.x-s.ax)*dx+(b.y-s.ay)*dy)/(dx*dx+dy*dy); t=t<0?0:t>1?1:t; const px=s.ax+dx*t,py=s.ay+dy*t; let nx=b.x-px,ny=b.y-py,d=Math.hypot(nx,ny); if(d>=rr||d<1e-6)continue; nx/=d; ny/=d; b.x=px+nx*rr; b.y=py+ny*rr;
      const im=this.bounce(b,nx,ny,s.e); if(im<=0)continue;
      if(s.k==='sling'&&im>22&&t>.08&&t<.92&&!this.tilted){ const vn=b.vx*nx+b.vy*ny; b.vx+=nx*(165-vn); b.vy+=ny*(165-vn); this.add(150); this.emit('sling',{i:s.id,x:b.x,y:b.y}); }
      else if(s.k==='bank'&&im>14)this.target(s,b);
      else if(s.hit&&im>14&&!(b.cd.w>this.t)){ b.cd.w=this.t+.15; s.hit(this,b,im); }
      else if(im>45)this.emit('tap',{v:im}); }
    if(!b.lane){
      for(let i=0;i<T.bumps.length;i++){ const B=T.bumps[i],P=this.bp[i],dx=b.x-P.x,dy=b.y-P.y,d=Math.hypot(dx,dy); if(d>=R+B.r||d<1e-6)continue; const nx=dx/d,ny=dy/d; b.x=P.x+nx*(R+B.r); b.y=P.y+ny*(R+B.r); const im=this.bounce(b,nx,ny,B.e===undefined?.7:B.e,P.vx,P.vy);
        if(B.spin){ const w=B.spin(this)*B.r,vt=-b.vx*ny+b.vy*nx,dv=(w-vt)*.55; b.vx+=-ny*dv; b.vy+=nx*dv; }
        if(b.cd['b'+i]>this.t)continue; b.cd['b'+i]=this.t+.09; let k=B.kick; const boost=B.boost?B.boost(this):1; if(!this.tilted){ const vn=b.vx*nx+b.vy*ny; k*=boost>1?1.2:1; if(vn<k){ b.vx+=nx*(k-vn); b.vy+=ny*(k-vn); } }
        const c=this.bump(),p=(B.pts+(B.inc||0)*Math.min(c,12))*boost; this.add(p); this.emit('bump',{i,k:B.k,x:b.x,y:b.y,c,p:this.val(p),boost}); this.warm(boost); if(B.tag)this.hit(B.tag); if(B.on)B.on(this,b,i); if(b.gone)return; }
      for(let i=0;i<T.holes.length;i++){ const h=T.holes[i]; if(b.cd['h'+i]>this.t||(h.when&&!h.when(this)))continue; if(Math.hypot(b.x-h.x,b.y-h.y)<h.r&&Math.hypot(b.vx,b.vy)<(h.vmax||VMAX+1)){ this.add(h.pts); this.emit('hole',{i,x:h.x,y:h.y,p:this.val(h.pts)}); if(h.tag)this.hit(h.tag); if(this.multi)this.jackpot(); if(h.on)h.on(this); if(this.wantMulti&&!this.multi){ this.swallow(b); return; } this.wantMulti=false; b.gone=true; this.caught.push({i,t:h.t||1.1}); this.mystery(); return; } }
      for(let i=0;i<T.orbits.length;i++){ const o=T.orbits[i]; if(b.x>o.x[0]&&b.x<o.x[1]&&(oy-o.y)*(b.y-o.y)<0){ this.spin[i].v=Math.max(-60,Math.min(60,b.vy*.22)); if(this.orbT[i]<=0){ this.orbT[i]=.8; this.add(1200); this.emit('orbit',{i,x:b.x,y:b.y,p:this.val(1200)}); this.hit('orbit'); this.shot(b.x,b.y); } } }
      if(T.lanes&&(oy-T.lanes.y)*(b.y-T.lanes.y)<0)for(let i=0;i<this.lanes.length;i++)if(Math.abs(b.x-T.lanes.x[i])<3.6){ if(!this.lanes[i]){ this.lanes[i]=1; this.add(800); this.emit('lane',{i}); this.hit('lanes'); if(this.lanes.every(Boolean)){ this.lanes.fill(0); if(this.mult<6)this.mult++; this.add(3000); this.emit('nova',{m:this.mult}); } } else { this.add(100); this.emit('lane',{i,old:1}); } }
      if(oy<138&&b.y>=138){ const k=b.x<12||b.x>83?'outlane':b.x<20||b.x>75?'inlane':0; if(k){ this.add(k==='outlane'?2500:500); this.emit(k,{i:b.x>47?1:0}); } }
      if(this.kb&&!this.tilted&&b.x<12&&b.y>164){ this.kb=false; b.x=8; b.vx=0; b.vy=-330; this.add(1000); this.emit('kick',{x:8,y:160}); } }
    for(let i=0;i<2;i++){ const F=FLIP[i],a=this.fa[i],c=Math.cos(a)*F.side,s=Math.sin(a); let rx=b.x-F.x,ry=b.y-F.y,t=rx*c+ry*s; t=t<0?0:t>FL?FL:t; const rad=2.3-(t/FL)*.9,px=c*t,py=s*t; let nx=rx-px,ny=ry-py,d=Math.hypot(nx,ny); if(d>=R+rad||d<1e-6)continue; nx/=d; ny/=d; b.x=F.x+px+nx*(R+rad); b.y=F.y+py+ny*(R+rad);
      const w=this.fw[i]*F.side,im=this.bounce(b,nx,ny,this.fw[i]?.22:.3,-w*py,w*px); if(im>60&&!this.fw[i])this.emit('tap',{v:im}); }
    v=Math.hypot(b.vx,b.vy); if(v<6&&!b.lane&&b.y<150){ b.still+=dt; if(b.still>1.6){ b.still=0; b.vx+=(this.rnd()-.5)*120; b.vy-=70; } } else if(!b.lane)b.still=Math.max(0,b.still-dt);
    // zone sans issue : si la bille tourne trop longtemps sans descendre, un coup de pouce
    b.up=b.y<150&&!b.lane?(b.up||0)+dt:0; if(b.up>45){ b.up=20; b.vx+=(this.rnd()-.5)*260; b.vy+=120; }
    if(b.lane&&b.y>165&&b.auto===undefined&&this.multi)b.auto=.6;
    if(!(b.x>-5&&b.x<105&&b.y>-5)){ b.x=94.5; b.y=170; b.vx=b.vy=0; b.lane=true; b.auto=.4; } }
  target(s,b){ const B=this.T.banks[s.bank],k=this.bk[s.bank]; if(!B.drop&&b.cd.st>this.t)return; b.cd.st=this.t+.12; const nw=!!k.on[s.id]&&!(k.t>0); k.on[s.id]=0; const p=B.drop?1000:500; this.add(p); this.emit('target',{b:s.bank,i:s.id,x:b.x,y:b.y,p:this.val(p),nw}); if(!nw)return; if(B.tag)this.hit(B.tag);
    if(!k.on.some(Boolean)){ this.add(B.pts||8000); k.t=B.reset||1.2; const m=B.s[Math.floor(B.s.length/2)]; this.emit('bank',{b:s.bank,x:m[0],y:m[1],p:this.val(B.pts||8000)}); if(B.shield)this.shield(12,b.x,b.y); if(B.done)B.done(this); } }
  mystery(){ const r=this.rnd(); let a,b; if(r<.3){ this.add(10000); a='Butin'; b='+'+this.val(10000).toString().replace(/\B(?=(\d{3})+$)/g,' '); } else if(r<.5){ this.save=Math.max(this.save,15); a='Bouclier'; b='15 secondes'; } else if(r<.7&&this.mult<6){ this.mult++; a='Points ×'+this.mult; b='Bonus'; } else if(r<.88&&!(this.frenzy>0)){ a=this.T.gauge; b='Jauge +10'; this.warm(10); } else { this.jet+=5; a='Jetons'; b='+5'; } this.emit('mystery',{a,b}); }
}
root.FLIPPER={Game,compile,ARC,INL,INR,SL,SR,FLIP,FL,REST,UP,R,K,mir,RANKS,TABLES:{}};
})(typeof window!=='undefined'?window:globalThis);
