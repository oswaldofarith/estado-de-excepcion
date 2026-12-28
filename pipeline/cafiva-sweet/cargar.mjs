import fs from 'fs';
export function glb(f){const b=fs.readFileSync(f),jl=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+jl)),B=b.subarray(28+jl);
 const get=(i)=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],T={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5120:Int8Array}[a.componentType],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],o=(v.byteOffset||0)+(a.byteOffset||0),st=v.byteStride||n*T.BYTES_PER_ELEMENT,out=new T(a.count*n);
  for(let k=0;k<a.count;k++){const s=B.subarray(o+k*st,o+k*st+n*T.BYTES_PER_ELEMENT);out.set(new T(new Uint8Array(s).buffer),k*n);}return out;};
 const p=j.meshes[0].primitives[0];return{pos:get(p.attributes.POSITION),nor:get(p.attributes.NORMAL),uv:get(p.attributes.TEXCOORD_0),idx:get(p.indices)};}
