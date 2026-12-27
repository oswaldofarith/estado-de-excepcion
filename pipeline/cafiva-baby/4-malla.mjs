// 2) atlas + aligerar + esqueleto → cafiva-baby.json (y cafiva-baby.webp con atlas.py)
import fs from 'fs';import {glb} from './cargar.mjs';import {ppm} from './ras.mjs';import {MeshoptSimplifier as MS,MeshoptEncoder as ME} from 'meshoptimizer';
await MS.ready;await ME.ready;
const m=glb(process.argv[2]),T=ppm('col.ppm'),chart=fs.readFileSync('chart.bin'),{C,pad}=JSON.parse(fs.readFileSync('cartas.json'));
const TRI=+process.argv[3]||11000;const TW=1024,TH=1536;
const lum=c=>c[0]*.3+c[1]*.59+c[2]*.11;
const samp=(u,v)=>{const x=Math.max(0,Math.min(2047,u*2048|0)),y=Math.max(0,Math.min(2047,v*2048|0)),o=(y*2048+x)*3;return[T.d[o],T.d[o+1],T.d[o+2]];};
// --- vértices con su nueva uv
const P=[],N=[],U=[],COL=[],I=[],G=[];const key=new Map();
for(let t=0;t<m.idx.length/3;t++){const c=chart[t];G.push(c);for(let q=0;q<3;q++){const i=m.idx[t*3+q],p=[m.pos[i*3],m.pos[i*3+1],m.pos[i*3+2]];let u,v;
  if(c){const k=C[c-1];u=((c-1)*512+(pad+(1-2*pad)*(p[2]-k[0])/(k[1]-k[0]))*512)/TW;v=(1024+(pad+(1-2*pad)*(k[3]-p[1])/(k[3]-k[2]))*512)/TH;}
  else{u=m.uv[i*2];v=m.uv[i*2+1]*1024/TH;}
  const s=[...p.map(a=>Math.round(a*1e5)),...[0,1,2].map(a=>Math.round(m.nor[i*3+a]*40)),Math.round(u*8192),Math.round(v*8192)].join();
  if(!key.has(s)){key.set(s,P.length);P.push(p);N.push([m.nor[i*3],m.nor[i*3+1],m.nor[i*3+2]]);U.push([u,v]);COL.push(samp(m.uv[i*2],m.uv[i*2+1]));}
  I.push(key.get(s));}}
