// Prueba rápida (GitHub Actions, con three instalado): recorre todas las regiones y mide cuántos metros de
// cada calle o zona quedan adoquinados (adoquin.js); falla si alguna sale vacía o si hay NaN.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const { Builder } = await import('../src/geom.js');
const { pavedTest, addPaving, pavingMaterial } = await import('../src/adoquin.js');
pavingMaterial();
const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const groups = { 'Víctor Emilio Estrada': /victor emilio estrada/, '9 de Octubre': /9 de octubre/, 'Panamá': /^panama$/, 'Pedro Carbo': /pedro carbo/,
  'Julián Coronel': /julian coronel/, 'Carchi': /^carchi$/ };
const len = {}, zone = { bancaria: 0, centenario: 0 };
let bad = 0, verts = 0, maxV = 0, t0 = Date.now();
for (const f of fs.readdirSync('public/data/regions')) {
  const data = read(`public/data/regions/${f}`);
  for (const [key, d] of Object.entries(data)) {
    const b = new Builder();
    for (const r of d.roads.filter((r) => !r.u && !r.e)) {
      const pv = pavedTest(r);
      if (!pv) continue;
      const before = b.count;
      addPaving(b, r, 0.106, null, pv);
      const made = b.count - before;
      if (!made) continue;
      // metros aproximados: pares de vértices cada 3 m
      const m = (made / 2) * 3;
      const n = r.n ? norm(r.n) : '';
      const g = Object.entries(groups).find(([, re]) => re.test(n));
      if (g) len[g[0]] = (len[g[0]] || 0) + m;
      else if (r.p[1] > 2000) zone.centenario += m;
      else zone.bancaria += m;
    }
    if (b.pos.some((v) => !Number.isFinite(v)) || b.uv.some((v) => !Number.isFinite(v))) { console.error('NaN en', f, key); bad++; }
    verts += b.count; maxV = Math.max(maxV, b.count);
  }
}
console.log('metros por calle', JSON.stringify(Object.fromEntries(Object.entries(len).map(([k, v]) => [k, Math.round(v)]))));
console.log('metros por zona', JSON.stringify(Object.fromEntries(Object.entries(zone).map(([k, v]) => [k, Math.round(v)]))));
console.log('vértices', verts, 'máximo en un chunk', maxV, 'tiempo', Date.now() - t0, 'ms');
for (const k of Object.keys(groups)) if (!len[k]) { console.error('sin adoquín:', k); bad++; }
for (const k of Object.keys(zone)) if (!zone[k]) { console.error('sin adoquín en la zona', k); bad++; }
if (bad) process.exit(1);
console.log('bien');
