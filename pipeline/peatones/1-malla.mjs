// 1) corta lo que venía pegado, pone el esqueleto y aligera en dos versiones (cerca y lejos) → public/personajes3d/<nombre>.json
// Uso: node --stack-size=30000 1-malla.mjs <carpeta de los glb> <carpeta con los .ppm de 0-texturas.py> <salida> [nombre…]
// Sale de pipeline/amigo/4-malla.mjs (mismo colapso de aristas y misma compresión), sin atlas de cara: la textura es la del modelo.
// La versión de lejos usa los mismos vértices que la de cerca (idx2), así el archivo casi no crece.
import fs from 'fs';import path from 'path';import {glb} from '../pelado/cargar.mjs';import {ppm} from '../pelado/ras.mjs';import {encV,decV,encI,decI} from '../pelado/codec.mjs';import {MODELOS} from './modelos.mjs';
const [,,DG,DT,OUT,...solo]=process.argv,CERCA=6000,LEJOS=1300;
const sub=(a,c)=>a.map((v,i)=>v-c[i]),dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],uni=a=>{const l=len(a)||1;return a.map(v=>v/l)};
const ss=(x,a,c)=>{let t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);},mez=(a,b,t)=>a+(b-a)*t;
const lin=(y,T)=>{if(y>=T[0][0])return T[0][1];for(let k=1;k<T.length;k++)if(y>=T[k][0]){const [y0,a]=T[k-1],[y1,b]=T[k];return b+(a-b)*(y-y1)/(y0-y1);}return T.at(-1)[1];};
const B=['hips','spine','chest','head','armL','foreL','armR','foreR','thighL','shinL','footL','thighR','shinR','footR'],b=Object.fromEntries(B.map((k,i)=>[k,i]));
for(const id of Object.keys(MODELOS))if(!solo.length||solo.includes(id))hacer(id,MODELOS[id]);
function hacer(id,M){
const m=glb(path.join(DG,M.glb)),T=ppm(path.join(DT,id+'.ppm'));
const samp=(u,v)=>{const x=Math.max(0,Math.min(T.w-1,u*T.w|0)),y=Math.max(0,Math.min(T.h-1,v*T.h|0)),o=(y*T.w+x)*3;return[T.d[o],T.d[o+1],T.d[o+2]];};
let P=[],N=[],U=[],COL=[],I=[];const key=new Map();
for(let k=0;k<m.idx.length;k++){const i=m.idx[k],p=[m.pos[i*3],m.pos[i*3+1],m.pos[i*3+2]+(M.corre||0)],u=m.uv[i*2],v=m.uv[i*2+1],s=[...p.map(a=>Math.round(a*1e5)),...[0,1,2].map(a=>Math.round(m.nor[i*3+a]*40)),Math.round(u*8192),Math.round(v*8192)].join();
  if(!key.has(s)){key.set(s,P.length);P.push(p);N.push([m.nor[i*3],m.nor[i*3+1],m.nor[i*3+2]]);U.push([u,v]);COL.push(samp(u,v));}I.push(key.get(s));}
let w=[],nw=0;const suelda=()=>{const wk=new Map();w=P.map(p=>{const s=p.map(a=>Math.round(a*1e5)).join()+(p.lado||'');if(!wk.has(s))wk.set(s,wk.size);return wk.get(s);});nw=wk.size;const I2=[];for(let t=0;t<I.length;t+=3){const a=w[I[t]],d=w[I[t+1]],c=w[I[t+2]];if(a!==d&&d!==c&&a!==c)I2.push(I[t],I[t+1],I[t+2]);}I=I2;};suelda();
if(M.quita){const I2=[];for(let t=0;t<I.length;t+=3){const v=[I[t],I[t+1],I[t+2]];if(!v.every(i=>M.quita(...P[i],...COL[i])))I2.push(...v);}console.log('  quita',(I.length-I2.length)/3,'triángulos');I=I2;
  // y los pedacitos que quedaron sueltos en el aire
  const pa=Array.from({length:nw},(_,i)=>i),raiz=i=>{while(pa[i]!==i)i=pa[i]=pa[pa[i]];return i;};for(let t=0;t<I.length;t+=3){const a=raiz(w[I[t]]);pa[raiz(w[I[t+1]])]=a;pa[raiz(w[I[t+2]])]=raiz(a);}
  const cu=new Map();for(let t=0;t<I.length;t+=3){const r=raiz(w[I[t]]);cu.set(r,(cu.get(r)||0)+1);}I=I.filter((_,k)=>cu.get(raiz(w[I[k-k%3]]))>400);console.log('  islas',[...cu.values()].filter(v=>v<=400).length);}
const n0=I.length/3;
if(M.pegado)despegar();
// --- a qué parte pertenece cada punto: por debajo de la axila cada brazo es una pieza suelta
const px=new Array(nw),cc=new Array(nw);for(let i=0;i<P.length;i++){px[w[i]]=P[i];cc[w[i]]=COL[i];}
const adj=Array.from({length:nw},()=>new Set());for(let t=0;t<I.length;t+=3){const [a,d,c]=[w[I[t]],w[I[t+1]],w[I[t+2]]];adj[a].add(d).add(c);adj[d].add(a).add(c);adj[c].add(a).add(d);}
const brazo=new Uint8Array(nw);for(const s of M.derecho?[-1]:[-1,1]){let p0=-1;for(let i=0;i<nw;i++)if(px[i][1]<M.axila&&px[i][1]>-.06&&(p0<0||px[i][2]*s>px[p0][2]*s))p0=i;const q=[p0];brazo[p0]=1;for(const i of q)for(const j of adj[i])if(!brazo[j]&&px[j][1]<M.axila){brazo[j]=1;q.push(j);}
  const lo=Math.min(...q.map(i=>px[i][1]));if(lo<-.2)throw Error(id+': el brazo sigue pegado al cuerpo');}
// --- esqueleto: centro de cada articulación según el corte de la malla a esa altura (lado derecho = +z)
const medio=(y,ok,d=.012)=>{const v=[];for(let i=0;i<nw;i++)if(Math.abs(px[i][1]-y)<d&&ok(i))v.push(px[i]);const f=k=>{const a=v.map(p=>k===2?Math.abs(p[2]):p[k]);return(Math.min(...a)+Math.max(...a))/2;};return[+f(0).toFixed(4),y,+f(2).toFixed(4)];};
const pier=i=>!brazo[i];const J={...M.J};if(!J.fore)J.fore=medio(J.codo,i=>brazo[i]);J.mano=medio(J.muneca,i=>brazo[i],.008);if(!J.shin)J.shin=medio(J.rodilla,pier);J.foot=medio(J.tobillo,pier,.008);for(const k of ['codo','muneca','rodilla','tobillo'])delete J[k];
console.log(id,'triángulos',n0,'codo',J.fore,'muñeca',J.mano,'rodilla',J.shin,'tobillo',J.foot);
// --- pesos
const D0=M.tiro+.073,GX=Math.min(...px.filter((p,i)=>brazo[i]&&p[1]>M.axila-.02).map(p=>Math.abs(p[2]))),GT=J.arm[2]-.032;
let Wt=new Float32Array(nw*14);const duro=new Uint8Array(nw);
// el brazo que lleva la mano a la correa: hombro, codo y muñeca en su sitio; el bolso y su correa van con el pecho
const tramo=(p,a,c)=>{const e=sub(c,a),t=Math.max(0,Math.min(1,dot(sub(p,a),e)/dot(e,e)));return[len(sub(p,a.map((v,k)=>v+e[k]*t))),t];};
const derecho=(x,y,z,c,add,nh)=>{const D=M.derecho,p=[x,y,z];if(D.cuero(x,y,z,...c)){add('chest',nh);return nh;}
  const [d1,t]=tramo(p,D.arm,D.fore),[d2,u]=tramo(p,D.fore,D.mano.map((v,k)=>v+(v-D.fore[k])*.55)),q=y>.27?1:0;
  let a=Math.max((1-ss(d1,.040,.056))*(t<=0?0:1),1-ss(d2,.034,.046));if(y>.20){const k=ss(z,.088-.02*q,.112);a=Math.max((1-ss(d2,.034,.046)),a*k*(1-ss(y,D.arm[1]+.02,D.arm[1]+.05)));}else if(y<.10)a*=ss(y,.075,.10);
  a*=nh;if(a>0){const f=d2<d1?ss(u,-.02,.10)*.5+.5:.5*ss(t,.80,1);add('armR',a*(1-f));add('foreR',a*f);}return a;};
for(let i=0;i<nw;i++){const [x,y,z]=px[i],c=cc[i],az=Math.abs(z),R=z>0,o=i*14,add=(k,v)=>{Wt[o+b[k]]+=v;},lu=c[0]*.3+c[1]*.59+c[2]*.11;
  const yc=M.cuello-.030,pelo=M.melena&&!brazo[i]&&y>.20&&y<M.cuello+.03&&(lu<62&&c[0]-c[2]<60)&&(x<-.03||az>.03);
  const cola=M.cola&&x<M.cola[0]&&y>.14&&lu<70&&Math.abs(c[0]-c[2])<45&&az<.05;let h=cola?ss(y,M.cola[1],M.cola[2]):pelo?ss(y,.225,.335):y>yc?ss(y+.6*Math.max(0,x-.02),yc,yc+.040)*(y<M.cuello+.010?1-ss(az,.046,.078):1):0;if(h>0)add('head',h);const nh=1-h;if(nh<=0)continue;
  let a;if(M.derecho&&R){a=derecho(x,y,z,c,add,nh);}else if(y<M.axila)a=brazo[i];else{const t=Math.min(1,(y-M.axila)/(J.arm[1]+.03-M.axila)),g=mez(GX,GT,t),d=mez(M.suave||.004,Math.max(M.suave||0,.030),Math.min(1,t*1.6));a=pelo||cola?0:ss(az,g-d,g+d)*(1-ss(y,J.arm[1]+.028,J.arm[1]+.058));}
  if(!(M.derecho&&R))a*=nh;if(a>0&&!(M.derecho&&R)){const e=sub(J.fore,J.arm),L=len(e),t=dot(sub([x,y,az],J.arm),e)/L,f=ss(t,L-.024,L+.026);add(R?'armR':'armL',a*(1-f));add(R?'foreR':'foreL',a*f);}
  const r=nh-a;if(r<=0)continue;
  if(M.pega&&!brazo[i]){const k=M.pega(x,y,z,...c);if(k){for(let q=0;q<14;q++)Wt[o+q]=0;add(k,1);duro[i]=1;continue;}}
  const ch=ss(y,J.chest[1]-.060,J.chest[1]+.020),sp=ss(y,J.hips[1]+.005,J.hips[1]+.075);
  add('chest',r*ch);add('spine',r*(1-ch)*sp);const low=r*(1-ch)*(1-sp);if(low<=0)continue;
  if(M.rigido&&M.rigido(x,y,z,...c)){add('hips',low);duro[i]=1;continue;}
  if(M.cartera&&z<-.075&&y<.058&&y>-.098&&(x>.028||az>.135)){add('hips',low);continue;}
  const kn=1-ss(y,J.shin[1]-.034,J.shin[1]+.034),an=1-ss(y,J.foot[1]-.014,J.foot[1]+.016);
  if(M.falda&&y<M.falda[0]&&y>M.falda[1]-.004){ // la falda no se parte en dos: sigue a los muslos, más cuanto más abajo, y el centro va con los dos
    const q=ss(-y,-(J.hips[1]-.01),-(J.hips[1]-.20)),th=.88*q,rr=ss(z,-.085,.085),atras=x<0?.75:.30,k2=(1-ss(y,M.falda[1]-.01,J.shin[1]+.05))*atras;add('hips',low*(1-th));for(const [s,v] of [['R',rr],['L',1-rr]]){add('thigh'+s,low*th*v*(1-k2));add('shin'+s,low*th*v*k2);}continue;}
  const th=lin(y,[[J.hips[1]-.025,0],[-.050+D0,.55],[-.075+D0,.80],[-.120+D0,1]]);add('hips',low*(1-th));const l=low*th;if(l<=0)continue;
  const sw=y>-.073+D0?.045:.006+.02*ss(y,-.115+D0,-.073+D0),rr=ss(z,-sw,sw);
  for(const [s,v] of [['R',rr],['L',1-rr]]){add('thigh'+s,l*v*(1-kn));add('shin'+s,l*v*kn*(1-an));add('foot'+s,l*v*kn*an);}}
for(let it=0;it<12;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){const y=px[i][1];if(y<J.foot[1]-.01||y>M.cuello+.03||duro[i])continue;let c=0;const s=new Float32Array(14);for(const j of adj[i]){c++;for(let k=0;k<14;k++)s[k]+=Wt[j*14+k];}if(c)for(let k=0;k<14;k++)W2[i*14+k]=Wt[i*14+k]*.5+s[k]/c*.5;}Wt=W2;}
// --- aligerar: colapso de aristas con error cuádrico en 8 dimensiones (posición, normal y uv), propio
const WN=.012,WU=.55,D=8,QS=45;const nv=P.length;
const X=new Float64Array(nv*D);for(let i=0;i<nv;i++){X.set(P[i],i*D);for(let k=0;k<3;k++)X[i*D+3+k]=N[i][k]*WN;X[i*D+6]=U[i][0]*WU;X[i*D+7]=U[i][1]*WU;}
const Q=new Float64Array(nv*QS); // 36 de A (triángulo superior), 8 de b, 1 de c
const peso=p=>{const y=p[1],az=Math.abs(p[2]);let k=1;if(y>M.cuello)k=p[0]>0?4.6:2.4;else if(az>.115&&y<J.mano[1])k=2.6;else if(y<J.foot[1]+.02)k=1.4;if(Math.abs(y-J.shin[1])<.03||(az>.105&&Math.abs(y-J.fore[1])<.03))k*=1.5;return k;};
const nt=I.length/3,TP=t=>[w[I[t*3]],w[I[t*3+1]],w[I[t*3+2]]];
for(let t=0;t<nt;t++){const v=[I[t*3],I[t*3+1],I[t*3+2]],x=v.map(i=>X.subarray(i*D,i*D+D));const d=(a,c)=>{let s=0;for(let k=0;k<D;k++)s+=a[k]*c[k];return s;};
  const ar=len(cr(sub(P[v[1]],P[v[0]]),sub(P[v[2]],P[v[0]])))/2;const e1=x[1].map((q,k)=>q-x[0][k]);let l=Math.sqrt(d(e1,e1))||1;for(let k=0;k<D;k++)e1[k]/=l;const e2=x[2].map((q,k)=>q-x[0][k]);const h=d(e1,e2);for(let k=0;k<D;k++)e2[k]-=h*e1[k];l=Math.sqrt(d(e2,e2))||1;for(let k=0;k<D;k++)e2[k]/=l;
  const p=x[0],pe1=d(p,e1),pe2=d(p,e2),c=d(p,p)-pe1*pe1-pe2*pe2,W=ar*peso([0,1,2].map(k=>(P[v[0]][k]+P[v[1]][k]+P[v[2]][k])/3));const q=new Float64Array(QS);let n=0;for(let i=0;i<D;i++)for(let j=i;j<D;j++)q[n++]=W*((i===j?1:0)-e1[i]*e1[j]-e2[i]*e2[j]);for(let i=0;i<D;i++)q[n++]=W*(pe1*e1[i]+pe2*e2[i]-p[i]);q[n]=W*c;
  for(const i of v)for(let k=0;k<QS;k++)Q[i*QS+k]+=q[k];}
