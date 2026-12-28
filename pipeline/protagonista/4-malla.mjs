// 4) esqueleto de 27 huesos, pesos, brazos y piernas en la pose de reposo del juego, orejas más chicas, aligerar
// → herobody-data.js. Uso: node 4-malla.mjs <carpeta con pos.f32, nor.f32, uv.f32, idx.u32, chart.bin, carta.json> atlas.webp [triángulos]
import fs from 'fs';
const [DIR,WEBP,TRIS]=process.argv.slice(2);const TRI=+TRIS||18000,TW=1024,TH=1536,S=1.926;
const rd=(f,T)=>{const b=fs.readFileSync(DIR+'/'+f);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
const m={pos:rd('pos.f32',Float32Array),nor:rd('nor.f32',Float32Array),uv:rd('uv.f32',Float32Array),idx:rd('idx.u32',Uint32Array)};
const chart=fs.readFileSync(DIR+'/chart.bin'),C=JSON.parse(fs.readFileSync(DIR+'/carta.json'));
const sub=(a,c)=>a.map((v,i)=>v-c[i]),add3=(a,c)=>a.map((v,i)=>v+c[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],uni=a=>{const l=len(a)||1;return a.map(v=>v/l)};
const ss=(x,a,c)=>{let t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);};
const lin=(y,T)=>{if(y>=T[0][0])return T[0][1];for(let k=1;k<T.length;k++)if(y>=T[k][0]){const [y0,a]=T[k-1],[y1,b]=T[k];return b+(a-b)*(y-y1)/(y0-y1);}return T.at(-1)[1];};
// --- vértices con su uv del atlas (cuerpo arriba; cara en [0,512]×[1024,1536])
let P=[],N=[],U=[],I=[],G=[];const key=new Map();
for(let t=0;t<m.idx.length/3;t++){const c=chart[t];G.push(c);for(let q=0;q<3;q++){const i=m.idx[t*3+q],p=[m.pos[i*3],m.pos[i*3+1],m.pos[i*3+2]],pt=[p[0]/S,(p[1]-.963)/S,p[2]/S];let u,v;
  if(c){u=(C.pad+(1-2*C.pad)*(-pt[2]-C.x0)/(C.x1-C.x0))*512/TW;v=(1024+(C.pad+(1-2*C.pad)*(C.y1-pt[1])/(C.y1-C.y0))*512)/TH;}else{u=m.uv[i*2];v=m.uv[i*2+1]*1024/TH;}
  const s=[...p.map(a=>Math.round(a*1e5)),...[0,1,2].map(a=>Math.round(m.nor[i*3+a]*40)),Math.round(u*8192),Math.round(v*8192)].join();
  if(!key.has(s)){key.set(s,P.length);P.push(p);N.push([m.nor[i*3],m.nor[i*3+1],m.nor[i*3+2]]);U.push([u,v]);}I.push(key.get(s));}}
// --- orejas un 15 % más chicas, hacia donde se pegan a la cabeza
{let n=0;for(const p of P){const az=Math.abs(p[2]),sg=Math.sign(p[2]),c=[.012,1.735,.086*sg];const w=ss(az,.084,.095)*ss(p[0],-.042,-.028)*(1-ss(p[0],.032,.046))*ss(p[1],1.672,1.688)*(1-ss(p[1],1.786,1.802));if(w<=0)continue;n++;const k=1-.15*w;for(let a=0;a<3;a++)p[a]=c[a]+(p[a]-c[a])*k;}console.log('vértices de las orejas',n);}
const wk=new Map();let w=[];for(const p of P){const s=p.map(a=>Math.round(a*1e5)).join();if(!wk.has(s))wk.set(s,wk.size);w.push(wk.get(s));}
{const I2=[],G2=[];for(let t=0;t<G.length;t++){const a=w[I[t*3]],b=w[I[t*3+1]],c=w[I[t*3+2]];if(a!==b&&b!==c&&a!==c){I2.push(I[t*3],I[t*3+1],I[t*3+2]);G2.push(G[t]);}}I=I2;G=G2;}
const nw=wk.size;console.log('vértices',P.length,'posiciones',nw,'triángulos',G.length);
const adj=Array.from({length:nw},()=>new Set());for(let t=0;t<I.length;t+=3){const [a,b,c]=[w[I[t]],w[I[t+1]],w[I[t+2]]];adj[a].add(b).add(c);adj[b].add(a).add(c);adj[c].add(a).add(b);}
const px=new Array(nw);for(let i=0;i<P.length;i++)px[w[i]]=P[i];
// --- articulaciones medidas en el modelo de Tripo (unidades del juego, lado derecho = +z; el izquierdo es el espejo)
const J0={hips:[0,1.0,0],spine:[-.01,1.09,0],chest:[-.02,1.25,0],neck:[0,1.60,0],head:[.01,1.70,0],clav:[.005,1.53,.035],
  arm:[-.025,1.475,.215],fore:[-.055,1.19,.31],hand:[.02,.958,.34],fing:[.045,.875,.34],fing2:[.06,.83,.335],tip:[.065,.79,.33],thumb:[.055,.925,.305],ttip:[.12,.83,.29],
  thigh:[0,.98,.10],shin:[-.013,.53,.142],foot:[-.045,.10,.18],toe:[.10,.035,.19]};
const NAMES=['hips','spine','chest','head','armL','foreL','armR','foreR','thighL','shinL','footL','thighR','shinR','footR','neck','clavL','clavR','handL','handR','fingL','fingR','thumbL','thumbR','toeL','toeR','fing2L','fing2R'];
const PAR=[-1,0,1,2,2,4,2,6,0,8,9,0,11,12,2,2,2,5,7,17,18,17,18,10,13,19,20];const NB=27,b=Object.fromEntries(NAMES.map((k,i)=>[k,i]));
const GAP=[[1.21,.232],[1.16,.236],[1.12,.244],[1.08,.252],[1.04,.255],[1.00,.259],[.96,.249],[.92,.248],[.88,.247],[.84,.247],[.80,.257],[.76,.25]];
const nA=uni([0,.075,.35]),pA=[0,1.21,.236]; // plano entre la axila y lo alto del hombro
// polilínea del brazo: largo acumulado al punto más cercano
const chain=['arm','fore','hand','fing','fing2','tip'].map(k=>J0[k]);const cum=[0];for(let k=1;k<chain.length;k++)cum.push(cum[k-1]+len(sub(chain[k],chain[k-1])));
const segd=(p,a,c)=>{const e=sub(c,a),l2=dot(e,e);let t=dot(sub(p,a),e)/l2;t=t<0?0:t>1?1:t;return[len(sub(p,add3(a,mul(e,t)))),t];};
const along=p=>{let bd=1e9,bs=0;for(let k=0;k<chain.length-1;k++){const [d,t]=segd(p,chain[k],chain[k+1]);if(d<bd){bd=d;bs=cum[k]+t*(cum[k+1]-cum[k]);}}return[bs,bd];};
const BND=[[cum[1],.045],[cum[2],.02],[cum[3],.012],[cum[4],.01]],ARMB=['arm','fore','hand','fing','fing2'];
let Wt=new Float32Array(nw*NB);const kind=new Uint8Array(nw); // 1 cabeza, 2 brazo, 3 resto
for(let i=0;i<nw;i++){const [x,y,z]=px[i],az=Math.abs(z),s=z>0?'R':'L',o=i*NB,put=(k,v)=>{Wt[o+b[k]]+=v;};const q=[x,y,az];
  // brazo
  let a=0;if(y<1.215&&y>.74)a=ss(az,lin(y,GAP)-.01,lin(y,GAP)+.01);else if(y>=1.215&&y<1.62)a=ss(dot(sub(q,pA),nA),-.015,.03);
  if(a>.5)kind[i]=2;
  if(a>0){const [sa]=along(q);let th=0;if(sa>BND[1][0]-.02){const [dt]=segd(q,J0.thumb,J0.ttip),[,dm]=along(q);th=ss(dm-dt,-.004,.006)*ss(sa,BND[1][0]-.01,BND[1][0]+.015);}
    for(let k=0;k<5;k++){const lo=k?ss(sa,BND[k-1][0]-BND[k-1][1],BND[k-1][0]+BND[k-1][1]):1,hi=k<4?ss(sa,BND[k][0]-BND[k][1],BND[k][0]+BND[k][1]):0;const v=(lo-hi)*(1-th);if(v>0)put(ARMB[k]+s,a*v);}
    if(th>0)put('thumb'+s,a*th);}
  const r=1-a;if(r<=0)continue;
  // cabeza y cuello
  const t=y+.45*Math.max(0,x-.04),hd=ss(t,1.615,1.675)*(1-ss(az,.13,.17)),nk=(1-hd)*ss(t,1.52,1.60)*(1-ss(az,.10,.16));
  if(hd>.5)kind[i]=1;else if(!kind[i])kind[i]=3;
  put('head',r*hd);put('neck',r*nk);let rr=r*(1-hd-nk);if(rr<=0)continue;
  const cl=ss(az,.07,.16)*ss(y,1.40,1.50);put('clav'+s,rr*cl);rr*=1-cl;
  const ch=ss(y,1.12,1.26),sp=ss(y,1.00,1.10);put('chest',rr*ch);put('spine',rr*(1-ch)*sp);const low=rr*(1-ch)*(1-sp);
  const lg=lin(y,[[1.05,0],[.92,.55],[.89,.8],[.80,1]]);put('hips',low*(1-lg));const l=low*lg;if(l<=0)continue;
  const sw=y>.855?.087:.012+.04*ss(y,.77,.855),R=ss(z,-sw,sw),kn=1-ss(y,J0.shin[1]-.06,J0.shin[1]+.06),an=1-ss(y,J0.foot[1]-.025,J0.foot[1]+.035),te=y<.09?ss(x,J0.toe[0]-.025,J0.toe[0]+.02):0;
  for(const [sd,v] of [['R',R],['L',1-R]]){put('thigh'+sd,l*v*(1-kn));put('shin'+sd,l*v*kn*(1-an));put('foot'+sd,l*v*kn*an*(1-te));put('toe'+sd,l*v*kn*an*te);}}
for(let it=0;it<10;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){const y=px[i][1];if(y<.03)continue;let c=0;const s=new Float32Array(NB);for(const j of adj[i]){if(kind[i]!==kind[j]&&(y<1.25||kind[i]===1||kind[j]===1))continue;c++;for(let k=0;k<NB;k++)s[k]+=Wt[j*NB+k];}if(c)for(let k=0;k<NB;k++)W2[i*NB+k]=Wt[i*NB+k]*.5+s[k]/c*.5;}Wt=W2;}
for(let i=0;i<nw;i++){let s=0;for(let k=0;k<NB;k++)s+=Wt[i*NB+k];if(s<1e-6){Wt[i*NB+b.hips]=1;s=1;}for(let k=0;k<NB;k++)Wt[i*NB+k]/=s;}
// --- pose de reposo del juego: brazos rectos y un poco abiertos (10°), piernas rectas (2°), pies igual que antes
const rotTo=(a,c)=>{a=uni(a);c=uni(c);const v=cr(a,c),s=len(v),co=dot(a,c);if(s<1e-9)return[[1,0,0],[0,1,0],[0,0,1]];const k=uni(v),K=[[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]],K2=K.map(r=>[0,1,2].map(j=>r[0]*K[0][j]+r[1]*K[1][j]+r[2]*K[2][j]));return[0,1,2].map(r=>[0,1,2].map(j=>(r===j?1:0)+s*K[r][j]+(1-co)*K2[r][j]));};
const ap=(R,v)=>[0,1,2].map(r=>R[r][0]*v[0]+R[r][1]*v[1]+R[r][2]*v[2]);const ID=rotTo([1,0,0],[1,0,0]);
const AL=10*Math.PI/180,BL=2*Math.PI/180,dA=[0,-Math.cos(AL),Math.sin(AL)],dL=[0,-Math.cos(BL),Math.sin(BL)];
const J1={...J0},Rarm=rotTo(sub(J0.fore,J0.arm),dA),Rfore=rotTo(sub(J0.hand,J0.fore),dA),Rth=rotTo(sub(J0.shin,J0.thigh),dL),Rsh=rotTo(sub(J0.foot,J0.shin),dL);
J1.fore=add3(J0.arm,mul(dA,len(sub(J0.fore,J0.arm))));J1.hand=add3(J1.fore,mul(dA,len(sub(J0.hand,J0.fore))));for(const k of ['fing','fing2','tip','thumb','ttip'])J1[k]=add3(J1.hand,ap(Rfore,sub(J0[k],J0.hand)));
J1.shin=add3(J0.thigh,mul(dL,len(sub(J0.shin,J0.thigh))));J1.foot=add3(J1.shin,mul(dL,len(sub(J0.foot,J0.shin))));J1.toe=add3(J0.toe,sub(J1.foot,J0.foot));
const mir=v=>[v[0],v[1],-v[2]],MR=R=>R.map((r,i)=>r.map((x,j)=>x*((i===2)!==(j===2)?-1:1)));
const XF=new Array(NB);const setX=(k,R,p0,p1)=>{XF[b[k+'R']]=[R,p0,p1];XF[b[k+'L']]=[MR(R),mir(p0),mir(p1)];};
for(const k of ['hips','spine','chest','head','neck'])XF[b[k]]=[ID,[0,0,0],[0,0,0]];setX('clav',ID,[0,0,0],[0,0,0]);
setX('arm',Rarm,J0.arm,J0.arm);setX('fore',Rfore,J0.fore,J1.fore);for(const k of ['hand','fing','fing2','thumb'])setX(k,Rfore,J0.hand,J1.hand);
setX('thigh',Rth,J0.thigh,J0.thigh);setX('shin',Rsh,J0.shin,J1.shin);setX('foot',ID,J0.foot,J1.foot);setX('toe',ID,J0.foot,J1.foot);
{const NP=P.map(()=>null);for(let i=0;i<P.length;i++){const o=w[i]*NB;let p=[0,0,0],n=[0,0,0];for(let k=0;k<NB;k++){const v=Wt[o+k];if(!v)continue;const [R,a0,a1]=XF[k];p=add3(p,mul(add3(a1,ap(R,sub(P[i],a0))),v));n=add3(n,mul(ap(R,N[i]),v));}NP[i]=[p,uni(n)];}
  let mn=9;for(const [p] of NP)mn=Math.min(mn,p[1]);console.log('suelo tras enderezar',mn.toFixed(4));
  for(let i=0;i<P.length;i++){P[i]=[NP[i][0][0],NP[i][0][1]-mn,NP[i][0][2]];N[i]=NP[i][1];}for(const k in J1)J1[k]=[J1[k][0],J1[k][1]-mn,J1[k][2]];for(let i=0;i<P.length;i++)px[w[i]]=P[i];}
