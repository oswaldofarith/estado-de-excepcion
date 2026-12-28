// 4) cadena de plata + esqueleto + aligerar → pelado-sambo.json. Uso: node 4-malla.mjs modelo.glb [triángulos]
import fs from 'fs';import {glb} from './cargar.mjs';import {ppm} from './ras.mjs';import {encV,decV,encI,decI} from './codec.mjs';
const m=glb(process.argv[2]),T=ppm('cuerpo.ppm'),chart=fs.readFileSync('chart.bin'),C=JSON.parse(fs.readFileSync('carta.json')),TRI=+process.argv[3]||12000,TW=1024,TH=1536;
const samp=(u,v)=>{const x=Math.max(0,Math.min(2047,u*2048|0)),y=Math.max(0,Math.min(2047,v*2048|0)),o=(y*2048+x)*3;return[T.d[o],T.d[o+1],T.d[o+2]];};
const sub=(a,c)=>a.map((v,i)=>v-c[i]),dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],uni=a=>{const l=len(a)||1;return a.map(v=>v/l)};
const ss=(x,a,c)=>{let t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);};
const lin=(y,T)=>{if(y>=T[0][0])return T[0][1];for(let k=1;k<T.length;k++)if(y>=T[k][0]){const [y0,a]=T[k-1],[y1,b]=T[k];return b+(a-b)*(y-y1)/(y0-y1);}return T.at(-1)[1];};
// --- vértices con su uv del atlas (cuerpo arriba; cara en [0,512]×[1024,1536]; cadena en [512,1024]×[1032,1056])
let P=[],N=[],U=[],COL=[],I=[],G=[];const key=new Map();
for(let t=0;t<m.idx.length/3;t++){const c=chart[t];G.push(c);for(let q=0;q<3;q++){const i=m.idx[t*3+q],p=[m.pos[i*3],m.pos[i*3+1],m.pos[i*3+2]];let u,v;
  if(c){u=(C.pad+(1-2*C.pad)*(-p[2]-C.x0)/(C.x1-C.x0))*512/TW;v=(1024+(C.pad+(1-2*C.pad)*(C.y1-p[1])/(C.y1-C.y0))*512)/TH;}else{u=m.uv[i*2];v=m.uv[i*2+1]*1024/TH;}
  const s=[...p.map(a=>Math.round(a*1e5)),...[0,1,2].map(a=>Math.round(m.nor[i*3+a]*40)),Math.round(u*8192),Math.round(v*8192)].join();
  if(!key.has(s)){key.set(s,P.length);P.push(p);N.push([m.nor[i*3],m.nor[i*3+1],m.nor[i*3+2]]);U.push([u,v]);COL.push(samp(m.uv[i*2],m.uv[i*2+1]));}I.push(key.get(s));}}