const n=P.length;console.log('vértices',n,'triángulos',I.length/3);
// --- soldadura por posición (para difundir pesos)
const wk=new Map(),w=new Int32Array(n);for(let i=0;i<n;i++){const s=P[i].map(a=>Math.round(a*1e5)).join();if(!wk.has(s))wk.set(s,wk.size);w[i]=wk.get(s);}
const nw=wk.size,adj=Array.from({length:nw},()=>new Set());for(let t=0;t<I.length;t+=3){const [a,b,c]=[w[I[t]],w[I[t+1]],w[I[t+2]]];adj[a].add(b).add(c);adj[b].add(a).add(c);adj[c].add(a).add(b);}
// --- esqueleto (en unidades del modelo de Tripo: alto 1, centrado)
export const J={hips:[.010,.060,0],spine:[.016,.125,0],chest:[.008,.190,0],head:[-.014,.343,0],arm:[-.022,.288,.083],fore:[-.017,.155,.122],mano:[.001,.045,.168],thigh:[.012,.035,.050],shin:[.010,-.190,.043],foot:[-.010,-.405,.045]};
const B=['hips','spine','chest','head','armL','foreL','armR','foreR','thighL','shinL','footL','thighR','shinR','footR'],b=Object.fromEntries(B.map((k,i)=>[k,i]));
const ss=(x,a,c)=>{let t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);};
const lin=(y,T)=>{for(let k=1;k<T.length;k++)if(y>=T[k][0]){const [y0,g0,d0]=T[k-1],[y1,g1,d1]=T[k],f=Math.min(1,Math.max(0,(y-y1)/(y0-y1)));return[g1+(g0-g1)*f,d1+(d0-d1)*f];}return[T.at(-1)[1],T.at(-1)[2]];};
const GAP=[[.33,.066,.018],[.27,.074,.016],[.215,.080,.009],[.15,.0855,.004],[.05,.122,.004],[-.06,.135,.004]];
const sub=(a,c)=>a.map((v,i)=>v-c[i]),dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a);
let Wt=new Float32Array(nw*14);const kind=new Uint8Array(nw);// 1 pelo
const px=new Array(nw);for(let i=0;i<n;i++)px[w[i]]=P[i];
const cc=new Array(nw);for(let i=0;i<n;i++)cc[w[i]]=COL[i];
for(let i=0;i<nw;i++){const [x,y,z]=px[i],c=cc[i],az=Math.abs(z),R=z>0;
  // pelo: café oscuro (rojo > azul); la tela negra es gris azulada
  const oscuro=lum(c)<95,cafe=c[0]-c[2]>8;const pelo=oscuro&&cafe&&y>.13&&(y>.35||x<-.035||x>.02&&z<-.02||az>.05);
  const o=i*14,add=(k,v)=>{Wt[o+b[k]]+=v;};
  if(pelo||y>.375){kind[i]=pelo?1:0;const h=pelo?ss(y,.255,.355):1;add('head',h);const r=1-h,ch=ss(y,.15,.2);add('chest',r*ch);add('spine',r*(1-ch));continue;}
  const [g,d]=lin(y,GAP);let a=ss(az,g-d,g+d);if(y>.335)a*=1-ss(y,.335,.35);
  if(a>0){const e=sub(J.fore,J.arm),L=len(e),q=sub([x,y,az],J.arm),t=dot(q,e)/L;const f=ss(t,L-.022,L+.022);add(R?'armR':'armL',a*(1-f));add(R?'foreR':'foreL',a*f);}
  const r=1-a;if(r<=0)continue;
  const hd=ss(y,.318,.362),ch=ss(y,.150,.225),sp=ss(y,.085,.150),th=1-ss(y,-.05,.055);
  add('head',r*hd);const r2=r*(1-hd);add('chest',r2*ch);add('spine',r2*(1-ch)*sp);const low=r2*(1-ch)*(1-sp);add('hips',low*(1-th));const l=low*th;if(l<=0)continue;
  const tela=oscuro&&!cafe&&y>-.075;const sw=y<-.075?.0005:tela?.034:.006+.03*ss(y,-.06,.0);const rr=ss(z,-sw,sw);
  const kn=1-ss(y,J.shin[1]-.032,J.shin[1]+.032),an=1-ss(y,J.foot[1]-.016,J.foot[1]+.014);
  for(const [s,v] of [['R',rr],['L',1-rr]]){add('thigh'+s,l*v*(1-kn));add('shin'+s,l*v*kn*(1-an));add('foot'+s,l*v*kn*an);}
}
// suaviza por la malla (sin mezclar pelo con piel)
for(let it=0;it<14;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){if(px[i][1]<-.42||px[i][1]>.375&&!kind[i])continue;let c=0;const s=new Float32Array(14);for(const j of adj[i])if(kind[j]===kind[i]){c++;for(let k=0;k<14;k++)s[k]+=Wt[j*14+k];}if(c)for(let k=0;k<14;k++)W2[i*14+k]=Wt[i*14+k]*.5+s[k]/c*.5;}Wt=W2;}
// donde un mechón está pegado al hombro, sus puntos siguen un poco al hombro: así no se estira al mover el brazo
for(let it=0;it<8;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){if(!kind[i]||px[i][1]>.345||Math.abs(px[i][2])<.055)continue;let c=0;const s=new Float32Array(14);for(const j of adj[i]){c++;for(let k=0;k<14;k++)s[k]+=Wt[j*14+k];}if(c)for(let k=0;k<14;k++)W2[i*14+k]=Wt[i*14+k]*.4+s[k]/c*.6;}Wt=W2;}
// --- aligera por zonas: la cara y el cuello casi enteros
const pf=new Float32Array(P.flat()),at=new Float32Array(n*5);for(let i=0;i<n;i++){at.set(N[i],i*5);at[i*5+3]=U[i][0]*8;at[i*5+4]=U[i][1]*8*1.5;}
const zona=(t)=>{if(G[t]===1)return 0;const y=(P[I[t*3]][1]+P[I[t*3+1]][1]+P[I[t*3+2]][1])/3,z=Math.abs(P[I[t*3]][2]);if(G[t]===2)return 1;if(z>.13&&y<.06||y<-.40||y>.33&&y<.40&&kind[w[I[t*3]]]===0)return 2;return 3;};
const Z=[[],[],[],[]];for(let t=0;t<I.length/3;t++)Z[zona(t)].push(I[t*3],I[t*3+1],I[t*3+2]);
const F=[.75,.45,.34];let left=TRI-Z.slice(0,3).reduce((s,z,k)=>s+z.length/3*F[k],0);const out=[];
Z.forEach((z,k)=>{const target=Math.floor((k<3?z.length/3*F[k]:left))*3;const [r,err]=MS.simplifyWithAttributes(new Uint32Array(z),pf,3,at,5,[.35,.35,.35,.4,.4],null,target,.05,['LockBorder']);console.log('zona',k,z.length/3,'→',r.length/3,'err',err.toFixed(4));out.push(...r);});
// --- compacta y ordena
let idx=new Uint32Array(out);const [remap,cnt]=ME.reorderMesh(idx,true,true);
const H=1.86,Y0=-.5; // alto de pie con tacos, en unidades del esqueleto del juego
const s2=p=>[p[0]*H,(p[1]-Y0)*H,p[2]*H];
const pos=new Uint16Array(cnt*4),nor=new Int8Array(cnt*4),uv=new Uint16Array(cnt*2),si=new Uint8Array(cnt*4),sw=new Uint8Array(cnt*4);
const mn=[9,9,9],mx=[-9,-9,-9];for(let i=0;i<n;i++)if(remap[i]!==0xffffffff){const p=s2(P[i]);for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],p[a]);mx[a]=Math.max(mx[a],p[a]);}}
for(let i=0;i<n;i++){const k=remap[i];if(k===0xffffffff)continue;const p=s2(P[i]);for(let a=0;a<3;a++){pos[k*4+a]=Math.round((p[a]-mn[a])/(mx[a]-mn[a])*65535);nor[k*4+a]=Math.round(N[i][a]*127);}
  uv[k*2]=Math.round(Math.min(1,Math.max(0,U[i][0]))*65535);uv[k*2+1]=Math.round(Math.min(1,Math.max(0,U[i][1]))*65535);
  const o=w[i]*14,l=[...Array(14).keys()].map(j=>[j,Wt[o+j]]).sort((a,c)=>c[1]-a[1]).slice(0,4),S=l.reduce((s,e)=>s+e[1],0);const v=l.map(e=>Math.round(e[1]/S*255));v[0]+=255-v.reduce((s,e)=>s+e,0);l.forEach((e,j)=>{si[k*4+j]=v[j]?e[0]:0;sw[k*4+j]=v[j];});}
const b64=a=>Buffer.from(a).toString('base64');const u8=a=>new Uint8Array(a.buffer);
const juntas={};for(const [k,v] of Object.entries(J))juntas[k]=s2(v).map(a=>+a.toFixed(4));
const js={id:'cafiva-baby',alto:H,nv:cnt,ni:idx.length,min:mn,max:mx,juntas,pos:b64(ME.encodeVertexBuffer(u8(pos),cnt,8)),nrm:b64(ME.encodeVertexBuffer(u8(nor),cnt,4)),uv:b64(ME.encodeVertexBuffer(u8(uv),cnt,4)),ji:b64(ME.encodeVertexBuffer(si,cnt,4)),jw:b64(ME.encodeVertexBuffer(sw,cnt,4)),idx:b64(ME.encodeIndexBuffer(u8(new Uint16Array(idx)),idx.length,2))};
fs.writeFileSync('cafiva-baby.json',JSON.stringify(js));console.log('final',cnt,idx.length/3,(JSON.stringify(js).length/1024|0)+' KB');
