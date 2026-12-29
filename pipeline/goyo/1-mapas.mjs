// 1) tres cuadros planos con más detalle que el resto de la textura: la cara y el estampado de la camiseta, vistos de frente, y el reloj, de costado
import fs from 'fs';import {glb} from '../jj/cargar.mjs';import {ppm} from '../jj/ver.mjs';
const m=glb(process.argv[2]),T=ppm('col.ppm'),nT=m.idx.length/3,N=T.w,V=(i,q)=>m.pos[i*3+q];
const ras=(a,b,d,W,H,fx,fy,fn)=>{const ax=fx(a),ay=fy(a),bx=fx(b),by=fy(b),dx=fx(d),dy=fy(d),ar=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax);if(!ar)return;
 for(let y=Math.max(0,Math.floor(Math.min(ay,by,dy)));y<=Math.min(H-1,Math.ceil(Math.max(ay,by,dy)));y++)for(let x=Math.max(0,Math.floor(Math.min(ax,bx,dx)));x<=Math.min(W-1,Math.ceil(Math.max(ax,bx,dx)));x++){const px=x+.5,py=y+.5,w0=((bx-px)*(dy-py)-(by-py)*(dx-px))/ar,w1=((dx-px)*(ay-py)-(dy-py)*(ax-px))/ar,w2=1-w0-w1;if(w0<-1e-4||w1<-1e-4||w2<-1e-4)continue;fn(x,y,w0,w1,w2);}};
const samp=(u,v)=>{const x=Math.max(0,Math.min(N-1.001,u*N-.5)),y=Math.max(0,Math.min(N-1.001,v*N-.5)),x0=x|0,y0=y|0,fx=x-x0,fy=y-y0,q=(a,b,c)=>T.d[(b*N+a)*3+c];return[0,1,2].map(c=>(q(x0,y0,c)*(1-fx)+q(x0+1,y0,c)*fx)*(1-fy)+(q(x0,y0+1,c)*(1-fx)+q(x0+1,y0+1,c)*fx)*fy);};
const me=(t,arr,q)=>(arr[m.idx[t*3]*3+q]+arr[m.idx[t*3+1]*3+q]+arr[m.idx[t*3+2]*3+q])/3;
const key=new Map(),w=[];for(let i=0;i<m.pos.length/3;i++){const k=[0,1,2].map(q=>Math.round(V(i,q)*1e5)).join();if(!key.has(k))key.set(k,key.size);w[i]=key.get(k);}
const chart=new Uint8Array(nT);
// h: el eje horizontal de la imagen; prof: qué tan cerca está de quien mira; dentro(t, vis): si el triángulo va en el cuadro
function carta(id,nombre,C,[RW,RH],h,prof,nor,dentro,minimo){
 const K=8000,W=Math.ceil((C.x1-C.x0)*K),H=Math.ceil((C.y1-C.y0)*K),Z=new Float32Array(W*H).fill(-9),X=i=>(h(i)-C.x0)*K,Y=i=>(C.y1-V(i,1))*K;
 for(let t=0;t<nT;t++){const [a,b,d]=m.idx.slice(t*3,t*3+3);if(Math.max(V(a,1),V(b,1),V(d,1))<C.y0)continue;ras(a,b,d,W,H,X,Y,(x,y,w0,w1,w2)=>{const z=w0*prof(a)+w1*prof(b)+w2*prof(d),o=y*W+x;if(z>Z[o])Z[o]=z;});}
 const vis=i=>{const x=Math.floor(X(i)),y=Math.floor(Y(i));if(x<1||y<1||x>=W-1||y>=H-1)return false;let mn=9;for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)mn=Math.min(mn,Z[(y+j)*W+x+k]);return prof(i)>=mn-.0015;};
 for(let t=0;t<nT;t++){const v=[...m.idx.slice(t*3,t*3+3)];if(!chart[t]&&v.every(i=>h(i)>C.x0&&h(i)<C.x1&&V(i,1)>C.y0&&V(i,1)<C.y1)&&dentro(t,()=>v.every(vis)))chart[t]=id;}
 // solo el pedazo más grande, sin huecos
 const E=new Map(),par=new Map(),f=x=>{while(par.get(x)!==x)x=par.get(x);return x;},ts=[];for(let t=0;t<nT;t++)if(chart[t]===id){ts.push(t);par.set(t,t);}
 for(const t of ts){const v=[0,1,2].map(q=>w[m.idx[t*3+q]]);for(let e=0;e<3;e++){const a=v[e],b=v[(e+1)%3],s=a<b?a+','+b:b+','+a;if(E.has(s))par.set(f(t),f(E.get(s)));else E.set(s,t);}}
 const n=new Map();for(const t of ts)n.set(f(t),(n.get(f(t))||0)+1);const best=[...n].sort((a,b)=>b[1]-a[1]);for(const t of ts)if(f(t)!==best[0][0])chart[t]=0;
 for(let it=0;it<4;it++){const vk=new Set();for(let t=0;t<nT;t++)if(chart[t]===id)for(let q=0;q<3;q++)vk.add(w[m.idx[t*3+q]]);let c=0;for(let t=0;t<nT;t++)if(!chart[t]&&[0,1,2].every(q=>vk.has(w[m.idx[t*3+q]]))&&nor(t)>minimo){chart[t]=id;c++;}if(!c)break;}
 const pad=.03,fx=i=>(pad+(1-2*pad)*(h(i)-C.x0)/(C.x1-C.x0))*RW,fy=i=>(pad+(1-2*pad)*(C.y1-V(i,1))/(C.y1-C.y0))*RH,b=Buffer.alloc(RW*RH*3),mk=Buffer.alloc(RW*RH);let vol=0,tot=0;
 for(let t=0;t<nT;t++)if(chart[t]===id){tot++;const [a,bb,d]=m.idx.slice(t*3,t*3+3);if((fx(bb)-fx(a))*(fy(d)-fy(a))-(fy(bb)-fy(a))*(fx(d)-fx(a))>0)vol++;
  ras(a,bb,d,RW,RH,fx,fy,(x,y,w0,w1,w2)=>{const s=samp(w0*m.uv[a*2]+w1*m.uv[bb*2]+w2*m.uv[d*2],w0*m.uv[a*2+1]+w1*m.uv[bb*2+1]+w2*m.uv[d*2+1]),o=y*RW+x;mk[o]=255;for(let q=0;q<3;q++)b[o*3+q]=s[q];});}
 console.log(nombre,'triángulos',tot,'volteados',vol,'pedazos',best.slice(0,4).map(x=>x[1]).join());
 fs.writeFileSync(nombre+'.ppm',Buffer.concat([Buffer.from(`P6\n${RW} ${RH}\n255\n`),b]));fs.writeFileSync(nombre+'-m.pgm',Buffer.concat([Buffer.from(`P5\n${RW} ${RH}\n255\n`),mk]));return{...C,pad};}