const wk=new Map();let w=[];const suelda=()=>{w=[];wk.clear();for(const p of P){const s=p.map(a=>Math.round(a*1e5)).join();if(!wk.has(s))wk.set(s,wk.size);w.push(wk.get(s));}};suelda();
{const I2=[],G2=[];for(let t=0;t<G.length;t++){const a=w[I[t*3]],b=w[I[t*3+1]],c=w[I[t*3+2]];if(a!==b&&b!==c&&a!==c){I2.push(I[t*3],I[t*3+1],I[t*3+2]);G2.push(G[t]);}}I=I2;G=G2;}
const nw=wk.size;console.log('vértices',P.length,'posiciones',nw,'triángulos',G.length);
const adj=Array.from({length:nw},()=>new Set());for(let t=0;t<I.length;t+=3){const [a,b,c]=[w[I[t]],w[I[t+1]],w[I[t+2]]];adj[a].add(b).add(c);adj[b].add(a).add(c);adj[c].add(a).add(b);}
// --- esqueleto (en unidades del modelo de Tripo: alto 1, centrado; lado derecho = +z)
export const J={hips:[-.004,.068,0],spine:[-.004,.128,0],chest:[-.010,.200,0],head:[-.006,.336,0],arm:[-.022,.268,.100],fore:[-.026,.118,.146],mano:[.011,.002,.162],thigh:[-.004,.022,.056],shin:[-.013,-.236,.079],foot:[-.035,-.438,.091]};
const B=['hips','spine','chest','head','armL','foreL','armR','foreR','thighL','shinL','footL','thighR','shinR','footR'],b=Object.fromEntries(B.map((k,i)=>[k,i]));
const GAP=[[.33,.070],[.30,.084],[.27,.090],[.22,.093],[.18,.094],[.16,.095],[.14,.096],[.12,.0985],[.10,.102],[.08,.107],[.06,.111],[.04,.117],[.02,.122],[0,.120],[-.02,.116],[-.06,.117],[-.10,.122]];
const AN=[[.33,.026],[.27,.026],[.21,.018],[.165,.006],[.15,.0035],[-.1,.003]];
const px=new Array(nw),cc=new Array(nw);for(let i=0;i<P.length;i++){px[w[i]]=P[i];cc[w[i]]=COL[i];}
let Wt=new Float32Array(nw*14);const kind=new Uint8Array(nw); // 1 cabeza (piel y pelo), 2 brazo, 3 saco y pantalón
for(let i=0;i<nw;i++){const [x,y,z]=px[i],c=cc[i],az=Math.abs(z),R=z>0,o=i*14,add=(k,v)=>{Wt[o+b[k]]+=v;};const q=c[2]/Math.max(1,c[0]),lu=c[0]*.3+c[1]*.59+c[2]*.11;
  const piel=lu>85&&c[0]-c[2]>28,pelo=c[0]-c[2]>7&&lu<85;
  if(y>.368||(y>.334&&x>.029)||(y>.300&&az<.05&&(piel||pelo))){kind[i]=1;const t=y+.6*Math.max(0,x-.03),h=ss(t,.312,.352);add('head',h);add('chest',1-h);continue;}
  const g=lin(y,GAP),d=lin(y,AN);let a=ss(az,g-d,g+d);if(y>.31)a*=1-ss(y,.31,.335);if(y<-.105)a=0;
  if(a>.5)kind[i]=2;else kind[i]=3;
  if(a>0){const e=sub(J.fore,J.arm),L=len(e),t=dot(sub([x,y,az],J.arm),e)/L;const f=ss(t,L-.026,L+.026);add(R?'armR':'armL',a*(1-f));add(R?'foreR':'foreL',a*f);}
  const r=1-a;if(r<=0)continue;
  const ch=ss(y,.150,.225),sp=ss(y,.080,.150),th=lin(y,[[.050,0],[-.050,.60],[-.070,.80],[-.120,1]]);
  add('chest',r*ch);add('spine',r*(1-ch)*sp);const low=r*(1-ch)*(1-sp);add('hips',low*(1-th));const l=low*th;if(l<=0)continue;
  const sw=y>-.068?.045:.006+.02*ss(y,-.11,-.068),rr=ss(z,-sw,sw),kn=1-ss(y,J.shin[1]-.034,J.shin[1]+.034),an=1-ss(y,J.foot[1]-.014,J.foot[1]+.016);
  for(const [s,v] of [['R',rr],['L',1-rr]]){add('thigh'+s,l*v*(1-kn));add('shin'+s,l*v*kn*(1-an));add('foot'+s,l*v*kn*an);}}