const J={shin:[0,(J1.shin[1]-.963)/S],fore:[0,(J1.fore[1]-.963)/S]}; // para el peso de las rodillas y los codos al aligerar (unidades de Tripo)
// --- aligerar: colapso de aristas con error cuádrico en 8 dimensiones (posición, normal y uv), propio
const WN=.010,WU=.55,D=8,QS=45;const nv=P.length;
const X=new Float64Array(nv*D);for(let i=0;i<nv;i++){X.set(P[i],i*D);for(let k=0;k<3;k++)X[i*D+3+k]=N[i][k]*WN;X[i*D+6]=U[i][0]*WU;X[i*D+7]=U[i][1]*WU*1.5;}
const Q=new Float64Array(nv*QS); // 36 de A (triángulo superior), 8 de b, 1 de c
const peso=(q,g)=>{const p=[q[0]/S,(q[1]-.963)/S,q[2]/S],y=p[1],az=Math.abs(p[2]);let k=1;if(g)k=y<.435&&y>.335?22:14;else if(y>.33)k=y>.44?5:7;else if(az>.125&&y<-.004)k=3.2;else if(y<-.42)k=1.5;else if(y>.20&&az<.06&&p[0]>0)k=1.6;if(Math.abs(y-J.shin[1])<.03||(az>.105&&Math.abs(y-J.fore[1])<.03))k*=1.4;return k;};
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
// --- orden: franjas que aprovechan los últimos vértices (se dibuja y se comprime mejor)
{const E=new Map(),k=(a,c)=>a*1e6+c;F.forEach((t,i)=>{for(let q=0;q<3;q++)E.set(k(t[q],t[(q+1)%3]),i);});const he=new Uint8Array(F.length),o=[];let s=0,ed=[],fi=[];const us=v=>{if(!fi.includes(v)){fi.unshift(v);if(fi.length>16)fi.pop();}};
  while(o.length<F.length){let pk=-1,ps=1e9,pr=null;for(let i=0;i<ed.length&&i<15;i++){const [a,c]=ed[i],t=E.get(k(a,c));if(t===undefined||he[t])continue;const T=F[t],r=T.indexOf(a),x=T[(r+2)%3],f=fi.indexOf(x),sc=i*.6+(f>=0?0:6);if(sc<ps){ps=sc;pk=t;pr=[a,c,x];}}
    if(pk<0){while(he[s])s++;pk=s;pr=F[s];}
    he[pk]=1;o.push(pr);const [a,c,x]=pr;us(a);us(c);us(x);ed.unshift([a,x],[x,c]);if(ed.length>40)ed.length=30;}
  F=o;}
