// 0) limpia la textura de Tripo (col.ppm): borra las manchas de pelo sobre la piel, ubicadas en el espacio, y enciende
// las lentejuelas del vestido (más contraste entre el punto y la tela)
import fs from 'fs';import {glb} from './cargar.mjs';import {ppm} from './ras.mjs';
const m=glb(process.argv[2]);if(!fs.existsSync('col0.ppm'))fs.copyFileSync('col.ppm','col0.ppm');const T=ppm('col0.ppm'),S=T.w,d=Buffer.from(T.d);
// manchas: [y, |z| con signo, radio, x mínima]
const M=JSON.parse(fs.readFileSync(new URL('./manchas.json',import.meta.url)));
const pos=new Float32Array(S*S*3).fill(9);
for(let t=0;t<m.idx.length;t+=3){const v=[0,1,2].map(q=>m.idx[t+q]),x=v.map(i=>m.uv[i*2]*S),y=v.map(i=>m.uv[i*2+1]*S),ar=(x[1]-x[0])*(y[2]-y[0])-(y[1]-y[0])*(x[2]-x[0]);if(!ar)continue;
 for(let Y=Math.max(0,Math.floor(Math.min(...y))-1);Y<=Math.min(S-1,Math.ceil(Math.max(...y))+1);Y++)for(let X=Math.max(0,Math.floor(Math.min(...x))-1);X<=Math.min(S-1,Math.ceil(Math.max(...x))+1);X++){
  const px=X+.5,py=Y+.5,w0=((x[1]-px)*(y[2]-py)-(y[1]-py)*(x[2]-px))/ar,w1=((x[2]-px)*(y[0]-py)-(y[2]-py)*(x[0]-px))/ar,w2=1-w0-w1,e=1.2/Math.sqrt(Math.abs(ar));if(Math.min(w0,w1,w2)<-e)continue;
  const o=(Y*S+X)*3;for(let q=0;q<3;q++)pos[o+q]=w0*m.pos[v[0]*3+q]+w1*m.pos[v[1]*3+q]+w2*m.pos[v[2]*3+q];}}
const piel=(r,g,b)=>r>150&&r-b>30&&r-b<95&&g>105;
for(const [y0,z0,r,xm=-9,xM=9] of M){const med=[[],[],[]],L=[];
 for(let i=0;i<S*S;i++){const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];if(x>8||x<xm||x>xM)continue;const D=Math.hypot(y-y0,z-z0);if(D>r*1.7)continue;const c=[T.d[i*3],T.d[i*3+1],T.d[i*3+2]];if(D<r)L.push([i,D]);if(D>r*.8&&piel(...c))for(let q=0;q<3;q++)med[q].push(c[q]);}
 if(!med[0].length){console.log('sin piel alrededor',y0,z0);continue;}
 const C=med.map(a=>a.sort((p,q)=>p-q)[a.length*.6|0]);for(const [i,D] of L){const k=Math.min(1,(r-D)/(r*.25));for(let q=0;q<3;q++)d[i*3+q]=T.d[i*3+q]*(1-k)+C[q]*k;}console.log('mancha',y0,z0,L.length,C.join());}
// unas manchas grises en el cabello, junto al cuello: vuelven al café
let gris=0;for(let i=0;i<S*S;i++){const x=pos[i*3],y=pos[i*3+1],z=Math.abs(pos[i*3+2]);if(x>8||x>.012||y<.26||y>.40||z<.03)continue;const c=[d[i*3],d[i*3+1],d[i*3+2]],l=(c[0]+c[1]+c[2])/3;if(l<78||l>215||c[0]-c[2]>24)continue;const k=Math.min(1,(l-78)/10);[70,54,49].forEach((v,q)=>{d[i*3+q]=c[q]*(1-k)+v*k;});gris++;}
console.log('gris en el cabello:',gris);
// la piel, un punto más cálida, como en la hoja
for(let i=0;i<S*S;i++)if(piel(d[i*3],d[i*3+1],d[i*3+2])){d[i*3]=Math.min(255,d[i*3]*1.045);d[i*3+2]*=.95;}
// lentejuelas: tela azul por encima de las sandalias
const azul=new Uint8Array(S*S);for(let i=0;i<S*S;i++)azul[i]=pos[i*3]<8&&pos[i*3+1]>-.2&&d[i*3+2]-d[i*3]>38?1:0;
const R=9,suma=new Float64Array((S+1)*(S+1)*4);for(let y=0;y<S;y++){const f=[0,0,0,0];for(let x=0;x<S;x++){const i=y*S+x;if(azul[i]){for(let q=0;q<3;q++)f[q]+=d[i*3+q];f[3]++;}const o=((y+1)*(S+1)+x+1)*4;for(let q=0;q<4;q++)suma[o+q]=suma[o-(S+1)*4+q]+f[q];}}
const e=Buffer.from(d);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x;if(!azul[i])continue;const a=Math.max(0,x-R),b=Math.min(S,x+R+1),c=Math.max(0,y-R),g=Math.min(S,y+R+1),s=q=>suma[(g*(S+1)+b)*4+q]-suma[(c*(S+1)+b)*4+q]-suma[(g*(S+1)+a)*4+q]+suma[(c*(S+1)+a)*4+q],n=s(3),kb=Math.min(1,n/((2*R+1)**2*.45)); // junto a una costura o al borde hay menos vecinos: menos contraste, el mismo tono
 for(let q=0;q<3;q++){const mu=s(q)/n,v=d[i*3+q]-mu;e[i*3+q]=Math.max(0,Math.min(255,mu*[.86,1.0,1.10][q]+v*(v>0?1+1.5*kb:1.1)));}}
// en la barriga y la cintura todo es tela: lo que quedó de otro color (una marquita) toma el de alrededor
let marca=0;for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,X=pos[i*3],Y=pos[i*3+1],Z=pos[i*3+2];if(X>8||X<.02||Y<-.05||Y>.18||Math.abs(Z)>.06||d[i*3+2]-d[i*3]>52)continue;
 let n=0;const c=[0,0,0];for(let b=-12;b<=12;b+=2)for(let a=-12;a<=12;a+=2){const j=(y+b)*S+x+a;if(x+a<0||x+a>=S||y+b<0||y+b>=S||!azul[j]||d[j*3+2]-d[j*3]<60)continue;n++;for(let q=0;q<3;q++)c[q]+=e[j*3+q];}if(n<8)continue;for(let q=0;q<3;q++)e[i*3+q]=c[q]/n;marca++;}
console.log('marcas en la tela:',marca);
fs.writeFileSync('col.ppm',Buffer.concat([Buffer.from(`P6\n${S} ${S}\n255\n`),e]));
