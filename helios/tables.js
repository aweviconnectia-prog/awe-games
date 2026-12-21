/* AWE Flipper — les tables : plan, mécanismes et missions de chacune. L'habillage 3D est dans themes.js. */
(function(root){
'use strict';
const F=root.FLIPPER,K=F.K,T=F.TABLES,PI=Math.PI,TAU=PI*2;
const setP=(G,i,x,y,dt)=>{ const p=G.bp[i]; if(dt>0){ p.vx=(x-p.x)/dt; p.vy=(y-p.y)/dt; } p.x=x; p.y=y; };
const LANE4={y:27,posts:[30,38,46,54,62],x:[34,42,50,58]};

/* ---------- 1. HÉLIOS : trois planètes tournent autour du Soleil ---------- */
const SUN={x:46,y:64};
T.helios={name:'Hélios',sub:'Fais chauffer le Soleil',gauge:'Frénésie',gaugeB:'Points ×2',open:0,
  walls:[K.bankL,K.standR,K.guideL,K.rampR],lanes:Object.assign({t:'NOVA'},LANE4),
  banks:[{drop:1,s:K.dropsL,t:'AUBE',tag:'bank'},{s:K.stR,shield:1,pts:4000}],
  rails:[{p:K.hairR,box:K.boxR}],orbits:[{x:[3,12],y:74},{x:[81,91],y:74}],holes:[],
  bumps:[{k:'sun',x:46,y:64,r:6.5,kick:125,e:.8,pts:1500,tag:'core',on(G,b){ if(G.wantMulti&&!G.multi)G.swallow(b); }}].concat([0,1,2].map(()=>({k:'planet',x:0,y:0,r:4.2,kick:205,pts:400,inc:50,tag:'bump'})),[[20,33],[72,33]].map(p=>({k:'comet',x:p[0],y:p[1],r:3,kick:170,pts:300}))),
  init(G){ G.pa=0; }, tick(G,dt){ G.pa+=dt*.34; for(let i=0;i<3;i++){ const a=G.pa+i*TAU/3; setP(G,i+1,SUN.x+18*Math.cos(a),SUN.y+18*Math.sin(a),0); } },
  eject(G){ const a=PI*(.2+.6*G.rnd()); return {x:SUN.x+9.5*Math.cos(a),y:SUN.y+9.5*Math.sin(a),vx:150*Math.cos(a),vy:150*Math.sin(a)}; },
  swallowed:'Éclipse',multiTxt:'Vise la passerelle',
  missions:[{id:'bump',name:'Mise en orbite',txt:'Touche les planètes',n:8,up:2},{id:'bank',name:"Lever de l'aube",txt:'Couche les cibles AUBE',n:4,fix:1},{id:'ramp',name:'Passerelle dorée',txt:'Monte la passerelle',n:2},{id:'lanes',name:'Quatre feux',txt:'Allume N-O-V-A en haut',n:4,fix:1},{id:'orbit',name:'Vent solaire',txt:"Passe par les couloirs d'orbite",n:4,up:2},{id:'core',name:'Éclipse',txt:'Frappe le Soleil',n:5,up:2}],
  arrows:{ramp:[[70.6,118,6,-20],[72.6,111.5,6,-20],[74.6,105,6,-20]],orbit:[[18,92,-9,-12],[82.5,103,4,-14]],bank:[[27,108,-10,0]],core:[[46,105,0,-10],[46,98.5,0,-10],[46,92,0,-10]],bump:[[34,97,2,-10],[58,97,-2,-10]],lanes:[[34,39,0,-9],[58,39,0,-9]]}};

/* ---------- 2. ABYSSES : un courant dévie la bille, un monstre ouvre la gueule ---------- */
T.abysses={name:'Abysses',sub:'Réveille le Gardien des fonds',gauge:'Grande marée',gaugeB:'Points ×2',score:3000000,jet:150,
  walls:[K.standL,K.bankR,K.guideR,K.rampL,[[41.5,59],[38.5,47],[45,37.5],[52,34.5],[59,37.5],[65.5,47],[62.5,59]]],
  extra:[{s:[42.5,60.5,61.5,60.5],o:{r:1,e:.5,k:'jaw',when:G=>!(G.jaw>0),hit(G,b){ G.jawN++; G.add(1500); G.warm(); G.emit('beast',{x:b.x,y:b.y,n:G.jawN,p:G.val(1500)}); if(G.jawN>=3){ G.jawN=0; G.jaw=22; G.emit('jaw',{o:1}); } else if(b.vy<95)b.vy=95; }}}],
  lanes:{y:21,posts:[40,48,56,64],x:[44,52,60],t:'MER'},
  banks:[{drop:1,s:K.dropsR,t:'ONDE',tag:'bank'},{s:K.stL,shield:1,pts:4000}],
  rails:[{p:[[18.5,90,0],[18.5,80,4],[18.5,68,9],[19,54,13.5],[24,38,16],[36,28.5,17],[52,26,17],[67,29,16.5],[78,40,15.5],[85,56,14],[87.2,76,12],[87,98,9.6],[84.5,114,7.6],[80.5,125,5.6],[79,133,3.2]],box:K.boxL,mid:.3}],
  orbits:[{x:[4,14],y:74},{x:[83,91],y:74}],
  holes:[{x:52,y:51,r:6.5,pts:6000,tag:'core',t:1.3,when:G=>G.jaw>0,out:[52,66,0,120],on(G){ G.jaw=0; G.emit('jaw',{o:0}); }}],
  bumps:[{k:'jelly',x:35,y:79,r:4.4,kick:200,pts:450,inc:50,tag:'bump'},{k:'jelly',x:69,y:77,r:4.4,kick:200,pts:450,inc:50,tag:'bump'},{k:'jelly',x:73,y:34,r:3.6,kick:180,pts:350,inc:50,tag:'bump'},{k:'jelly',x:31,y:33,r:3.6,kick:180,pts:350,inc:50,tag:'bump'}],
  init(G){ G.jaw=0; G.jawN=0; G.cur=0; G.curS=0; },
  tick(G,dt){ if(G.jaw>0&&(G.jaw-=dt)<=0){ G.jaw=0; G.emit('jaw',{o:0}); } const c=Math.sin(G.t*TAU/15); G.cur=Math.max(-1,Math.min(1,c*1.8)); const s=c>.3?1:c<-.3?-1:0; if(s!==G.curS){ G.curS=s; if(s&&dt)G.emit('current',{s}); }
    setP(G,0,36+3.6*Math.sin(G.t*.9),79+1.6*Math.sin(G.t*1.3),dt); setP(G,1,69.5+3.6*Math.sin(G.t*.8+2),77+1.6*Math.sin(G.t*1.1+1),dt); setP(G,2,73,34+1.2*Math.sin(G.t*1.4),dt); setP(G,3,31,33+1.2*Math.sin(G.t*1.2+2),dt); },
  force(G,b,dt){ if(b.y>64&&b.y<126)b.vx+=G.cur*58*dt; },
  eject(G){ const a=PI*(.3+.4*G.rnd()); return {x:52,y:66,vx:140*Math.cos(a),vy:140*Math.sin(a)}; },
  swallowed:'Le Gardien',multiTxt:'Vise le tube de verre',
  missions:[{id:'bump',name:'Bal des méduses',txt:'Touche les méduses',n:8,up:2},{id:'orbit',name:'Tour du récif',txt:'Passe par les couloirs du récif',n:3,up:2},{id:'bank',name:'Onde de choc',txt:'Couche les cibles ONDE',n:4,fix:1},{id:'ramp',name:'Tube de verre',txt:'Plonge dans le tube à gauche',n:2},{id:'lanes',name:'Haute mer',txt:'Allume M-E-R en haut',n:3,fix:1},{id:'core',name:'Le Gardien',txt:'Frappe la mâchoire puis entre dans la gueule',n:2}],
  arrows:{ramp:[[24.4,118,-6,-20],[22.4,111.5,-6,-20],[20.4,105,-6,-20]],orbit:[[12.5,103,-4,-14],[77,92,9,-12]],bank:[[68,108,10,0]],core:[[52,103,0,-10],[52,96.5,0,-10],[52,90,0,-10]],bump:[[38,96,-1,-10],[66,96,1,-10]],lanes:[[44,31,0,-9],[60,31,0,-9]]}};

/* ---------- 3. HORLOGERIE : engrenages qui entraînent la bille, heures qui changent la table ---------- */
const gear=(x,y,r,s)=>({k:'gear',x,y,r,kick:62,e:.55,pts:500,inc:30,tag:'bump',spin:G=>s*G.dir*(G.frenzy>0?13:7.5),on(G,b){ G.advance(5,b.x,b.y); }});
T.horloge={name:'Horlogerie',sub:'Fais sonner minuit',gauge:'Heure folle',gaugeB:'Points ×2',score:8000000,jet:300,
  walls:[K.bankL,K.standR,K.guideL,K.rampR],lanes:{y:27,posts:LANE4.posts,x:LANE4.x,t:['I','II','III','IV']},
  banks:[{drop:1,s:K.dropsL,t:'ROUE',tag:'bank',done(G){ G.advance(30,20,108); }},{s:K.stR,shield:1,pts:4000}],
  rails:[{p:[[76.5,90,0],[76.5,82,3],[76.5,72,8],[77,60,12.5],[75,44,15.5],[67,31,17],[54,24.5,17.5],[40,24.5,17],[26,31,16],[15.5,44,14.5],[9.5,62,13],[9,84,11],[9.5,104,9],[12,118,6.6],[15.4,126,5],[16,133,3.2]],box:K.boxR,mid:.3}],
  orbits:[{x:[3,12],y:74},{x:[81,91],y:74}],
  holes:[{x:20.5,y:37,r:2.7,vmax:250,pts:3000,tag:'core',t:1.5,out:[22,41,70,30],on(G){ G.emit('coucou'); }}],
  bumps:[gear(46,64,9,1),gear(25.5,57,5.4,-1),gear(66,53,5.2,-1),{k:'bob',x:46,y:100,r:3.5,kick:150,e:.8,pts:900,inc:50,tag:'bob'}],
  init(G){ G.dir=1; G.min=0; G.hour=0; G.advance=(m,x,y)=>{ if(G.tilted)return; G.min+=m; while(G.min>=60){ G.min-=60; G.hour=G.hour%12+1; G.dir=-G.dir; const p=1500*G.hour; G.add(p); G.emit('hour',{h:G.hour,x,y,p:G.val(p)}); G.hit('heure'); if(G.hour===12&&!G.multi&&!G.held&&!G.queue)G.wantMulti=true; } }; },
  tick(G,dt){ const a=.72*Math.sin(G.t*1.65); setP(G,3,46+23*Math.sin(a),78+23*Math.cos(a),dt); },
  eject(G){ const a=PI*(.05+.35*G.rnd()); return {x:24,y:42,vx:140*Math.cos(a),vy:60*Math.sin(a)}; },
  swallowed:'Minuit',multiTxt:'Vise le grand rail',
  missions:[{id:'bump',name:'Remontage',txt:'Fais tourner les engrenages',n:10,up:3},{id:'bank',name:'Grande roue',txt:'Couche les cibles ROUE',n:4,fix:1},{id:'heure',name:'Le temps file',txt:"Fais sonner l'horloge",n:1},{id:'ramp',name:'Échappement',txt:'Lance la bille sur le grand rail',n:2},{id:'bob',name:'Balancier',txt:'Touche le balancier',n:3},{id:'core',name:'Minuit',txt:'Entre dans la maison du coucou',n:1}],
  arrows:{ramp:[[70.6,118,6,-20],[72.6,111.5,6,-20],[74.6,105,6,-20]],heure:[[36,90,3,-10],[56,90,-3,-10]],bank:[[27,108,-10,0]],core:[[25,45,-4,-8]],bump:[[33,97,-2,-10],[59,97,2,-10]],bob:[[46,113,0,-10]]}};

/* ---------- 4. CLUB DE NUIT : tout bat sur la musique ---------- */
const onBeat=G=>{ const f=G.beat-Math.floor(G.beat); return f<.24||f>.86; };
const spk=(x,y,r)=>({k:'spk',x,y,r,kick:195,pts:450,inc:50,tag:'bump',boost:G=>onBeat(G)?2:1});
T.club={name:'Club de nuit',sub:'Frappe sur le temps, lance le drop',gauge:'Drop',gaugeB:'Points ×2',score:15000000,jet:500,bpm:128,beat0:.331,
  walls:[K.standL,K.standR,K.rampL,K.rampR,[[33.5,51],[33.5,39],[47.5,33.5],[61.5,39],[61.5,51]]],
  lanes:{y:24,posts:[31.5,39.5,47.5,55.5,63.5],x:[35.5,43.5,51.5,59.5],t:'CLUB'},
  banks:[{drop:1,s:[0,1,2,3].map(i=>[35.4+i*6.4,51.5,40.4+i*6.4,51.5]),t:'BASS',tag:'bank',reset:24},{s:K.stR,shield:1,pts:4000},{s:K.stL,pts:9000,done(G){ G.jet+=3; G.emit('mystery',{a:'Carré VIP',b:'+3 jetons'}); }}],
  rails:[{p:K.hairL,box:K.boxL},{p:K.hairR,box:K.boxR}],orbits:[{x:[4,14],y:74},{x:[81,91],y:74}],
  holes:[{x:47.5,y:43,r:5,pts:6000,tag:'core',t:1.4,out:[47.5,57,0,130],after(G){ G.bk[0].t=G.bk[0].t>0?.3:0; G.bk[0].on.fill(1); G.emit('bankreset',{b:0}); }}],
  bumps:[spk(33.5,68,4.6),spk(61.5,68,4.6),spk(22,34,3.4),spk(72.5,34,3.4)],
  platters:[{x:25,y:49,r:6.4,s:1},{x:70,y:49,r:6.4,s:-1}],
  init(){}, tick(G,dt){ G.beat+=dt*128/60; },
  force(G,b,dt){ for(const p of this.platters){ const dx=b.x-p.x,dy=b.y-p.y,d=Math.hypot(dx,dy); if(d<p.r+1&&d>.2){ const w=150*p.s; b.vx+=(-dy/d*w-b.vx)*3.2*dt; b.vy+=(dx/d*w-b.vy)*3.2*dt; if(!(b.cd.pl>G.t)){ b.cd.pl=G.t+1; G.add(600); G.emit('platter',{x:b.x,y:b.y,i:p.s>0?0:1}); G.hit('platter'); } } } },
  eject(G){ const a=PI*(.25+.5*G.rnd()); return {x:47.5,y:57,vx:140*Math.cos(a),vy:140*Math.sin(a)}; },
  swallowed:'Montée',multiTxt:'Vise les deux rampes',
  missions:[{id:'bump',name:'Balance des basses',txt:'Frappe les enceintes',n:8,up:2},{id:'ramp',name:'Entrée VIP',txt:'Monte une des deux rampes',n:2},{id:'bank',name:'Gros son',txt:'Couche les cibles BASS',n:4,fix:1},{id:'platter',name:'Scratch',txt:'Passe sur les platines',n:2},{id:'lanes',name:'File d’attente',txt:'Allume C-L-U-B en haut',n:4,fix:1},{id:'core',name:'Le drop',txt:'Entre dans la cabine du DJ',n:1}],
  arrows:{ramp:[[24.4,118,-6,-20],[21.4,108,-6,-20],[70.6,118,6,-20],[73.6,108,6,-20]],bank:[[41,60,0,-10],[54,60,0,-10]],core:[[47.5,103,0,-10],[47.5,96.5,0,-10],[47.5,90,0,-10]],bump:[[36,92,-2,-10],[59,92,2,-10]],platter:[[29,59,-3,-8],[66,59,3,-8]],lanes:[[35.5,31,0,-6],[59.5,31,0,-6]]}};
F.ORDER=['helios','abysses','horloge','club'];
Object.values(T).forEach(F.compile);
})(typeof window!=='undefined'?window:globalThis);
