// 4) Los dos cuerpos donde la malla traía el brazo pegado a la ropa (bajo el chal de la indígena y en el costado izquierdo de la señora): se quitan los pocos triángulos que unían
// el antebrazo con el tronco, que al caer se estiraban como una tela. Uso: node pipeline/peatones/4-despegar.mjs   (sobre public/personajes3d)
import fs from 'node:fs'; import { decV, decI, encI } from '../pelado/codec.mjs';
const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64')), DE = { 'indigena-anaco': ['L', 'R'], 'senora-cartera': ['L'] };
for (const id in DE) {
  const f = new URL(`../../public/personajes3d/${id}.json`, import.meta.url), j = JSON.parse(fs.readFileSync(f, 'utf8')), n = j.nv, ji = decV(b64(j.ji), n, 4), jw = decV(b64(j.jw), n, 4), q = new Uint16Array(decV(b64(j.pos), n, 8).buffer);
  const y = (i) => j.min[1] + (q[i * 4 + 1] / 65535) * (j.max[1] - j.min[1]), W = (i, ...bs) => { let s = 0; for (let k = 0; k < 4; k++) if (bs.includes(ji[i * 4 + k])) s += jw[i * 4 + k] / 255; return s; };
  for (const [k, kn] of [['idx', 'ni'], ['idx2', 'ni2']]) {
    const I = decI(b64(j[k]), j[kn]), o = [];
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]];
      const mal = DE[id].some((s) => { const a = v.map((i) => W(i, ...(s === 'L' ? [4, 5] : [6, 7]))), c = Math.max(...v.map((i) => W(i, s === 'L' ? 5 : 7))); return Math.max(...a) - Math.min(...a) > 0.42 && Math.min(...a) < 0.4 && c > 0.08 && Math.min(...v.map(y)) < 1.17; });
      if (!mal) o.push(...v);
    }
    console.log(id, k, 'se quitan', (I.length - o.length) / 3, 'triángulos'); j[k] = Buffer.from(encI(new I.constructor(o))).toString('base64'); j[kn] = o.length;
  }
  fs.writeFileSync(f, JSON.stringify(j));
}
