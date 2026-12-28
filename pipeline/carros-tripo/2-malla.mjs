// 2) aligera cada pieza que sacó 1-partes.py y arma public/carros3d/<id>.json con su textura al lado.
// Uso: node 2-malla.mjs <s05|tahoe|h6|ora5|sonata> carpeta-de-1-partes destino/<id>.json [factor de triángulos]
// Colapso de aristas con error cuádrico en 8 dimensiones (posición, normal y uv), el mismo método de pipeline/jj/4-malla.mjs.
import fs from 'fs';import path from 'path';import {encV,decV,encI,decI} from '../jj/codec.mjs';
const [,,who,dir,out,fac]=process.argv,meta=JSON.parse(fs.readFileSync(`${dir}/${who}.json`)),K=+fac||1;
const META={body:who==='tahoe'?12000:who==='h6'||who==='sonata'?15000:13000,doorL:1000,doorR:1000,wheel:who==='h6'||who==='sonata'?1250:1000,head:180,tail:260};
// el H6 va en dos pasadas (ver README): SOLO=carpeta deja la malla liviana sin mirar la textura; LISTO=1 comprime la que ya trae su dibujo nuevo
const SOLO=process.env.SOLO,LISTO=process.env.LISTO;
const sub=(a,c)=>[a[0]-c[0],a[1]-c[1],a[2]-c[2]],dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(a[0],a[1],a[2]),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],uni=a=>{const l=len(a)||1;return a.map(v=>v/l)};
const lee=k=>{const b=fs.readFileSync(`${dir}/${who}-${k}.bin`);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};