// orillas y costuras de la textura: un plano que las sujeta
const em=new Map();for(let t=0;t<nt;t++)for(let q=0;q<3;q++){const a=I[t*3+q],c=I[t*3+(q+1)%3],k=w[a]<w[c]?w[a]*nw+w[c]:w[c]*nw+w[a];if(!em.has(k))em.set(k,[]);em.get(k).push([a,c,t]);}
const y3=i=>P[i][1];let cost=0;for(const L of em.values()){const abre=L.length===1,costura=L.length===2&&!(L[0][0]===L[1][1]&&L[0][1]===L[1][0])&&(U[L[0][0]][0]!==U[L[1][1]][0]||U[L[0][0]][1]!==U[L[1][1]][1]||U[L[0][1]][0]!==U[L[1][0]][0]||U[L[0][1]][1]!==U[L[1][0]][1]);if(!abre&&!costura)continue;cost++;for(const [a,c,t] of L){const e=sub(P[c],P[a]),nn=uni(cr(sub(P[I[t*3+1]],P[I[t*3]]),sub(P[I[t*3+2]],P[I[t*3]]))),pl=uni(cr(e,nn)),d0=-dot(pl,P[a]),W=dot(e,e)*(abre?20:y3(a)>.33?8:2.5);for(const i of [a,c]){const q=i*QS;let n=0;for(let r=0;r<D;r++)for(let s=r;s<D;s++,n++)if(r<3&&s<3)Q[q+n]+=W*pl[r]*pl[s];for(let r=0;r<D;r++,n++)if(r<3)Q[q+n]+=W*d0*pl[r];Q[q+n]+=W*d0*d0;}}}
const ev=(i,x)=>{let n=i*QS,s=0;for(let r=0;r<D;r++)for(let c=r;c<D;c++,n++)s+=(r===c?1:2)*Q[n]*x[r]*x[c];for(let r=0;r<D;r++)s+=2*Q[n++]*x[r];return Math.max(0,s+Q[n]);};
const vt=Array.from({length:nw},()=>new Set());for(let t=0;t<nt;t++)for(const p of TP(t))vt[p].add(t);
const vivo=new Uint8Array(nt).fill(1),ver=new Uint32Array(nw),muerto=new Uint8Array(nw);let quedan=nt;
const pw=Array(nw);for(let i=0;i<nv;i++)pw[w[i]]=P[i];
let floja=false; // la versión de lejos de los que traen flecos: puede cerrar huecos chicos
const plan=(a,c)=>{ // colapsa la posición a sobre c: ¿a qué vértice de c va cada vértice de a?
  const mp=new Map(),Va=new Set();let comp=0;
  for(const t of vt[a]){const v=[I[t*3],I[t*3+1],I[t*3+2]];const ia=v.find(i=>w[i]===a);Va.add(ia);const ic=v.find(i=>w[i]===c);if(ic!==undefined){comp++;if(mp.has(ia)&&mp.get(ia)!==ic)return null;mp.set(ia,ic);}}
  for(const i of Va)if(!mp.has(i)){if(floja){let bj=-1,bd=.05;for(const t of vt[c])for(let k=0;k<3;k++){const j=I[t*3+k];if(w[j]===c){const d=Math.hypot(U[j][0]-U[i][0],U[j][1]-U[i][1]);if(d<bd&&(d<.008||len(sub(COL[i],COL[j]))<55)){bd=d;bj=j;}}}if(bj<0)return null;mp.set(i,bj);continue;}if(Va.size===1)return null;/* normal partida sin costura: usa el de la misma uv */const j=[...mp.keys()].find(k=>Math.abs(U[k][0]-U[i][0])+Math.abs(U[k][1]-U[i][1])<2e-3);if(j===undefined)return null;mp.set(i,mp.get(j));}
  // vecinos comunes = triángulos de la arista (no pellizca la malla)
  const na=new Set(),nc=new Set();let ori=0;for(const t of vt[a])for(const p of TP(t))if(p!==a)na.add(p);for(const t of vt[c])for(const p of TP(t))if(p!==c)nc.add(p);let com=0;for(const p of na)if(nc.has(p))com++;if(com!==comp&&!floja)return null;
  if(na.size!==vt[a].size){ if(comp!==1&&!floja)return null; } // en una orilla, solo a lo largo de ella
  const pc=pw[c];for(const t of vt[a]){const tp=TP(t);if(tp.includes(c))continue;const q=tp.map(p=>pw[p]),r=tp.map(p=>p===a?pc:pw[p]),n0=cr(sub(q[1],q[0]),sub(q[2],q[0])),n1=cr(sub(r[1],r[0]),sub(r[2],r[0])),l0=len(n0),l1=len(n1);if(l1<1e-10||dot(n0,n1)<(floja?-.2:.35)*l0*l1)return null;if(floja)continue;
    const pe=Math.max(len(sub(r[1],r[0])),len(sub(r[2],r[1])),len(sub(r[0],r[2])));if(l1/(pe*pe)<.035&&l1/(pe*pe)<.5*l0/Math.max(len(sub(q[1],q[0])),len(sub(q[2],q[1])),len(sub(q[0],q[2])))**2)return null;
    const vi=[0,1,2].map(k=>I[t*3+k]);for(const i of vi){const nn=w[i]===a?N[mp.get(i)]:N[i];if(dot(n1,nn)<.15*l1&&dot(n0,N[i])>.15*l0)return null;}}
  let e=0;for(const [i,j] of mp)e+=ev(i,X.subarray(j*D,j*D+D));for(const j of new Set(mp.values()))e+=ev(j,X.subarray(j*D,j*D+D));if(floja&&Math.max(pw[a][1],pc[1])>M.cuello-.05)e*=4;return{e,mp};};
