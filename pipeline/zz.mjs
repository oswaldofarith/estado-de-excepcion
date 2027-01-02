const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
await import('three');const {CAR_TYPES}=await import('../src/actors.js');const {MODELS,randomModelType,pickPaint}=await import('../src/carmodels.js');
const neu=(h)=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));return Math.max(...c)-Math.min(...c)<=12;};
const P={},N=400000,C={};for(const m of MODELS){let n=0,k=0;for(let i=0;i<4000;i++){const p=(CAR_TYPES[m.id]||{}).paint||pickPaint(Math.random,m.id);const h=p;if(h){k++;if(neu(h))n++;}}P[m.id]=k?n/k:0;}
for(let i=0;i<N;i++){const t=randomModelType(0.25);if(CAR_TYPES[t].taxi)continue;C[t]=(C[t]||0)+1;}
const tot=Object.entries(C).filter(([k])=>k!=='m_vw_escarabajo'),S=tot.reduce((s,[,n])=>s+n,0),sh=(q)=>{const z=tot.filter(([k])=>!q.includes(k));return (100*z.reduce((s,[k,n])=>s+n*(P[k]??0),0)/z.reduce((s,[,n])=>s+n,0)).toFixed(2);};
console.log('DIAG todos',sh([]),'sin condor',sh(['m_aymesa_condor']));
console.log('DIAG '+tot.map(([k,n])=>[k,(100*n/S),P[k]]).filter(q=>q[2]<.5).sort((a,b)=>b[1]*(1-b[2])-a[1]*(1-a[2])).slice(0,30).map(q=>`${q[0]} ${q[1].toFixed(2)}% neutro ${(q[2]*100).toFixed(0)}`).join(' | '));
