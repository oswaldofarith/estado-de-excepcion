// aligerar el cuerpo, sumarle la cabeza de siempre y escribir <conjunto>.json (los mismos campos de HERO_BODY, sin huesos ni textura)
// El aligerado es el de pipeline/protagonista/4-malla.mjs. Uso: node aligera.mjs <carpeta> salida.json [triángulos]
import fs from 'fs';
const [DIR,OUTF,TRIS]=process.argv.slice(2),NB=27,S=1.926;
const sub=(a,c)=>a.map((v,i)=>v-c[i]),add3=(a,c)=>a.map((v,i)=>v+c[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],uni=a=>{const l=len(a)||1;return a.map(v=>v/l)};
const rd=(f,T)=>{const b=fs.readFileSync(DIR+'/'+f);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
const lee=k=>{const p=rd(k+'-pos.f64',Float64Array),a=rd(k+'-atr.f64',Float64Array),i=rd(k+'-idx.u32',Uint32Array),n=p.length/3,P=[],N=[],U=[],W=[],F=[];for(let v=0;v<n;v++){P.push([p[v*3],p[v*3+1],p[v*3+2]]);const o=v*32;N.push([a[o],a[o+1],a[o+2]]);U.push([a[o+3],a[o+4]]);W.push(a.slice(o+5,o+32));}for(let t=0;t<i.length;t+=3)F.push([i[t],i[t+1],i[t+2]]);return{P,N,U,W,F};};
const Hd=lee('cabeza');
// une vértices iguales (posición, normal y uv)
const {P,N,U,I,WS}=(()=>{const c=lee('cuerpo'),key=new Map(),P=[],N=[],U=[],WS=[],mp=[];c.P.forEach((p,i)=>{const s=[...p.map(a=>Math.round(a*1e5)),...c.N[i].map(a=>Math.round(a*40)),...c.U[i].map(a=>Math.round(a*8192))].join();if(!key.has(s)){key.set(s,P.length);P.push(p);N.push(c.N[i]);U.push(c.U[i]);WS.push(c.W[i]);}mp[i]=key.get(s);});return{P,N,U,WS,I:c.F.flat().map(v=>mp[v])};})();
const wk=new Map(),w=[];for(const p of P){const s=p.map(a=>Math.round(a*1e5)).join();if(!wk.has(s))wk.set(s,wk.size);w.push(wk.get(s));}
{const J=[];for(let t=0;t<I.length;t+=3){const a=w[I[t]],b=w[I[t+1]],c=w[I[t+2]];if(a!==b&&b!==c&&a!==c)J.push(I[t],I[t+1],I[t+2]);}I.length=0;for(const v of J)I.push(v);}
const nw=wk.size,G=new Uint8Array(I.length/3),TRI=(+TRIS||18000)-Hd.F.length;console.log('cuerpo',G.length,'cabeza',Hd.F.length);
// --- aligerar: colapso de aristas con error cuádrico en 8 dimensiones (posición, normal y uv), propio
const WN=.010,WU=.55,D=8,QS=45;const nv=P.length;
const X=new Float64Array(nv*D);for(let i=0;i<nv;i++){X.set(P[i],i*D);for(let k=0;k<3;k++)X[i*D+3+k]=N[i][k]*WN;X[i*D+6]=U[i][0]*WU;X[i*D+7]=U[i][1]*WU*1.5;}
const Q=new Float64Array(nv*QS); // 36 de A (triángulo superior), 8 de b, 1 de c
const peso=q=>{const [x,y]=q,az=Math.abs(q[2]);let k=1;if(y>1.70)k=2.6;/* gorra */else if(y>1.53&&az<.13)k=3;/* cuello y solapas */else if(az>.235&&y<.955)k=3.4;/* manos */else if(y<.14)k=1.7;/* zapatos */else if(y>1.3&&x>0&&az<.12)k=1.5;if(Math.abs(y-.533)<.06||(az>.2&&Math.abs(y-1.182)<.06))k*=1.5;/* rodillas y codos */return k;};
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
console.log('cuerpo aligerado',F.length);
const nB=P.length;P.push(...Hd.P);N.push(...Hd.N);U.push(...Hd.U);for(const x of Hd.W)WS.push(x);for(const t of Hd.F)F.push(t.map(v=>v+nB));
// --- orden: franjas que aprovechan los últimos vértices (se dibuja y se comprime mejor)
{const E=new Map(),k=(a,c)=>a*1e6+c;F.forEach((t,i)=>{for(let q=0;q<3;q++)E.set(k(t[q],t[(q+1)%3]),i);});const he=new Uint8Array(F.length),o=[];let s=0,ed=[],fi=[];const us=v=>{if(!fi.includes(v)){fi.unshift(v);if(fi.length>16)fi.pop();}};
  while(o.length<F.length){let pk=-1,ps=1e9,pr=null;for(let i=0;i<ed.length&&i<15;i++){const [a,c]=ed[i],t=E.get(k(a,c));if(t===undefined||he[t])continue;const T=F[t],r=T.indexOf(a),x=T[(r+2)%3],f=fi.indexOf(x),sc=i*.6+(f>=0?0:6);if(sc<ps){ps=sc;pk=t;pr=[a,c,x];}}
    if(pk<0){while(he[s])s++;pk=s;pr=F[s];}
    he[pk]=1;o.push(pr);const [a,c,x]=pr;us(a);us(c);us(x);ed.unshift([a,x],[x,c]);if(ed.length>40)ed.length=30;}
  F=o;}
const re=new Map(),or=[];const idx=F.flat().map(v=>{if(!re.has(v)){re.set(v,or.length);or.push(v);}return re.get(v);});const cnt=or.length;
const PQ=16000,pos=new Int16Array(cnt*3),nrm=new Int8Array(cnt*3),uv=new Uint16Array(cnt*2),si=new Uint8Array(cnt*4),swt=new Uint8Array(cnt*4);
or.forEach((i,k)=>{for(let a=0;a<3;a++){pos[k*3+a]=Math.round(P[i][a]*PQ);nrm[k*3+a]=Math.round(N[i][a]*127);}for(let a=0;a<2;a++)uv[k*2+a]=Math.round(Math.min(1,Math.max(0,U[i][a]))*65535);
  const l=[...WS[i]].map((v,j)=>[j,v]).sort((a,c)=>c[1]-a[1]).slice(0,4),Ss=l.reduce((s,e)=>s+e[1],0),v=l.map(e=>Math.round(e[1]/Ss*255));v[0]+=255-v.reduce((s,e)=>s+e,0);l.forEach((e,j)=>{si[k*4+j]=v[j]?e[0]:0;swt[k*4+j]=v[j];});});
const B64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const out=JSON.stringify({n:cnt,pq:PQ,pos:B64(pos),nrm:B64(nrm),uv:B64(uv),si:B64(si),sw:B64(swt),idx:B64(new Uint16Array(idx)),tex:fs.readFileSync(DIR+'/atlas.webp').toString('base64')});fs.writeFileSync(OUTF,out);
console.log('final',cnt,'vértices',idx.length/3,'triángulos',(out.length/1024|0)+' KB');
// para revisar con ver.mjs y posa.mjs
const V=DIR+'/../fin';fs.mkdirSync(V,{recursive:true});const f32=(f,a)=>fs.writeFileSync(V+'/'+f,Buffer.from(Float32Array.from(a).buffer));
f32('pos.f32',Array.from(pos,v=>v/PQ));f32('nor.f32',Array.from(nrm,v=>v/127));f32('uv.f32',Array.from(uv,v=>v/65535));fs.writeFileSync(V+'/idx.u32',Buffer.from(Uint32Array.from(idx).buffer));fs.copyFileSync(DIR+'/tex.ppm',V+'/tex.ppm');
const hb=fs.readFileSync(new URL('../../src/herobody-data.js',import.meta.url),'utf8');const bones=JSON.parse(hb.slice(hb.indexOf('{'),hb.lastIndexOf('}')+1)).bones;fs.writeFileSync(V+'/pesos.json',JSON.stringify({si:[...si],sw:[...swt],bones}));
