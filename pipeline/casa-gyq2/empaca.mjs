// Empaca la casa (salida de hornea.py) al formato que lee src/casagyq2.js (meshopt) y la comprueba.
// uso: node empaca.mjs <entrada sin extensión .json> <public/casas3d> <nombre>
import fs from 'fs';
import { encV, decV, encI, decI } from '../jj/codec.mjs';
const [src, out, id] = process.argv.slice(2);
const u8 = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), b64 = (a) => Buffer.from(a).toString('base64');
const uni = (n) => { const l = Math.hypot(...n) || 1; return n.map((v) => v / l); };
// vecinos juntos: los triángulos que comparten puntos van seguidos y comprimen mejor
function orden(F) {
  const n = F.length, V = new Map(), h = new Uint8Array(n), R = [];
  F.forEach((t, i) => t.forEach((v) => (V.has(v) ? V.get(v).push(i) : V.set(v, [i]))));
  for (let s = 0; s < n; s++) {
    if (h[s]) continue;
    const q = [s]; h[s] = 1;
    while (q.length) { const f = q.pop(); R.push(F[f]); for (const v of F[f]) for (const g of V.get(v)) if (!h[g]) { h[g] = 1; q.push(g); } }
  }
  return R;
}
const { P, N, U, F: F0 } = JSON.parse(fs.readFileSync(src + '.json')).casa, F = orden(F0);
const re = new Map(), or = [], idx = F.flat().map((v) => { if (!re.has(v)) { re.set(v, or.length); or.push(v); } return re.get(v); }), cnt = or.length;
if (cnt > 65535) throw Error('demasiados puntos ' + cnt);
const pos = new Uint16Array(cnt * 4), nor = new Int8Array(cnt * 4), uv = new Uint16Array(cnt * 2), mn = [99, 99, 99], mx = [-99, -99, -99];
for (const i of or) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i][a]); mx[a] = Math.max(mx[a], P[i][a]); }
or.forEach((i, k) => {
  for (let a = 0; a < 3; a++) { pos[k * 4 + a] = Math.min(65532, Math.round((P[i][a] - mn[a]) / (mx[a] - mn[a]) * 65535 / 4) * 4); nor[k * 4 + a] = Math.round(uni(N[i])[a] * 63) * 2; }
  for (let a = 0; a < 2; a++) uv[k * 2 + a] = Math.min(65535, Math.round(Math.min(1, Math.max(0, U[i][a])) * 65535 / 8) * 8);
});
const r = { nv: cnt, ni: idx.length, min: mn.map((v) => +v.toFixed(5)), max: mx.map((v) => +v.toFixed(5)) };
for (const [k, a, s] of [['pos', u8(pos), 8], ['nrm', u8(nor), 4], ['uv', u8(uv), 4]]) {
  const e = encV(a, cnt, s);
  if (!decV(e, cnt, s).every((v, i) => v === a[i])) throw Error('no vuelve igual: ' + k);
  r[k] = b64(e);
}
const ei = encI(idx), di = decI(ei, idx.length);
for (let t = 0; t < idx.length; t += 3) if (![0, 1, 2].some((q0) => [0, 1, 2].every((q) => idx[t + q] === di[t + (q + q0) % 3]))) throw Error('índices');
r.idx = b64(ei);
fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ id, parts: { casa: r } }));
console.log(id, idx.length / 3, 'triángulos', cnt, 'puntos', (fs.statSync(`${out}/${id}.json`).size / 1024) | 0, 'KB');
