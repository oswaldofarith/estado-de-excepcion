// Codificador propio, en JS puro, del formato de meshoptimizer (vértices v0 e índices v0), más su decodificador espejo.
// Lo lee el MeshoptDecoder que trae three.js. Está hecho a mano para no depender de instalar meshoptimizer.
const zz8=v=>{v=(v<<24)>>24;return((v<<1)^(v>>7))&255},uz8=v=>(-(v&1)^(v>>1))&255;
export function encV(u8,n,st){const out=[0xa0],bs=Math.min(256,Math.floor(8192/st)&~15),prev=[...u8.subarray(0,st)];
  for(let o=0;o<n;o+=bs){const m=Math.min(bs,n-o),g=Math.ceil(m/16);
    for(let k=0;k<st;k++){const d=new Uint8Array(g*16);let p=prev[k];for(let i=0;i<m;i++){const v=u8[(o+i)*st+k];d[i]=zz8(v-p);p=v;}prev[k]=p;
      const hd=new Uint8Array((g+3)>>2),body=[];
      for(let q=0;q<g;q++){const s=d.subarray(q*16,q*16+16);let best=3,bl=16;const mx=Math.max(...s);if(mx===0){best=0;bl=0;}else for(const [m2,b] of [[1,2],[2,4]]){const S=(1<<b)-1,l=2*b+s.reduce((a,v)=>a+(v>=S?1:0),0);if(l<bl){bl=l;best=m2;}}
        hd[q>>2]|=best<<((q&3)*2);
        if(best===3)body.push(...s);else if(best){const b=best*2,S=(1<<b)-1,per=8/b,ex=[];for(let i=0;i<16;i+=per){let by=0;for(let j=0;j<per;j++){const v=s[i+j];by=(by<<b)|(v>=S?S:v);if(v>=S)ex.push(v);}body.push(by);}body.push(...ex);}}
      out.push(...hd,...body);}}
  const t=Math.max(32,st);for(let i=0;i<t-st;i++)out.push(0);out.push(...u8.subarray(0,st));return Uint8Array.from(out);}
export function decV(b,n,st){if(b[0]!==0xa0)throw Error('versión de vértices '+b[0].toString(16));const out=new Uint8Array(n*st),bs=Math.min(256,Math.floor(8192/st)&~15),prev=[...b.subarray(b.length-st)];let p=1;
  for(let o=0;o<n;o+=bs){const m=Math.min(bs,n-o),g=Math.ceil(m/16);for(let k=0;k<st;k++){const h=p;p+=(g+3)>>2;let c=prev[k];for(let q=0;q<g;q++){const t=(b[h+(q>>2)]>>((q&3)*2))&3,s=new Uint8Array(16);
      if(t===3){s.set(b.subarray(p,p+16));p+=16;}else if(t){const bb=t*2,S=(1<<bb)-1,per=8/bb;let e=p+2*bb;for(let i=0;i<16;i++){const v=(b[p+Math.floor(i/per)]>>((per-1-i%per)*bb))&S;s[i]=v===S?b[e++]:v;}p=e;}
      for(let i=0;i<16&&q*16+i<m;i++){c=(c+uz8(s[i]))&255;out[(o+q*16+i)*st+k]=c;}}prev[k]=c;}}
  if(p+Math.max(32,st)!==b.length)throw Error(`sobran bytes ${p} ${b.length}`);return out;}