for(let it=0;it<12;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){const y=px[i][1];if(y<-.45||y>.385)continue;let c=0;const s=new Float32Array(14);for(const j of adj[i]){if(kind[i]!==kind[j]&&(y<.15||kind[i]===1||kind[j]===1))continue;c++;for(let k=0;k<14;k++)s[k]+=Wt[j*14+k];}if(c)for(let k=0;k<14;k++)W2[i*14+k]=Wt[i*14+k]*.5+s[k]/c*.5;}Wt=W2;}
// --- aligerar: colapso de aristas con error cuádrico en 8 dimensiones (posición, normal y uv), propio
const WN=.010,WU=.55,D=8,QS=45;const nv=P.length;
const X=new Float64Array(nv*D);for(let i=0;i<nv;i++){X.set(P[i],i*D);for(let k=0;k<3;k++)X[i*D+3+k]=N[i][k]*WN;X[i*D+6]=U[i][0]*WU;X[i*D+7]=U[i][1]*WU*1.5;}
const Q=new Float64Array(nv*QS); // 36 de A (triángulo superior), 8 de b, 1 de c
const peso=(p,g)=>{const y=p[1],az=Math.abs(p[2]);let k=1;if(g)k=y<.430&&y>.340?22:14;else if(y>.335)k=y>.44?6:7;else if(az>.122&&y<.006)k=3.4;else if(y<-.42)k=1.5;else if(y>.20&&az<.06&&p[0]>0)k=1.6;if(Math.abs(y-J.shin[1])<.03||(az>.105&&Math.abs(y-J.fore[1])<.03))k*=1.4;return k;};
const nt=G.length,TP=t=>[w[I[t*3]],w[I[t*3+1]],w[I[t*3+2]]];
for(let t=0;t<nt;t++){const v=[I[t*3],I[t*3+1],I[t*3+2]],x=v.map(i=>X.subarray(i*D,i*D+D));const d=(a,c)=>{let s=0;for(let k=0;k<D;k++)s+=a[k]*c[k];return s;};
  const ar=len(cr(sub(P[v[1]],P[v[0]]),sub(P[v[2]],P[v[0]])))/2;const e1=x[1].map((q,k)=>q-x[0][k]);let l=Math.sqrt(d(e1,e1))||1;for(let k=0;k<D;k++)e1[k]/=l;const e2=x[2].map((q,k)=>q-x[0][k]);const h=d(e1,e2);for(let k=0;k<D;k++)e2[k]-=h*e1[k];l=Math.sqrt(d(e2,e2))||1;for(let k=0;k<D;k++)e2[k]/=l;
  const p=x[0],pe1=d(p,e1),pe2=d(p,e2),c=d(p,p)-pe1*pe1-pe2*pe2,W=ar*peso([0,1,2].map(k=>(P[v[0]][k]+P[v[1]][k]+P[v[2]][k])/3),G[t]);const q=new Float64Array(QS);let n=0;for(let i=0;i<D;i++)for(let j=i;j<D;j++)q[n++]=W*((i===j?1:0)-e1[i]*e1[j]-e2[i]*e2[j]);for(let i=0;i<D;i++)q[n++]=W*(pe1*e1[i]+pe2*e2[i]-p[i]);q[n]=W*c;
  for(const i of v)for(let k=0;k<QS;k++)Q[i*QS+k]+=q[k];}
// orillas y costuras de la textura: un plano que las sujeta
const em=new Map();for(let t=0;t<nt;t++)for(let q=0;q<3;q++){const a=I[t*3+q],c=I[t*3+(q+1)%3],k=w[a]<w[c]?w[a]*nw+w[c]:w[c]*nw+w[a];if(!em.has(k))em.set(k,[]);em.get(k).push([a,c,t]);}
const y3=i=>P[i][1];let cost=0;for(const L of em.values()){const abre=L.length===1,costura=L.length===2&&!(L[0][0]===L[1][1]&&L[0][1]===L[1][0])&&(U[L[0][0]][0]!==U[L[1][1]][0]||U[L[0][0]][1]!==U[L[1][1]][1]||U[L[0][1]][0]!==U[L[1][0]][0]||U[L[0][1]][1]!==U[L[1][0]][1]);if(!abre&&!costura)continue;cost++;for(const [a,c,t] of L){const e=sub(P[c],P[a]),nn=uni(cr(sub(P[I[t*3+1]],P[I[t*3]]),sub(P[I[t*3+2]],P[I[t*3]]))),pl=uni(cr(e,nn)),d0=-dot(pl,P[a]),W=dot(e,e)*(abre?20:G[t]?10:y3(a)>.33?10:2.5);for(const i of [a,c]){const q=i*QS;let n=0;for(let r=0;r<D;r++)for(let s=r;s<D;s++,n++)if(r<3&&s<3)Q[q+n]+=W*pl[r]*pl[s];for(let r=0;r<D;r++,n++)if(r<3)Q[q+n]+=W*d0*pl[r];Q[q+n]+=W*d0*d0;}}}
console.log('aristas de orilla o costura',cost);
const ev=(i,x)=>{let n=i*QS,s=0;for(let r=0;r<D;r++)for(let c=r;c<D;c++,n++)s+=(r===c?1:2)*Q[n]*x[r]*x[c];for(let r=0;r<D;r++)s+=2*Q[n++]*x[r];return Math.max(0,s+Q[n]);};
const vt=Array.from({length:nw},()=>new Set());for(let t=0;t<nt;t++)for(const p of TP(t))vt[p].add(t);
const vivo=new Uint8Array(nt).fill(1),ver=new Uint32Array(nw),muerto=new Uint8Array(nw);let quedan=nt;
const pw=Array(nw);for(let i=0;i<nv;i++)pw[w[i]]=P[i];
const plan=(a,c)=>{ // colapsa la posición a sobre c: ¿a qué vértice de c va cada vértice de a?
  const mp=new Map(),Va=new Set();let comp=0;
  for(const t of vt[a]){const v=[I[t*3],I[t*3+1],I[t*3+2]];const ia=v.find(i=>w[i]===a);Va.add(ia);const ic=v.find(i=>w[i]===c);if(ic!==undefined){comp++;if(mp.has(ia)&&mp.get(ia)!==ic)return null;mp.set(ia,ic);}}
  for(const i of Va)if(!mp.has(i)){if(Va.size===1)return null;/* normal partida sin costura: usa el de la misma uv */const j=[...mp.keys()].find(k=>Math.abs(U[k][0]-U[i][0])+Math.abs(U[k][1]-U[i][1])<2e-3);if(j===undefined)return null;mp.set(i,mp.get(j));}
  // vecinos comunes = triángulos de la arista (no pellizca la malla)
  const na=new Set(),nc=new Set();let ori=0;for(const t of vt[a])for(const p of TP(t))if(p!==a)na.add(p);for(const t of vt[c])for(const p of TP(t))if(p!==c)nc.add(p);let com=0;for(const p of na)if(nc.has(p))com++;if(com!==comp)return null;
  if(na.size!==vt[a].size){ if(comp!==1)return null; } // en una orilla, solo a lo largo de ella
  const pc=pw[c];for(const t of vt[a]){const tp=TP(t);if(tp.includes(c))continue;const q=tp.map(p=>pw[p]),r=tp.map(p=>p===a?pc:pw[p]),n0=cr(sub(q[1],q[0]),sub(q[2],q[0])),n1=cr(sub(r[1],r[0]),sub(r[2],r[0])),l0=len(n0),l1=len(n1);if(l1<1e-10||dot(n0,n1)<.35*l0*l1)return null;
    const pe=Math.max(len(sub(r[1],r[0])),len(sub(r[2],r[1])),len(sub(r[0],r[2])));if(l1/(pe*pe)<.035&&l1/(pe*pe)<.5*l0/Math.max(len(sub(q[1],q[0])),len(sub(q[2],q[1])),len(sub(q[0],q[2])))**2)return null;
    const vi=[0,1,2].map(k=>I[t*3+k]);for(const i of vi){const nn=w[i]===a?N[mp.get(i)]:N[i];if(dot(n1,nn)<.15*l1&&dot(n0,N[i])>.15*l0)return null;}}
  let e=0;for(const [i,j] of mp)e+=ev(i,X.subarray(j*D,j*D+D));for(const j of new Set(mp.values()))e+=ev(j,X.subarray(j*D,j*D+D));return{e,mp};};
