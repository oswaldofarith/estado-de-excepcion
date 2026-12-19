// Prueba rápida (GitHub Actions, con three instalado) de los techos de casas según el nivel del barrio:
// arma todas las casas y edificios genéricos del mapa con facades.js dos veces, como antes (sin nivel) y como
// ahora, y revisa: que cada nivel tenga sus techos (alto: teja y steel panel; medio: fibrocemento y terraza;
// popular: zinc), que no salgan NaN, que los techos a cuatro aguas miren hacia arriba y cuántos triángulos
// cuesta el cambio en todo el mapa y en los chunks más cargados.
import fs from 'node:fs';
import zlib from 'node:zlib';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: (t) => ({ width: 10 * String(t).length }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };

const { Builder } = await import('../src/geom.js');
const { Sectors } = await import('../src/sectors.js');
const { tallAllowed, lowRiseHeight } = await import('../src/skyline.js');
const { lookFor, zoneOf, tierOf, addFacadeBuilding, ROOF, roofAtlas, makeRoofMaterial } = await import('../src/facades.js');

const read = (f) => { const raw = fs.readFileSync(f); return JSON.parse(raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw); };
const sectors = new Sectors(read('public/data/sectors.json'));
roofAtlas(); makeRoofMaterial({ value: 1e4 });

let bad = 0;
const fail = (m) => { console.error('FALLA', m); bad++; };

// 1. nivel de los barrios que nombró Oswaldo (por el centro de su contorno)
const polys = read('public/data/sectors.json').polys;
const center = (n) => { const p = polys.find((q) => q.n === n); return p ? [(p.b[0] + p.b[2]) / 2, (p.b[1] + p.b[3]) / 2] : null; };
const expect = {
  alto: ['La Puntilla', 'Ciudadela Entre Ríos', 'Laguna Dorada', 'Los Ceibos', 'Ceibos Norte', 'Bosques de los Ceibos', 'Puerto Azul', 'Belohorizonte'],
  medio: ['Sauces 9', 'Sauces 3', 'Samanes 3', 'Guayacanes', 'Alborada 3era etapa', 'Garzota 1', 'Villa Club', 'Urdesa Central'],
  popular: ['Guasmo Norte', 'Batallón del Suburbio', 'Isla Trinitaria', 'Mapasingue', 'Cooperativa Nuevos Ceibos (Socio Vivienda 3)'],
};
for (const [tier, names] of Object.entries(expect)) for (const n of names) {
  const c = center(n);
  if (!c) { console.warn('no está en sectors.json:', n); continue; }
  const got = tierOf(n, c[0], c[1]);
  if (got !== tier) fail(`${n}: nivel ${got}, se esperaba ${tier}`);
}

// 2. todas las casas del mapa, antes y después
const tris = (b) => b.idx.length / 3;
const count = { alto: {}, medio: {}, popular: {}, mixto: {}, centro: {} };
const houses = { alto: 0, medio: 0, popular: 0, mixto: 0, centro: 0 };
let pitched = 0, before = 0, after = 0, maxDelta = 0, maxChunk = '', ms = 0;
const files = fs.readdirSync('public/data/regions').filter((f) => f.endsWith('.json'));
for (const f of files) {
  const data = read(`public/data/regions/${f}`);
  for (const [key, d] of Object.entries(data)) {
    const w0 = new Builder(), r0 = new Builder(), w1 = new Builder(), r1 = new Builder();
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
      const sec = sectors.at(cx, cz), zone = zoneOf(sec);
      const old = lookFor(b, h, cx, cz, zone, !!b.s, 'centro'); // 'centro' no cambia techos: como antes
      addFacadeBuilding(w0, r0, b, 0, h, cx, cz, old, 2, null);
      const tier = tierOf(sec, cx, cz, zone);
      const t0 = performance.now();
      const look = lookFor(b, h, cx, cz, zone, !!b.s, tier);
      const rc = r1.count;
      addFacadeBuilding(w1, r1, b, 0, h, cx, cz, look, 2, null);
      ms += performance.now() - t0;
      if (look.house) {
        houses[tier]++;
        count[tier][look.roof] = (count[tier][look.roof] || 0) + 1;
        if (r1.count > rc && r1.nor[rc * 3 + 1] < 0.999) pitched++; // primera cara inclinada: cuatro aguas
      }
    }
    for (const v of r1.pos) if (!Number.isFinite(v)) { fail(`NaN en los techos del chunk ${key}`); break; }
    for (const v of r1.uv) if (!Number.isFinite(v)) { fail(`NaN en la textura de los techos del chunk ${key}`); break; }
    // los techos miran hacia arriba
    for (let i = 0; i < r1.idx.length; i += 3) {
      const [a, b, c] = [r1.idx[i], r1.idx[i + 1], r1.idx[i + 2]];
      if (r1.uv[a * 2] >= 10) continue; // vallas
      const P = (k) => [r1.pos[k * 3], r1.pos[k * 3 + 1], r1.pos[k * 3 + 2]];
      const A = P(a), B = P(b), C = P(c);
      const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
      if (ny < -1e-6) { fail(`techo al revés en el chunk ${key}`); break; }
    }
    const b0 = tris(w0) + tris(r0), b1 = tris(w1) + tris(r1);
    before += b0; after += b1;
    if (b1 - b0 > maxDelta) { maxDelta = b1 - b0; maxChunk = key; }
  }
}
const names = Object.fromEntries(Object.entries(ROOF).map(([k, v]) => [v, k.toLowerCase()]));
const show = (o) => Object.entries(o).map(([k, v]) => `${names[k]} ${v}`).join(', ');
for (const t of ['alto', 'medio', 'popular', 'mixto']) console.log(`casas ${t}: ${houses[t]} (${show(count[t])})`);
console.log(`techos a cuatro aguas: ${pitched}`);
console.log(`triángulos de casas y edificios genéricos en todo el mapa: antes ${before}, ahora ${after} (${((after / before - 1) * 100).toFixed(1)} %)`);
console.log(`chunk con más triángulos nuevos: ${maxChunk} (+${maxDelta}); ${ms.toFixed(0)} ms en total armando`);

const share = (t, kinds) => kinds.reduce((s, k) => s + (count[t][k] || 0), 0) / Math.max(1, houses[t]);
if (houses.alto < 50) fail(`muy pocas casas de nivel alto: ${houses.alto}`);
if (share('alto', [ROOF.TEJA, ROOF.STEEL, ROOF.STEELTEJA]) < 0.95) fail('nivel alto sin teja ni steel panel');
if (share('medio', [ROOF.FIBRO, ROOF.LOSA, ROOF.TERRAZA, ROOF.IMPERM]) < 0.9) fail('nivel medio sin fibrocemento ni terraza');
if (share('medio', [ROOF.FIBRO]) < 0.3) fail('nivel medio con poco fibrocemento');
if (share('popular', [ROOF.ZINC]) < 0.7) fail('nivel popular con poco zinc');
if (after > before * 1.03) fail('el cambio suma más del 3 % de triángulos');
console.log(bad ? `${bad} fallas` : 'todo ok');
process.exit(bad ? 1 : 0);
