// Paso 4: empaca lo horneado (hornea.py) y los mapas (mapas.py) al formato que lee src/casaestribor.js, y lo comprueba.
// uso: node empaca.mjs <carpeta de hornea.py> <mapas.json de vuelca.py> <public/casas3d> [nombre de la casa]
// (las dos tiras de texturas que hace vuelca.py van en la misma carpeta que mapas.json)
import fs from 'node:fs';
import { encV, decV, encI, decI } from '../jj/codec.mjs';
const [src, mapas, out, casa = 'casa_estribor'] = process.argv.slice(2);
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
fs.mkdirSync(out, { recursive: true });
// vecinos juntos: los triángulos que comparten puntos van seguidos y comprimen mejor
function orden(ix, n) {
  const nt = ix.length / 3, ini = new Uint32Array(n + 1), R = new Uint32Array(nt), h = new Uint8Array(nt), q = [];
  for (const v of ix) ini[v + 1]++;
  for (let i = 0; i < n; i++) ini[i + 1] += ini[i];
  const pos = ini.slice(), de = new Uint32Array(ix.length);
  for (let i = 0; i < ix.length; i++) de[pos[ix[i]]++] = (i / 3) | 0;
  let k = 0;
  for (let s = 0; s < nt; s++) {
    if (h[s]) continue;
    q.push(s); h[s] = 1;
    while (q.length) { const f = q.pop(); R[k++] = f; for (let c = 0; c < 3; c++) { const v = ix[f * 3 + c]; for (let e = ini[v]; e < ini[v + 1]; e++) if (!h[de[e]]) { h[de[e]] = 1; q.push(de[e]); } } }
  }
  return R;
}
function parte(f) {
  const j = JSON.parse(fs.readFileSync(f + '.json')), V = fs.readFileSync(f + '.v'), I = fs.readFileSync(f + '.i');
  const i0 = new Uint32Array(I.buffer.slice(I.byteOffset, I.byteOffset + I.length)), O = orden(i0, j.n), re = new Int32Array(j.n).fill(-1), or = [], idx = new Uint32Array(i0.length);
  O.forEach((t, k) => { for (let c = 0; c < 3; c++) { const v = i0[t * 3 + c]; if (re[v] < 0) { re[v] = or.length; or.push(v); } idx[k * 3 + c] = re[v]; } });
  const n = or.length, p = new Uint16Array(n * 4), nn = new Int8Array(n * 4), u = new Int16Array(n * 2), c = new Uint8Array(n * 4), l = new Uint8Array(n * 4);
  or.forEach((v, k) => {
    const o = v * 24;
    for (let a = 0; a < 3; a++) { p[k * 4 + a] = Math.min(65532, Math.round(V.readUInt16LE(o + a * 2) / 4) * 4); nn[k * 4 + a] = Math.max(-126, Math.min(126, Math.round(V.readInt8(o + 8 + a) / 2) * 2)); }
    const capa = V.readInt8(o + 11), foco = V[o + 23];
    for (let a = 0; a < 2; a++) u[k * 2 + a] = Math.round(V.readInt16LE(o + 12 + a * 2) / 2) * 2;
    for (let a = 0; a < 4; a++) c[k * 4 + a] = V[o + 16 + a];
    for (let a = 0; a < 3; a++) l[k * 4 + a] = Math.min(255, Math.round(V[o + 20 + a] / 3) * 3);
    l[k * 4 + 3] = foco ? 255 : capa; // la última: qué textura lleva (0 = ninguna, 255 = es un foco)
  });
  const r = { nv: n, ni: idx.length, min: j.min.map((v) => +v.toFixed(4)), max: j.max.map((v) => +v.toFixed(4)) };
  for (const [k, a, s] of [['p', p, 8], ['n', nn, 4], ['u', u, 4], ['c', c, 4], ['l', l, 4]]) {
    const by = new Uint8Array(a.buffer), e = encV(by, n, s), d = decV(e, n, s);
    for (let i = 0; i < by.length; i++) if (by[i] !== d[i]) throw Error('no vuelve igual: ' + k);
    r[k] = b64(e);
  }
  const ei = encI(idx), di = decI(ei, idx.length);
  for (let t = 0; t < idx.length; t += 3) if (![0, 1, 2].some((a) => [0, 1, 2].every((q) => idx[t + q] === di[t + (q + a) % 3]))) throw Error('índices');
  r.i = b64(ei);
  return r;
}
// los mapas: por dónde se camina en cada piso, a qué altura, y el volumen de paredes y techos para la cámara
const M = JSON.parse(fs.readFileSync(mapas));
const vari = (o, v) => { while (v > 127) { o.push((v & 127) | 128); v >>>= 7; } o.push(v); };
const bits = (s) => { const o = []; let a = 0, n = 0; for (const ch of s) { const b = ch === '1' ? 1 : 0; if (b === a) n++; else { vari(o, n); a = b; n = 1; } } vari(o, n); return Buffer.from(o).toString('base64'); };
const alt = (A) => { const o = []; let p = 0; for (let i = 0; i < A.length;) { let n = 1; while (A[i + n] === A[i]) n++; const d = A[i] - p; vari(o, d < 0 ? -d * 2 - 1 : d * 2); vari(o, n); p = A[i]; i += n; } return Buffer.from(o).toString('base64'); };
const mp = { x0: M.x0, y0: M.y0, z0: M.z0, nx: M.nx, ny: M.ny, nz: M.nz, giros: M.giros, piezas: M.piezas, lb: bits(M.LB), la: bits(M.LA), hb: alt(M.HB), ha: alt(M.HA), v: bits(M.V) };
// tres archivos en total (la página de Claude admite pocos): los mapas van con la de lejos, y cada textura con su modelo
for (const [ver, nom] of [['lejos', casa + '-lejos'], ['pc', casa], ['tel', casa + '-l']]) {
  const parts = {}, T = [];
  for (const f of fs.readdirSync(src).filter((f) => f.startsWith(ver + '-') && f.endsWith('.json')).sort()) {
    const k = f.slice(ver.length + 1, -5);
    parts[k] = parte(`${src}/${ver}-${k}`); T.push(`${k} ${parts[k].ni / 3}`);
  }
  if (!parts.casa) { console.log('falta', ver); continue; }
  fs.writeFileSync(`${out}/${nom}.json`, JSON.stringify(ver === 'lejos' ? { parts, mapas: mp } : { parts, tex: fs.readFileSync(`${mapas.replace(/[^/]*$/, '')}${nom}.webp`).toString('base64') }));
  console.log(nom, T.join(' · '), '=', Object.values(parts).reduce((s, p) => s + p.ni / 3, 0), 'triángulos', (fs.statSync(`${out}/${nom}.json`).size / 1024) | 0, 'KB');
}
