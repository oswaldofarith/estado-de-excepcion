// Prueba de que el tráfico entra y sale de las vías elevadas sin saltos (elevated.js y graph.js), sin navegador:
// carros simulados siguen las calles por su carril cerca de cada paso; ninguno puede cambiar de altura de golpe.
// Uso: node pipeline/smoke-rampas.mjs
import fs from 'fs';
const root = new URL('..', import.meta.url).pathname;
let src=fs.readFileSync(root+'/src/elevated.js','utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
let per=fs.readFileSync(root+'/src/pasoperfil.js','utf8').replace(/^export /gm,'');
const any=new Proxy(function(){}, {get:(t,k)=>k===Symbol.toPrimitive?()=>0:any,apply:()=>any,construct:()=>any,set:()=>true});
const E=new Function('THREE','Builder','PRIM','M','heightAt','glowMat','poolMat','patchWet','patchSurface','patchLamps',per+src+';return Elevated')(any,any,any,()=>any,()=>0,any,any,any,any,any);
const e=Object.create(E.prototype);e.paths=[];e.cells=new Map();e.desde=-1;
const d=JSON.parse(fs.readFileSync(root+'/public/data/elevated.json'));
for(const o of d.tunnels)e.add('t',o);
for(const o of d.overpasses)e.add('o',o);
const G=await import('../src/graph.js');
const reg=root+'/public/data/regions/';
for(const f of fs.readdirSync(reg)){const j=JSON.parse(fs.readFileSync(reg+f));for(const k in j)if(j[k].roads)G.addRoads(k,j[k].roads);}
const nodes=[...G.graph.nodes.values()].filter(n=>n.edges.some(q=>q.drive&&!q.steps));
const P=e.paths.filter(p=>p.kind==='o');
// nodos de partida: a nivel del suelo, a 60-260 m de una vía elevada
const cerca=nodes.filter(n=>{let m=1e9;for(const p of P)for(const[x,z]of p.pts){const q=Math.hypot(n.x-x,n.z-z);if(q<m)m=q}return m<260&&e.losa(n.x,n.z,3)===null});
let R=12345;const rnd=()=>(R=(R*1103515245+12345)&0x7fffffff)/0x7fffffff;
const ad=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const niv=(a,b,n)=>!e.near(n.x,n.z)||e.empalman(a,b,n);
const cort=(q,d,n)=>{if(!q.oneway||!n)return false;const f=q.a===d?q.b:q.a,o=f.edges.filter(g=>g!==q&&g.drive&&!g.steps&&(!g.oneway||g.a===f));return o.length>0&&!o.some(g=>niv(q,g,f)&&!cort(g,f,n-1))};
const J=new Map();let km=0,elev=0;
const N=1;
for(const st of cerca)for(let k=0;k<N;k++){
  let ops=st.edges.filter(q=>q.drive&&!q.steps&&(!q.oneway||q.a===st));if(!ops.length)continue;
  let ed=ops[(rnd()*ops.length)|0],from=st,to=ed.a===st?ed.b:ed.a;
  const v={pos:{x:st.x,z:st.z},y:0,el:null,lift:0,r:1,ai:{}};let dist=0;
  let h0=Math.atan2(to.z-from.z,to.x-from.x),l0=ed.oneway?0:Math.max(1.6,ed.w*.25);v.pos.x+=-Math.sin(h0)*l0;v.pos.z+=Math.cos(h0)*l0;
  while(dist<900){
    const din=Math.atan2(to.z-from.z,to.x-from.x);
    let op=to.edges.filter(q=>q!==ed&&q.drive&&!q.steps&&(!q.oneway||q.a===to));
    if(e.empalman&&(op.length>1||!ed.oneway)){const b=op.filter(q=>niv(ed,q,to)&&!cort(q,to,3));if(b.length||!ed.oneway)op=b;}if(!op.length)break;
    let tot=0;const w=op.map(q=>{const o=q.a===to?q.b:q.a,a=Math.abs(ad(din,Math.atan2(o.z-to.z,o.x-to.x)));const x=(a<.5?4:a<1.9?1.2:.1)*(q.major?1.5:1)*(q.t==='service'?.2:1);tot+=x;return x});
    let r=rnd()*tot,nx=op[0];for(let i=0;i<op.length;i++){r-=w[i];if(r<=0){nx=op[i];break}}
    const nTo=nx.a===to?nx.b:nx.a,dout=Math.atan2(nTo.z-to.z,nTo.x-to.x),lane=ed.oneway?0:Math.max(1.6,ed.w*.25);
    let rx=-Math.sin(din)-Math.sin(dout),rz=Math.cos(din)+Math.cos(dout),l=Math.hypot(rx,rz);if(l>.2){rx/=l;rz/=l}else{rx=-Math.sin(din);rz=Math.cos(din)}
    const wx=to.x+rx*lane,wz=to.z+rz*lane;
    v.ai.edge=ed;v.ai.next=nx;
    for(;;){const dx=wx-v.pos.x,dz=wz-v.pos.z,q=Math.hypot(dx,dz);if(q<.5)break;v.pos.x+=dx/q*.4;v.pos.z+=dz/q*.4;dist+=.4;
      const y0=v.y,p0=v.el;v.y=e.surface(v);if(v.el)elev++;
      if(Math.abs(v.y-y0)>.5){const k=[Math.round(v.pos.x/12)*12,Math.round(v.pos.z/12)*12].join();const o=J.get(k)||{n:0,dy:v.y-y0,de:p0?p0.id+' '+p0.n.slice(0,20)+' s'+(e.project(p0,v.pos.x,v.pos.z).s|0)+'/'+(p0.L|0)+' lat'+e.project(p0,v.pos.x,v.pos.z).lat.toFixed(1):'-',a:v.el?v.el.id:'-',calle:ed.name.slice(0,24)+'/'+ed.t,w:ed.w};o.n++;J.set(k,o);}
    }
    ed=nx;from=to;to=nTo;
  }
  km+=dist/1000;
}
const total = [...J.values()].reduce((a, o) => a + o.n, 0);
console.log(`tráfico simulado: ${km | 0} km, ${(elev * 0.4 / 1000) | 0} km por vías elevadas y túneles, ${total} saltos de altura`);
for (const [k, o] of [...J].sort((a, b) => b[1].n - a[1].n).slice(0, 10)) console.log('  ', k, o.n, 'dy', o.dy.toFixed(1), 'de', o.de, 'a', o.a, o.calle);
if (total) { console.log('FALLA  hay carros que suben o caen de golpe'); process.exit(1); }
console.log('todo bien');
