// Prueba rápida (GitHub Actions, con three instalado): en las urbanizaciones de Samborondón y Daule el cableado va
// bajo tierra (src/soterrado.js). Arma la vida de barrio (barrio.js) en regiones reales con y sin esa regla y revisa
// que en La Puntilla, Isla Mocolí, Ciudad Celeste, La Aurora, Villa Club y La Joya casi no queden postes con cables
// (solo en algún borde con calle pública), lo mismo en Ciudad Santiago y la Vía a la Costa (Puerto Azul, Ciudad Olimpo),
// y que en Guayaquil (Sauces, el Guasmo) salgan exactamente los mismos.
// También cuenta los kilómetros de calles de todo el mapa que quedan sin cables.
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
const { decorateChunk, barrioLevel } = await import('../src/barrio.js');
const { makeSoterrado, inRegion } = await import('../src/soterrado.js');

const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
const sectors = new Sectors(read('public/data/sectors.json'));
const places = read('public/data/places.json');
const under = makeSoterrado(places, sectors);

// puntos de control: dentro de la regla y fuera
let bad = 0;
const must = { 'La Puntilla': [1800, -5000], 'Isla Mocolí': [2700, -9500], 'La Aurora (Villa Italia)': [-5500, -15200], 'Villa Club': [-1000, -17000], 'Ciudad Santiago VIII': [-7000, -18530], 'Puerto Azul': [-9300, 0], 'Ciudad Olimpo': [-21400, 3950] };
const not = { Sauces: [-1200, -6800], Centro: [400, -400], 'Durán': [6000, -5000], 'Pascuales': [-6500, -17000], 'Comuna San Pedro': [-21761, 4764], 'Los Lojas': [-6600, -19700] };
for (const [n, [x, z]] of Object.entries(must)) if (!under(x, z)) { console.error('debería ir soterrado:', n); bad++; }
for (const [n, [x, z]] of Object.entries(not)) if (under(x, z)) { console.error('no debería ir soterrado:', n); bad++; }

const groups = {
  puntilla: ['2_-7'], mocoli: ['3_-12'], celeste: ['6_-17'], aurora: ['-7_-19'], villaclub: ['-2_-22'], lajoya: ['-5_-24'],
  santiago: ['-9_-24'], puertoazul: ['-12_0'], olimpo: ['-27_4'],
  sauces: ['-2_-9'], guasmo: ['-3_9'], salitre: ['7_-22'],
};
const SOT = ['puntilla', 'mocoli', 'celeste', 'aurora', 'villaclub', 'lajoya', 'puertoazul', 'olimpo'], GYE = ['sauces', 'guasmo'];
const res = {};
for (const [name, regs] of Object.entries(groups)) {
  const tot = { chunks: 0, con: 0, sin: 0, lineasCon: 0, lineasSin: 0 };
  for (const reg of regs) {
    const f = `public/data/regions/${reg}.json`;
    if (!fs.existsSync(f)) { console.error('falta', f); bad++; continue; }
    const data = read(f);
    for (const [key, d] of Object.entries(data)) addRoads(key, d.roads);
    for (const [key, d] of Object.entries(data)) {
      const [ci, cj] = key.split('_').map(Number);
      const box = { x0: ci * 200, z0: cj * 200, x1: ci * 200 + 200, z1: cj * 200 + 200 };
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
      const run = (u) => decorateChunk(d, box, { flat: new Builder(), bulbs: new Builder(), hfn: null, gen, q: 2, isFree: () => true, level: (x, z) => barrioLevel(sectors.at(x, z), x, z), under: u });
      const a = run(null), b = run(under);
      tot.chunks++; tot.sin += a.stats.poles; tot.con += b.stats.poles; tot.lineasSin += a.lines.length / 6; tot.lineasCon += b.lines.length / 6;
      if (b.lines.some((v) => !Number.isFinite(v))) { console.error('NaN en', name, key); bad++; }
    }
  }
  res[name] = tot;
  console.log(name, JSON.stringify(tot));
}
for (const g of SOT) {
  const t = res[g];
  if (!t.sin) { console.error('sin postes para comparar en', g); bad++; }
  else if (t.con > t.sin * 0.15) { console.error('quedan demasiados postes en', g, t.con, 'de', t.sin); bad++; }
}
// la región de Ciudad Santiago lleva también parte de Los Lojas, que sigue con cables
if (res.santiago && !(res.santiago.con < res.santiago.sin * 0.6)) { console.error('quedan demasiados postes en santiago', res.santiago); bad++; }
for (const g of GYE) {
  const t = res[g];
  if (!t.sin || t.con !== t.sin || t.lineasCon !== t.lineasSin) { console.error('cambió Guayaquil en', g, t); bad++; }
}

// todo el mapa: kilómetros de calles donde irían postes, con y sin cables
const POLE = new Set(['residential', 'unclassified', 'living_street', 'tertiary', 'secondary', 'tertiary_link', 'secondary_link', 'road']);
let km = { soterrado: 0, region: 0, resto: 0 };
const t0 = performance.now();
for (const f of fs.readdirSync('public/data/regions')) {
  if (!f.endsWith('.json')) continue;
  for (const ch of Object.values(read('public/data/regions/' + f))) for (const r of ch.roads || []) {
    const p = r.p;
    if (!POLE.has(r.t) || r.b || r.u || r.e || p.length < 4) continue;
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.floor(L / 30));
      for (let s = 0; s < k; s++) {
        const x = ax + (bx - ax) * (s + 0.5) / k, z = az + (bz - az) * (s + 0.5) / k;
        if (under(x, z)) km.soterrado += L / k; else if (inRegion(x, z)) km.region += L / k; else km.resto += L / k;
      }
    }
  }
}
km = Object.fromEntries(Object.entries(km).map(([k, v]) => [k, Math.round(v / 1000)]));
console.log('km de calles: sin cables', km.soterrado, '· con cables en Samborondón y Daule (pueblos y campo)', km.region, '· resto del mapa', km.resto, `(${(performance.now() - t0).toFixed(0)} ms)`);
if (bad) process.exit(1);
console.log('bien');