const AUX=[0x00,0x76,0x87,0x56,0x67,0x78,0xa9,0x86,0x65,0x89,0x68,0x98,0x01,0x69,0,0];
export function encI(idx){const code=[],data=[],E=Array.from({length:16},()=>[-1,-1]),V=new Array(16).fill(-1);let eo=0,vo=0,next=0,last=0;
  const pe=(a,b)=>{E[eo]=[a,b];eo=(eo+1)&15},pv=v=>{V[vo]=v;vo=(vo+1)&15};
  const di=i=>{let v=i-last;v=((v<<1)^(v>>31))>>>0;do{data.push((v&127)|(v>127?128:0));v>>>=7;}while(v);last=i;};
  const fv=v=>{for(let i=0;i<16;i++)if(V[(vo-1-i)&15]===v)return i;return-1;};
  for(let t=0;t<idx.length;t+=3){const T=[idx[t],idx[t+1],idx[t+2]];let fe=-1,r=0;
    for(let i=0;i<15&&fe<0;i++){const [a,b]=E[(eo-1-i)&15];for(let q=0;q<3;q++)if(a===T[q]&&b===T[(q+1)%3]){fe=i;r=q;break;}}
    if(fe>=0){const a=T[r],b=T[(r+1)%3],c=T[(r+2)%3],f=fv(c);const fec=f>=1&&f<15?f:c===next?(next++,0):15;code.push(fe<<4|fec);if(fec===15)di(c);if(fec===0||fec===15)pv(c);pe(c,b);pe(a,c);}
    else{const rot=T[1]===next?1:T[2]===next?2:0,a=T[rot],b=T[(rot+1)%3],c=T[(rot+2)%3];const fb=fv(b),fc=fv(c);
      const fea=a===next?(next++,0):15,feb=fb>=0&&fb<14?fb+1:b===next?(next++,0):15,fec=fc>=0&&fc<14?fc+1:c===next?(next++,0):15,ax=feb<<4|fec,k=AUX.indexOf(ax);
      if(fea===0&&k>=0&&k<14)code.push(0xf0|k);else{code.push(fea===0?0xfe:0xff);data.push(ax);}
      if(fea===15)di(a);if(feb===15)di(b);if(fec===15)di(c);
      pv(a);if(feb===0||feb===15)pv(b);if(fec===0||fec===15)pv(c);pe(b,a);pe(c,b);pe(a,c);}}
  return Uint8Array.from([0xe0,...code,...data,...AUX]);}
export function decI(b,n){const v1=b[0]===0xe1;if(!v1&&b[0]!==0xe0)throw Error('versión de índices');const nt=n/3,out=new Uint32Array(n),aux=b.subarray(b.length-16);let d=1+nt,eo=0,vo=0,next=0,last=0;const E=Array.from({length:16},()=>[-1,-1]),V=new Array(16).fill(-1);
  const pe=(a,c)=>{E[eo]=[a,c];eo=(eo+1)&15},pv=(v,s=true)=>{if(s){V[vo]=v;vo=(vo+1)&15;}};
  const di=()=>{let v=0,s=0,x;do{x=b[d++];v|=(x&127)<<s;s+=7;}while(x&128);v>>>=0;return last=(last+((v>>>1)^-(v&1)))|0;};
  for(let t=0;t<nt;t++){const c0=b[1+t];let A,B,C;if(c0<0xf0){[A,B]=E[(eo-1-(c0>>4))&15];const f=c0&15;if(f<(v1?13:15)){C=f?V[(vo-1-f)&15]:next++;pv(C,!f);}else{C=f!==15?(last=last+(f-(f^3))):di();pv(C);}pe(C,B);pe(A,C);}
    else{let fa=0,x;if(c0<0xfe)x=aux[c0&15];else{x=b[d++];fa=c0===0xfe?0:15;if(x===0&&v1)next=0;}const fb=x>>4,fc=x&15;A=fa===0?next++:0;B=fb===0?next++:V[(vo-fb)&15];C=fc===0?next++:V[(vo-fc)&15];if(fa===15)A=di();if(fb===15)B=di();if(fc===15)C=di();pv(A);pv(B,fb===0||fb===15);pv(C,fc===0||fc===15);pe(B,A);pe(C,B);pe(A,C);}
    out[t*3]=A;out[t*3+1]=B;out[t*3+2]=C;}
  if(d+16!==b.length)throw Error(`índices: sobran ${d+16} ${b.length}`);return out;}
