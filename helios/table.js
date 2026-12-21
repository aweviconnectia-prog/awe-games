/* HÉLIOS — table, physique et règles (aucun affichage ici : testable seul dans Node)
   Repère : x 0→100 vers la droite, y 0→190 vers le joueur. La gravité tire vers +y. */
(function(root){
'use strict';
const R=2.4, G=205, VMAX=440, DT=1/960, PI=Math.PI;
const COM=[{x:20,y:33,r:3},{x:72,y:33,r:3}]; // comètes : deux petits bumpers fixes
const SUN={x:46,y:64,r:6.5}, ORB=18, PR=4.2;

/* ---------- plan de la table ---------- */
const W=[]; // murs : {ax,ay,bx,by,r,e,k,id}
const seg=(ax,ay,bx,by,o)=>{ const s=Object.assign({ax,ay,bx,by,r:.5,e:.42,k:'wall'},o); W.push(s); return s; };
const poly=(p,o)=>{ for(let i=0;i<p.length-1;i++)seg(p[i][0],p[i][1],p[i+1][0],p[i+1][1],o); };
const ARC=[]; for(let i=0;i<=48;i++){ const a=PI+i/48*PI; ARC.push([51+47*Math.cos(a),51+47*Math.sin(a)]); }
const LEFT=[[4,51],[4,86],[9.5,95],[9.5,119],[4,128],[4,186]];
const RIGHT=[[91,98],[85.5,107],[85.5,121],[91,129]];
const GUIDE_L=[[14.5,43],[12.4,50],[12,58],[12,82]];
const RAMPW=[[64,101],[69.5,90],[72,64],[76.5,58],[82,64],[84,98]];
const INL=[[12,136],[12,148],[27,157.6]], INR=INL.map(p=>[95-p[0],p[1]]);
poly(ARC,{e:.2,k:'arc'}); poly(LEFT); poly(RIGHT); poly(GUIDE_L); poly(RAMPW); poly(INL,{e:.25}); poly(INR,{e:.25});
seg(98,51,98,186,{e:.2}); seg(91,50,91,186,{e:.2});
seg(91,50,95.5,36,{k:'gate'});
const LANES=[34,42,50,58], POSTS=[30,38,46,54,62];
POSTS.forEach(x=>seg(x,23.5,x,30,{r:.6,k:'post'}));
const SL=[[20,128],[20,143.5],[29.5,149.6]], SR=SL.map(p=>[95-p[0],p[1]]);
[SL,SR].forEach((s,i)=>{ seg(...s[0],...s[1],{r:1}); seg(...s[1],...s[2],{r:1}); seg(...s[0],...s[2],{r:1,k:'sling',id:i}); });
const DROPS=[0,1,2,3].map(i=>seg(10.6,97+i*5.6,10.6,101.4+i*5.6,{r:.7,e:.35,k:'drop',id:i}));
const STANDS=[0,1,2].map(i=>seg(84.6,108.2+i*4.4,84.6,111.4+i*4.4,{r:.7,e:.5,k:'stand',id:i}));

/* passerelle : la bille y roule sur un rail (x,y,hauteur) */
const RP=[[76.5,90,0],[76.5,82,3],[76.5,72,8],[77,62,12.5],[79,54,14.5],[82.4,51,15],[85.6,54,14.8],[87,62,14.2],[87.2,80,12.4],[86.8,98,10.4],[84.5,114,8.2],[80.5,125,6],[79,133,3.2]];
const RAIL=(function(){ const out=[],n=RP.length,c=(a,b,d,e,t)=>.5*((2*b)+(-a+d)*t+(2*a-5*b+4*d-e)*t*t+(-a+3*b-3*d+e)*t*t*t); let s=0,prev=null;
  for(let i=0;i<n-1;i++)for(let j=0;j<(i===n-2?17:16);j++){ const t=j/16,A=RP[Math.max(0,i-1)],B=RP[i],C=RP[i+1],D=RP[Math.min(n-1,i+2)],p=[0,1,2].map(k=>c(A[k],B[k],C[k],D[k],t)); if(prev)s+=Math.hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2]); out.push({x:p[0],y:p[1],h:Math.max(0,p[2]),s}); prev=p; } return out; })();
