// node posa.mjs vista out.ppm : la malla con una pose de prueba (puño, codo, rodilla, cabeza)
import fs from 'fs';import {render,juntar,ppm} from '../jj/ver.mjs';
const dir=process.argv[2],out=process.argv[3];
const rd=(f,T)=>{const b=fs.readFileSync(dir+'/'+f);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
const pos=rd('pos.f32',Float32Array),nor=rd('nor.f32',Float32Array),{si,sw,bones}=JSON.parse(fs.readFileSync(dir+'/pesos.json'));
const ax=(a,t)=>{const c=Math.cos(t),s=Math.sin(t);return a==='x'?[[1,0,0],[0,c,-s],[0,s,c]]:a==='y'?[[c,0,s],[0,1,0],[-s,0,c]]:[[c,-s,0],[s,c,0],[0,0,1]];};
const mm=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j])),mv=(A,v)=>A.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]);
const POSES={
 a:{armR:[['z',1.4]],foreR:[['z',1.2]],fingR:[['x',1.3]],fing2R:[['x',1.45]],thumbR:[['y',1.3],['z',-1.3],['x',.4]],thighL:[['z',1.0]],shinL:[['z',-1.4]],head:[['y',.45]],armL:[['x',-.5],['z',-.4]],foreL:[['z',1.6]]},
 b:{armR:[['x',.11]],armL:[['x',-.11]],spine:[['y',.3]],chest:[['z',.2]],thighR:[['z',-.5]],shinR:[['z',-.3]],fingL:[['x',-1.3]],fing2L:[['x',-1.45]],thumbL:[['y',-1.3],['z',-1.3],['x',-.4]]}};
const pose=POSES[process.argv[4]||'a'];
const W=bones.map(()=>null);bones.forEach(([n,p,x,y,z],i)=>{let R=[[1,0,0],[0,1,0],[0,0,1]];for(const [a,t] of pose[n]||[])R=mm(R,ax(a,t));
  if(p<0)W[i]={R,t:[x,y,z]};else{const P=W[p],pb=bones[p],off=[x-pb[2],y-pb[3],z-pb[4]];W[i]={R:mm(P.R,R),t:mv(P.R,off).map((v,k)=>v+P.t[k])};}});
const n=pos.length/3,P2=new Float32Array(n*3),N2=new Float32Array(n*3);
for(let i=0;i<n;i++){const v=[pos[i*3],pos[i*3+1],pos[i*3+2]],nn=[nor[i*3],nor[i*3+1],nor[i*3+2]];let o=[0,0,0],on=[0,0,0];for(let k=0;k<4;k++){const wt=sw[i*4+k]/255;if(!wt)continue;const j=si[i*4+k],bb=bones[j],w=W[j],l=mv(w.R,[v[0]-bb[2],v[1]-bb[3],v[2]-bb[4]]),r=mv(w.R,nn);for(let a=0;a<3;a++){o[a]+=wt*(l[a]+w.t[a]);on[a]+=wt*r[a];}}P2.set(o,i*3);N2.set(on,i*3);}
const m={pos:P2,nor:N2,uv:rd('uv.f32',Float32Array),idx:rd('idx.u32',Uint32Array),tex:ppm(dir+'/tex.ppm')};
const cams=process.argv.slice(5);juntar(cams.map(c=>{const [e,a,s,w,h]=c.split(';');return render([m],{eye:e.split(',').map(Number),at:a.split(',').map(Number),span:+s,w:+(w||400),h:+(h||400),S:2});}),out);
