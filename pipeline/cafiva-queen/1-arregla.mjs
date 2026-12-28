// 1) arregla lo que Tripo dejó mal, sobre la malla entera: quita los picos de los aretes, alisa el collar en relieve (se pinta
// uno fino después) y repinta punto por punto, según su lugar en 3D, los lentes, los mechones junto a la oreja y el pelo.
import fs from 'fs';import {glb} from './cargar.mjs';import {ppm} from './ras.mjs';
const m=glb(process.argv[2]),T=ppm('col.ppm'),n=m.pos.length/3,S=2048;
const pos=Float32Array.from(m.pos),nor=Float32Array.from(m.nor);let idx=Array.from(m.idx);
const ss=(x,a,c)=>{let t=(x-a)/(c-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);};
const lum=c=>c[0]*.3+c[1]*.59+c[2]*.11;
const col=i=>{const q=((Math.min(S-1,m.uv[i*2+1]*S|0))*S+Math.min(S-1,m.uv[i*2]*S|0))*3;return[T.d[q],T.d[q+1],T.d[q+2]];};
// soldadura
const key=new Map(),w=new Int32Array(n);for(let i=0;i<n;i++){const k=[0,1,2].map(q=>Math.round(pos[i*3+q]*1e5)).join();if(!key.has(k))key.set(k,key.size);w[i]=key.get(k);}
const nw=key.size,vs=Array.from({length:nw},()=>[]);for(let i=0;i<n;i++)vs[w[i]].push(i);
const adj=Array.from({length:nw},()=>new Set());for(let t=0;t<idx.length;t+=3){const [a,b,c]=[0,1,2].map(q=>w[idx[t+q]]);adj[a].add(b).add(c);adj[b].add(a).add(c);adj[c].add(a).add(b);}
const at=k=>{const i=vs[k][0];return[pos[i*3],pos[i*3+1],pos[i*3+2]];};
const pon=(k,p)=>{for(const i of vs[k])for(let a=0;a<3;a++)pos[i*3+a]=p[a];};
// --- aretes: desde la punta hacia arriba, hasta el lóbulo; lo que queda abierto se cierra en un punto
const LOB=.3800,fuera=new Set();
for(const s of [1,-1]){let tip=-1,ty=9;for(let k=0;k<nw;k++){const [x,y,z]=at(k);if(x>.0155&&x<.0225&&z*s>.0405&&z*s<.050&&y>.3585&&y<ty){const c=col(vs[k][0]);if(lum(c)>110){ty=y;tip=k;}}}
 const q=[tip],vis=new Set(q),bor=new Set();while(q.length){const k=q.pop();for(const j of adj[k]){if(vis.has(j)||bor.has(j))continue;if(at(j)[1]<LOB){vis.add(j);q.push(j);}else bor.add(j);}}
 const L=[...vis].map(at);console.log('arete',s,'puntos',vis.size,'borde',bor.size,'x',Math.min(...L.map(p=>p[0])).toFixed(4),Math.max(...L.map(p=>p[0])).toFixed(4),'y',Math.min(...L.map(p=>p[1])).toFixed(4),'z',Math.min(...L.map(p=>p[2])).toFixed(4),Math.max(...L.map(p=>p[2])).toFixed(4));
 if(vis.size>400)throw new Error('se fue a la cara');
 const B=[...bor].map(at),c=[0,1,2].map(a=>B.reduce((s,p)=>s+p[a],0)/B.length);console.log('  lóbulo',c.map(v=>v.toFixed(4)).join());
 for(const k of vis){pon(k,c);fuera.add(k);}}
// --- collar en relieve: se alisa la piel
export const COL=[[.036,.316],[.030,.308],[.022,.301],[.015,.2935],[.010,.289],[0,.2865],[-.010,.2885],[-.020,.297],[-.028,.307],[-.034,.316],[-.0365,.325]];
const seg=(p,L)=>{let d=9;for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i],e=[b[0]-a[0],b[1]-a[1]],l=e[0]**2+e[1]**2,t=Math.max(0,Math.min(1,((p[0]-a[0])*e[0]+(p[1]-a[1])*e[1])/l));d=Math.min(d,Math.hypot(p[0]-a[0]-e[0]*t,p[1]-a[1]-e[1]*t));}return d;};
const peso=new Float32Array(nw);let nc=0;for(let k=0;k<nw;k++){const [x,y,z]=at(k);if(x<.0||y>.335||y<.262||Math.abs(z)>.036)continue;const i=vs[k][0];if(lum(col(i))<120||nor[i*3]<.1)continue;const d=Math.min(seg([z,y],COL),Math.max(0,Math.hypot(z,(y-.280)*.8)-.004));let p=1-ss(d,.005,.011);{const h=Math.hypot(z/.024,(y-.3015)/.015);p=Math.max(p,.8*(1-ss(h,.6,1.1)));} // también la muesca entre las clavículas
  if(p>0){peso[k]=p;nc++;}}
