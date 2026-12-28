// node vista.mjs dir out.ppm "eye;at;span;w;h" ...  (eye/at como x,y,z)
import fs from 'fs';import {render,juntar,ppm} from '../jj/ver.mjs';
const [dir,out,...cams]=process.argv.slice(2);
const rd=(f,T)=>{const b=fs.readFileSync(dir+'/'+f);return new T(b.buffer,b.byteOffset,b.length/T.BYTES_PER_ELEMENT);};
const tf=fs.existsSync(dir+'/tex.ppm')?'tex.ppm':'col.ppm';
const m={pos:rd('pos.f32',Float32Array),nor:rd('nor.f32',Float32Array),uv:rd('uv.f32',Float32Array),idx:rd('idx.u32',Uint32Array),tex:ppm(dir+'/'+tf)};
const ims=cams.map(c=>{const [e,a,s,w,h]=c.split(';');return render([m],{eye:e.split(',').map(Number),at:a.split(',').map(Number),span:+s,w:+(w||400),h:+(h||400),S:2});});
juntar(ims,out);
