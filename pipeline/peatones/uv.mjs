// vuelca los triángulos del tronco junto al brazo: uv y posición
import fs from "node:fs";
import fs from 'node:fs'; const R='/home/claude/estado-de-excepcion/'; const {decV,decI}=await import(R+'pipeline/pelado/codec.mjs');
const id=process.argv[2], j=JSON.parse(fs.readFileSync(new URL(`../../public/personajes3d/${id}.json`,import.meta.url))), b=(s)=>new Uint8Array(Buffer.from(s,'base64')), n=j.nv;
const q=new Uint16Array(decV(b(j.pos),n,8).buffer), uv=new Uint16Array(decV(b(j.uv),n,4).buffer), ji=decV(b(j.ji),n,4), jw=decV(b(j.jw),n,4), I=decI(b(j.idx),j.ni);
const P=(i,a)=>j.min[a]+q[i*4+a]/65535*(j.max[a]-j.min[a]); const br=(i)=>{let s=0;for(let k=0;k<4;k++)if([4,5,6,7].includes(ji[i*4+k]))s+=jw[i*4+k]/255;return s;};
const o=[];for(let t=0;t<I.length;t+=3){const v=[I[t],I[t+1],I[t+2]];o.push(v.flatMap(i=>[uv[i*2]/65535,uv[i*2+1]/65535,P(i,0),P(i,1),P(i,2),br(i)]));}
fs.writeFileSync(process.argv[3],JSON.stringify(o));