console.log('collar',nc);
for(let it=0;it<60;it++){const N=[];for(let k=0;k<nw;k++)if(peso[k]){const p=at(k),a=[0,0,0];for(const j of adj[k]){const q=at(j);for(let c=0;c<3;c++)a[c]+=q[c]/adj[k].size;}N.push([k,p.map((v,c)=>v+(a[c]-v)*peso[k]*.6)]);}for(const [k,p] of N)pon(k,p);}
// normales nuevas donde se movió algo
{const Nn=new Map(),mov=new Set([...fuera]);for(let k=0;k<nw;k++)if(peso[k])mov.add(k);for(const k of [...mov])for(const j of adj[k])mov.add(j);for(const k of mov)Nn.set(k,[0,0,0]);
 for(let t=0;t<idx.length;t+=3){const K=[0,1,2].map(q=>w[idx[t+q]]);if(!K.some(k=>mov.has(k)))continue;const [a,b,c]=K.map(at),u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]),x=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];for(const k of K)if(Nn.has(k))Nn.get(k).forEach((_,i,o)=>o[i]+=x[i]);}
 for(const [k,v] of Nn){const l=Math.hypot(...v);if(l>1e-12)for(const i of vs[k])for(let a=0;a<3;a++)nor[i*3+a]=v[a]/l;}}
idx=idx.filter((_,q)=>{const t=q-q%3,K=[0,1,2].map(e=>w[idx[t+e]]);return !(K.filter(k=>fuera.has(k)).length>=2);});
// --- lentes: tubo por el centro de cada aro, el puente y las patas
const AROS=[
 [[.0445,.4185],[.0445,.410],[.0425,.4025],[.038,.3955],[.031,.3920],[.0235,.3915],[.016,.394],[.0100,.400],[.0075,.408],[.0075,.4155],[.012,.4195],[.020,.4215],[.030,.4215],[.038,.4205],[.0445,.4185]],
 [[-.0425,.4175],[-.0427,.410],[-.0402,.4015],[-.0345,.3945],[-.0275,.3917],[-.020,.3925],[-.013,.396],[-.0083,.402],[-.0068,.409],[-.0068,.4155],[-.011,.4195],[-.019,.4220],[-.029,.4215],[-.037,.4200],[-.0425,.4175]]];
const xa=y=>y<.41?.0792+(y-.39)*.07:.0806+(y-.41)*.25; // el aro se inclina: arriba va más adelante
const TUBO=[...AROS.map(A=>A.map(([z,y])=>[xa(y),y,z])),[[.0815,.4175,.010],[.0822,.4145,0],[.0815,.4175,-.010]]];
const d3=(p,L)=>{let d=9;for(let i=1;i<L.length;i++){const a=L[i-1],b=L[i],e=b.map((v,k)=>v-a[k]),f=p.map((v,k)=>v-a[k]),l=e.reduce((s,v)=>s+v*v,0),t=Math.max(0,Math.min(1,f.reduce((s,v,k)=>s+v*e[k],0)/l));d=Math.min(d,Math.hypot(...f.map((v,k)=>v-e[k]*t)));}return d;};
// cuánto es lente un punto (0 a 1), y cuánto le falta al borde
export const lente=(p,c)=>{const [x,y,z]=p,az=Math.abs(z);if(y<.386||y>.43||x<.038)return 0;
 let r=0;if(x>.0745){const d=Math.min(...TUBO.map(L=>d3(p,L)));r=1-ss(d,.0030,.0034);if(lum(c)<150&&c[0]-c[1]>28&&lum(c)>70)r=Math.max(r,1-ss(d,.0042,.0046));}
 if(x>.041&&x<.0845&&az>.0405&&az<.0515&&c[0]>76){const cy=.4180;r=Math.max(r,(1-ss(Math.abs(y-cy),.0042,.0047))*ss(az,.0412,.0420));}
 return r;};
