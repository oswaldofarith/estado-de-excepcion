// 4) atlas + aligerar + aretes nuevos + esqueleto → cafiva-diva.json (la textura la arma 3-atlas.py)
import fs from 'fs';import {glb} from './cargar.mjs';import {ppm} from './ras.mjs';import {MeshoptSimplifier as MS,MeshoptEncoder as ME} from 'meshoptimizer';
await MS.ready;await ME.ready;
const m=glb(process.argv[2]),T=ppm('col.ppm'),chart=fs.readFileSync('chart.bin'),{C,pad}=JSON.parse(fs.readFileSync('cartas.json'));
const TRI=+process.argv[3]||12000;const TW=1024,TH=1536;
const lum=c=>c[0]*.3+c[1]*.59+c[2]*.11;
const samp=(u,v)=>{const x=Math.max(0,Math.min(2047,u*2048|0)),y=Math.max(0,Math.min(2047,v*2048|0)),o=(y*2048+x)*3;return[T.d[o],T.d[o+1],T.d[o+2]];};
// --- vértices con su nueva uv
const P=[],N=[],U=[],COL=[],I=[],G=[];const key=new Map();
// los aretes de Tripo son bultos pegados a la oreja y al cachete: se quitan y cada hueco se cierra en su centro
{const n=m.pos.length/3,k=new Map(),w=[],pt=[];for(let i=0;i<n;i++){const p=[0,1,2].map(q=>m.pos[i*3+q]),s=p.map(a=>Math.round(a*1e5)).join();if(!k.has(s)){k.set(s,k.size);pt.push(p);}w[i]=k.get(s);}
 const bulto=pt.map(([x,y,z])=>x>.0165&&x<.0265&&Math.abs(z)>.0386&&Math.abs(z)<.0496&&y>.3665&&y<.3878);
 const fuera=t=>[0,1,2].some(q=>bulto[w[m.idx[t*3+q]]]);const nt=m.idx.length/3,E=new Map(),ix=[],ch=[];let q0=0;
 for(let t=0;t<nt;t++){const f=fuera(t);if(!f){ix.push(m.idx[t*3],m.idx[t*3+1],m.idx[t*3+2]);ch.push(chart[t]);}else q0++;}
 for(let t=0;t<ix.length;t+=3)for(let e=0;e<3;e++){const a=w[ix[t+e]],b=w[ix[t+(e+1)%3]];E.set(a+','+b,1);}
 const nx=new Map();for(const s of E.keys()){const [a,b]=s.split(',');if(!E.has(b+','+a))nx.set(+a,+b);}
 const visto=new Set();let huecos=0;for(const a0 of nx.keys()){if(visto.has(a0))continue;const L=[];let a=a0;while(a!==undefined&&!visto.has(a)){visto.add(a);L.push(a);a=nx.get(a);}if(L.length>40)continue;
  const c=[0,1,2].map(q=>L.reduce((s,i)=>s+pt[i][q],0)/L.length);for(const i of L)pt[i]=c;huecos++;}
 for(let i=0;i<n;i++)for(let q=0;q<3;q++)m.pos[i*3+q]=pt[w[i]][q];
 m.idx=ix;chart.set(ch);console.log('aretes viejos:',q0,'triángulos fuera,',huecos,'huecos cerrados');}
