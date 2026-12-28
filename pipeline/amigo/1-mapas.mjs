// 1) mapa de posiciones de la textura (qué punto del cuerpo pinta cada texel) y carta frontal de la cara
import fs from 'fs';import {glb} from '../pelado/cargar.mjs';import {ppm} from '../pelado/ver.mjs';
const m=glb(process.argv[2]),T=ppm('col.ppm'),nT=m.idx.length/3,N=2048;
const ras=(a,b,d,W,H,fx,fy,fn)=>{const ax=fx(a),ay=fy(a),bx=fx(b),by=fy(b),dx=fx(d),dy=fy(d),ar=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax);if(!ar)return;
 for(let y=Math.max(0,Math.floor(Math.min(ay,by,dy)));y<=Math.min(H-1,Math.ceil(Math.max(ay,by,dy)));y++)for(let x=Math.max(0,Math.floor(Math.min(ax,bx,dx)));x<=Math.min(W-1,Math.ceil(Math.max(ax,bx,dx)));x++){const px=x+.5,py=y+.5,w0=((bx-px)*(dy-py)-(by-py)*(dx-px))/ar,w1=((dx-px)*(ay-py)-(dy-py)*(ax-px))/ar,w2=1-w0-w1;if(w0<-1e-4||w1<-1e-4||w2<-1e-4)continue;fn(x,y,w0,w1,w2);}};
const pm=new Float32Array(N*N*4),nm=new Float32Array(N*N*3),V=(i,q)=>m.pos[i*3+q];
for(let t=0;t<nT;t++){const [a,b,d]=m.idx.slice(t*3,t*3+3);const nx=(m.nor[a*3]+m.nor[b*3]+m.nor[d*3])/3;ras(a,b,d,N,N,i=>m.uv[i*2]*N,i=>m.uv[i*2+1]*N,(x,y,w0,w1,w2)=>{const o=(y*N+x)*4;for(let q=0;q<3;q++)pm[o+q]=w0*V(a,q)+w1*V(b,q)+w2*V(d,q);pm[o+3]=2+nx;for(let q=0;q<3;q++)nm[(y*N+x)*3+q]=w0*m.nor[a*3+q]+w1*m.nor[b*3+q]+w2*m.nor[d*3+q];});}
fs.writeFileSync('pos.bin',Buffer.from(pm.buffer));fs.writeFileSync('nor.bin',Buffer.from(nm.buffer));
// ---- carta frontal: x de la imagen = -z (como se ve de frente)
const C={x0:-.050,x1:.050,y0:.330,y1:.455},K=8000,W=Math.ceil((C.x1-C.x0)*K),H=Math.ceil((C.y1-C.y0)*K),Z=new Float32Array(W*H).fill(-9);
const X=i=>(-V(i,2)-C.x0)*K,Y=i=>(C.y1-V(i,1))*K;
for(let t=0;t<nT;t++){const [a,b,d]=m.idx.slice(t*3,t*3+3);if(Math.max(V(a,1),V(b,1),V(d,1))<.3)continue;ras(a,b,d,W,H,X,Y,(x,y,w0,w1,w2)=>{const z=w0*V(a,0)+w1*V(b,0)+w2*V(d,0),o=y*W+x;if(z>Z[o])Z[o]=z;});}
const vis=i=>{const x=Math.floor(X(i)),y=Math.floor(Y(i));if(x<1||y<1||x>=W-1||y>=H-1)return false;let mn=9;for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)mn=Math.min(mn,Z[(y+j)*W+x+k]);return V(i,0)>=mn-.0015;};
const samp=(u,v)=>{const x=Math.max(0,Math.min(N-1.001,u*N-.5)),y=Math.max(0,Math.min(N-1.001,v*N-.5)),x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,q=(a,b,c)=>T.d[(b*N+a)*3+c];return[0,1,2].map(c=>(q(x0,y0,c)*(1-fx)+q(x0+1,y0,c)*fx)*(1-fy)+(q(x0,y0+1,c)*(1-fx)+q(x0+1,y0+1,c)*fx)*fy);};
const lum=c=>c[0]*.3+c[1]*.59+c[2]*.11,LU=Array.from({length:m.pos.length/3},(_,i)=>lum(samp(m.uv[i*2],m.uv[i*2+1]))),chart=new Uint8Array(nT);
for(let t=0;t<nT;t++){const v=[...m.idx.slice(t*3,t*3+3)],me=(arr,s,q)=>v.reduce((a,i)=>a+arr[i*s+q],0)/3,nx=me(m.nor,3,0),x=me(m.pos,3,0),y=me(m.pos,3,1),z=Math.abs(me(m.pos,3,2));
 if(!v.every(i=>-V(i,2)>C.x0&&-V(i,2)<C.x1&&V(i,1)>C.y0&&V(i,1)<C.y1)||x<.0)continue;
 const centro=z<.036&&y>.352&&y<.430;           // ojos, nariz y boca: enteros
 if(centro?nx<.0:(nx<.42||!v.every(vis)))continue;
 if(y>.440||y>.427&&(z>.0275||me(LU,1,0)<95))continue; // el flequillo queda en la textura grande
 if(z>.030&&y>.392&&me(LU,1,0)<80)continue;    // rizos de las sienes
 if(y<.350&&x<.034)continue;chart[t]=1;}
{const key=new Map(),w=[];const nV=m.pos.length/3;for(let i=0;i<nV;i++){const k=[0,1,2].map(q=>Math.round(V(i,q)*1e5)).join();if(!key.has(k))key.set(k,key.size);w[i]=key.get(k);}
 const mayor=()=>{const E=new Map(),par=new Map(),f=x=>{while(par.get(x)!==x)x=par.get(x);return x;},ts=[];for(let t=0;t<nT;t++)if(chart[t]){ts.push(t);par.set(t,t);}
  for(const t of ts){const v=[0,1,2].map(q=>w[m.idx[t*3+q]]);for(let e=0;e<3;e++){const a=v[e],b=v[(e+1)%3],s=a<b?a+','+b:b+','+a;if(E.has(s))par.set(f(t),f(E.get(s)));else E.set(s,t);}}
  const n=new Map();for(const t of ts)n.set(f(t),(n.get(f(t))||0)+1);const best=[...n].sort((a,b)=>b[1]-a[1]);console.log('carta',ts.length,best.slice(0,4).map(x=>x[1]));for(const t of ts)if(f(t)!==best[0][0])chart[t]=0;};
 mayor();
 for(let it=0;it<4;it++){const vk=new Set();for(let t=0;t<nT;t++)if(chart[t])for(let q=0;q<3;q++)vk.add(w[m.idx[t*3+q]]);let c=0;for(let t=0;t<nT;t++)if(!chart[t]&&[0,1,2].every(q=>vk.has(w[m.idx[t*3+q]]))&&[0,1,2].reduce((s,q)=>s+m.nor[m.idx[t*3+q]*3],0)/3>.05){chart[t]=1;c++;}console.log('relleno',c);if(!c)break;}}