function aligera(name,R,META){
  const P=[],N=[],U=[];let I=[];const key=new Map(),E5=5e4;
  for(let i=0;i<R.length;i+=8){const s=[Math.round(R[i]*E5),Math.round(R[i+1]*E5),Math.round(R[i+2]*E5),Math.round(R[i+3]*30),Math.round(R[i+4]*30),Math.round(R[i+5]*30),...(SOLO?[]:[Math.round(R[i+6]*8192),Math.round(R[i+7]*8192)])].join();
    if(!key.has(s)){key.set(s,P.length);P.push([R[i],R[i+1],R[i+2]]);N.push([R[i+3],R[i+4],R[i+5]]);U.push(SOLO?[0,0]:[R[i+6],R[i+7]]);}I.push(key.get(s));}
  if(LISTO){const F=[];for(let t=0;t<I.length;t+=3)F.push(I.slice(t,t+3));return{P,N,U,F};}
  const wk=new Map(),w=P.map(p=>{const s=p.map(a=>Math.round(a*E5)).join();if(!wk.has(s))wk.set(s,wk.size);return wk.get(s);});
  {const I2=[];for(let t=0;t<I.length;t+=3){const a=w[I[t]],b=w[I[t+1]],c=w[I[t+2]];if(a!==b&&b!==c&&a!==c)I2.push(I[t],I[t+1],I[t+2]);}I=I2;}
  const nw=wk.size,nv=P.length,nt=I.length/3;
  const luz=name==='head'||name==='tail',WN=luz?.004:.03,WU=luz?.02:1.1,D=8,QS=45;
  const X=new Float64Array(nv*D);for(let i=0;i<nv;i++){X.set(P[i],i*D);for(let k=0;k<3;k++)X[i*D+3+k]=N[i][k]*WN;X[i*D+6]=U[i][0]*WU;X[i*D+7]=U[i][1]*WU;}
  const Q=new Float64Array(nv*QS),TP=t=>[w[I[t*3]],w[I[t*3+1]],w[I[t*3+2]]];
  const peso=(p,n)=>{if(name!=='body')return 1;let k=1;const ax=Math.abs(p[0])/meta.L;if(p[1]<.32&&n[1]<-.6)k=.12;/* por debajo */else if(ax>.40)k=2.6;/* trompa y cola: faros, parrilla, logos */else if(p[1]>.55*meta.H&&n[1]<.8)k=1.5;
    for(const q of meta.wheel.pos)if(Math.hypot(p[0]-q[0],p[1]-q[1])<meta.wheel.r*1.12&&Math.abs(p[2])<Math.abs(q[2])+.05)k=.25;/* dentro del paso de rueda */return k;};
  for(let t=0;t<nt;t++){const v=[I[t*3],I[t*3+1],I[t*3+2]],x=v.map(i=>X.subarray(i*D,i*D+D));const d=(a,c)=>{let s=0;for(let k=0;k<D;k++)s+=a[k]*c[k];return s;};
    const nn=cr(sub(P[v[1]],P[v[0]]),sub(P[v[2]],P[v[0]])),ar=len(nn)/2;const e1=Array.from(x[1],(q,k)=>q-x[0][k]);let l=Math.sqrt(d(e1,e1))||1;for(let k=0;k<D;k++)e1[k]/=l;const e2=Array.from(x[2],(q,k)=>q-x[0][k]);const h=d(e1,e2);for(let k=0;k<D;k++)e2[k]-=h*e1[k];l=Math.sqrt(d(e2,e2))||1;for(let k=0;k<D;k++)e2[k]/=l;
    const p=x[0],pe1=d(p,e1),pe2=d(p,e2),c=d(p,p)-pe1*pe1-pe2*pe2,W=ar*peso([0,1,2].map(k=>(P[v[0]][k]+P[v[1]][k]+P[v[2]][k])/3),uni(nn));const q=new Float64Array(QS);let n=0;for(let i=0;i<D;i++)for(let j=i;j<D;j++)q[n++]=W*((i===j?1:0)-e1[i]*e1[j]-e2[i]*e2[j]);for(let i=0;i<D;i++)q[n++]=W*(pe1*e1[i]+pe2*e2[i]-p[i]);q[n]=W*c;
    for(const i of v)for(let k=0;k<QS;k++)Q[i*QS+k]+=q[k];}
  // orillas (el corte de las puertas) y costuras de la textura: un plano que las sujeta
  const em=new Map();for(let t=0;t<nt;t++)for(let q=0;q<3;q++){const a=I[t*3+q],c=I[t*3+(q+1)%3],k=w[a]<w[c]?w[a]*nw+w[c]:w[c]*nw+w[a];if(!em.has(k))em.set(k,[]);em.get(k).push([a,c,t]);}
  for(const L of em.values()){const abre=L.length===1,costura=L.length===2&&(U[L[0][0]][0]!==U[L[1][1]][0]||U[L[0][0]][1]!==U[L[1][1]][1]||U[L[0][1]][0]!==U[L[1][0]][0]||U[L[0][1]][1]!==U[L[1][0]][1]);if(!abre&&!costura)continue;
    for(const [a,c,t] of L){const e=sub(P[c],P[a]),nn=uni(cr(sub(P[I[t*3+1]],P[I[t*3]]),sub(P[I[t*3+2]],P[I[t*3]]))),pl=uni(cr(e,nn)),d0=-dot(pl,P[a]),W=dot(e,e)*(abre?(luz?4:30):2.5);for(const i of [a,c]){const q=i*QS;let n=0;for(let r=0;r<D;r++)for(let s=r;s<D;s++,n++)if(r<3&&s<3)Q[q+n]+=W*pl[r]*pl[s];for(let r=0;r<D;r++,n++)if(r<3)Q[q+n]+=W*d0*pl[r];Q[q+n]+=W*d0*d0;}}}
  const ev=(i,x)=>{let n=i*QS,s=0;for(let r=0;r<D;r++)for(let c=r;c<D;c++,n++)s+=(r===c?1:2)*Q[n]*x[r]*x[c];for(let r=0;r<D;r++)s+=2*Q[n++]*x[r];return Math.max(0,s+Q[n]);};
  const vt=Array.from({length:nw},()=>new Set());for(let t=0;t<nt;t++)for(const p of TP(t))vt[p].add(t);
  const vivo=new Uint8Array(nt).fill(1),ver=new Uint32Array(nw),muerto=new Uint8Array(nw);let quedan=nt;const pw=Array(nw);for(let i=0;i<nv;i++)pw[w[i]]=P[i];
  const plan=(a,c)=>{const mp=new Map(),Va=new Set();let comp=0;
    for(const t of vt[a]){const v=[I[t*3],I[t*3+1],I[t*3+2]];const ia=v.find(i=>w[i]===a);Va.add(ia);const ic=v.find(i=>w[i]===c);if(ic!==undefined){comp++;if(mp.has(ia)&&mp.get(ia)!==ic)return null;mp.set(ia,ic);}}
    for(const i of Va)if(!mp.has(i)){if(Va.size===1)return null;const j=[...mp.keys()].find(k=>Math.abs(U[k][0]-U[i][0])+Math.abs(U[k][1]-U[i][1])<2e-3);if(j===undefined)return null;mp.set(i,mp.get(j));}
    const na=new Set(),nc=new Set();for(const t of vt[a])for(const p of TP(t))if(p!==a)na.add(p);for(const t of vt[c])for(const p of TP(t))if(p!==c)nc.add(p);let com=0;for(const p of na)if(nc.has(p))com++;if(com!==comp)return null;
    if(na.size!==vt[a].size&&comp!==1)return null;
    const pc=pw[c];for(const t of vt[a]){const tp=TP(t);if(tp.includes(c))continue;const q=tp.map(p=>pw[p]),r=tp.map(p=>p===a?pc:pw[p]),n0=cr(sub(q[1],q[0]),sub(q[2],q[0])),n1=cr(sub(r[1],r[0]),sub(r[2],r[0])),l0=len(n0),l1=len(n1);if(l1<1e-9||dot(n0,n1)<.35*l0*l1)return null;
      const pe=Math.max(len(sub(r[1],r[0])),len(sub(r[2],r[1])),len(sub(r[0],r[2])));if(l1/(pe*pe)<.03&&l1/(pe*pe)<.5*l0/Math.max(len(sub(q[1],q[0])),len(sub(q[2],q[1])),len(sub(q[0],q[2])))**2)return null;
      for(let k=0;k<3;k++){const i=I[t*3+k],nn=w[i]===a?N[mp.get(i)]:N[i];if(dot(n1,nn)<.15*l1&&dot(n0,N[i])>.15*l0)return null;}}
    let e=0;for(const [i,j] of mp)e+=ev(i,X.subarray(j*D,j*D+D));for(const j of new Set(mp.values()))e+=ev(j,X.subarray(j*D,j*D+D));return{e,mp};};
  const H=[];const push=x=>{let i=H.push(x)-1;while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}},pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[i][0]<=H[c][0])break;[H[i],H[c]]=[H[c],H[i]];i=c;}}return r;};
  const cand=a=>{let b=null;const ne=new Set();for(const t of vt[a])for(const p of TP(t))if(p!==a)ne.add(p);for(const c of ne){const r=plan(a,c);if(r&&(!b||r.e<b[0]))b=[r.e,c];}if(b)push([b[0],a,b[1],ver[a]]);};
  for(let a=0;a<nw;a++)cand(a);let ult=0;
  while(quedan>META&&H.length){const [e0,a,c,vr]=pop();if(muerto[a]||ver[a]!==vr)continue;const r=plan(a,c);if(!r||r.e>e0*1.0001+1e-18){ver[a]++;cand(a);continue;}ult=e0;
    for(const [i,j] of r.mp)for(let k=0;k<QS;k++)Q[j*QS+k]+=Q[i*QS+k];
    const toca=new Set();for(const t of vt[a]){const tp=TP(t);for(const p of tp)if(p!==a)toca.add(p);if(tp.includes(c)){vivo[t]=0;quedan--;for(const p of tp)if(p!==a)vt[p].delete(t);}else{for(let k=0;k<3;k++)if(w[I[t*3+k]]===a)I[t*3+k]=r.mp.get(I[t*3+k]);vt[c].add(t);}}
    vt[a].clear();muerto[a]=1;for(const p of toca){ver[p]++;cand(p);}}
  const F=[];for(let t=0;t<nt;t++)if(vivo[t])F.push([I[t*3],I[t*3+1],I[t*3+2]]);
  console.log(name,nt,'→',F.length,'error',ult.toExponential(1));return{P,N,U,F};
}
// orden de los triángulos para dibujar y comprimir mejor
function orden(F){const E=new Map(),k=(a,c)=>a*1e6+c;F.forEach((t,i)=>{for(let q=0;q<3;q++)E.set(k(t[q],t[(q+1)%3]),i);});const he=new Uint8Array(F.length),o=[];let s=0,ed=[],fi=[];const us=v=>{if(!fi.includes(v)){fi.unshift(v);if(fi.length>16)fi.pop();}};
  while(o.length<F.length){let pk=-1,ps=1e9,pr=null;for(let i=0;i<ed.length&&i<15;i++){const [a,c]=ed[i],t=E.get(k(a,c));if(t===undefined||he[t])continue;const T=F[t],r=T.indexOf(a),x=T[(r+2)%3],f=fi.indexOf(x),sc=i*.6+(f>=0?0:6);if(sc<ps){ps=sc;pk=t;pr=[a,c,x];}}
    if(pk<0){while(he[s])s++;pk=s;pr=F[s];}
    he[pk]=1;o.push(pr);const [a,c,x]=pr;us(a);us(c);us(x);ed.unshift([a,x],[x,c]);if(ed.length>40)ed.length=30;}
  return o;}