// --- repinta: el lugar en 3D de cada punto de la textura
const P3=new Float32Array(S*S*3),hay=new Uint8Array(S*S);
for(let t=0;t<idx.length;t+=3){const v=[idx[t],idx[t+1],idx[t+2]],X=v.map(i=>m.uv[i*2]*S),Y=v.map(i=>m.uv[i*2+1]*S),ar=(X[1]-X[0])*(Y[2]-Y[0])-(Y[1]-Y[0])*(X[2]-X[0]);if(!ar)continue;
 const e=2.5; // un margen alrededor, para las costuras
 for(let y=Math.max(0,Math.floor(Math.min(...Y)-e));y<=Math.min(S-1,Math.ceil(Math.max(...Y)+e));y++)for(let x=Math.max(0,Math.floor(Math.min(...X)-e));x<=Math.min(S-1,Math.ceil(Math.max(...X)+e));x++){const px=x+.5,py=y+.5;let a=((X[1]-px)*(Y[2]-py)-(Y[1]-py)*(X[2]-px))/ar,b=((X[2]-px)*(Y[0]-py)-(Y[2]-py)*(X[0]-px))/ar,c=1-a-b;const o=y*S+x,den=a>=-1e-4&&b>=-1e-4&&c>=-1e-4;if(!den){if(hay[o])continue;a=Math.max(0,a);b=Math.max(0,b);c=Math.max(0,c);const s=a+b+c;a/=s;b/=s;c/=s;const qx=a*X[0]+b*X[1]+c*X[2],qy=a*Y[0]+b*Y[1]+c*Y[2];if(Math.hypot(qx-px,qy-py)>e)continue;}else hay[o]=2;
  if(!den)hay[o]=1;for(let q=0;q<3;q++)P3[o*3+q]=a*pos[v[0]*3+q]+b*pos[v[1]*3+q]+c*pos[v[2]*3+q];if(!den)hay[o]=0;else hay[o]=2;}}
const LENTE=[119,79,76],PELO=[74,59,51],PIEL=[216,174,152];
const out=Buffer.from(T.d);const esPelo=c=>lum(c)<78&&c[0]-c[2]>8;
const ruido=(()=>{const h=i=>{const s=Math.sin(i*127.1)*43758.5453;return s-Math.floor(s);};return x=>{const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return h(i)*(1-u)+h(i+1)*u;};})();
const cuenta={lente:0,mechon:0,lobulo:0,pelo:0};
for(let o=0;o<S*S;o++){const p=[P3[o*3],P3[o*3+1],P3[o*3+2]];if(!p[0]&&!p[1]&&!p[2])continue;let c=[T.d[o*3],T.d[o*3+1],T.d[o*3+2]];const [x,y,z]=p,az=Math.abs(z);
 const mz=(A,k)=>{c=c.map((v,q)=>v+(A[q]-v)*k);};
 // mechón delante de la oreja y sobre la patilla, que salieron color piel
 let me=0;me=Math.max(ss(az,.0452,.0460)*ss(x,.0220,.0228)*(1-ss(x,.0280,.0290))*ss(y,.385,.386)*(1-ss(y,.411,.413)),ss(az,.0435,.0445)*ss(x,.018,.020)*(1-ss(x,.0420,.0430))*ss(y,.4145,.4160));
 // y las rayas grises que dejó en la línea del pelo
 if(y>.424&&az>.032&&c[0]-c[2]<34&&lum(c)>70)me=1;
 if(me&&!esPelo(c)){mz(PELO,me);cuenta.mechon++;}
 // lóbulos con manchas oscuras
 if(Math.hypot(x-.0175,y-.3845,(az-.046)*.6)<.0065&&x>.0115&&x<.0222&&lum(c)<158){mz(PIEL,1);cuenta.lobulo++;}
 // vetas del pelo: siguen el mechón de arriba abajo
 if(esPelo(c)&&y>.10){const a=Math.atan2(z,x+.03),v=ruido(a*34+Math.sin(y*38)*1.2+y*9)*.6+ruido(a*90+y*16)*.4,b=.80+.46*v;c=[c[0]*b*1.08,c[1]*b*1.02,c[2]*b*.97];cuenta.pelo++;}
 const l=lente(p,[T.d[o*3],T.d[o*3+1],T.d[o*3+2]]);if(l>0){mz(LENTE,l);cuenta.lente++;}
 for(let q=0;q<3;q++)out[o*3+q]=Math.max(0,Math.min(255,c[q]));}
console.log(cuenta);
fs.writeFileSync('col2.ppm',Buffer.concat([Buffer.from(`P6\n${S} ${S}\n255\n`),out]));
const esL=[];for(let t=0;t<idx.length;t+=3)esL.push([0,1,2].every(q=>{const i=idx[t+q];return lente([pos[i*3],pos[i*3+1],pos[i*3+2]],col(i))>.4;})?1:0);console.log('triángulos de lentes',esL.reduce((a,b)=>a+b,0));
fs.writeFileSync('malla.json',JSON.stringify({lentes:esL,pos:[...pos].map(v=>+v.toFixed(6)),nor:[...nor].map(v=>+v.toFixed(4)),uv:[...m.uv],idx}));
