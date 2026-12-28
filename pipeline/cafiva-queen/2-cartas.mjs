// 2) carta frontal de cara y cuello: re-proyecta la textura de esos triángulos en dos cuadros planos de 512
import fs from 'fs';import {ppm} from './ras.mjs';
const m=JSON.parse(fs.readFileSync('malla.json')),T=ppm('col2.ppm');
const nV=m.pos.length/3,nT=m.idx.length/3;
// z-buffer de frente
const K=4096,box=[.2,.5,-.12,.12];const W=Math.ceil((box[3]-box[2])*K),H=Math.ceil((box[1]-box[0])*K),Z=new Float32Array(W*H).fill(-9);
const X=(i)=>(m.pos[i*3+2]-box[2])*K,Y=(i)=>(box[1]-m.pos[i*3+1])*K; // x de imagen = z (carta sin espejo: u crece con z)
const each=(a,b,d,W,H,fx,fy,fn)=>{const ax=fx(a),ay=fy(a),bx=fx(b),by=fy(b),dx=fx(d),dy=fy(d),ar=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax);if(!ar)return;
 for(let y=Math.max(0,Math.floor(Math.min(ay,by,dy)));y<=Math.min(H-1,Math.ceil(Math.max(ay,by,dy)));y++)for(let x=Math.max(0,Math.floor(Math.min(ax,bx,dx)));x<=Math.min(W-1,Math.ceil(Math.max(ax,bx,dx)));x++){const px=x+.5,py=y+.5,w0=((bx-px)*(dy-py)-(by-py)*(dx-px))/ar,w1=((dx-px)*(ay-py)-(dy-py)*(ax-px))/ar,w2=1-w0-w1;if(w0<-1e-4||w1<-1e-4||w2<-1e-4)continue;fn(x,y,w0,w1,w2);}};
for(let t=0;t<nT;t++){const [a,b,d]=m.idx.slice(t*3,t*3+3);if(m.lentes[t])continue;if(Math.max(m.pos[a*3+1],m.pos[b*3+1],m.pos[d*3+1])<.2)continue;each(a,b,d,W,H,X,Y,(x,y,w0,w1,w2)=>{const z=w0*m.pos[a*3]+w1*m.pos[b*3]+w2*m.pos[d*3],o=y*W+x;if(z>Z[o])Z[o]=z;});}
const vis=(i)=>{const x=Math.floor(X(i)),y=Math.floor(Y(i));if(x<1||y<1||x>=W-1||y>=H-1)return false;let mn=9;for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)mn=Math.min(mn,Z[(y+j)*W+x+k]);return m.pos[i*3]>=mn-.0012;};
const samp=(u,v)=>{const x=Math.max(0,Math.min(2046.999,u*2048-.5)),y=Math.max(0,Math.min(2046.999,v*2048-.5)),x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,q=(a,b,c)=>T.d[(b*2048+a)*3+c];return[0,1,2].map(c=>(q(x0,y0,c)*(1-fx)+q(x0+1,y0,c)*fx)*(1-fy)+(q(x0,y0+1,c)*(1-fx)+q(x0+1,y0+1,c)*fx)*fy);};
const col=(i)=>samp(m.uv[i*2],m.uv[i*2+1]);
const lum=c=>c[0]*.3+c[1]*.59+c[2]*.11;
// cartas: [z0,z1,y0,y1]
const C=[[-.058,.058,.350,.466],[-.052,.052,.236,.350]];
const chart=new Uint8Array(nT);
for(let t=0;t<nT;t++){if(m.lentes[t]){chart[t]=3;continue;}const v=[...m.idx.slice(t*3,t*3+3)];const nx=v.reduce((s,i)=>s+m.nor[i*3],0)/3;const y=v.reduce((s,i)=>s+m.pos[i*3+1],0)/3,zc=v.reduce((s,i)=>s+m.pos[i*3+2],0)/3,xc=v.reduce((s,i)=>s+m.pos[i*3],0)/3;
 const cara=y>.385&&y<.432&&zc<.0375&&zc>-.027-(.432-y)*.9&&zc>-.0375&&xc>.045, dentro=cara||(y>.36&&y<.45&&Math.abs(zc)<.02&&xc>.02);
 if(dentro?nx<.02:(nx<.35||!v.every(vis)))continue;const k=y>.350?0:1,c=C[k];
 if(!v.every(i=>m.pos[i*3+2]>c[0]&&m.pos[i*3+2]<c[1]&&m.pos[i*3+1]>c[2]-.004&&m.pos[i*3+1]<c[3]+.004))continue;
 const u=[0,1].map(q=>v.reduce((s,i)=>s+m.uv[i*2+q],0)/3),cc=samp(...u);
 
 // sin pelo en el borde: el pelo es oscuro y no está en ojos/cejas
 const z=v.reduce((s,i)=>s+m.pos[i*3+2],0)/3;
 if(k===0&&lum(cc)<120&&!dentro)continue; if(k===1&&lum(cc)<120)continue;
 chart[t]=k+1;}