// montículo
const H=[];const push=x=>{let i=H.push(x)-1;while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}},pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[i][0]<=H[c][0])break;[H[i],H[c]]=[H[c],H[i]];i=c;}}return r;};
const cand=a=>{let bst=null;const ne=new Set();for(const t of vt[a])for(const p of TP(t))if(p!==a)ne.add(p);for(const c of ne){const r=plan(a,c);if(r&&(!bst||r.e<bst[0]))bst=[r.e,c];}if(bst)push([bst[0],a,bst[1],ver[a]]);};
for(let a=0;a<nw;a++)cand(a);
const META=TRI-150;while(quedan>META&&H.length){const [e0,a,c,vr]=pop();if(muerto[a]||ver[a]!==vr)continue;const r=plan(a,c);if(!r||r.e>e0*1.0001+1e-18){ver[a]++;cand(a);continue;}
  for(const [i,j] of r.mp)for(let k=0;k<QS;k++)Q[j*QS+k]+=Q[i*QS+k];
  const toca=new Set();for(const t of vt[a]){const tp=TP(t);for(const p of tp)if(p!==a)toca.add(p);if(tp.includes(c)){vivo[t]=0;quedan--;for(const p of tp)if(p!==a)vt[p].delete(t);}else{for(let k=0;k<3;k++)if(w[I[t*3+k]]===a)I[t*3+k]=r.mp.get(I[t*3+k]);vt[c].add(t);}}
  vt[a].clear();muerto[a]=1;for(const p of toca){ver[p]++;cand(p);}}