// montículo
const H=[];const push=x=>{let i=H.push(x)-1;while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}},pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[i][0]<=H[c][0])break;[H[i],H[c]]=[H[c],H[i]];i=c;}}return r;};
const cand=a=>{let bst=null;const ne=new Set();for(const t of vt[a])for(const p of TP(t))if(p!==a)ne.add(p);for(const c of ne){const r=plan(a,c);if(r&&(!bst||r.e<bst[0]))bst=[r.e,c];}if(bst)push([bst[0],a,bst[1],ver[a]]);};
for(let a=0;a<nw;a++)cand(a);
const caras=()=>{const F=[];for(let t=0;t<nt;t++)if(vivo[t])F.push([I[t*3],I[t*3+1],I[t*3+2]]);return F;},baja=META=>{while(quedan>META&&H.length){const [e0,a,c,vr]=pop();if(muerto[a]||ver[a]!==vr)continue;const r=plan(a,c);if(!r||r.e>e0*1.0001+1e-18){ver[a]++;cand(a);continue;}
  for(const [i,j] of r.mp)for(let k=0;k<QS;k++)Q[j*QS+k]+=Q[i*QS+k];
  const toca=new Set();for(const t of vt[a]){const tp=TP(t);for(const p of tp)if(p!==a)toca.add(p);if(tp.includes(c)){vivo[t]=0;quedan--;for(const p of tp)if(p!==a)vt[p].delete(t);}else{for(let k=0;k<3;k++)if(w[I[t*3+k]]===a)I[t*3+k]=r.mp.get(I[t*3+k]);vt[c].add(t);}}
  vt[a].clear();muerto[a]=1;for(const p of toca){ver[p]++;cand(p);}}return caras();};
