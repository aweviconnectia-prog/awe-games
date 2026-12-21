/* AWE Flipper — rendu commun à toutes les tables. L'univers de chaque table vient de themes.js. */
import * as THREE from 'three';
import {mergeGeometries} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js';
import {RoomEnvironment} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/environments/RoomEnvironment.js';
import {THEMES} from './themes.js';
const F=window.FLIPPER,REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches;
export const V=(x,y,h=0)=>new THREE.Vector3(x-51,h,y-95);
let env=null;
const canvasTex=(w,h,f)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; f(c.getContext('2d'),c); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; };
const haloT=canvasTex(64,64,g=>{ const q=g.createRadialGradient(32,32,2,32,32,32); q.addColorStop(0,'rgba(255,255,255,.95)'); q.addColorStop(.35,'rgba(255,255,255,.35)'); q.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=q; g.fillRect(0,0,64,64); });
export const rng=s=>()=>(s=(s*16807)%2147483647)/2147483647;

export function createWorld(rd,id){
  const T=F.TABLES[id],TH=THEMES[id],L=TH.look,sc=new THREE.Scene(),upd=[],ev={},dyn=new Set();
  if(!env)env=new THREE.PMREMGenerator(rd).fromScene(new RoomEnvironment(),.04).texture; sc.environment=env;
  sc.background=canvasTex(256,512,g=>{ g.fillStyle=L.bg; g.fillRect(0,0,256,512); const rn=rng(9); for(let i=0;i<26;i++){ const x=rn()*256,y=rn()*512,R=10+rn()*42,q=g.createRadialGradient(x,y,0,x,y,R),k=L.bokeh[i%L.bokeh.length]; q.addColorStop(0,'rgba('+k+',.3)'); q.addColorStop(.75,'rgba('+k+',.16)'); q.addColorStop(1,'rgba('+k+',0)'); g.fillStyle=q; g.fillRect(0,0,256,512); } });
  const M=(c,r=.4,m=0,x)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:r,metalness:m,envMapIntensity:.75},x));
  const mat={trim:M(L.trim,.24,1,{envMapIntensity:1.25}),dark:M(L.dark,.3,.2,{envMapIntensity:.35}),body:M(L.body,.25,.05,{envMapIntensity:.5}),rub:M(L.rub||'#f3e3c4',.55),flip:M(L.flip,.32,0,{envMapIntensity:.9}),steel:M('#f4fafb',.2,1,{envMapIntensity:2.1,emissive:'#8fa6ab',emissiveIntensity:.28}),post:M(L.post||L.flip,.3)},stat=new Set(Object.values(mat).filter(m=>m!==mat.steel));
  const mesh=(g,m,p,sh=true)=>{ const o=new THREE.Mesh(g,m); if(p)o.position.copy(p); o.castShadow=sh; o.receiveShadow=true; sc.add(o); return o; };
  const key=new THREE.DirectionalLight(L.key||'#fff0d8',L.keyI||2.5); key.position.set(-60,130,-70); key.castShadow=true; key.shadow.mapSize.set(1024,2048); Object.assign(key.shadow.camera,{left:-62,right:62,top:105,bottom:-105,near:20,far:330}); key.shadow.bias=-.0006; key.shadow.normalBias=.25; sc.add(key);
  const heart=new THREE.PointLight(L.glow,L.glowI||480,95,1.7); heart.position.copy(V(L.core[0],L.core[1],17)); sc.add(heart);
  const block=(p,h=5,m=mat.dark)=>{ const g=new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q=>new THREE.Vector2(q[0],-q[1]))),{depth:h,bevelEnabled:false}); g.rotateX(-Math.PI/2); g.translate(-51,0,-95); return mesh(g,m); };
  const tube=(P,r,m,curve,sh)=>{ const path=curve?new THREE.CatmullRomCurve3(P):P.reduce((c,q,i)=>{ if(i)c.add(new THREE.LineCurve3(P[i-1],q)); return c; },new THREE.CurvePath()); return mesh(new THREE.TubeGeometry(path,Math.max(2,P.length*(curve?3:4)),r,curve===2?14:8,false),m,null,sh!==false); };
  const rail=(p,h=5,r=.55,m=mat.trim)=>{ for(let i=0;i<p.length-1;i++){ const a=V(...p[i],0),b=V(...p[i+1],0),d=b.clone().sub(a),l=d.length(),w=mesh(new THREE.BoxGeometry(l+.3,h,r*1.5),mat.dark,a.clone().add(b).multiplyScalar(.5).setY(h/2)); w.rotation.y=-Math.atan2(d.z,d.x); } tube(p.map(q=>V(q[0],q[1],h)),r,m); };

  /* lampes */
  const lamps=[],halo=(col,s,flat)=>{ const m=new THREE.MeshBasicMaterial({map:haloT,color:col,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}); return flat?new THREE.Mesh(new THREE.PlaneGeometry(s,s).rotateX(-Math.PI/2),m):new THREE.Sprite(new THREE.SpriteMaterial({map:haloT,color:col,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false})); };
  function lamp(x,y,col,r=1.35,geo){ const m=new THREE.MeshStandardMaterial({color:new THREE.Color(col).multiplyScalar(.2),emissive:col,emissiveIntensity:0,roughness:.3}),o=mesh(geo||new THREE.CylinderGeometry(r,r,.3,18),m,V(x,y,.16),false),h=halo(col,r*7,1); dyn.add(o); h.position.copy(V(x,y,.5)); sc.add(h); if(!geo)mesh(new THREE.TorusGeometry(r+.1,.16,6,18).rotateX(Math.PI/2),mat.trim,V(x,y,.25),false); const l={o,on:0,v:0,fl:0,set(){ m.emissiveIntensity=this.v*2.6; h.material.opacity=this.v*.85; }}; lamps.push(l); return l; }
  const arrow=(x,y,dx,dy,col)=>{ const l=lamp(x,y,col,1.9,new THREE.CylinderGeometry(1.9,1.9,.3,3)); l.o.rotation.y=Math.atan2(dx,dy); l.o.scale.set(.85,1,1.15); return l; };
  const bulbs=[]; function bulb(x,y,h){ const m=new THREE.MeshStandardMaterial({color:new THREE.Color(L.bulb).multiplyScalar(.25),emissive:L.bulb,emissiveIntensity:0,roughness:.25}),o=mesh(new THREE.SphereGeometry(1,10,7),m,V(x,y,h),false),s=halo(L.bulb,7); dyn.add(o); s.scale.setScalar(7); s.position.copy(o.position).setY(h+.8); sc.add(s); bulbs.push({v:0,set(v){ this.v+=(v-this.v)*.35; m.emissiveIntensity=this.v*2.6; s.material.opacity=this.v*.7; }}); }

  /* étincelles, points flottants */
  const PN=160,pg=new THREE.BufferGeometry(),pp=new Float32Array(PN*3).fill(-999),pc=new Float32Array(PN*3),pv=[]; pg.setAttribute('position',new THREE.BufferAttribute(pp,3)); pg.setAttribute('color',new THREE.BufferAttribute(pc,3)); const pts=new THREE.Points(pg,new THREE.PointsMaterial({size:3.4,map:haloT,vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})); pts.frustumCulled=false; sc.add(pts); let pi=0;
  function spark(x,y,n,col,sp=40,h=4){ const c=new THREE.Color(col),o=V(x,y,h); if(REDUCE)n=Math.ceil(n/3); while(n--){ const i=pi++%PN,a=Math.random()*6.283,s=sp*(.35+Math.random()*.8); pv[i]={x:Math.cos(a)*s,y:sp*(.2+Math.random()*.7),z:Math.sin(a)*s,l:.55,c}; pp[i*3]=o.x; pp[i*3+1]=o.y; pp[i*3+2]=o.z; } }
  const pops=Array.from({length:7},()=>{ const c=document.createElement('canvas'); c.width=256; c.height=80; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,toneMapped:false})); s.visible=false; s.renderOrder=9; sc.add(s); return {c,t,s,l:0}; }); let po=0;
  function pop(x,y,txt){ const p=pops[po++%pops.length],g=p.c.getContext('2d'); g.clearRect(0,0,256,80); g.font='54px Righteous'; g.textAlign='center'; g.textBaseline='middle'; g.lineWidth=12; g.lineJoin='round'; g.strokeStyle='#0c0608'; g.strokeText(txt,128,42); g.fillStyle='#fff6e3'; g.fillText(txt,128,42); p.t.needsUpdate=true; p.s.position.copy(V(Math.max(14,Math.min(82,x)),y,14)); p.s.visible=true; p.l=.9; }

  const w={THREE,T,L,F,sc,V,M,mat,mesh,block,tube,rail,lamp,arrow,halo,haloT,canvasTex,rng,upd,ev,dyn,stat,spark,pop,heart,key,REDUCE,shared:m=>{ stat.add(m); return m; }};

  /* plateau peint */
  const floorM=new THREE.MeshPhysicalMaterial({color:'#fff',roughness:L.rough||.5,metalness:0,clearcoat:.8,clearcoatRoughness:.12,envMapIntensity:.2});
  const paint=()=>{ if(floorM.map)floorM.map.dispose(); floorM.map=canvasTex(1024,2048,g=>{ g.scale(1024/102,2048/190);
    const h={T:Math.PI*2,rn:rng(7),tag(t,x,y,a=0,s=3.6,col='#fff1d6'){ g.save(); g.translate(x,y); g.rotate(a); g.textAlign='center'; g.textBaseline='middle'; g.lineJoin='round'; g.font='700 '+s+'px "Barlow Condensed"'; g.lineWidth=1.1; g.strokeStyle='#0c0608'; g.strokeText(t,0,0); g.fillStyle=col; g.fillText(t,0,0); g.restore(); },
      grad(stops,q){ stops.forEach(s=>q.addColorStop(...s)); return q; },
      sign(t,s,c1,c2,c3,skew=-.12){ g.save(); g.translate(47.5,140); g.transform(1,0,skew,1,0,0); g.textAlign='center'; g.textBaseline='middle'; g.lineJoin='round'; g.font=s+'px Righteous'; g.lineWidth=3.2; g.strokeStyle='#0c0608'; g.strokeText(t,0,0); g.lineWidth=1.5; g.strokeStyle=c3; g.strokeText(t,0,0); g.fillStyle=h.grad([[0,c1],[.5,c2],[.52,c3],[1,c1]],g.createLinearGradient(0,-s/2,0,s/2)); g.fillText(t,0,0); g.restore(); }};
    TH.floor(g,h);
    g.fillStyle=L.lane||'#100a0c'; g.fillRect(91,46,11,144); for(let y=58;y<168;y+=9){ g.fillStyle=L.chev[y<76?0:y<120?1:2]; g.beginPath(); g.moveTo(94.5,y); g.lineTo(97.2,y+4.4); g.lineTo(94.5,y+3); g.lineTo(91.8,y+4.4); g.fill(); }
    T.banks.forEach(b=>{ if(!b.t||!b.drop)return; [...b.t].forEach((c,i)=>{ const s=b.s[i],mx=(s[0]+s[2])/2,my=(s[1]+s[3])/2,hz=s[1]===s[3]; h.tag(c,hz?mx:mx<47?mx+10:mx-10,hz?my+4.6:my+.3,0,5.4,L.txt); }); });
    h.tag('RETOUR',8,144,-Math.PI/2,3.2); }); floorM.map.anisotropy=8; floorM.needsUpdate=true; };
  { const g=new THREE.PlaneGeometry(102,190); g.rotateX(-Math.PI/2); const f=mesh(g,floorM,null,false); dyn.add(f); } paint();

  /* caisse et murs */
  [-52.6,52.6].forEach(x=>mesh(new THREE.BoxGeometry(4,13,199),mat.body,new THREE.Vector3(x,1.5,0))); mesh(new THREE.BoxGeometry(109,13,4),mat.body,new THREE.Vector3(0,1.5,-97)); mesh(new THREE.BoxGeometry(109,9,4),mat.body,new THREE.Vector3(0,0,97)); [-50.9,50.9].forEach(x=>mesh(new THREE.BoxGeometry(.9,.7,194),mat.trim,new THREE.Vector3(x,8.2,0),false));
  { const s=new THREE.Shape(); s.moveTo(0,0); s.lineTo(102,0); s.lineTo(102,-52); F.ARC.slice().reverse().forEach(p=>s.lineTo(p[0],-p[1])); s.lineTo(0,-52); s.lineTo(0,0); const g=new THREE.ExtrudeGeometry(s,{depth:5,bevelEnabled:false}); g.rotateX(-Math.PI/2); g.translate(-51,0,-95); mesh(g,mat.dark); }
  block([[102,51],[98,51],[98,190],[102,190]]); T.walls.forEach(p=>{ if(p[0][0]===4)block([[0,51],...p,[0,186]]); else if(p[0][0]===91)block([[92,p[0][1]-1],...p,[92,p[p.length-1][1]+1]]); rail(p,T.rails.some(r=>p.length===6&&p[0][0]>r.box[0]-8&&p[0][0]<r.box[1]+8&&p[0][1]===101)?4:5); });
  rail(F.ARC); rail([[91,186],[91,50]]); rail([[98,51],[98,186]]); rail(F.INL,3.4,.45); rail(F.INR,3.4,.45);
  F.ARC.forEach((p,i)=>{ if(i%3===0&&i>1&&i<47){ const a=Math.atan2(p[1]-51,p[0]-51); bulb(51+49.6*Math.cos(a),51+49.6*Math.sin(a),6); } }); for(let y=60;y<168;y+=9){ if(y<84||y>130)bulb(1.9,y,6); bulb(100,y,6); }
  if(T.lanes)T.lanes.posts.forEach(x=>{ mesh(new THREE.CapsuleGeometry(.75,6.5,4,8).rotateX(Math.PI/2),mat.post,V(x,T.lanes.y-.3,3)); [-3.5,3].forEach(d=>mesh(new THREE.CylinderGeometry(.55,.55,3,8),mat.trim,V(x,T.lanes.y+d,1.5))); });

  /* frondes */
  const plast=M(L.sling,.15,0,{emissive:L.sling,emissiveIntensity:.25,transparent:true,opacity:.86});
  const slings=[F.SL,F.SR].map(p=>{ const c=[(p[0][0]+p[1][0]+p[2][0])/3,(p[0][1]+p[1][1]+p[2][1])/3]; dyn.add(block(p.map(a=>[a[0]+(c[0]-a[0])*.2,a[1]+(c[1]-a[1])*.12]),4.2,plast)); p.forEach(a=>{ mesh(new THREE.CylinderGeometry(1,1,4.4,12),mat.rub,V(...a,2.2)); mesh(new THREE.SphereGeometry(.7,10,7),mat.trim,V(...a,4.6)); });
    const band=(A,B)=>{ const a=V(...A,3),b=V(...B,3),d=b.clone().sub(a),o=mesh(new THREE.CapsuleGeometry(.5,d.length()-.6,4,8),mat.rub,a.add(b).multiplyScalar(.5)); o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); return o; }; band(p[0],p[1]); band(p[1],p[2]); const m=band(p[0],p[2]); dyn.add(m); return {m,t:0}; });

  /* passerelles : fils métalliques ou tube de verre */
  T.rails.forEach((r,ri)=>{ const A=[],B=[],C=[],R=r.R; for(let s=0;s<=R.L;s+=2.2){ const q=R.at(s),n=Math.hypot(q.dx,q.dy)||1; A.push(V(q.x-q.dy/n*2.6,q.y+q.dx/n*2.6,q.h+1.1)); B.push(V(q.x+q.dy/n*2.6,q.y-q.dx/n*2.6,q.h+1.1)); C.push(V(q.x,q.y,q.h+2.4)); if(Math.round(s/2.2)%5===2&&q.h>3){ const a=A[A.length-1],b=B[B.length-1],mid=a.clone().add(b).multiplyScalar(.5); mid.y-=2.4; if(L.ramp!=='glass')mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a,mid,b),8,.2,6),mat.trim); else { const t=mesh(new THREE.TorusGeometry(3.05,.3,6,20),mat.trim,V(q.x,q.y,q.h+2.4)); t.lookAt(V(q.x+q.dx,q.y+q.dy,q.h+2.4+q.dh)); } } }
    if(L.ramp==='glass'){ dyn.add(tube(C,2.95,new THREE.MeshPhysicalMaterial({color:L.rampC,roughness:.05,metalness:0,transparent:true,opacity:.2,envMapIntensity:1.6,side:THREE.DoubleSide,depthWrite:false,emissive:L.rampC,emissiveIntensity:.12}),2,false)); } else { tube(A,.36,mat.trim,1); tube(B,.36,mat.trim,1); }
    const P=[],I=[]; let n=0; for(let s=0;s<=(L.ramp==='glass'?26:46);s+=2){ const q=R.at(s),k=Math.hypot(q.dx,q.dy)||1; [-1,1].forEach(e=>{ const v=V(q.x+e*q.dy/k*3.2,q.y-e*q.dx/k*3.2,q.h+.15); P.push(v.x,v.y,v.z); }); if(n){ const a=n*2-2; I.push(a,a+1,a+2,a+1,a+3,a+2); } n++; } const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setIndex(I); g.computeVertexNormals(); dyn.add(mesh(g,M(L.rampC,.3,.15,{transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false}),null,false)); });

  /* cibles */
  const letter=(t,col,bg,s=96)=>canvasTex(128,128,g=>{ if(bg){ g.fillStyle=bg; g.fillRect(0,0,128,128); } g.fillStyle=col; g.font=s+'px Righteous'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(t,64,70); }); w.letter=letter;
  const banks=T.banks.map((b,bi)=>b.s.map((s,i)=>{ const hz=s[1]===s[3],l=Math.hypot(s[2]-s[0],s[3]-s[1])+.2,m=M(b.drop?L.drop:L.stand,b.drop?.35:.25,0,b.drop?{}:{emissive:L.stand,emissiveIntensity:0}),o=mesh(new THREE.BoxGeometry(hz?l:1.5,b.drop?5.6:4.8,hz?1.5:l),m,V((s[0]+s[2])/2,(s[1]+s[3])/2,2.7)); dyn.add(o); const mx=(s[0]+s[2])/2,my=(s[1]+s[3])/2,lx=hz?mx:mx<47?mx+(b.drop?5.4:3.2):mx-(b.drop?5.4:3.2); return {o,m,l:lamp(lx,hz?my+9:my+.2,b.drop?L.lampB:L.lampS,b.drop?1.25:1)}; }));
  const signs=[]; function letters(){ signs.splice(0).forEach(o=>{ sc.remove(o); o.material.map.dispose(); }); if(T.lanes)[...T.lanes.t].forEach((t,i)=>{ const o=new THREE.Mesh(new THREE.PlaneGeometry(5.4,5.4).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:letter(t,'#fff6e3',0,t.length>2?52:t.length>1?70:96),transparent:true,depthWrite:false})); o.position.copy(V(T.lanes.x[i],T.lanes.y,.4)); sc.add(o); signs.push(o); }); }

  /* inserts */
  const Lane=T.lanes?T.lanes.x.map(x=>lamp(x,T.lanes.y+7.4,L.lampL)):[],Orb=T.orbits.map((o,i)=>{ const left=(o.x[0]+o.x[1])/2<47; return lamp(left?8:87,left?(T.walls[0]===F.K.bankL?81:93):(T.walls.includes(F.K.bankR)?81:93),L.lampO); }),AR={}; for(const k in T.arrows)AR[k]=T.arrows[k].map(a=>arrow(...a,L.arrow[k]||L.lampL));
  const Save=lamp(47.5,170,L.lampS,1.7),Kb=lamp(8,134,L.flip,1.5),Heat=Array.from({length:10},(_,i)=>lamp(29+i*4.1,122.5-4*Math.sin((i+.5)/10*Math.PI),L.heat[i>6?2:i>3?1:0],1.15)),Rank=F.RANKS.map((_,i)=>{ const a=Math.PI*(1-(i+.5)/10); return lamp(47.5+21*Math.cos(a),133-7*Math.sin(a),L.lampL,1.05); });

  /* tourniquets, flippers, lanceur, tablier, billes */
  const spins=T.orbits.map(o=>{ const x=(o.x[0]+o.x[1])/2+(o.x[0]===3?.5:0),l=o.x[1]-o.x[0]-1.6,b=mesh(new THREE.BoxGeometry(l-1.6,4.6,.4),[mat.trim,mat.trim,mat.trim,mat.trim,mat.flip,M(L.stand,.3)],V(x,o.y,3.4)); dyn.add(b); mesh(new THREE.CylinderGeometry(.2,.2,l,8).rotateZ(Math.PI/2),mat.trim,V(x,o.y,3.4),false); return b; });
  const flips=F.FLIP.map(P=>{ const g=new THREE.Group(); g.position.copy(V(P.x,P.y,0)); const s=new THREE.Shape(),l=F.FL,a=Math.acos(.9/l); s.absarc(0,0,2.3,a,2*Math.PI-a,false); s.absarc(l,0,1.4,-a,a,false); const m=(k,h,mt,y)=>{ const q=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.12,bevelThickness:.12,bevelSegments:2,curveSegments:14}).rotateX(-Math.PI/2),mt); q.scale.set(k,1,k); q.position.y=y; q.castShadow=true; g.add(q); return q; }; m(1,2.6,mat.flip,.7); m(.86,.5,mat.rub,3.4).position.x=.5; const c=new THREE.Mesh(new THREE.SphereGeometry(1.1,14,9),mat.trim); c.position.y=4; g.add(c); sc.add(g); return g; });
  const plung=mesh(new THREE.CylinderGeometry(1.5,1.5,2.4,18).rotateX(Math.PI/2),mat.flip,V(94.5,175,2.4)),rod=mesh(new THREE.CylinderGeometry(.55,.55,14,10).rotateX(Math.PI/2),mat.steel,V(94.5,183,2.4)),coils=Array.from({length:7},()=>mesh(new THREE.TorusGeometry(1.35,.2,6,16),mat.trim,V(94.5,180,2.4),false)); [plung,rod,...coils].forEach(o=>dyn.add(o));
  { const a=[[0,190],[0,170],[12,163],[27,173],[38,190]],b=a.map(p=>[95-p[0],p[1]]); b[0][0]=b[1][0]=91; [a,b].forEach(p=>{ block(p,5.2); tube(p.slice(1).map(q=>V(q[0],q[1],5.4)),.45,mat.trim); }); }
  const pool=Array.from({length:5},()=>{ const o=mesh(new THREE.SphereGeometry(2.4,26,18),mat.steel); dyn.add(o); o.visible=false; const tr=Array.from({length:8},(_,i)=>{ const s=halo(L.trail,1); s.scale.setScalar(5.6-i*.45); sc.add(s); return s; }); return {o,tr,h:[]}; });

  TH.build(w); const bumps=T.bumps.map((b,i)=>Object.assign({t:0},TH.bump(w,b,i)));
  /* tout ce qui ne bouge pas est fusionné par matière */
  { const by=new Map(); sc.children.slice().forEach(o=>{ if(!o.isMesh||o.isInstancedMesh||dyn.has(o)||!stat.has(o.material))return; o.updateMatrix(); const g=(o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()).applyMatrix4(o.matrix); for(const k in g.attributes)if(!['position','normal'].includes(k))g.deleteAttribute(k); g.groups=[]; (by.get(o.material)||by.set(o.material,[]).get(o.material)).push(g); sc.remove(o); }); by.forEach((l,m)=>mesh(mergeGeometries(l),m)); }

  let clock=0,flash=0; const st={flash:0,hit:0};
  return {sc,T,L,TH,spark,pop,ready(){ paint(); letters(); if(TH.fonts)TH.fonts(w); },
    flashAll(t){ lamps.forEach(l=>l.fl=t); }, boom(v){ flash=Math.max(flash,v); }, slingHit(i){ slings[i].t=1; }, laneFl(i,t){ if(Lane[i])Lane[i].fl=t; }, orbFl(i){ Orb[i].fl=1; }, rampFl(){ (AR.ramp||[]).forEach(l=>l.fl=1); }, bankFl(i){ banks[i].forEach(b=>b.l.fl=1); },
    on(e){ if(e.t==='bump'){ bumps[e.i].t=1; if(bumps[e.i].hit)bumps[e.i].hit(e); } if(ev[e.t])ev[e.t](e); },
    get exposure(){ return 1.12+(REDUCE?0:.35*flash); },
    draw(dt,G,mode){ clock+=dt; const m=G.mission(),bl=Math.sin(clock*7)>0?1:.12,at=mode==='title',sq=Math.floor(clock*8); flash=Math.max(0,flash-dt*1.6); st.flash=flash;
      Lane.forEach((l,i)=>l.on=G.lanes[i]?1:m.id==='lanes'?bl*.7:0); Orb.forEach(l=>l.on=m.id==='orbit'?bl:.1); for(const k in AR){ const on=m.id===k||(k==='ramp'&&G.multi); AR[k].forEach((l,i)=>l.on=on?(AR[k].length>2?(sq%3===i%3?1:.18):bl):.1); }
      banks.forEach((b,bi)=>b.forEach((c,i)=>{ const up=G.bk[bi].on[i],D=T.banks[bi].drop; c.l.on=!up?1:D&&m.id==='bank'?bl*.7:.07; if(D)c.o.position.y+=((up?2.8:-3.2)-c.o.position.y)*Math.min(1,dt*22); else c.m.emissiveIntensity=up?0:.9; }));
      Save.on=G.save>0||G.armSave||(G.fresh&&!at)?(G.save>0&&G.save<4?(Math.sin(clock*16)>0?1:0):1):0; Kb.on=G.kb?1:.06; Heat.forEach((l,i)=>l.on=G.frenzy>0?(sq%2===i%2?1:.2):G.heat>=(i+1)*3?1:.06); Rank.forEach((l,i)=>l.on=i<=G.rank?.75:0);
      lamps.forEach((l,i)=>{ let t=l.on; if(at)t=.15+.75*Math.max(0,Math.sin(clock*2.6-i*.42)); if(l.fl>0){ l.fl-=dt; t=Math.sin(clock*34+i)>0?1:.15; } l.v+=(t-l.v)*Math.min(1,dt*18); l.set(); });
      const f=G.frenzy>0||G.multi||flash>0,h=clock*(f?16:5); bulbs.forEach((b,i)=>b.set(at||f?(((Math.floor(h-i)%3)+3)%3===0?1:.08):(((Math.floor(h-i)%6)+6)%6===0?.9:.14)));
      const E=G.held?Math.min(1,(1.6-G.held.t)*2,G.held.t*4):0; heart.intensity=((L.glowI||480)+2200*flash)*(1-.85*E); key.intensity=(L.keyI||2.5)*(1-.7*E); st.E=E; st.at=at; st.clock=clock;
      bumps.forEach((b,i)=>{ b.t=Math.max(0,b.t-dt*4.5); if(b.upd)b.upd(dt,G,G.bp[i],b.t*b.t,st); }); upd.forEach(u=>u(dt,G,st));
      slings.forEach(s=>{ s.t=Math.max(0,s.t-dt*7); s.m.scale.set(1+s.t*2.2,1,1+s.t*2.2); }); spins.forEach((o,i)=>o.rotation.x=G.spin[i].a); flips.forEach((g,i)=>g.rotation.y=i?Math.PI+G.fa[i]:-G.fa[i]);
      const pl=G.pull*7; plung.position.z=80.2+pl; rod.position.z=88+pl*.6; coils.forEach((c,i)=>c.position.z=82+pl+i*(1.9-pl*.13));
      let sp=0; pool.forEach((p,i)=>{ const b=G.balls[i]; p.o.visible=!!b; if(!b){ p.h.length=0; p.tr.forEach(s=>s.material.opacity=0); return; } p.o.position.copy(V(b.x,b.y,2.4+b.h)); p.o.rotation.x+=b.vy*dt*.4; const v=Math.hypot(b.vx,b.vy); if(b.rail<0&&v>8)sp=Math.max(sp,v); p.h.unshift(p.o.position.clone()); if(p.h.length>9)p.h.pop(); if(p.h[1]&&p.h[0].distanceTo(p.h[1])>25)p.h.length=1; const k=Math.max(0,Math.min(1,(v-110)/200)); p.tr.forEach((s,j)=>{ const q=p.h[j+1]; s.material.opacity=q?k*.42*(1-j/8):0; if(q)s.position.copy(q); }); });
      for(let i=0;i<PN;i++){ const p=pv[i]; if(!p)continue; p.l-=dt; if(p.l<=0){ pp[i*3+1]=-999; pv[i]=null; continue; } p.y-=150*dt; pp[i*3]+=p.x*dt; pp[i*3+1]=Math.max(.4,pp[i*3+1]+p.y*dt); pp[i*3+2]+=p.z*dt; const k=p.l/.55; pc[i*3]=p.c.r*k; pc[i*3+1]=p.c.g*k; pc[i*3+2]=p.c.b*k; } pg.attributes.position.needsUpdate=true; pg.attributes.color.needsUpdate=true;
      pops.forEach(p=>{ if(p.l>0){ p.l-=dt; p.s.position.z-=dt*9; p.s.material.opacity=Math.min(1,p.l*3); const k=Math.min(1,(.9-p.l)*9); p.s.scale.set(21*k,6.6*k,1); if(p.l<=0)p.s.visible=false; } }); return sp; },
    dispose(){ const seen=new Set([haloT,env]); sc.traverse(o=>{ if(o.geometry&&!o.isSprite)o.geometry.dispose(); if(o.material)[].concat(o.material).forEach(m=>{ for(const k in m){ const t=m[k]; if(t&&t.isTexture&&!seen.has(t)){ seen.add(t); t.dispose(); } } m.dispose(); }); }); if(sc.background.dispose)sc.background.dispose(); key.dispose(); }};
}