let F=[];for(let t=0;t<nt;t++)if(vivo[t])F.push([I[t*3],I[t*3+1],I[t*3+2]]);
{let c=0,k=0,h=0;for(let t=0;t<nt;t++)if(vivo[t]){if(G[t])c++;const y=P[I[t*3]][1],az=Math.abs(P[I[t*3]][2]);if(!G[t]&&y>.33)k++;if(az>.125&&y<0)h++;}console.log('quedan',F.length,'cara',c,'resto de la cabeza',k,'manos',h);}
// --- la cadena de plata: sigue la piel del escote de un lado al otro y se mete bajo el cuello de la camisa
const pes=i=>[...Wt.subarray(w[i]*14,w[i]*14+14)];const extra=new Map();
{const rayo=(y,z)=>{let bx=9,bn=null,bt=-1;for(let t=0;t<m.idx.length;t+=3){const [a,c,d]=[0,1,2].map(q=>{const i=m.idx[t+q]*3;return[m.pos[i],m.pos[i+1],m.pos[i+2]];});const ar=(c[2]-a[2])*(d[1]-a[1])-(c[1]-a[1])*(d[2]-a[2]);if(Math.abs(ar)<1e-12)continue;const w0=((c[2]-z)*(d[1]-y)-(c[1]-y)*(d[2]-z))/ar,w1=((d[2]-z)*(a[1]-y)-(d[1]-y)*(a[2]-z))/ar,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;const x=w0*a[0]+w1*c[0]+w2*d[0];if(x>-.004&&x<bx){bx=x;bt=t;bn=uni(cr(sub(c,a),sub(d,a)));}}return bx<9?{p:[bx,y,z],n:bn}:null;};
  const ns=30,pt=[];for(let k=0;k<=ns;k++){const z=-.0345+.069*k/ns,y=.2835+.030*Math.pow(Math.abs(z)/.0345,1.7),h=rayo(y,z);if(h)pt.push(h);}
  for(let it=0;it<4;it++){const q=pt.map(o=>({p:[...o.p],n:[...o.n]}));for(let k=1;k<pt.length-1;k++){const me=(q[k-1].p[0]+q[k+1].p[0])/2;pt[k].p[0]=Math.max(q[k].p[0],me*.6+q[k].p[0]*.4);pt[k].n=uni([0,1,2].map(a=>q[k-1].n[a]+2*q[k].n[a]+q[k+1].n[a]));}}
  console.log('cadena',pt.length,'puntos',pt.filter((_,k)=>k%6===0).map(o=>o.p.map(v=>v.toFixed(3)).join(',')).join('  '));
  const lr=[0];for(let k=1;k<pt.length;k++)lr.push(lr[k-1]+len(sub(pt[k].p,pt[k-1].p)));
  const cerca=p=>{let b=0,bd=9;px.forEach((q,i)=>{const d=len(sub(q,p));if(d<bd&&kind[i]===3){bd=d;b=i;}});return [...Wt.subarray(b*14,b*14+14)];};
  const mete=(p,n,u,v,W)=>{P.push(p);N.push(uni(n));U.push([(512+u)/TW,(1032+v)/TH]);extra.set(P.length-1,W);return P.length-1;},tri=(a,c,d)=>{const n=cr(sub(P[c],P[a]),sub(P[d],P[a])),s=[0,1,2].map(i=>N[a][i]+N[c][i]+N[d][i]);F.push(dot(n,s)>0?[a,c,d]:[a,d,c]);};
  const HA=.0024,AL=.0019,filas=pt.map((o,k)=>{const a=pt[Math.max(0,k-1)].p,c=pt[Math.min(pt.length-1,k+1)].p,t=uni(sub(c,a)),v=uni(cr(t,o.n)),up=v[1]>0?v:v.map(q=>-q),u=lr[k]/lr.at(-1)*510+1,W=cerca(o.p),at=(h,f)=>o.p.map((q,i)=>q+up[i]*h+o.n[i]*f);
    return[mete(at(HA,-.0006),up.map((q,i)=>q+o.n[i]*.3),u,.5,W),mete(at(HA*.55,AL),up.map((q,i)=>q*.5+o.n[i]),u,6,W),mete(at(-HA*.55,AL),up.map((q,i)=>-q*.5+o.n[i]),u,18,W),mete(at(-HA,-.0006),up.map((q,i)=>-q+o.n[i]*.3),u,23.5,W)];});
  for(let k=0;k<filas.length-1;k++)for(let q=0;q<3;q++){tri(filas[k][q],filas[k][q+1],filas[k+1][q]);tri(filas[k+1][q],filas[k][q+1],filas[k+1][q+1]);}}