const RLEN=RAIL[RAIL.length-1].s;
function railAt(s){ let a=0,b=RAIL.length-1; while(b-a>1){ const m=(a+b)>>1; if(RAIL[m].s<=s)a=m; else b=m; } const P=RAIL[a],Q=RAIL[b],d=Q.s-P.s||1,t=(s-P.s)/d; return {x:P.x+(Q.x-P.x)*t,y:P.y+(Q.y-P.y)*t,h:P.h+(Q.h-P.h)*t,dy:(Q.y-P.y)/d,dh:(Q.h-P.h)/d,dx:(Q.x-P.x)/d}; }

const REST=28*PI/180, UP=-29*PI/180, FL=16;
const FLIP=[{x:28,y:160,side:1},{x:67,y:160,side:-1}];

/* ---------- missions et grades ---------- */
const MISSIONS=[
  {id:'planet',name:'Mise en orbite',txt:'Touche les planètes',n:8},
  {id:'aube',name:"Lever de l'aube",txt:'Couche les cibles AUBE',n:4},
  {id:'ramp',name:'Passerelle dorée',txt:'Monte la passerelle',n:2},
  {id:'nova',name:'Quatre feux',txt:'Allume N-O-V-A en haut',n:4},
  {id:'orbit',name:'Vent solaire',txt:"Passe par les couloirs d'orbite",n:4},
  {id:'sun',name:'Éclipse',txt:'Frappe le Soleil',n:5}];
const RANKS=['Étincelle','Braise','Lueur','Flamme','Brasier','Aurore','Astre','Géante','Supernova','Hélios'];

class Game{
  constructor(seed){ this.ev=[]; this.rs=(seed|0)||12345; this.reset(); }
  rnd(){ this.rs=(this.rs*1664525+1013904223)|0; return ((this.rs>>>0)%100000)/100000; }
  emit(t,d){ this.ev.push(Object.assign({t},d)); }
  reset(){ this.t=0; this.score=0; this.ball=1; this.extra=0; this.balls=[]; this.over=false; this.mult=1; this.rank=0; this.done=0;
    this.mi=0; this.loop=0; this.prog=0; this.lanes=[0,0,0,0]; this.drops=[1,1,1,1]; this.dropT=0; this.stands=[0,0,0]; this.standT=0; this.save=0; this.saveCd=0;
    this.spin=[{a:0,v:0},{a:0,v:0}]; this.pa=0; this.hold=[false,false]; this.fa=[REST,REST]; this.fw=[0,0]; this.pull=0; this.pulling=false; this.combo=0; this.comboT=0; this.sunHeld=null; this.tilt=0; this.tilted=false; this.queue=0; this.queueT=0; this.multi=false; this.orbT=[0,0]; this.heat=0; this.frenzy=0; this.jack=0; this.way=0; this.wayT=0; this.kb=true; this.serve(); }
  mission(){ const m=MISSIONS[this.mi]; return {id:m.id,name:m.name,txt:m.txt,n:m.id==='aube'||m.id==='nova'?4:m.n+this.loop*(m.id==='ramp'?1:2),p:this.prog}; }
  planets(){ return [0,1,2].map(i=>{ const a=this.pa+i*2*PI/3; return {x:SUN.x+ORB*Math.cos(a),y:SUN.y+ORB*Math.sin(a)}; }); }
  mk(o){ return Object.assign({x:94.5,y:170,vx:0,vy:0,h:0,lane:true,rail:-1,rv:0,still:0,cd:{}},o); }
  serve(){ this.balls=[this.mk()]; this.tilted=false; this.tilt=0; this.multi=false; this.fresh=true; this.kb=true; this.emit('serve'); }
  warm(){ if(this.frenzy>0||this.tilted)return; if(++this.heat>=30){ this.frenzy=18; this.emit('frenzy'); } }
  add(p){ if(this.tilted)return; this.score+=this.val(p); }
  val(p){ return p*10*this.mult*(this.frenzy>0?2:1); }
  shot(x,y){ this.way=this.wayT>0?this.way+1:1; this.wayT=4.5; if(this.way>1){ const p=2500*Math.min(this.way,8); this.add(p); this.emit('combo',{n:this.way,x,y,p:this.val(p)}); } }
  waiting(){ return this.balls.some(b=>b.lane&&b.y>165&&Math.abs(b.vy)<20); }
  flip(i,on){ if(this.tilted||this.over)on=false; if(on&&!this.hold[i]){ this.emit('flip',{i}); const L=this.lanes; if(i)L.unshift(L.pop()); else L.push(L.shift()); } else if(!on&&this.hold[i])this.emit('unflip',{i}); this.hold[i]=on; }
  launch(p){ let ok=false; this.balls.forEach(b=>{ if(b.lane&&b.y>165&&Math.abs(b.vy)<20){ b.vy=-(226+p*142); ok=true; } }); this.pull=0; if(ok){ this.emit('launch',{p}); if(this.fresh){ this.fresh=false; this.armSave=true; } } return ok; }
  nudge(dx){ if(this.over||this.tilted||this.waiting())return; this.tilt+=1; if(this.tilt>3.2){ this.tilted=true; this.flip(0,false); this.flip(1,false); this.emit('tilt'); return; }
    this.balls.forEach(b=>{ if(b.rail<0&&!b.lane){ b.vy-=42; b.vx+=dx*26; } }); this.emit('nudge',{dx}); }
  hit(id,n){ const m=this.mission(); if(m.id!==id||this.tilted)return; this.prog=Math.min(m.n,this.prog+(n||1)); if(this.prog>=m.n)this.complete(m); else this.emit('prog',{p:this.prog,n:m.n}); }
  complete(m){ this.done++; const pts=20000*this.done; this.add(pts); const old=this.rank; this.rank=Math.min(RANKS.length-1,this.done); this.prog=0; this.mi++; if(this.mi>=MISSIONS.length){ this.mi=0; this.loop++; }
    this.emit('mission',{name:m.name,pts:this.val(pts),rank:RANKS[this.rank],up:this.rank>old}); if(this.done%4===3){ this.extra++; this.emit('extra'); }
    if(m.id==='sun')this.startMulti=true; }
  bump(id){ this.combo=this.comboT>0?this.combo+1:1; this.comboT=1.1; return this.combo; }

