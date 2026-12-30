// Prueba rápida (GitHub Actions, con three instalado): arma el Bulevar de Los Sauces (cangrejales.js) con los
// chunks reales de la Isidro Ayora junto a Sauces 6 y revisa que no salgan NaN, que haya locales, mesas,
// asientos, motos, puestos de parqueo y humo, que la vida de barrio no ponga tiendas ni postes encima,
// que de noche haya mucha más gente comiendo que de día y cuánto tarda cada chunk.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: (t) => ({ width: 10 * String(t).length }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const THREE = await import('three');
const { Builder } = await import('../src/geom.js');
const { addRoads } = await import('../src/graph.js');
const { NIGHT } = await import('../src/fx.js');
const C = await import('../src/cangrejales.js');
const { decorateChunk } = await import('../src/barrio.js');

const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
let bad = 0;
const fail = (...a) => { console.error(...a); bad++; };

// el eje y los puestos
if (C.STALLS.length < 30) fail('pocos puestos de parqueo', C.STALLS.length);
for (const s of C.STALLS) if (![s.x, s.z, s.zc].every(Number.isFinite)) fail('puesto raro', s);
const L = C.ZB - C.ZA;
console.log('bulevar', L.toFixed(0), 'm,', C.STALLS.length, 'puestos,', C.STALLS.filter((s) => s.moto).length, 'con motos');
if (L < 480 || L > 520) fail('el bulevar no mide ~500 m');
const [mx, mz] = C.at(-7560, 10);
if (!C.inBulevar(mx, mz) || C.inBulevar(mx - 40, mz) || C.distBulevar(mx, mz) > 0.01) fail('inBulevar/distBulevar mal');
C.cangrejalAtlas(); C.cangrejalMats();

const data = {};
for (const reg of ['-3_-10', '-3_-9']) Object.assign(data, read(`public/data/regions/${reg}.json`));
for (const [key, d] of Object.entries(data)) addRoads(key, d.roads);

const keys = ['-10_-40', '-10_-39', '-10_-38', '-10_-37'];
const box = (key) => { const [i, j] = key.split('_').map(Number); return { x0: i * 200, z0: j * 200, x1: i * 200 + 200, z1: j * 200 + 200, key }; };
const tot = {};
for (const q of [2, 0]) {
  const t = { locales: 0, terrazas: 0, mesas: 0, asientos: 0, motos: 0, puestos: 0, humo: 0, verts: 0, ms: 0, max: 0 };
  for (const key of keys) {
    const d = data[key];
    if (!d) { fail('falta el chunk', key); continue; }
    const t0 = performance.now();
    const r = C.buildStrip(d, box(key), { q, hfn: key === '-10_-38' ? (x, z) => 0.5 + Math.sin(x * 0.02) * 0.2 : null });
    const dt = performance.now() - t0;
    t.ms += dt; t.max = Math.max(t.max, dt);
    if (!r) { if (key !== '-10_-40' || true) console.log('sin tramo en', key); continue; }
    for (const k of ['locales', 'terrazas', 'mesas', 'asientos', 'motos', 'puestos', 'humo']) t[k] += r.stats[k] || 0;
    for (const b of [r.deco, r.ground, r.signs, r.signsLit, r.bulbs, r.pools]) {
      t.verts += b.count;
      const nan = (a) => a.some((v) => !Number.isFinite(v));
      if (nan(b.pos) || nan(b.nor) || nan(b.uv) || nan(b.col)) fail('NaN en', key, q);
      if (b.uv.some((v) => v < -0.001 || v > 1.001)) fail('uv fuera del atlas', key);
      if (!b.empty) b.build();
    }
    if (r.lines.some((v) => !Number.isFinite(v)) || r.smoke.some((v) => !Number.isFinite(v))) fail('NaN en cables o humo', key);
    for (const s of r.seats) {
      if (![s.x, s.y, s.z, s.ry].every(Number.isFinite)) fail('asiento raro', s);
      const sv = C.sOf(s.x, s.z);
      if (sv < 6.3 || sv > 22) fail('asiento fuera de la vereda', key, sv.toFixed(2), s.z.toFixed(1));
    }
  }
  t.ms = +t.ms.toFixed(1); t.max = +t.max.toFixed(1);
  tot[q] = t;
  console.log(`calidad ${q}`, JSON.stringify(t));
}
const t2 = tot[2];
if (t2.locales + t2.terrazas < 30) fail('pocos cangrejales', t2.locales, t2.terrazas);
if (t2.mesas < 60) fail('pocas mesas', t2.mesas);
if (t2.motos < 10) fail('pocas motos', t2.motos);
if (t2.humo < 20) fail('poco humo', t2.humo);
if (t2.max > 600) fail('un chunk tarda demasiado');
if (tot[0].verts > t2.verts) fail('la calidad baja no aliviana');