const u8=a=>new Uint8Array(a.buffer),b64=a=>Buffer.from(a).toString('base64');
function comprime({P,N,U,F}){F=orden(F);const re=new Map(),or=[];const idx=F.flat().map(v=>{if(!re.has(v)){re.set(v,or.length);or.push(v);}return re.get(v);}),cnt=or.length;
  const pos=new Uint16Array(cnt*4),nor=new Int8Array(cnt*4),uv=new Uint16Array(cnt*2),mn=[9,9,9],mx=[-9,-9,-9];for(const i of or)for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],P[i][a]);mx[a]=Math.max(mx[a],P[i][a]);}
  or.forEach((i,k)=>{for(let a=0;a<3;a++){pos[k*4+a]=Math.min(65532,Math.round((P[i][a]-mn[a])/(mx[a]-mn[a]||1)*65535/4)*4);nor[k*4+a]=Math.round(uni(N[i])[a]*63)*2;}for(let a=0;a<2;a++)uv[k*2+a]=Math.min(65535,Math.round(Math.min(1,Math.max(0,U[i][a]))*65535/8)*8);});
  const r={nv:cnt,ni:idx.length,min:mn.map(v=>+v.toFixed(5)),max:mx.map(v=>+v.toFixed(5))};
  for(const [k,a,s] of [['pos',u8(pos),8],['nrm',u8(nor),4],['uv',u8(uv),4]]){const e=encV(a,cnt,s);if(!decV(e,cnt,s).every((v,i)=>v===a[i]))throw Error('no vuelve igual: '+k);r[k]=b64(e);}
  const ei=encI(idx),di=decI(ei,idx.length);for(let t=0;t<idx.length;t+=3)if(![0,1,2].some(r=>[0,1,2].every(q=>idx[t+q]===di[t+(q+r)%3])))throw Error('índices');r.idx=b64(ei);return r;}
