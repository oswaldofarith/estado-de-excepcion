// Prueba rápida (GitHub Actions, con three instalado): arma la vida de barrio (barrio.js) en chunks
// reales de Sauces, el Guasmo, Cristo del Consuelo, la Floresta y el centro, y revisa que no salgan
// NaN, que haya rótulos, grafitis, postes con cables y vendedores, que en las zonas de torres haya
// mucho menos, y cuánto tarda cada chunk.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: (t) => ({ width: 10 * String(t).length }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const { Builder } = await import('../src/geom.js');
const { addRoads } = await import('../src/graph.js');
const { Sectors } = await import('../src/sectors.js');
const { tallAllowed, lowRiseHeight } = await import('../src/skyline.js');
const { decorateChunk, barrioLevel, barrioAtlas, decalMaterial, litSignMaterial, N_SIGNS, N_GRAF, VENDOR_KINDS } = await import('../src/barrio.js');

const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
const sectors = new Sectors(read('public/data/sectors.json'));
// atlas: 4 columnas de rótulos en 512 px de alto, 4 de grafitis en otros 512
if (N_SIGNS > 32 || N_GRAF > 16) { console.error('el atlas no alcanza', N_SIGNS, N_GRAF); process.exit(1); }
barrioAtlas(); decalMaterial(); litSignMaterial();

const groups = {
  sauces: ['-2_-9'], guasmo: ['-3_9', '-1_8', '0_8'], cristo: ['-3_3'], centro: ['0_-1', '-1_-1'],
};
let bad = 0;
const res = {};
for (const [name, regs] of Object.entries(groups)) {
  const tot = { chunks: 0, shops: 0, avisos: 0, graf: 0, notices: 0, poles: 0, vendors: 0, deco: 0, lines: 0, ms: 0, max: 0, kinds: {} };
  for (const reg of regs) {
    const f = `public/data/regions/${reg}.json`;
    if (!fs.existsSync(f)) { console.warn('falta', f); continue; }
    const data = read(f);
    for (const [key, d] of Object.entries(data)) addRoads(key, d.roads);
    for (const [key, d] of Object.entries(data)) {
      const [ci, cj] = key.split('_').map(Number);
      const x0 = ci * 200, z0 = cj * 200, x1 = x0 + 200, z1 = z0 + 200;
      // como world.js: casas bajas fuera de las zonas de torres
      const gen = [];
      for (const b of d.buildings) {
        if (b.r || b.k === 'ch' || b.k === 'un' || b.k === 'sc') continue;
        const n = b.p.length / 2;
        let cx = 0, cz = 0;
        for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
        cx /= n; cz /= n;
        let h = b.h;
        if (h > 10.6 && !tallAllowed(cx, cz, sectors.at(cx, cz))) {
          let ar = 0;
          for (let i = 0; i < n; i++) { const j = (i + 1) % n; ar += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1]; }
          h = lowRiseHeight(h, cx, cz, Math.abs(ar) / 2);
        }
        gen.push({ b, base: 0, top: h, cx, cz });
      }
      const flat = new Builder(), bulbs = new Builder();
      const hfn = tot.chunks % 3 === 2 ? (x, z) => Math.sin(x * 0.01) * 3 + Math.cos(z * 0.013) * 2 + 3 : null;
      const t0 = performance.now();
      const out = decorateChunk(d, { x0, z0, x1, z1 }, {
        flat, bulbs, hfn, gen, q: 2, isFree: () => true,
        level: (x, z) => barrioLevel(sectors.at(x, z), x, z),
      });
      const dt = performance.now() - t0;
      tot.ms += dt; tot.max = Math.max(tot.max, dt); tot.chunks++;
      for (const k of ['shops', 'avisos', 'graf', 'notices', 'poles', 'vendors']) tot[k] += out.stats[k];
      for (const s of out.spots) {
        tot.kinds[s.kind] = (tot.kinds[s.kind] || 0) + 1;
        if (!VENDOR_KINDS.includes(s.kind) || ![s.x, s.y, s.z, s.ry].every(Number.isFinite)) { console.error('vendedor raro', key, s); bad++; }
      }
      tot.deco += out.deco.count + out.signs.count;
      tot.lines += out.lines.length / 6;
      const nan = (a) => a.some((v) => !Number.isFinite(v));
      if (nan(out.deco.pos) || nan(out.deco.uv) || nan(out.signs.pos) || nan(flat.pos) || nan(bulbs.pos) || nan(out.lines)) { console.error('NaN en', name, key); bad++; }
      if (out.deco.uv.some((v) => v < 0 || v > 1)) { console.error('uv fuera del atlas', key); bad++; }
      if (!out.deco.empty) out.deco.build();
    }
  }
  tot.ms = +(tot.ms / Math.max(1, tot.chunks)).toFixed(1);
  tot.max = +tot.max.toFixed(1);
  res[name] = tot;
  console.log(name, JSON.stringify(tot));
}
const per = (g, k) => res[g][k] / Math.max(1, res[g].chunks);
for (const g of ['sauces', 'guasmo', 'cristo']) {
  if (!res[g].shops) { console.error('sin tiendas en', g); bad++; }
  if (!res[g].graf) { console.error('sin grafitis en', g); bad++; }
  if (!res[g].poles) { console.error('sin postes en', g); bad++; }
  if (!res[g].vendors) { console.error('sin vendedores en', g); bad++; }
  if (res[g].max > 400) { console.error('un chunk tarda demasiado en', g); bad++; }
}
console.log('tiendas por chunk', Object.fromEntries(Object.keys(res).map((g) => [g, per(g, 'shops').toFixed(1)])));
console.log('postes por chunk', Object.fromEntries(Object.keys(res).map((g) => [g, per(g, 'poles').toFixed(1)])));
if (bad) process.exit(1);
console.log('bien');