const re=new Map(),or=[];const idx=F.flat().map(v=>{if(!re.has(v)){re.set(v,or.length);or.push(v);}return re.get(v);});const cnt=or.length;
// --- salida: huesos en el orden del juego, suela, malla cuantizada
const jk=n=>n.replace(/[LR]$/,'');const bones=NAMES.map((n,i)=>{let p=J1[jk(n)];if(n.endsWith('L'))p=mir(p);return[n,PAR[i],...p.map(v=>+v.toFixed(4))];});
const ft=J1.foot,pie=or.map(i=>P[i]).filter(p=>p[2]>0&&p[1]<.012);const hx=Math.min(...pie.map(p=>p[0])),tx=Math.max(...pie.map(p=>p[0]));
const sole=[[+(hx-ft[0]).toFixed(4),+(-ft[1]).toFixed(4),0],[+(tx-ft[0]).toFixed(4),+(-ft[1]).toFixed(4),0]];console.log('suela',JSON.stringify(sole));
const PQ=16000,pos=new Int16Array(cnt*3),nrm=new Int8Array(cnt*3),uv=new Uint16Array(cnt*2),si=new Uint8Array(cnt*4),swt=new Uint8Array(cnt*4);
or.forEach((i,k)=>{for(let a=0;a<3;a++){pos[k*3+a]=Math.round(P[i][a]*PQ);nrm[k*3+a]=Math.round(N[i][a]*127);}uv[k*2]=Math.round(Math.min(1,Math.max(0,U[i][0]))*65535);uv[k*2+1]=Math.round(Math.min(1,Math.max(0,U[i][1]))*65535);
  const o=w[i]*NB,l=[...Array(NB).keys()].map(j=>[j,Wt[o+j]]).sort((a,c)=>c[1]-a[1]).slice(0,4),Ss=l.reduce((s,e)=>s+e[1],0),v=l.map(e=>Math.round(e[1]/Ss*255));v[0]+=255-v.reduce((s,e)=>s+e,0);l.forEach((e,j)=>{si[k*4+j]=v[j]?e[0]:0;swt[k*4+j]=v[j];});});