  step(dt){ if(this.over)return; let n=Math.max(1,Math.round(dt/DT)); while(n--)this.sub(DT); }
  sub(dt){
    this.t+=dt; this.pa+=dt*.34; if(this.comboT>0)this.comboT-=dt; if(this.wayT>0)this.wayT-=dt; if(this.frenzy>0&&(this.frenzy-=dt)<=0){ this.frenzy=0; this.heat=0; this.emit('frenzyend'); } if(this.tilt>0&&!this.tilted)this.tilt=Math.max(0,this.tilt-dt*.55);
    if(this.save>0)this.save-=dt; if(this.saveCd>0)this.saveCd-=dt;
    if(this.dropT>0&&(this.dropT-=dt)<=0){ this.drops=[1,1,1,1]; this.emit('dropreset'); }
    if(this.standT>0&&(this.standT-=dt)<=0)this.stands=[0,0,0];
    for(let i=0;i<2;i++){ const s=this.spin[i]; if(s.v){ s.a+=s.v*dt; s.v*=1-1.1*dt; if(Math.abs(s.v)<1.5)s.v=0; const k=Math.floor(Math.abs(s.a)/PI); if(k!==s.k){ if(s.k!==undefined){ this.add(120); this.emit('spin',{i}); } s.k=k; } }
      if(this.orbT[i]>0)this.orbT[i]-=dt;
      const tgt=this.hold[i]?UP:REST,sp=this.hold[i]?22:14,a=this.fa[i],d=tgt-a,m=sp*dt; if(Math.abs(d)<=m){ this.fa[i]=tgt; this.fw[i]=0; } else { this.fa[i]=a+Math.sign(d)*m; this.fw[i]=Math.sign(d)*sp; } }
    if(this.pulling)this.pull=Math.min(1,this.pull+dt*.95);
    if(this.queue>0&&(this.queueT-=dt)<=0){ this.queue--; this.queueT=.55; const a=PI*(.2+.6*this.rnd()); this.balls.push(this.mk({x:SUN.x+(SUN.r+3)*Math.cos(a),y:SUN.y+(SUN.r+3)*Math.sin(a),vx:150*Math.cos(a),vy:150*Math.sin(a),lane:false})); this.emit('eject'); }
    if(this.sunHeld&&(this.sunHeld.t-=dt)<=0){ this.sunHeld=null; this.queue=3; this.queueT=0; this.multi=true; this.jack=0; this.save=Math.max(this.save,14); this.emit('multi'); }
    const P=this.planets(); let gone=null;
    for(const b of this.balls){ this.move(b,dt,P); if(b.y>181||b.gone)(gone=gone||[]).push(b); }
    for(let i=0;i<this.balls.length;i++)for(let j=i+1;j<this.balls.length;j++)this.pair(this.balls[i],this.balls[j]);
    if(gone)gone.forEach(b=>this.lost(b));
  }
  lost(b){ this.balls.splice(this.balls.indexOf(b),1); if(b.gone)return; 
    if(this.save>0&&!this.tilted){ this.balls.push(this.mk()); this.emit('saved'); const nb=this.balls[this.balls.length-1]; if(this.multi||this.balls.length>1)nb.auto=.5; if(!this.multi)this.save=0; return; }
    this.emit('drain'); if(this.multi&&this.balls.length===1&&!this.queue)this.multi=false;
    if(this.balls.length||this.queue||this.sunHeld)return;
    this.pulling=false; this.pull=0; const bonus=this.tilted?0:this.val(this.done*2000+1000); if(bonus)this.score+=bonus; this.emit('endball',{bonus}); this.mult=1; this.lanes=[0,0,0,0]; if(this.mission().id==='nova')this.prog=0; this.save=0; this.frenzy=0; this.heat=0; this.way=0;
    if(this.extra>0){ this.extra--; this.serve(); } else if(this.ball<3){ this.ball++; this.serve(); } else { this.over=true; this.emit('over'); } }
  pair(a,b){ if(a.rail>=0||b.rail>=0)return; const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy); if(d>=2*R||d<1e-6)return; const nx=dx/d,ny=dy/d,o=(2*R-d)/2; a.x-=nx*o; a.y-=ny*o; b.x+=nx*o; b.y+=ny*o; const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny; if(v<0){ const j=-.95*v; a.vx-=j*nx; a.vy-=j*ny; b.vx+=j*nx; b.vy+=j*ny; if(-v>40)this.emit('clack',{x:a.x,y:a.y}); } }
  bounce(b,nx,ny,e,svx,svy){ const vn=(b.vx-(svx||0))*nx+(b.vy-(svy||0))*ny; if(vn<0){ b.vx-=(1+e)*vn*nx; b.vy-=(1+e)*vn*ny; } return -vn; }
  move(b,dt,P){
    if(b.auto!==undefined&&(b.auto-=dt)<=0){ if(b.lane&&b.y>165){ b.vy=-362; this.emit('launch',{p:.8}); } delete b.auto; }
    if(b.rail>=0){ const q=railAt(b.rail); b.rv+=(G*q.dy-1000*q.dh)*dt; b.rv*=1-.12*dt; b.rail+=b.rv*dt; if(b.rail<=0){ b.x=76.5; b.y=90.5; b.h=0; b.vx=0; b.vy=Math.max(20,Math.abs(b.rv)); b.rail=-1; return; }
      if(b.rail>=RLEN){ const e=railAt(RLEN); b.x=e.x; b.y=e.y; b.h=0; b.vx=0; b.vy=45; b.rail=-1; return; } const p=railAt(b.rail); b.vx=p.dx*b.rv; b.vy=p.dy*b.rv; b.x=p.x; b.y=p.y; b.h=p.h; if(!b.top&&b.rail>RLEN*.42){ b.top=true; this.add(5000); this.emit('ramp',{x:b.x,y:b.y,p:this.val(5000)}); this.hit('ramp'); this.shot(b.x,b.y); if(this.multi){ this.jack++; const j=20000+10000*Math.min(this.jack,8); this.add(j); this.emit('jackpot',{p:this.val(j)}); } } return; }
    b.top=false; b.vy+=G*dt; const f=1-.10*dt; b.vx*=f; b.vy*=f; let v=Math.hypot(b.vx,b.vy); if(v>VMAX){ b.vx*=VMAX/v; b.vy*=VMAX/v; }
    const oy=b.y; b.x+=b.vx*dt; b.y+=b.vy*dt;
    if(b.lane){ if(b.x<89){ b.lane=false; if(this.armSave){ this.armSave=false; this.save=Math.max(this.save,15); this.emit("saveon"); } } else if(b.y>170+this.pull*5){ b.y=170+this.pull*5; if(b.vy>0)b.vy=b.vy>30?-b.vy*.25:0; } }
    // entrée de la passerelle
    if(b.x>69&&b.x<83.5&&b.y<90&&b.y>66){ if(b.vy<0){ b.rail=.01; b.rv=Math.hypot(b.vx,b.vy); this.emit('rampin'); return; } }
    // murs
    for(let i=0;i<W.length;i++){ const s=W[i]; if(s.k==='gate'&&b.lane)continue; if(s.k==='drop'&&!this.drops[s.id])continue;
      const rr=R+s.r; if((b.x<(s.ax<s.bx?s.ax:s.bx)-rr)||(b.x>(s.ax>s.bx?s.ax:s.bx)+rr)||(b.y<(s.ay<s.by?s.ay:s.by)-rr)||(b.y>(s.ay>s.by?s.ay:s.by)+rr))continue;
      const dx=s.bx-s.ax,dy=s.by-s.ay; let t=((b.x-s.ax)*dx+(b.y-s.ay)*dy)/(dx*dx+dy*dy); t=t<0?0:t>1?1:t; const px=s.ax+dx*t,py=s.ay+dy*t; let nx=b.x-px,ny=b.y-py,d=Math.hypot(nx,ny); if(d>=rr||d<1e-6)continue; nx/=d; ny/=d; b.x=px+nx*rr; b.y=py+ny*rr;
      const im=this.bounce(b,nx,ny,s.e); if(im<=0)continue;
      if(s.k==='sling'&&im>22&&t>.08&&t<.92&&!this.tilted){ const vn=b.vx*nx+b.vy*ny; b.vx+=nx*(165-vn); b.vy+=ny*(165-vn); this.add(150); this.emit('sling',{i:s.id,x:b.x,y:b.y}); }
      else if(s.k==='drop'&&im>14){ this.drops[s.id]=0; this.add(1000); this.emit('drop',{i:s.id,x:b.x,y:b.y,p:this.val(1000)}); this.hit('aube'); if(!this.drops.some(Boolean)){ this.add(8000); this.dropT=1.2; this.emit('bank',{x:18,y:107,p:this.val(8000)}); } }
      else if(s.k==='stand'&&im>14&&!(b.cd.st>this.t)){ b.cd.st=this.t+.12; this.add(500); const nw=!this.stands[s.id]; this.stands[s.id]=1; this.emit('stand',{i:s.id,x:b.x,y:b.y,nw}); if(nw&&this.stands.every(Boolean)){ this.standT=1.2; this.save=Math.max(this.save,12); this.add(4000); this.emit('shield',{x:78,y:114}); } }
      else if(im>45)this.emit('tap',{v:im}); }
    // soleil et planètes
    if(!b.lane){
      if(this.circle(b,SUN.x,SUN.y,SUN.r,.8)){ if(!(b.cd.s>this.t)){ b.cd.s=this.t+.1; this.push(b,SUN.x,SUN.y,125); const c=this.bump(); this.add(1500); this.emit('sun',{x:b.x,y:b.y,p:this.val(1500),c}); this.warm(); this.hit('sun'); if(this.startMulti){ this.startMulti=false; if(!this.multi){ b.gone=true; this.sunHeld={t:1.6}; this.emit('eclipse'); return; } } } }
      for(let i=0;i<3;i++)if(this.circle(b,P[i].x,P[i].y,PR,.7)&&!(b.cd['p'+i]>this.t)){ b.cd['p'+i]=this.t+.08; if(!this.tilted)this.push(b,P[i].x,P[i].y,205); const c=this.bump(); this.add(400+50*Math.min(c,12)); this.emit('planet',{i,x:b.x,y:b.y,c}); this.hit('planet'); this.warm(); }
      for(let i=0;i<2;i++)if(this.circle(b,COM[i].x,COM[i].y,COM[i].r,.7)&&!(b.cd['c'+i]>this.t)){ b.cd['c'+i]=this.t+.08; if(!this.tilted)this.push(b,COM[i].x,COM[i].y,170); const c=this.bump(); this.add(300); this.emit('comet',{i,x:b.x,y:b.y,c}); this.warm(); }
      if(this.kb&&!this.tilted&&b.x<12&&b.y>164){ this.kb=false; b.x=8; b.vx=0; b.vy=-330; this.add(1000); this.emit('kick',{x:8,y:160}); }
      // rampes d'orbite (tourniquets)
      for(let i=0;i<2;i++){ const inn=i?(b.x>81&&b.x<91):(b.x<12); if(inn&&(oy-74)*(b.y-74)<0){ const s=this.spin[i]; s.v=Math.max(-60,Math.min(60,b.vy*.22)); if(this.orbT[i]<=0){ this.orbT[i]=.8; this.add(1200); this.emit('orbit',{i,x:b.x,y:b.y,p:this.val(1200)}); this.hit('orbit'); this.shot(b.x,b.y); } } }
      // N O V A
      if((oy-27)*(b.y-27)<0)for(let i=0;i<4;i++)if(Math.abs(b.x-LANES[i])<3.6){ if(!this.lanes[i]){ this.lanes[i]=1; this.add(800); this.emit('lane',{i}); this.hit('nova'); if(this.lanes.every(Boolean)){ this.lanes=[0,0,0,0]; if(this.mult<6)this.mult++; this.add(3000); this.emit('nova',{m:this.mult}); } } else { this.add(100); this.emit('lane',{i,old:1}); } }
      if(oy<138&&b.y>=138){ const k=b.x<12?'out':b.x<20?'in':b.x>83?'out':b.x>75?'in':0; if(k){ this.add(k==='out'?2500:500); this.emit(k==='out'?'outlane':'inlane',{i:b.x>47?1:0}); } }
    }
    // flippers
    for(let i=0;i<2;i++){ const F=FLIP[i],a=this.fa[i],c=Math.cos(a)*F.side,s=Math.sin(a); let rx=b.x-F.x,ry=b.y-F.y,t=rx*c+ry*s; t=t<0?0:t>FL?FL:t; const rad=2.3-(t/FL)*.9,px=c*t,py=s*t; let nx=rx-px,ny=ry-py,d=Math.hypot(nx,ny); if(d>=R+rad||d<1e-6)continue; nx/=d; ny/=d; b.x=F.x+px+nx*(R+rad); b.y=F.y+py+ny*(R+rad);
      const w=this.fw[i]*F.side; const im=this.bounce(b,nx,ny,this.fw[i]?.22:.3,-w*py,w*px); if(im>60&&!this.fw[i])this.emit('tap',{v:im}); }
    // déblocage
    v=Math.hypot(b.vx,b.vy); if(v<6&&!b.lane&&b.y<150){ b.still+=dt; if(b.still>1.6){ b.still=0; b.vx+=(this.rnd()-.5)*120; b.vy-=70; } } else if(!b.lane)b.still=Math.max(0,b.still-dt);
    if(b.lane&&(b.y>165)&&b.auto===undefined&&this.multi)b.auto=.6;
    if(!(b.x>-5&&b.x<105&&b.y>-5)){ b.x=94.5; b.y=170; b.vx=b.vy=0; b.lane=true; b.auto=.4; }
  }
  circle(b,x,y,r,e){ const dx=b.x-x,dy=b.y-y,d=Math.hypot(dx,dy); if(d>=R+r||d<1e-6)return false; const nx=dx/d,ny=dy/d; b.x=x+nx*(R+r); b.y=y+ny*(R+r); this.bounce(b,nx,ny,e); return true; }
  push(b,x,y,k){ const dx=b.x-x,dy=b.y-y,d=Math.hypot(dx,dy)||1,nx=dx/d,ny=dy/d,vn=b.vx*nx+b.vy*ny; if(vn<k){ b.vx+=nx*(k-vn); b.vy+=ny*(k-vn); } }
}
root.HELIOS={Game,COM,W,ARC,LEFT,RIGHT,GUIDE_L,RAMPW,INL,INR,LANES,POSTS,SL,SR,DROPS,STANDS,RAIL,RLEN,railAt,FLIP,FL,REST,UP,SUN,ORB,PR,R,MISSIONS,RANKS};
})(typeof window!=='undefined'?window:globalThis);