const peso14=i=>extra.get(i)||pes(i);
// --- orden: franjas que aprovechan los últimos vértices (se dibuja y se comprime mejor)
{const E=new Map(),k=(a,c)=>a*1e6+c;F.forEach((t,i)=>{for(let q=0;q<3;q++)E.set(k(t[q],t[(q+1)%3]),i);});const he=new Uint8Array(F.length),o=[];let s=0,ed=[],fi=[];const us=v=>{if(!fi.includes(v)){fi.unshift(v);if(fi.length>16)fi.pop();}};
  while(o.length<F.length){let pk=-1,ps=1e9,pr=null;for(let i=0;i<ed.length&&i<15;i++){const [a,c]=ed[i],t=E.get(k(a,c));if(t===undefined||he[t])continue;const T=F[t],r=T.indexOf(a),x=T[(r+2)%3],f=fi.indexOf(x),sc=i*.6+(f>=0?0:6);if(sc<ps){ps=sc;pk=t;pr=[a,c,x];}}
    if(pk<0){while(he[s])s++;pk=s;pr=F[s];}
    he[pk]=1;o.push(pr);const [a,c,x]=pr;us(a);us(c);us(x);ed.unshift([a,x],[x,c]);if(ed.length>40)ed.length=30;}
  F=o;}
const re=new Map(),or=[];const idx=F.flat().map(v=>{if(!re.has(v)){re.set(v,or.length);or.push(v);}return re.get(v);});const cnt=or.length;
// --- comprime
const HH=1.86,mu=Math.min(...px.map(p=>p[1])),s2=p=>[p[0]*HH,(p[1]-mu)*HH,p[2]*HH];
const pos=new Uint16Array(cnt*4),nor=new Int8Array(cnt*4),uv=new Uint16Array(cnt*2),ji=new Uint8Array(cnt*4),jw=new Uint8Array(cnt*4),mn=[9,9,9],mx=[-9,-9,-9];for(const i of or){const p=s2(P[i]);for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],p[a]);mx[a]=Math.max(mx[a],p[a]);}}
const PQ=4;or.forEach((i,k)=>{const p=s2(P[i]);for(let a=0;a<3;a++){pos[k*4+a]=Math.min(65532,Math.round((p[a]-mn[a])/(mx[a]-mn[a])*65535/PQ)*PQ);nor[k*4+a]=Math.round(uni(N[i])[a]*63)*2;}
  uv[k*2]=Math.min(65535,Math.round(Math.min(1,Math.max(0,U[i][0]))*65535/8)*8);uv[k*2+1]=Math.min(65535,Math.round(Math.min(1,Math.max(0,U[i][1]))*65535/8)*8);
  const l=peso14(i).map((v,j)=>[j,v]).sort((a,c)=>c[1]-a[1]).slice(0,4),S=l.reduce((s,e)=>s+e[1],0),v=l.map(e=>Math.round(e[1]/S*31)*8);v[0]+=255-v.reduce((s,e)=>s+e,0);l.forEach((e,j)=>{ji[k*4+j]=v[j]?e[0]:0;jw[k*4+j]=v[j];});});
const pie=px.filter(p=>p[2]>0&&p[1]<mu+.012),pt=(f)=>pie.reduce((a,p)=>f(p)>f(a)?p:a),dF=p=>[(p[0]-J.foot[0])*HH,(mu-J.foot[1])*HH,(p[2]-J.foot[2])*HH].map(v=>+v.toFixed(4));const suela=[dF(pt(p=>-p[0])),dF(pt(p=>p[0]))];console.log('suela',suela);
const u8=a=>new Uint8Array(a.buffer),b64=a=>Buffer.from(a).toString('base64'),juntas={};for(const [k,v] of Object.entries(J))juntas[k]=s2(v).map(a=>+a.toFixed(4));
const js={id:'pelado-sambo',alto:HH,nv:cnt,ni:idx.length,min:mn.map(v=>+v.toFixed(5)),max:mx.map(v=>+v.toFixed(5)),juntas,suela};let ok=true;const pon=(k,a,s)=>{const e=encV(a,cnt,s),d=decV(e,cnt,s);ok&&=d.every((v,i)=>v===a[i]);js[k]=b64(e);console.log(k,e.length);};
pon('pos',u8(pos),8);pon('nrm',u8(nor),4);pon('uv',u8(uv),4);pon('ji',ji,4);pon('jw',jw,4);const ei=encI(idx),di=decI(ei,idx.length);js.idx=b64(ei);console.log('idx',ei.length);
const giro=(t)=>[0,1,2].some(r=>[0,1,2].every(q=>idx[t+q]===di[t+(q+r)%3]));for(let t=0;t<idx.length;t+=3)ok&&=giro(t);if(!ok)throw Error('la compresión no vuelve igual');
fs.writeFileSync('pelado-sambo.json',JSON.stringify(js));console.log('final',cnt,'vértices',idx.length/3,'triángulos',(JSON.stringify(js).length/1024|0)+' KB');