const R=1024,pad=.03,b=Buffer.alloc(R*R*3),mk=Buffer.alloc(R*R),cp=new Float32Array(R*R*3),fx=i=>(pad+(1-2*pad)*(-V(i,2)-C.x0)/(C.x1-C.x0))*R,fy=i=>(pad+(1-2*pad)*(C.y1-V(i,1))/(C.y1-C.y0))*R;
let vol=0;for(let t=0;t<nT;t++)if(chart[t]){const [a,bb,d]=m.idx.slice(t*3,t*3+3);if((fx(bb)-fx(a))*(fy(d)-fy(a))-(fy(bb)-fy(a))*(fx(d)-fx(a))>0)vol++;ras(a,bb,d,R,R,fx,fy,(x,y,w0,w1,w2)=>{const s=samp(w0*m.uv[a*2]+w1*m.uv[bb*2]+w2*m.uv[d*2],w0*m.uv[a*2+1]+w1*m.uv[bb*2+1]+w2*m.uv[d*2+1]),o=y*R+x;mk[o]=255;for(let q=0;q<3;q++)cp[o*3+q]=w0*V(a,q)+w1*V(bb,q)+w2*V(d,q);for(let q=0;q<3;q++)b[o*3+q]=s[q];});}
console.log('triángulos',chart.reduce((a,b)=>a+b),'volteados',vol);
fs.writeFileSync('carta.ppm',Buffer.concat([Buffer.from(`P6\n${R} ${R}\n255\n`),b]));fs.writeFileSync('mask.pgm',Buffer.concat([Buffer.from(`P5\n${R} ${R}\n255\n`),mk]));
fs.writeFileSync('chart.bin',chart);fs.writeFileSync('carta-pos.bin',Buffer.from(cp.buffer));fs.writeFileSync('carta.json',JSON.stringify({...C,pad}));