const az=t=>Math.abs(me(t,m.pos,2)),nx=t=>me(t,m.nor,0),X=t=>me(t,m.pos,0),Y=t=>me(t,m.pos,1);
const cara=carta(1,'carta-cara',{x0:-.056,x1:.059,y0:.310,y1:.466},[1024,1024],i=>-V(i,2),i=>V(i,0),nx,(t,vis)=>{
 const y=Y(t),centro=az(t)<.038&&y>.35&&y<.436&&X(t)>.035; // ojos, nariz y boca: enteros
 return X(t)>.004&&!(y<.335&&X(t)<.045)&&(centro?nx(t)>0:nx(t)>.40&&vis());},.05);
const reloj=carta(2,'carta-reloj',{x0:.004,x1:.056,y0:-.043,y1:.003},[1024,906],i=>V(i,0),i=>-V(i,2),t=>-me(t,m.nor,2),(t,vis)=>-me(t,m.nor,2)>.35&&me(t,m.pos,2)<-.190&&vis(),.2);
// el estampado: las letras de Tripo salían dobles en los costados
const lema=carta(3,'carta-lema',{x0:-.116,x1:.114,y0:.050,y1:.266},[1024,962],i=>-V(i,2),i=>V(i,0),nx,(t,vis)=>X(t)>.03&&nx(t)>.22&&vis(),.1);
fs.writeFileSync('chart.bin',chart);fs.writeFileSync('carta.json',JSON.stringify({cara,reloj,lema}));
// la axila, en la textura del cuerpo: ahí el contorno negro de la manga se vuelve una mancha al levantar el brazo (2-pinta.py lo aclara)
{const mk=Buffer.alloc(1024*1024),u=i=>m.uv[i*2]*1024,v=i=>m.uv[i*2+1]*1024;for(let t=0;t<nT;t++){const y=Y(t),z=az(t);if(chart[t]||y<.112||y>.205||z<.100||z>.176)continue;ras(...m.idx.slice(t*3,t*3+3),1024,1024,u,v,(x,y)=>{mk[y*1024+x]=255;});}
 fs.writeFileSync('axila.pgm',Buffer.concat([Buffer.from('P5\n1024 1024\n255\n'),mk]));}
