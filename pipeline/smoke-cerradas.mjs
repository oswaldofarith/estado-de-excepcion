// Prueba rápida (GitHub Actions, con three instalado): dentro de las urbanizaciones cerradas de Samborondón
// (src/cerradas.js: las etapas con muro de places.mocoli y places.celeste) las casas no llevan rejas en puertas y
// ventanas (fachada «casa con rejas» ni planta baja de casas con rejas o locales con lanfor) y barrio.js no pone
// tiendas de barrio. Fuera de ellas (Sauces, el Guasmo, Durán, La Aurora y Villa Club en Daule) no cambia nada.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: (t) => ({ width: 10 * String(t).length }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const { Builder } = await import('../src/geom.js');
const { addRoads } = await import('../src/graph.js');
const { Sectors } = await import('../src/sectors.js');
const { decorateChunk, barrioLevel } = await import('../src/barrio.js');
const { lookFor, zoneOf, tierOf } = await import('../src/facades.js');
const { setCerradas, enCerrada, enRioja, enUrbAurora } = await import('../src/cerradas.js');

const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
const sectors = new Sectors(read('public/data/sectors.json'));
const places = read('public/data/places.json');
let bad = 0;

const C = setCerradas(places);
const nEt = (places.mocoli?.etapas?.length || 0) + (places.celeste?.etapas?.length || 0) + (places.aurora?.etapas || []).filter((e) => e.u === 'lr').length;
console.log('urbanizaciones cerradas de Samborondón:', C.count);
if (C.count !== nEt || C.count < 180) { console.error('faltan etapas', C.count, nEt); bad++; }
// puntos de control
const dentro = { 'Laguna del Sol': [1183, -11952], 'Aires de Batán': [1172, -12607], 'El Cortijo': [2198, -13349] };
const fuera = { Sauces: [-1200, -6800], Guasmo: [-468, 7104], 'Durán': [6000, -5000], 'Villa Italia (Daule)': [-5545.6, -14772.8], 'Villa Club (Daule)': [-1000, -17000] };
for (const [n, [x, z]] of Object.entries(dentro)) if (!enCerrada(x, z)) { console.error('debería estar dentro:', n); bad++; }
for (const [n, [x, z]] of Object.entries(fuera)) if (enCerrada(x, z)) { console.error('no debería estar dentro:', n); bad++; }
// La Rioja: cerrada (sin rejas, tiendas ni contenedores); toda La Aurora (La Rioja, Villa Italia, Villa Club, La Joya): sin vendedores
const rioja = { Bolonia: [-5525.8, -15317.3], Asturias: [-5311.9, -15426.4] };
for (const [n, [x, z]] of Object.entries(rioja)) if (!enCerrada(x, z) || !enRioja(x, z)) { console.error('La Rioja debería contar como cerrada:', n); bad++; }
const aurora = { ...rioja, Verona: [-5545.6, -14772.8], 'Villa Club': (places.villaclub?.etapas || [])[0]?.c };
for (const [n, p] of Object.entries(aurora)) {
  if (!p) continue;
  if (!enUrbAurora(p[0], p[1])) { console.error('debería estar en La Aurora:', n); bad++; }
  else if (barrioLevel(sectors.at(p[0], p[1]), p[0], p[1]).v !== 0) { console.error('quedan vendedores en', n); bad++; }
}
for (const [n, [x, z]] of Object.entries({ Sauces: [-1200, -6800], Guasmo: [-468, 7104] })) if (enUrbAurora(x, z)) { console.error('no es La Aurora:', n); bad++; }

const groups = {
  lagunadelsol: ['1_-15'], batan: ['1_-16'], cortijo: ['2_-17'], celeste: ['6_-17'], puntilla: ['2_-7'], salitre: ['1_-24'],
  sauces: ['-2_-9'], guasmo: ['-3_9'], villaclub: ['-2_-22'],
};
const SAMB = ['lagunadelsol', 'batan', 'cortijo', 'celeste', 'puntilla', 'salitre'], OTROS = ['sauces', 'guasmo', 'villaclub'];
const rejas = (l) => l.style === 4 || l.ground === 2;
const res = {};
for (const [name, regs] of Object.entries(groups)) {
  const t = { dentro: 0, rejasAntes: 0, rejasDespues: 0, lanforDespues: 0, cambiosFuera: 0, tiendasAntes: 0, tiendasDespues: 0, tiendasDentro: 0, tiendasFuera: 0 };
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
        const h = Math.min(b.h, 10.6);
        gen.push({ b, base: 0, top: h, cx, cz });
        const sec = sectors.at(cx, cz), zone = zoneOf(sec), tier = tierOf(sec, cx, cz, zone);
        const ins = enCerrada(cx, cz);
        setCerradas(null);
        const a = lookFor(b, h, cx, cz, zone, !!b.s, tier);
        setCerradas(places);
        const l = lookFor(b, h, cx, cz, zone, !!b.s, tier);
        if (ins) {
          t.dentro++;
          if (rejas(a)) t.rejasAntes++;
          if (rejas(l)) t.rejasDespues++;
          if (l.ground === 0) t.lanforDespues++;
        } else if (JSON.stringify(a) !== JSON.stringify(l)) t.cambiosFuera++;
      }
      const run = () => decorateChunk(d, box, { flat: new Builder(), bulbs: new Builder(), hfn: null, gen, q: 2, isFree: () => true, level: (x, z) => barrioLevel(sectors.at(x, z), x, z) });
      setCerradas(null);
      const a = run();
      setCerradas(places);
      const b2 = run();
      t.tiendasAntes += a.stats.shops; t.tiendasDespues += b2.stats.shops;
      for (const s of b2.shops) { if (enCerrada(s.x - s.nx * 2, s.z - s.nz * 2)) t.tiendasDentro++; else t.tiendasFuera++; }
    }
  }
  res[name] = t;
  console.log(name, JSON.stringify(t));
}
for (const g of SAMB) {
  const t = res[g];
  if (!t.dentro) { console.error('sin casas dentro de urbanizaciones en', g); bad++; continue; }
  if (t.rejasDespues || t.lanforDespues) { console.error('quedan rejas o lanfor en', g, t); bad++; }
  if (t.tiendasDentro) { console.error('quedan tiendas de barrio dentro en', g, t); bad++; }
}
for (const g of OTROS) {
  const t = res[g];
  if (t.dentro || t.cambiosFuera || t.tiendasAntes !== t.tiendasDespues) { console.error('cambió fuera de Samborondón en', g, t); bad++; }
}
const antes = SAMB.reduce((s, g) => s + res[g].rejasAntes, 0), tAntes = SAMB.reduce((s, g) => s + res[g].tiendasAntes - res[g].tiendasDespues, 0);
console.log(`casas de Samborondón que tenían rejas: ${antes}; tiendas de barrio quitadas: ${tAntes}`);
if (bad) process.exit(1);
console.log('bien');