// la cadena y el dije de Tripo son un relieve en la piel que ya no calza con los pintados: se alisa moviendo solo x
{const n=m.pos.length/3,k=new Map(),w=[],pt=[],K=C[1],ZY=([u,v])=>[K[0]+(u/1024-pad)/(1-2*pad)*(K[1]-K[0]),K[3]-(v/1024-pad)/(1-2*pad)*(K[3]-K[2])];
 for(let i=0;i<n;i++){const p=[0,1,2].map(q=>m.pos[i*3+q]),s=p.map(a=>Math.round(a*1e5)).join();if(!k.has(s)){k.set(s,k.size);pt.push(p);}w[i]=k.get(s);}
 const cad=[[150,214],[205,276],[242,310],[300,350],[374,392],[440,432],[509,468],[580,434],[640,404],[706,366],[750,332],[790,290],[850,214]].map(ZY),dije=[ZY([509,480]),ZY([509,520])];
 const seg=(p,a,b)=>{const d=[b[0]-a[0],b[1]-a[1]],t=Math.max(0,Math.min(1,((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/(d[0]**2+d[1]**2)));return Math.hypot(p[0]-a[0]-t*d[0],p[1]-a[1]-t*d[1]);};
 const enC=new Uint8Array(pt.length),ady=pt.map(()=>new Set());for(let t=0;t<m.idx.length/3;t++){const v=[0,1,2].map(q=>w[m.idx[t*3+q]]);if(chart[t]===2)for(const a of v)enC[a]=1;for(const a of v)for(const b of v)if(a!==b)ady[a].add(b);}
 const L=[];pt.forEach((p,i)=>{if(!enC[i]||p[0]<0)return;const q=[p[2],p[1]];let d=Math.min(...cad.slice(1).map((b,j)=>seg(q,cad[j],b)));if(d<.0052||seg(q,...dije)<.0085)L.push(i);});
 for(let it=0;it<1500;it++)for(const i of L){let s=0,W=0;for(const j of ady[i]){const g=1/(1e-5+Math.hypot(pt[j][1]-pt[i][1],pt[j][2]-pt[i][2]));s+=g*pt[j][0];W+=g;}pt[i][0]=s/W;}
 const S=new Set(L),NN=pt.map(()=>[0,0,0]);for(let t=0;t<m.idx.length;t+=3){const [a,b,c]=[0,1,2].map(q=>pt[w[m.idx[t+q]]]),u=b.map((v,q)=>v-a[q]),v=c.map((e,q)=>e-a[q]),r=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(let q=0;q<3;q++)for(let e=0;e<3;e++)NN[w[m.idx[t+q]]][e]+=r[e];}
 const cerca=new Set(L);for(const i of L)for(const j of ady[i])if(enC[j])cerca.add(j);
 let NS=NN.map(v=>{const l=Math.hypot(...v)||1;return v.map(a=>a/l);});for(let it=0;it<6;it++){const M=new Map();for(const i of cerca){const v=[...NS[i]];for(const j of ady[i])for(let e=0;e<3;e++)v[e]+=NS[j][e];const l=Math.hypot(...v)||1;M.set(i,v.map(a=>a/l));}for(const [i,v] of M)NS[i]=v;}
 for(let i=0;i<n;i++){if(S.has(w[i]))m.pos[i*3]=pt[w[i]][0];if(cerca.has(w[i]))for(let e=0;e<3;e++)m.nor[i*3+e]=NS[w[i]][e];}
 console.log('relieve del collar alisado:',L.length,'puntos');}
for(let t=0;t<m.idx.length/3;t++){const c=chart[t];if([[0,1],[1,2],[2,0]].some(([a,b])=>[0,1,2].every(q=>m.pos[m.idx[t*3+a]*3+q]===m.pos[m.idx[t*3+b]*3+q])))continue;G.push(c);for(let q=0;q<3;q++){const i=m.idx[t*3+q],p=[m.pos[i*3],m.pos[i*3+1],m.pos[i*3+2]];let u,v;
  if(c){const k=C[c-1];u=((c-1)*512+(pad+(1-2*pad)*(p[2]-k[0])/(k[1]-k[0]))*512)/TW;v=(1024+(pad+(1-2*pad)*(k[3]-p[1])/(k[3]-k[2]))*512)/TH;}
  else{u=m.uv[i*2];v=m.uv[i*2+1]*1024/TH;}
  const s=[...p.map(a=>Math.round(a*1e5)),...[0,1,2].map(a=>Math.round(m.nor[i*3+a]*40)),Math.round(u*8192),Math.round(v*8192)].join();
  if(!key.has(s)){key.set(s,P.length);P.push(p);N.push([m.nor[i*3],m.nor[i*3+1],m.nor[i*3+2]]);U.push([u,v]);COL.push(samp(m.uv[i*2],m.uv[i*2+1]));}
  I.push(key.get(s));}}
// aretes nuevos, como en la hoja: botón dorado, eslabón y gota de cristal con marco dorado. Van en la zona 4 (no se aligera)
const MU=(k,u,v)=>[(((k?62:6)+4+u*40)/2)/TW,(1024+(970+4+v*40)/2)/TH]; // las muestras de 2-pinta.py
const torno=(c,perfil,k,ns)=>{const b=P.length;perfil.forEach(([y,r],i)=>{for(let s=0;s<=ns;s++){const a=s/ns*2*Math.PI,q=perfil[Math.max(0,i-1)],e=perfil[Math.min(perfil.length-1,i+1)],dy=q[0]-e[0],dr=e[1]-q[1],l=Math.hypot(dy,dr)||1;
  P.push([c[0]+Math.cos(a)*r,c[1]+y,c[2]+Math.sin(a)*r]);N.push([Math.cos(a)*dy/l,dr/l,Math.sin(a)*dy/l]);U.push(MU(k,s/ns,i/(perfil.length-1)));COL.push([214,164,82]);}});
 for(let i=0;i<perfil.length-1;i++)for(let s=0;s<ns;s++){const a=b+i*(ns+1)+s,d=a+ns+1;for(const t of [[a,a+1,d],[a+1,d+1,d]]){I.push(...t);G.push(4);}}};
for(const s of [1,-1]){const c=[.0232,.3878,s*.0462];
 torno(c,[[.0026,.0002],[.0016,.0021],[0,.0026],[-.0016,.0021],[-.0026,.0006]],1,7);
 torno([c[0],c[1]-.0024,c[2]],[[0,.0006],[-.0038,.0006]],1,4);
 torno([c[0],c[1]-.0058,c[2]],[[0,.0003],[-.0030,.0014],[-.0070,.0032],[-.0100,.0040],[-.0128,.0031],[-.0145,.0014],[-.0156,.0002]],0,8);}
const n=P.length;console.log('vértices',n,'triángulos',I.length/3);
// --- soldadura por posición (para difundir pesos)
const wk=new Map(),w=new Int32Array(n);for(let i=0;i<n;i++){const s=P[i].map(a=>Math.round(a*1e5)).join();if(!wk.has(s))wk.set(s,wk.size);w[i]=wk.get(s);}
const nw=wk.size,adj=Array.from({length:nw},()=>new Set());for(let t=0;t<I.length;t+=3){const [a,b,c]=[w[I[t]],w[I[t+1]],w[I[t+2]]];adj[a].add(b).add(c);adj[b].add(a).add(c);adj[c].add(a).add(b);}
// --- esqueleto (en unidades del modelo de Tripo: alto 1, centrado)
export const J={hips:[.010,.055,0],spine:[.014,.118,0],chest:[.008,.185,0],head:[-.014,.335,0],arm:[-.024,.284,.094],fore:[-.012,.126,.136],mano:[.022,.028,.182],thigh:[.010,.030,.052],shin:[.006,-.214,.044],foot:[-.006,-.402,.042]};
const B=['hips','spine','chest','head','armL','foreL','armR','foreR','thighL','shinL','footL','thighR','shinR','footR'],b=Object.fromEntries(B.map((k,i)=>[k,i]));
const ss=(x,a,c)=>{let t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);};
const lin=(y,T)=>{for(let k=1;k<T.length;k++)if(y>=T[k][0]){const [y0,g0,d0]=T[k-1],[y1,g1,d1]=T[k],f=Math.min(1,Math.max(0,(y-y1)/(y0-y1)));return[g1+(g0-g1)*f,d1+(d0-d1)*f];}return[T.at(-1)[1],T.at(-1)[2]];};
const GAP=[[.33,.084,.020],[.28,.086,.016],[.235,.089,.012],[.20,.089,.008],[.18,.086,.005],[.14,.091,.004],[.10,.102,.004],[.06,.124,.004],[-.06,.145,.004]];
const sub=(a,c)=>a.map((v,i)=>v-c[i]),dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a);
let Wt=new Float32Array(nw*14);const kind=new Uint8Array(nw);// 1 pelo
const px=new Array(nw);for(let i=0;i<n;i++)px[w[i]]=P[i];
const cc=new Array(nw);for(let i=0;i<n;i++)cc[w[i]]=COL[i];
for(let i=0;i<nw;i++){const [x,y,z]=px[i],c=cc[i],az=Math.abs(z),R=z>0;
  // pelo: café oscuro; la tela es azul
  const tela=c[2]-c[0]>25&&y>-.14;const pelo=lum(c)<98&&!tela&&y>.13;
  const o=i*14,add=(k,v)=>{Wt[o+b[k]]+=v;};
  if(pelo||y>.375){kind[i]=pelo?1:0;const de=ss(x,-.03,.01),h=pelo?ss(y,.255+.045*de,.355+.015*de):1;add('head',h);const r=1-h,ch=ss(y,.15,.2);add('chest',r*ch);add('spine',r*(1-ch));continue;}
  const [g,d]=lin(y,GAP);let a=ss(az,g-d,g+d);if(y>.335)a*=1-ss(y,.335,.35);
  if(a>0){const e=sub(J.fore,J.arm),L=len(e),q=sub([x,y,az],J.arm),t=dot(q,e)/L;const f=ss(t,L-.022,L+.022);add(R?'armR':'armL',a*(1-f));add(R?'foreR':'foreL',a*f);}
  const r=1-a;if(r<=0)continue;
  const hd=ss(y,.318,.362),ch=ss(y,.150,.225),sp=ss(y,.085,.150),th=1-ss(y,-.05,.055);
  add('head',r*hd);const r2=r*(1-hd);add('chest',r2*ch);add('spine',r2*(1-ch)*sp);const low=r2*(1-ch)*(1-sp);add('hips',low*(1-th));const l=low*th;if(l<=0)continue;
  // la falda de tubo se reparte ancho entre las dos piernas; las piernas, cada una lo suyo
  const sw=tela?.046:.0005;const rr=ss(z,-sw,sw);
  const kn=1-ss(y,J.shin[1]-.034,J.shin[1]+.034),an=1-ss(y,J.foot[1]-.016,J.foot[1]+.014);
  for(const [s,v] of [['R',rr],['L',1-rr]]){add('thigh'+s,l*v*(1-kn));add('shin'+s,l*v*kn*(1-an));add('foot'+s,l*v*kn*an);}
}
// suaviza por la malla (sin mezclar pelo con piel)
for(let it=0;it<14;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){if(px[i][1]<-.42||px[i][1]<-.115&&px[i][1]>-.15||px[i][1]>.375&&!kind[i])continue;let c=0;const s=new Float32Array(14);for(const j of adj[i])if(kind[j]===kind[i]){c++;for(let k=0;k<14;k++)s[k]+=Wt[j*14+k];}if(c)for(let k=0;k<14;k++)W2[i*14+k]=Wt[i*14+k]*.5+s[k]/c*.5;}Wt=W2;}
// donde un mechón está pegado al hombro, sus puntos siguen un poco al hombro: así no se estira al mover el brazo
for(let it=0;it<8;it++){const W2=Wt.slice();for(let i=0;i<nw;i++){if(!kind[i]||px[i][1]>.345||Math.abs(px[i][2])<.055&&px[i][0]<0)continue;let c=0;const s=new Float32Array(14);for(const j of adj[i]){c++;for(let k=0;k<14;k++)s[k]+=Wt[j*14+k];}if(c)for(let k=0;k<14;k++)W2[i*14+k]=Wt[i*14+k]*.4+s[k]/c*.6;}Wt=W2;}
// --- aligera por zonas: la cara y el cuello casi enteros
const pf=new Float32Array(P.flat()),at=new Float32Array(n*5);for(let i=0;i<n;i++){at.set(N[i],i*5);at[i*5+3]=U[i][0]*8;at[i*5+4]=U[i][1]*8*1.5;}
const zona=(t)=>{if(G[t]===4)return 4;if(G[t]===1)return 0;const y=(P[I[t*3]][1]+P[I[t*3+1]][1]+P[I[t*3+2]][1])/3,z=Math.abs(P[I[t*3]][2]);if(G[t]===2)return 1;if(z>.13&&y<.06||y<-.40||y>.33&&y<.40&&kind[w[I[t*3]]]===0)return 2;const xm=Math.min(P[I[t*3]][0],P[I[t*3+1]][0],P[I[t*3+2]][0]),hay=[0,1,2].some(q=>kind[w[I[t*3+q]]]);if(hay&&xm>-.03&&z<.078&&y>.235&&y<.35)return 6;return [0,1,2].filter(q=>kind[w[I[t*3+q]]]).length>1?5:3;}; // el pelo aparte: su orilla sobre la piel queda intacta (y junto al cuello, 6, casi sin aligerar)
const Z=[[],[],[],[],[],[],[]];for(let t=0;t<I.length/3;t++)Z[zona(t)].push(I[t*3],I[t*3+1],I[t*3+2]);
const F=[.75,.45,.34];const peso=[0,0,0,.5,0,.5];const F6=.42;let left=TRI-Z[6].length/3*F6-Z[4].length/3-Z.slice(0,3).reduce((s,z,k)=>s+z.length/3*F[k],0);const out=[];
Z.forEach((z,k)=>{if(k===4){out.push(...z);return;}const target=Math.floor((k===6?z.length/3*F6:k<3?z.length/3*F[k]:left*peso[k]))*3;const [r,err]=MS.simplifyWithAttributes(new Uint32Array(z),pf,3,at,5,[.35,.35,.35,.4,.4],null,target,.05,['LockBorder']);console.log('zona',k,z.length/3,'→',r.length/3,'err',err.toFixed(4));out.push(...r);});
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
const js={id:'cafiva-diva',corto:.66,suela:[-.030*H,.066*H],alto:H,nv:cnt,ni:idx.length,min:mn,max:mx,juntas,pos:b64(ME.encodeVertexBuffer(u8(pos),cnt,8)),nrm:b64(ME.encodeVertexBuffer(u8(nor),cnt,4)),uv:b64(ME.encodeVertexBuffer(u8(uv),cnt,4)),ji:b64(ME.encodeVertexBuffer(si,cnt,4)),jw:b64(ME.encodeVertexBuffer(sw,cnt,4)),idx:b64(ME.encodeIndexBuffer(u8(new Uint16Array(idx)),idx.length,2))};
fs.writeFileSync('cafiva-diva.json',JSON.stringify(js));console.log('final',cnt,idx.length/3,(JSON.stringify(js).length/1024|0)+' KB');
