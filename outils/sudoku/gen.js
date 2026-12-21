const R=[],P=[];for(let u=0;u<9;u++){R.push([...Array(9)].map((_,i)=>u*9+i));}for(let u=0;u<9;u++)R.push([...Array(9)].map((_,i)=>i*9+u));for(let u=0;u<9;u++)R.push([...Array(9)].map((_,i)=>(Math.floor(u/3)*3+Math.floor(i/3))*9+(u%3)*3+i%3));
for(let i=0;i<81;i++){const s=new Set();R.forEach(r=>{if(r.includes(i))r.forEach(j=>j!==i&&s.add(j));});P.push([...s]);}
const bc=x=>{let n=0;while(x){x&=x-1;n++;}return n;},rnd=n=>Math.floor(Math.random()*n),sh=a=>{for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
function cands(g){return g.map((v,i)=>{if(v)return 0;let m=511;P[i].forEach(j=>{if(g[j])m&=~(1<<g[j]-1);});return m;});}
function solve(g,lim,shuf){let n=0,sol=null;(function go(){let b=-1,bm=0,bn=10;for(let i=0;i<81;i++)if(!g[i]){let m=511;for(const j of P[i])if(g[j])m&=~(1<<g[j]-1);const c=bc(m);if(c<bn){bn=c;b=i;bm=m;if(c<2)break;}}if(b<0){n++;sol=g.slice();return n>=lim;}let d=[];for(let k=0;k<9;k++)if(bm>>k&1)d.push(k+1);if(shuf)sh(d);for(const v of d){g[b]=v;if(go())return true;}g[b]=0;return false;})();return [n,sol];}
function grade(g0){const g=g0.slice(),c=cands(g);let lv=1;const put=(i,v)=>{g[i]=v;c[i]=0;P[i].forEach(j=>c[j]&=~(1<<v-1));};const kill=(i,m)=>{if(c[i]&m){c[i]&=~m;return true;}return false;};
 const combos=(a,k)=>k===0?[[]]:a.flatMap((x,i)=>combos(a.slice(i+1),k-1).map(r=>[x,...r]));
 const sub=k=>{let ch=false;for(const u of R){const e=u.filter(i=>!g[i]);if(e.length<=k)continue;for(const s of combos(e.filter(i=>bc(c[i])<=k),k)){const m=s.reduce((a,i)=>a|c[i],0);if(bc(m)===k)e.forEach(i=>{if(!s.includes(i)&&kill(i,m))ch=true;});}
   const ds=[...Array(9).keys()].filter(d=>e.some(i=>c[i]>>d&1));for(const s of combos(ds,k)){const m=s.reduce((a,d)=>a|1<<d,0),w=e.filter(i=>c[i]&m);if(w.length===k)w.forEach(i=>{if(kill(i,511&~m))ch=true;});}if(ch)return true;}return ch;};
 const locked=()=>{let ch=false;for(let a=0;a<27;a++)for(let b=0;b<27;b++){if((a<18)===(b<18))continue;const I=R[a].filter(i=>R[b].includes(i));if(I.length<3)continue;for(let d=0;d<9;d++){const w=R[a].filter(i=>c[i]>>d&1);if(w.length&&w.every(i=>R[b].includes(i)))R[b].forEach(i=>{if(!R[a].includes(i)&&kill(i,1<<d))ch=true;});}}return ch;};
 const xw=()=>{let ch=false;for(let d=0;d<9;d++)for(const o of[0,9]){const L=[];for(let r=0;r<9;r++){const p=[];R[o+r].forEach((i,k)=>{if(c[i]>>d&1)p.push(k);});if(p.length===2)L.push([r,p]);}for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++)if(L[a][1].join()===L[b][1].join())for(const k of L[a][1])for(let r=0;r<9;r++)if(r!==L[a][0]&&r!==L[b][0]&&kill(R[o+r][k],1<<d))ch=true;}return ch;};
 for(;;){if(g.every(Boolean))return lv;let ch=false;for(let i=0;i<81;i++)if(!g[i]&&bc(c[i])===1){put(i,Math.log2(c[i])+1);ch=true;}
  if(!ch)for(const u of R)for(let d=0;d<9;d++){const w=u.filter(i=>c[i]>>d&1);if(w.length===1){put(w[0],d+1);ch=true;}}
  if(ch)continue;if(locked()||sub(2)){lv=Math.max(lv,2);continue;}if(sub(3)||xw()){lv=3;continue;}return 9;}}
function dig(min){const s=solve(Array(81).fill(0),1,true)[1],g=s.slice();let n=81;for(const i of sh([...Array(41).keys()])){const j=80-i,a=g[i],b=g[j];if(!a)continue;const k=i===j?1:2;if(n-k<min)continue;g[i]=g[j]=0;if(solve(g.slice(),2)[0]!==1){g[i]=a;g[j]=b;}else n-=k;}return [g,n];}
const W=[120,120,120,120],B=[[],[],[],[]],t0=Date.now();
const full=k=>B[k].length>=W[k];
while(!B.every((_,k)=>full(k))&&Date.now()-t0<400000){let m=!full(0)?39+rnd(3):!full(1)?31+rnd(3):24;const [g,n]=dig(m),l=grade(g);if(l===9)continue;let k=-1;if(l===1&&n>=38)k=0;else if(l===1&&n>=30&&n<=34)k=1;else if(l===2&&n<=30)k=2;else if(l===3&&n<=30)k=3;if(k>=0&&!full(k))B[k].push(g.join(''));}
console.error(B.map(b=>b.length),((Date.now()-t0)/1000|0)+' s');
B.forEach((b,k)=>b.forEach(s=>{const g=[...s].map(Number);if(solve(g.slice(),2)[0]!==1)throw 'non unique';}));
require('fs').writeFileSync(__dirname+'/grilles-nouvelles.js','/* Banque de grilles AWE Games : 4 niveaux (facile, moyen, difficile, expert). Chaque grille a une solution unique et se résout sans deviner. */\nwindow.GRILLES=[\n'+B.map(b=>"'"+b.join('').replace(/0/g,'.')+"'").join(',\n')+'];\n');