// solo la mancha más grande conectada de cada carta (por posición)
{const key=new Map(),w=[];for(let i=0;i<nV;i++){const k=[0,1,2].map(q=>Math.round(m.pos[i*3+q]*1e5)).join();if(!key.has(k))key.set(k,key.size);w[i]=key.get(k);}
 for(const k of [1,2]){const E=new Map(),par=new Map();const f=x=>{while(par.get(x)!==x)x=par.get(x);return x;};const ts=[];for(let t=0;t<nT;t++)if(chart[t]===k){ts.push(t);par.set(t,t);}
  for(const t of ts){const v=[0,1,2].map(q=>w[m.idx[t*3+q]]);for(let e=0;e<3;e++){const a=v[e],b=v[(e+1)%3],s=a<b?a+','+b:b+','+a;if(E.has(s))par.set(f(t),f(E.get(s)));else E.set(s,t);}}
  const n=new Map();for(const t of ts)n.set(f(t),(n.get(f(t))||0)+1);const best=[...n].sort((a,b)=>b[1]-a[1]);console.log('carta',k,ts.length,best.slice(0,5).map(x=>x[1]));for(const t of ts)if(f(t)!==best[0][0])chart[t]=0;
  // rellena huecos: triángulos con sus 3 vértices rodeados por la carta
 }
 for(let it=0;it<3;it++){const vk=new Map();for(let t=0;t<nT;t++)if(chart[t])for(let q=0;q<3;q++)vk.set(w[m.idx[t*3+q]],chart[t]);let c=0;for(let t=0;t<nT;t++)if(!chart[t]){const v=[0,1,2].map(q=>vk.get(w[m.idx[t*3+q]]));if(v[0]&&v[0]===v[1]&&v[1]===v[2]){const nx=[0,1,2].reduce((s,q)=>s+m.nor[m.idx[t*3+q]*3],0)/3;if(nx>.03){chart[t]=v[0];c++;}}}console.log('relleno',c);}
}
// hornea cada carta a 1024 (después se pinta y se baja a 512)
const R=1024;
for(const k of [0,1]){const c=C[k],ex=c[1]-c[0],ey=c[3]-c[2],b=Buffer.alloc(R*R*3),mk=new Uint8Array(R*R);const pad=.03;
 const fx=i=>(pad+(1-2*pad)*(m.pos[i*3+2]-c[0])/ex)*R,fy=i=>(pad+(1-2*pad)*(c[3]-m.pos[i*3+1])/ey)*R;
 for(let t=0;t<nT;t++)if(chart[t]===k+1){const [a,bb,d]=m.idx.slice(t*3,t*3+3);each(a,bb,d,R,R,fx,fy,(x,y,w0,w1,w2)=>{const s=samp(w0*m.uv[a*2]+w1*m.uv[bb*2]+w2*m.uv[d*2],w0*m.uv[a*2+1]+w1*m.uv[bb*2+1]+w2*m.uv[d*2+1]);const o=y*R+x;mk[o]=255;for(let q=0;q<3;q++)b[o*3+q]=s[q];});}
 fs.writeFileSync(`carta${k}.ppm`,Buffer.concat([Buffer.from(`P6\n${R} ${R}\n255\n`),b]));fs.writeFileSync(`mask${k}.pgm`,Buffer.concat([Buffer.from(`P5\n${R} ${R}\n255\n`),Buffer.from(mk)]));}
fs.writeFileSync('chart.bin',chart);fs.writeFileSync('cartas.json',JSON.stringify({C,pad:.03}));