const B64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const legk=+((len(sub(J1.shin,J1.thigh))+len(sub(J1.foot,J1.shin)))/0.9443).toFixed(3);
const OUT={n:cnt,pq:PQ,legk,bones,sole,pos:B64(pos),nrm:B64(nrm),uv:B64(uv),si:B64(si),sw:B64(swt),idx:B64(new Uint16Array(idx)),tex:'data:image/webp;base64,'+fs.readFileSync(WEBP).toString('base64')};
const out='// Generado por pipeline/protagonista/4-malla.mjs (modelo de Tripo H3.1 aligerado y con esqueleto). No editar a mano.\nexport const HERO_BODY = '+JSON.stringify(OUT)+';\n';
fs.writeFileSync('herobody-data.js',out);console.log('final',cnt,'vértices',idx.length/3,'triángulos',(out.length/1024|0)+' KB','legk',legk);
// para revisar: la malla final en archivos sueltos
fs.mkdirSync('vista',{recursive:true});fs.writeFileSync('vista/pos.f32',Buffer.from(Float32Array.from(or.flatMap(i=>P[i])).buffer));fs.writeFileSync('vista/nor.f32',Buffer.from(Float32Array.from(or.flatMap(i=>N[i])).buffer));fs.writeFileSync('vista/uv.f32',Buffer.from(Float32Array.from(or.flatMap(i=>U[i])).buffer));fs.writeFileSync('vista/idx.u32',Buffer.from(Uint32Array.from(idx).buffer));
fs.writeFileSync('vista/pesos.json',JSON.stringify({si:[...si],sw:[...swt],bones}));