// la vida de barrio no pone tiendas, postes ni vendedores dentro del bulevar
{
  const d = data['-10_-38'], b = box('-10_-38');
  const gen = d.buildings.map((bb) => { let cx = 0, cz = 0; const n = bb.p.length / 2; for (let i = 0; i < bb.p.length; i += 2) { cx += bb.p[i]; cz += bb.p[i + 1]; } return { b: bb, base: 0, top: bb.h, cx: cx / n, cz: cz / n }; });
  const out = decorateChunk(d, b, { flat: new Builder(), bulbs: new Builder(), hfn: null, gen, q: 2, isFree: () => true, level: () => ({ v: 1, k: 1 }), skip: (x, z) => C.inBulevar(x, z) });
  const inside = (out.shops || []).filter((s) => C.inBulevar(s.x, s.z)).length + out.spots.filter((s) => C.inBulevar(s.x, s.z)).length;
  console.log('barrio en el chunk del bulevar:', JSON.stringify(out.stats), 'dentro del bulevar:', inside);
  if (inside) fail('la vida de barrio se metió en el bulevar');
}

// la clase completa, con un mundo de mentira: de noche se llena
{
  const scene = new THREE.Scene();
  const world = { chunkHooks: [], chunks: new Map(), facadeQ: 2 };
  const lm = { info: [], pos: {} };
  const cg = new C.Cangrejales(scene, world, null, lm, { lowSpec: false });
  for (const key of keys) {
    const group = new THREE.Group();
    world.chunks.set(key, { group });
    for (const h of world.chunkHooks) h(data[key], group, { ...box(key), hfn: null });
  }
  if (!lm.pos.cangrejales || !lm.exact?.cangrejales || !lm.info.some((i) => i.key === 'cangrejales')) fail('falta ?en=cangrejales o el aviso');
  const [px, pz] = lm.exact.cangrejales ? [lm.exact.cangrejales.x, lm.exact.cangrejales.z] : [mx, mz];
  console.log('llegada', px.toFixed(1), pz.toFixed(1), 's =', C.sOf(px, pz).toFixed(1), 'carro', JSON.stringify(lm.exact.cangrejales.car));
  const run = (n) => { NIGHT.value = n; cg.selT = 0; for (let i = 0; i < 90; i++) cg.update(1 / 30, px, pz, {}); return { comen: cg.sit.count, caminan: cg.walk.count }; };
  const dia = run(0), noche = run(1);
  console.log('gente de día', JSON.stringify(dia), 'de noche', JSON.stringify(noche), 'total', JSON.stringify(cg.stats));
  if (noche.comen < dia.comen * 2.5 || noche.comen < 60) fail('de noche no se llena');
  if (noche.caminan <= dia.caminan) fail('de noche no hay más gente en la vereda');
  for (const m of [cg.sit, cg.walk]) {
    const a = m.instanceMatrix.array;
    for (let i = 0; i < m.count * 16; i++) if (!Number.isFinite(a[i])) { fail('matriz rara'); break; }
  }
  NIGHT.value = 0.2; cg.selT = 0;
  cg.update(0.1, mx - 900, mz, {});
  if (cg.sit.count || cg.walk.count) fail('la gente sigue lejos del bulevar');
}

// con la multitud de verdad: los de cerca comen sentados como cualquier otro personaje, y al irse no queda nadie
{
  const { Traffic } = await import('../src/traffic.js'), scene = new THREE.Scene();
  const world = { chunkHooks: [], chunks: new Map(), facadeQ: 2, blocked: () => false, collide: (p, r, o) => { o.hit = false; }, elev: null };
  for (const lowSpec of [false, true]) {
    const T = new Traffic(scene, world, { cars: 0, peds: 0, park: 0, metroBuses: 0, lowSpec, daynight: { hour: 21 }, metro: [], metroRoutes: [] }), lm = { info: [], pos: {} };
    world.chunkHooks.length = 0; world.chunks.clear();
    const cg = new C.Cangrejales(scene, world, T, lm, { lowSpec });
    for (const key of keys) { const group = new THREE.Group(); world.chunks.set(key, { group }); for (const h of world.chunkHooks) h(data[key], group, { ...box(key), hfn: null }); }
    const { x, z } = lm.exact.cangrejales; NIGHT.value = 1; cg.selT = 0;
    let ms = 0; for (let i = 0; i < 150; i++) { const t = performance.now(); cg.update(1 / 30, x, z, {}); T.crowd.flush(1 / 30); if (i > 30) ms += performance.now() - t; }
    const hs = [...cg.vivos.values()].map((v) => v.h || v), sent = hs.filter((h) => h.seatY != null).length;
    console.log(lowSpec ? 'teléfono' : 'computadora', 'personajes', hs.length, 'sentados', sent, 'muñecos lejos', cg.sit.count, (ms / 119).toFixed(2), 'ms por cuadro');
    if (sent < (lowSpec ? 15 : 40) || hs.length !== T.crowd.n || new Set(hs.map((h) => h.i)).size !== hs.length) fail('los comensales no salen como personajes', sent, hs.length, T.crowd.n);
    cg.selT = 0; cg.update(0.1, x - 900, z, {});
    if (cg.vivos.size || T.crowd.n) fail('quedaron comensales lejos', cg.vivos.size, T.crowd.n);
  }
}
if (bad) process.exit(1);
console.log('bien');