const otra=()=>{for(let a=0;a<nw;a++)if(!muerto[a]&&vt[a].size){ver[a]++;cand(a);}};
const franjas=F=>{const E=new Map(),k=(a,c)=>a*1e6+c;F.forEach((t,i)=>{for(let q=0;q<3;q++)E.set(k(t[q],t[(q+1)%3]),i);});const he=new Uint8Array(F.length),o=[];let s=0,ed=[],fi=[];const us=v=>{if(!fi.includes(v)){fi.unshift(v);if(fi.length>16)fi.pop();}};
  while(o.length<F.length){let pk=-1,ps=1e9,pr=null;for(let i=0;i<ed.length&&i<15;i++){const [a,c]=ed[i],t=E.get(k(a,c));if(t===undefined||he[t])continue;const T=F[t],r=T.indexOf(a),x=T[(r+2)%3],f=fi.indexOf(x),sc=i*.6+(f>=0?0:6);if(sc<ps){ps=sc;pk=t;pr=[a,c,x];}}
    if(pk<0){while(he[s])s++;pk=s;pr=F[s];}
    he[pk]=1;o.push(pr);const [a,c,x]=pr;us(a);us(c);us(x);ed.unshift([a,x],[x,c]);if(ed.length>40)ed.length=30;}
  return o;};
