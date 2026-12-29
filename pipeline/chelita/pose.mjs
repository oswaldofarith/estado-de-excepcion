// mira el modelo ya aligerado, en reposo y con brazos y piernas doblados. Uso: node pose.mjs (con chelita.json y atlas.ppm al lado) → pose.ppm
import fs from 'fs';import {decV,decI} from '../jj/codec.mjs';import {render,juntar,ppm} from '../jj/ver.mjs';
const j=JSON.parse(fs.readFileSync('chelita.json')),B=k=>Buffer.from(j[k],'base64'),n=j.nv,tex=ppm('atlas.ppm');
const u16=u=>new Uint16Array(u.buffer.slice(u.byteOffset,u.byteOffset+u.byteLength)),i8=u=>new Int8Array(u.buffer.slice(u.byteOffset,u.byteOffset+u.byteLength));
const p=u16(decV(B('pos'),n,8)),nr=i8(decV(B('nrm'),n,4)),uq=u16(decV(B('uv'),n,4)),ji=decV(B('ji'),n,4),jw=decV(B('jw'),n,4),idx=decI(B('idx'),j.ni);
const HU=['hips','spine','chest','head','armL','foreL','armR','foreR','thighL','shinL','footL','thighR','shinR','footR'],PA=[-1,0,1,2,2,4,2,6,0,8,9,0,11,12];
const jt=HU.map(h=>{const s=h.endsWith('L')&&h!=='L'?-1:1,k=h.replace(/[LR]$/,''),v=j.juntas[k];return[v[0],v[1],v[2]*s];});
const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],qx=(x,a)=>{const s=Math.sin(a/2);return[x[0]*s,x[1]*s,x[2]*s,Math.cos(a/2)]},
 qr=(q,v)=>{const [x,y,z,w]=q,tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return[v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx];};
export const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];const uv=Float32Array.from(uq,v=>v/65535);
export function pose(L={}){const R=[],T=[];HU.forEach((h,i)=>{let q=[0,0,0,1];for(const [x,a] of L[h]||[])q=qm(q,qx(x,a));const P=PA[i];if(P<0){R[i]=q;T[i]=jt[i];}else{R[i]=qm(R[P],q);const o=qr(R[P],jt[i].map((v,k)=>v-jt[P][k]));T[i]=o.map((v,k)=>v+T[P][k]);}});
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3);for(let i=0;i<n;i++){const v=[0,1,2].map(a=>j.min[a]+p[i*4+a]/65535*(j.max[a]-j.min[a])),m=[nr[i*4]/127,nr[i*4+1]/127,nr[i*4+2]/127];for(let k=0;k<4;k++){const w=jw[i*4+k]/255;if(!w)continue;const b=ji[i*4+k],a=qr(R[b],v.map((c,q)=>c-jt[b][q])),d=qr(R[b],m);for(let q=0;q<3;q++){pos[i*3+q]+=w*(a[q]+T[b][q]);nor[i*3+q]+=w*d[q];}}}
 return{pos,nor,uv,idx,tex};}
const ang=a=>[Math.cos(a)*5,1,Math.sin(a)*5],V=(P,a,o={})=>render([P],{w:420,h:900,eye:ang(a),at:[0,.93,0],span:2.02,light:[.7,.6,.35].map((v,i)=>i===1?v:v),S:2,...o});
if(process.argv[1].endsWith('pose.mjs')){const r=pose(),brazos={armL:[[X,.17]],armR:[[X,-.17]]};
 const paso=pose({...brazos,thighR:[[Z,.42]],shinR:[[Z,-.12]],footR:[[Z,.05]],thighL:[[Z,-.35]],shinL:[[Z,-.55]],footL:[[Z,.1]],armR:[[X,-.15],[Z,-.4]],armL:[[X,.15],[Z,.4]],foreL:[[Z,.35]],foreR:[[Z,.15]]});
 const gest=pose({armL:[[X,.02],[Z,.62]],foreL:[[X,-.62],[Z,1.62],[Y,-.95]],armR:[[X,-1.86],[Z,.42]],foreR:[[X,-.98],[Y,-1.35]]});
 const sent=pose({...brazos,thighR:[[Z,1.4]],shinR:[[Z,-1.4]],thighL:[[Z,1.4]],shinL:[[Z,-1.4]],armR:[[X,-.17],[Z,.5]],foreR:[[Z,.8]],armL:[[X,.17],[Z,.5]],foreL:[[Z,.8]]});
 juntar([V(r,0),V(r,Math.PI/2),V(r,Math.PI),V(r,-Math.PI/2)],'reposo.ppm');juntar([V(paso,.6),V(paso,Math.PI/2),V(gest,.3),V(gest,-.9),V(sent,.8),V(sent,2.6)],'pose.ppm');
 const at=j.juntas.head;juntar([0,.7,1.57,-1.2].map(a=>V(r,a,{w:460,h:560,at:[0,at[1]+.13,0],span:.48})),'cabeza.ppm');}