if(who==='ora5')META.body=13000;
for(const q of (process.env.TRI||'').split(',').filter(Boolean)){const [k,n]=q.split(':');META[k]=+n;} // TRI=body:18000,wheel:2200 cambia el tope de alguna pieza
if(LISTO&&process.env.MAS)META[process.env.MAS]=1e9; // MAS=far suma una pieza más, ya terminada
const parts={},crudo={};
for(const k of Object.keys(META)){const m=aligera(k,lee(k),META[k]*(k==='head'||k==='tail'?1:K));
  if(SOLO){const a=[];for(const t of m.F)for(const i of t)a.push(...m.P[i],...uni(m.N[i]),0,0);fs.writeFileSync(`${SOLO}/${who}-${k}.bin`,Buffer.from(new Float32Array(a).buffer));continue;}
  if(k==='body'){const R=lee('fondo');for(let i=0;i<R.length;i+=24){const t=[];for(let j=i;j<i+24;j+=8){m.P.push([R[j],R[j+1],R[j+2]]);m.N.push([R[j+3],R[j+4],R[j+5]]);m.U.push([R[j+6],R[j+7]]);t.push(m.P.length-1);}m.F.push(t);}}
  crudo[k]=m;parts[k]=comprime(m);}
if(SOLO)process.exit();
const f4=v=>+v.toFixed(4),id=path.basename(out,'.json');
const js={id,L:f4(meta.L),W:f4(meta.W),H:f4(meta.H),tex:1,wheel:{r:f4(meta.wheel.r),pos:meta.wheel.pos.map(p=>p.map(f4))},doors:meta.doors.map(d=>({side:d.side,hinge:d.hinge.map(f4)})),parts};
fs.writeFileSync(out,JSON.stringify(js));for(const s of ['','-m'])fs.copyFileSync(`${dir}/${who}${s}.webp`,out.replace(/\.json$/,s+'.webp'));
// para mirar el resultado con el mismo dibujante de los originales
if(process.env.MIRA)for(const [k,m] of Object.entries(crudo)){const a=[];for(const t of m.F)for(const i of t)a.push(...m.P[i],...uni(m.N[i]),...m.U[i]);fs.writeFileSync(`${process.env.MIRA}/${who}-${k}.bin`,Buffer.from(new Float32Array(a).buffer));}
console.log(id,'triángulos en pantalla',Object.entries(parts).reduce((s,[k,p])=>s+p.ni/3*(k==='wheel'?4:1),0),(JSON.stringify(js).length/1024|0)+' KB');