// un triángulo que quedó a caballo entre dos pedazos de la textura pinta una raya de otro color: se compara con el color del modelo original en
// ese punto y, si no se parece, el triángulo toma el de su mejor esquina
const CEL=.02,red=new Map(),cel=(p,a=0,d=0,e=0)=>`${Math.floor(p[0]/CEL)+a},${Math.floor(p[1]/CEL)+d},${Math.floor(p[2]/CEL)+e}`;for(let i=0;i<nv;i++){const k=cel(P[i]);if(!red.has(k))red.set(k,[]);red.get(k).push(i);}
const real=(p,n)=>{let bj=-1,bd=1e9;for(let a=-1;a<2;a++)for(let d=-1;d<2;d++)for(let e=-1;e<2;e++)for(const j of red.get(cel(p,a,d,e))||[]){const q=P[j],k=(q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2+(dot(N[j],n)<.2?4e-4:0);if(k<bd){bd=k;bj=j;}}return bj<0?null:bj;};
const dens=[];for(let t=0;t<I.length;t+=300){const a=I[t],c=I[t+1];const l=len(sub(P[a],P[c]));if(l>1e-4)dens.push(Math.hypot(U[a][0]-U[c][0],U[a][1]-U[c][1])/l);}const DEN=dens.sort((a,c)=>a-c)[dens.length>>1];
const PT=[[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5],[.7,.15,.15],[.15,.7,.15],[.15,.15,.7]],arregla=F=>{let n=0;const o=F.map(t=>{
  for(const [en,col,tol] of M.parejo||[])if(t.every(v=>en(...P[v]))&&PT.some(b=>!tol(samp(...[0,1].map(k=>b[0]*U[t[0]][k]+b[1]*U[t[1]][k]+b[2]*U[t[2]][k]))))){let v=-1,d=1e9;for(let i=0;i<nv;i++)if(en(...P[i])){const e=len(sub(COL[i],col));if(e<d){d=e;v=i;}}n++;return t.map(i=>{P.push(P[i]);N.push(N[i]);U.push(U[v]);COL.push(COL[v]);w.push(w[i]);return P.length-1;});}
  // un letrero partido entre dos pedazos: el triángulo del medio sigue con la textura de uno de ellos (placa: [cuáles, punto → u, v])
  if(M.placa&&t.every(v=>M.placa[0](...P[v]))){n++;return t.map(i=>{const u=M.placa[1](...P[i]);P.push(P[i]);N.push(N[i]);U.push(u);COL.push(samp(...u));w.push(w[i]);return P.length-1;});}
  const nn=uni(cr(sub(P[t[1]],P[t[0]]),sub(P[t[2]],P[t[0]]))),R=PT.map(b=>real([0,1,2].map(k=>b[0]*P[t[0]][k]+b[1]*P[t[1]][k]+b[2]*P[t[2]][k]),nn));if(R.some(r=>r===null))return t;
  // ¿la textura está estirada, o ninguna esquina es de donde debe?
  const cj=R[0];let es=0;for(let k=0;k<3;k++){const a=t[k],c=t[(k+1)%3];es=Math.max(es,Math.hypot(U[a][0]-U[c][0],U[a][1]-U[c][1])/Math.max(2e-3,len(sub(P[a],P[c]))));}for(let i=0;i<7;i++)R[i]=COL[R[i]];const du=Math.min(...t.map(v=>Math.hypot(U[v][0]-U[cj][0],U[v][1]-U[cj][1])));if(es<DEN*2&&du<.12)return t;
  const e0=PT.reduce((s,b,i)=>s+len(sub(R[i],samp(...[0,1].map(k=>b[0]*U[t[0]][k]+b[1]*U[t[1]][k]+b[2]*U[t[2]][k])))),0)/7;if(e0<(M.umbral||38))return t;
  const [e1,v]=[...t,cj].map(v=>[R.reduce((s,r)=>s+len(sub(r,COL[v])),0)/7,v]).sort((a,c)=>a[0]-c[0])[0];if(e1>e0*.55)return t;n++;return t.map(i=>{P.push(P[i]);N.push(N[i]);U.push(U[v]);COL.push(COL[v]);w.push(w[i]);return P.length-1;});});console.log('  triángulos a caballo:',n);return o;};
const F1=franjas(arregla(baja(M.cerca||CERCA))),F2=franjas(arregla((M.flecos?(floja=true,otra()):0,baja(floja?1650:LEJOS))));
// los vértices de la versión de lejos van primero, así esa versión lee solo el comienzo
const re=new Map(),or=[];const num=v=>{if(!re.has(v)){re.set(v,or.length);or.push(v);}return re.get(v);},idx2=F2.flat().map(num),nv2=or.length,idx=F1.flat().map(num),cnt=or.length;
const peso14=i=>Wt.subarray(w[i]*14,w[i]*14+14);
// --- comprime
const HH=1.86,mu=Math.min(...px.map(p=>p[1])),s2=p=>[p[0]*HH,(p[1]-mu)*HH,p[2]*HH];
const pos=new Uint16Array(cnt*4),nor=new Int8Array(cnt*4),uv=new Uint16Array(cnt*2),ji=new Uint8Array(cnt*4),jw=new Uint8Array(cnt*4),mn=[9,9,9],mx=[-9,-9,-9];for(const i of or){const p=s2(P[i]);for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],p[a]);mx[a]=Math.max(mx[a],p[a]);}}
const PQ=8;or.forEach((i,k)=>{const p=s2(P[i]);for(let a=0;a<3;a++){pos[k*4+a]=Math.min(65528,Math.round((p[a]-mn[a])/(mx[a]-mn[a])*65535/PQ)*PQ);nor[k*4+a]=Math.round(uni(N[i])[a]*63)*2;}
  for(let a=0;a<2;a++)uv[k*2+a]=Math.min(65528,Math.round(Math.min(1,Math.max(0,U[i][a]))*65535/16)*16);
  const l=[...peso14(i)].map((v,j)=>[j,v]).sort((a,c)=>c[1]-a[1]).slice(0,4),S=l.reduce((s,e)=>s+e[1],0),v=l.map(e=>Math.round(e[1]/S*31)*8);v[0]+=255-v.reduce((s,e)=>s+e,0);l.forEach((e,j)=>{ji[k*4+j]=v[j]?e[0]:0;jw[k*4+j]=v[j];});});
