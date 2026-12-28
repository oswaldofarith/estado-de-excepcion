// node codificar.mjs <carpeta bin de volcar.py> <public/carros3d>: arma metrovia.json (mismo formato que los carros, car3d.js)
import fs from 'node:fs';
import { encV, encI, decV, decI } from '../jj/codec.mjs';
const [bin, out] = process.argv.slice(2), q = JSON.parse(fs.readFileSync(bin + '/partes.json', 'utf8')), m = q.meta, r = (v) => Math.round(v * 1e4) / 1e4;
const b64 = (u) => Buffer.from(u).toString('base64'), lee = (f) => new Uint8Array(fs.readFileSync(`${bin}/${f}`));
const igual = (a, b, k) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) throw Error(k + ': no vuelve igual'); };
const parts = {};
for (const [k, p] of Object.entries(q.parts)) {
  const o = (parts[k] = { nv: p.nv, ni: p.ni, min: p.min, max: p.max });
  for (const [f, st] of [['pos', 8], ['nrm', 4], ['uv', 4]]) { const u = lee(`${k}.${f}`), e = encV(u, p.nv, st); igual(u, decV(e, p.nv, st), k + f); o[f] = b64(e); }
  const u = lee(k + '.idx'), idx = new Uint16Array(u.buffer, 0, p.ni), e = encI(idx), d = decI(e, p.ni);
  // el orden dentro de cada triángulo puede girar; las caras son las mismas
  for (let t = 0; t < p.ni; t += 3) { const a = [...idx.subarray(t, t + 3)], b = [...d.subarray(t, t + 3)], i = a.indexOf(b[0]); if (i < 0 || a[(i + 1) % 3] !== b[1] || a[(i + 2) % 3] !== b[2]) throw Error(k + ': caras distintas'); }
  o.idx = b64(e);
}
const j = { id: 'metrovia', tex: 1, LF: r(m.LF), LR: r(m.LR), GAP: r(m.GAP), W: r(m.W), H: r(m.H), wheel: { r: r(m.r), y: r(m.wy), z: r(m.wz), front: m.wF.map(r), rear: m.wR.map(r) }, parts };
fs.writeFileSync(out + '/metrovia.json', JSON.stringify(j));
console.log('metrovia.json', (JSON.stringify(j).length / 1024).toFixed(0), 'KB');
