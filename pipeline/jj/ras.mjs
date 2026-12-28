// rasterizador simple: mesh {pos,nor,uv,idx,(tex:{w,h,d rgb})}, cámara ortográfica o perspectiva
import fs from 'fs';
export function render(meshes,{w=600,h=900,eye=[5,1,0],at=[0,1,0],span=2.1,file,bg=[190,200,210],light=[.6,.6,.35],flat=false,persp=0}){
  const S=2,W=w*S,H=h*S,z=new Float32Array(W*H).fill(-1e9),c=new Float32Array(W*H*3);
  for(let i=0;i<W*H;i++){c[i*3]=bg[0];c[i*3+1]=bg[1];c[i*3+2]=bg[2];}
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],nrm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const f=nrm(sub(eye,at)),r=nrm(cr([0,1,0],f)),u=cr(f,r),L=nrm(light),k=H/span;
  for(const m of meshes){const n=m.pos.length/3,p=new Float32Array(n*3);
    for(let i=0;i<n;i++){const v=[m.pos[i*3]-at[0],m.pos[i*3+1]-at[1],m.pos[i*3+2]-at[2]];p[i*3]=W/2+dot(v,r)*k;p[i*3+1]=H/2-dot(v,u)*k;p[i*3+2]=dot(v,f);}
    for(let t=0;t<m.idx.length;t+=3){const a=m.idx[t],b=m.idx[t+1],d=m.idx[t+2];
      const ax=p[a*3],ay=p[a*3+1],bx=p[b*3],by=p[b*3+1],dx=p[d*3],dy=p[d*3+1];const ar=(bx-ax)*(dy-ay)-(by-ay)*(dx-ax);if(!ar)continue; if(m.cull!==false&&ar>0)continue;
      const x0=Math.max(0,Math.floor(Math.min(ax,bx,dx))),x1=Math.min(W-1,Math.ceil(Math.max(ax,bx,dx))),y0=Math.max(0,Math.floor(Math.min(ay,by,dy))),y1=Math.min(H-1,Math.ceil(Math.max(ay,by,dy)));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=x+.5,py=y+.5;const w0=((bx-px)*(dy-py)-(by-py)*(dx-px))/ar,w1=((dx-px)*(ay-py)-(dy-py)*(ax-px))/ar,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;
        const zz=w0*p[a*3+2]+w1*p[b*3+2]+w2*p[d*3+2],o=y*W+x;if(zz<=z[o])continue;
        let C=m.color||[200,170,150];
        if(m.vc){C=[0,1,2].map(q=>m.vc[a*3+q]*w0+m.vc[b*3+q]*w1+m.vc[d*3+q]*w2);}
        else if(m.tex){const T=m.tex,U=w0*m.uv[a*2]+w1*m.uv[b*2]+w2*m.uv[d*2],V=w0*m.uv[a*2+1]+w1*m.uv[b*2+1]+w2*m.uv[d*2+1];const tx=Math.max(0,Math.min(T.w-1,Math.floor(U*T.w))),ty=Math.max(0,Math.min(T.h-1,Math.floor(V*T.h))),q=(ty*T.w+tx)*3;C=[T.d[q],T.d[q+1],T.d[q+2]];}
        z[o]=zz;let N=[0,1,2].map(q=>m.nor[a*3+q]*w0+m.nor[b*3+q]*w1+m.nor[d*3+q]*w2);N=nrm(N);const s=flat?1:.55+.55*Math.max(0,dot(N,L));
        c[o*3]=C[0]*s;c[o*3+1]=C[1]*s;c[o*3+2]=C[2]*s;}
    }}
  const out=Buffer.alloc(w*h*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let q=0;q<3;q++){let s=0;for(let j=0;j<S;j++)for(let i=0;i<S;i++)s+=c[((y*S+j)*W+x*S+i)*3+q];out[(y*w+x)*3+q]=Math.min(255,s/(S*S));}
  if(file)fs.writeFileSync(file,Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`),out]));return {w,h,d:out};
}
export const juntar=(ims,file)=>{const h=Math.max(...ims.map(i=>i.h)),w=ims.reduce((s,i)=>s+i.w,0),o=Buffer.alloc(w*h*3,200);let x=0;for(const m of ims){for(let y=0;y<m.h;y++)m.d.copy(o,(y*w+x)*3,y*m.w*3,(y+1)*m.w*3);x+=m.w;}fs.writeFileSync(file,Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`),o]));};
export const ppm=(f)=>{const b=fs.readFileSync(f);let i=0,t=[];while(t.length<4){let s='';while(b[i]>32)s+=String.fromCharCode(b[i++]);i++;t.push(s);}return{w:+t[1],h:+t[2],d:b.subarray(i)};};