const pie=px.filter(p=>p[2]>0&&p[1]<mu+.012),pt=(f)=>pie.reduce((a,p)=>f(p)>f(a)?p:a),dF=p=>[(p[0]-J.foot[0])*HH,(mu-J.foot[1])*HH,(p[2]-J.foot[2])*HH].map(v=>+v.toFixed(4));const A=pt(p=>-p[0]),Z=pt(p=>p[0]),suela=[dF(A),dF(Z)],abre=Math.atan2(Z[2]-A[2],Z[0]-A[0]);
const u8=a=>new Uint8Array(a.buffer),b64=a=>Buffer.from(a).toString('base64'),juntas={};for(const [k,v] of Object.entries(J))juntas[k]=s2(v).map(a=>+a.toFixed(4));if(M.derecho)for(const k of ['arm','fore','mano'])juntas[k+'R']=s2(M.derecho[k]).map(a=>+a.toFixed(4));
const js={id,alto:HH,mide:M.alto,abre:+abre.toFixed(3),nv:cnt,nv2,ni:idx.length,ni2:idx2.length,min:mn.map(v=>+v.toFixed(5)),max:mx.map(v=>+v.toFixed(5)),juntas,suela};let ok=true;const pon=(k,a,s)=>{const e=encV(a,cnt,s),d=decV(e,cnt,s);ok&&=d.every((v,i)=>v===a[i]);js[k]=b64(e);};
pon('pos',u8(pos),8);pon('nrm',u8(nor),4);pon('uv',u8(uv),4);pon('ji',ji,4);pon('jw',jw,4);
const ponI=(k,idx)=>{const e=encI(idx),d=decI(e,idx.length);js[k]=b64(e);for(let t=0;t<idx.length;t+=3)ok&&=[0,1,2].some(r=>[0,1,2].every(q=>idx[t+q]===d[t+(q+r)%3]));};ponI('idx',idx);ponI('idx2',idx2);if(!ok)throw Error('la compresión no vuelve igual');
fs.writeFileSync(path.join(OUT,id+'.json'),JSON.stringify(js));console.log('  cerca',idx.length/3,'lejos',idx2.length/3,'vértices',cnt,'/',nv2,'pies abiertos',(abre*57.3).toFixed(0)+'°',(JSON.stringify(js).length/1024|0)+' KB');
// --- la mujer trae las manos pegadas a la cadera: se corta por donde cuesta menos (corte mínimo) y se tapan los huecos
function despegar(){const TOP=M.axila+.03,W0=[];for(let i=0;i<P.length;i++)W0[w[i]]=P[i];const F=[];for(let t=0;t<I.length;t+=3)F.push([w[I[t]],w[I[t+1]],w[I[t+2]]]);
  const nor=F.map(f=>uni(cr(sub(W0[f[1]],W0[f[0]]),sub(W0[f[2]],W0[f[0]])))),cen=F.map(f=>[0,1,2].map(k=>(W0[f[0]][k]+W0[f[1]][k]+W0[f[2]][k])/3)),ek=(a,c)=>a<c?a*nw+c:c*nw+a,eje=y=>lin(y,M.pegado);
  for(const s of [-1,1]){const S=F.length,Z=S+1,ad=Array.from({length:Z+1},()=>[]),E=[],une=(a,c,v)=>{ad[a].push(E.length);E.push([c,v]);ad[c].push(E.length);E.push([a,v]);},em=new Map();
    F.forEach((f,i)=>{if(!f.every(v=>W0[v][1]<TOP&&W0[v][2]*s>.03))return;const z=cen[i][2]*s-eje(cen[i][1]);if(z>.006)une(S,i,99);else if(z<-.045)une(Z,i,99);
      for(let k=0;k<3;k++){const a=f[k],c=f[(k+1)%3],e=ek(a,c);if(em.has(e)){const j=em.get(e),L=len(sub(W0[a],W0[c])),hondo=dot(sub(cen[j],cen[i]),nor[i])>0;une(i,j,L*(hondo?Math.max(.08,.5+.5*dot(nor[i],nor[j]))**2:1.5)+1e-5);}else em.set(e,i);}});
    let lv;for(;;){lv=new Int32Array(Z+1).fill(-1);const q=[S];lv[S]=0;for(const u of q)for(const e of ad[u])if(E[e][1]>1e-9&&lv[E[e][0]]<0){lv[E[e][0]]=lv[u]+1;q.push(E[e][0]);}if(lv[Z]<0)break;
      const it=new Int32Array(Z+1),baja=(u,f)=>{if(u===Z)return f;for(;it[u]<ad[u].length;it[u]++){const e=ad[u][it[u]],[v,c]=E[e];if(c>1e-9&&lv[v]===lv[u]+1){const r=baja(v,Math.min(f,c));if(r>0){E[e][1]-=r;E[e^1][1]+=r;return r;}}}return 0;};while(baja(S,1e9)>0);}
    // aristas del corte por debajo de y = .1 (arriba el brazo sigue unido al hombro, como debe)
    const de=new Map(),lazo=new Map();F.forEach((f,i)=>{for(let k=0;k<3;k++)de.set(f[k]*nw+f[(k+1)%3],i);});
    F.forEach((f,i)=>{if(lv[i]<0||cen[i][1]>.1)return;for(let k=0;k<3;k++){const a=f[k],c=f[(k+1)%3],j=de.get(c*nw+a);if(j!==undefined&&lv[j]<0)lazo.set(c,[a,i,j]);}});
    const pega=new Set(lazo.keys()),copia=new Map(),dup=v=>{if(!copia.has(v)){const p=P[v].slice();p.lado='b'+s;copia.set(v,P.length);P.push(p);N.push(N[v]);U.push(U[v]);COL.push(COL[v]);}return copia.get(v);};
    F.forEach((f,i)=>{if(lv[i]>=0&&cen[i][1]<.1)for(let k=0;k<3;k++)if(pega.has(f[k]))I[i*3+k]=dup(I[i*3+k]);});
    const enF=(i,v)=>I[i*3+F[i].indexOf(v)];let n=0;while(lazo.size){const v0=lazo.keys().next().value,cic=[];let v=v0;while(lazo.has(v)){const [a,i,j]=lazo.get(v);lazo.delete(v);cic.push([v,i,j]);v=a;}if(v!==v0)throw Error('el corte no cierra');n++;
      // cada tapa, de un solo color: el más parecido a la piel (mano) o al pantalón (cuerpo) de los que tiene alrededor
      const tapa=(vs,sg)=>{const c=vs.reduce((a,v)=>sg*(COL[v][0]-COL[v][2])>sg*(COL[a][0]-COL[a][2])?v:a);return vs.map(v=>{P.push(P[v]);N.push(N[v]);U.push(U[c]);COL.push(COL[c]);return P.length-1;});};
      const br=tapa(cic.map(([v,i])=>enF(i,v)),1),cu=tapa(cic.map(([v,,j])=>enF(j,v)),-1);for(let k=1;k+1<cic.length;k++)I.push(br[0],br[k],br[k+1],cu[0],cu[k+1],cu[k]);console.log('  corte en la cadera, lado',s,':',cic.length,'aristas');}
  }
  suelda();}
}
