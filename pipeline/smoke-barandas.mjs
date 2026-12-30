// Prueba de las barandas de los pasos a desnivel (elevated.js) sobre public/data/elevated.json, sin navegador:
// donde una baranda se abre para unirse con otra vía, del otro lado tiene que haber losa; si no, es un hueco al vacío.
// Uso: node pipeline/smoke-barandas.mjs
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
let src=fs.readFileSync(root+'/src/elevated.js','utf8').replace(/^import .*$/gm,'');
let per=fs.readFileSync(root+'/src/pasoperfil.js','utf8').replace(/^export /gm,'');
src=src.replace(/^export /gm,'');

const any=new Proxy(function(){}, {get:(t,k)=>k===Symbol.toPrimitive?()=>0:any,apply:()=>any,construct:()=>any,set:()=>true});
const E=new Function('THREE','Builder','PRIM','M','heightAt','glowMat','poolMat','patchWet','patchSurface','patchLamps',per+src+';return Elevated')(any,any,any,()=>any,()=>0,any,any,any,any,any);
const e=Object.create(E.prototype);e.paths=[];e.cells=new Map();e.desde=-1;
const d=JSON.parse(fs.readFileSync(root+'/public/data/elevated.json'));
for(const o of d.overpasses)e.add('o',o);
let tot=0,ab=0,hue=0,L=[];
for(const p of e.paths){for(const sd of[-1,1]){let h=0,x0=null;
 for(let s=p.sA;s<=p.sB;s+=2){let i=0;while(i<p.s.length-2&&p.s[i+1]<s)i++;const f=(s-p.s[i])/(p.s[i+1]-p.s[i]);const a=p.pts[i],b=p.pts[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);const q={s,x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,tx:(b[0]-a[0])/l,tz:(b[1]-a[1])/l};
  if(p.prof(s)<0.6)continue;tot+=2;if(!e.abierta(p,q,sd))continue;ab+=2;
  // hueco: a 1,6 m por fuera no hay otra losa a esa altura
  const o=sd*(p.w/2+2.2),x=q.x-q.tz*o,z=q.z+q.tx*o;
  if(!e.empalme(p,x,z,e.yAt(p,s,q.x,q.z),s,-0.3)){h+=2;hue+=2;x0??=[Math.round(x),Math.round(z)]}}
 if(h)L.push([p.id,p.n.slice(0,24),p.w,sd,h,x0.join()])}}

L.sort((a, b) => b[4] - a[4]);
console.log(`barandas: ${(tot / 1000).toFixed(1)} km, ${(ab / 1000).toFixed(1)} km abiertos donde se une otra vía, ${hue} m dan al vacío`);
for (const l of L.slice(0, 8)) console.log('  ', l.join(' '));
if (hue > 200 || ab / tot > 0.12) { console.log('FALLA  hay barandas abiertas donde no se une nada'); process.exit(1); }
console.log('todo bien');
