// Prueba rápida de monumentos.js (corre en GitHub Actions, con three instalado): arma el Guacamayo, el Mono
// Machín, la Iguana, la Orquídea, Guayas y Quil, Eloy Alfaro, las Manos Entrelazadas y el Terminal Terrestre; revisa que no salgan NaN, que cada uno tenga su ?en=, su letrero y su
// lugar en el mapa, que esté a menos de 3 m de su punto de OpenStreetMap, que tenga el alto esperado y que
// ninguna pieza ni el punto de partida queden sobre las calles del juego (public/data/regions).
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };

const THREE = await import('three');
const { Monumentos } = await import('../src/monumentos.js');
const manifest = JSON.parse(fs.readFileSync('public/data/manifest.json', 'utf8'));
const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const solids = [];
const world = { manifest, exclusions: [], treeClear: [] };
const lm = { pos: {}, info: [] };
const north = {
  lm, world, places, sites: [],
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
  solid(ring) { solids.push(ring); },
  mesh(b, m) { return new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const h = {
  sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
  put: (o, x, y, z, nx, nz) => { o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
  ccw: (p) => p,
};
// lo que ya arman kennedy.js (las manos) y north.js (el terminal) antes que monumentos.js
const viejo = () => new THREE.Group();
{ const m = places.north3.manos; north.sites.push({ key: 'manos', x: m.x, z: m.z, r: 10, make: viejo }); lm.info.push({ key: 'manos', name: 'Monumento de las manos', x: m.x, z: m.z }); lm.pos.manos = [m.x + m.f[0] * 26 - m.f[1] * 8, m.z + m.f[1] * 26 + m.f[0] * 8]; }
// (si los datos no traen el terminal, se salta)
if (places.terminalFp) { const t = places.terminalFp; north.sites.push({ key: 'terminal', x: t.x, z: t.z, r: 90, make: viejo }); lm.info.push({ key: 'terminal', name: 'Terminal Terrestre de Guayaquil', x: t.x, z: t.z }); lm.pos.terminal = [t.x - 25, t.z + 60 - 25]; }
const mon = new Monumentos(north, h);
const KX = 111320 * Math.cos((manifest.origin.lat * Math.PI) / 180), KZ = 110574;
const ll = (lat, lon) => [(lon - manifest.origin.lon) * KX, (manifest.origin.lat - lat) * KZ];
// nodo de OSM, alto mínimo y máximo, radio máximo en planta
const EXPECT = {
  guacamayo: { ll: [-2.1402197, -79.9085097], hMin: 14, hMax: 22, r: 12 },
  mono: { ll: [-2.1781796, -79.8785554], hMin: 9, hMax: 14, r: 3.2 },
  iguana: { ll: [-2.1725084, -79.9133306], hMin: 4, hMax: 8, r: 7 },
  orquidea: { ll: [-2.082769, -79.9146665], hMin: 6, hMax: 10, r: 4.5 },
  guayasquil: { ll: [-2.1548218, -79.8793126], hMin: 26, hMax: 36, r: 15, sdMax: 30 },
  alfaro: { ll: [-2.1546346, -79.8785677], hMin: 13, hMax: 16, r: 13.5 },
  // las manos siguen en el punto libre que eligió north3, a unos 30 m del nodo
  manos: { hMin: 18, hMax: 24, r: 6 },
  // el terminal es grande: sin revisión de calles (los andenes y buses van junto a sus vías)
  terminal: { hMin: 26, hMax: 31, r: 80, noStart: true, noRoad: true },
};
const ALIAS = ['papagayo', 'monomachin', 'guayas', 'quil', 'guayasyquil', 'eloyalfaro', 'viejoluchador', 'montoneros', 'manosentrelazadas', 'hospitalidad', 'fraternidad', 'terminalterrestre', 'jaimeroldos'];
if (!places.terminalFp) { delete EXPECT.terminal; ALIAS.splice(ALIAS.indexOf('terminalterrestre'), 2); console.log('AVISO: los datos no traen el Terminal Terrestre; no se revisa'); }

// calles del juego alrededor de un punto
const regions = new Map();
const roadsNear = (x, z, R = 60) => {
  const out = [], C = manifest.chunk || 200, RG = manifest.region || 4;
  for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
    const k = `${Math.floor(i / RG)}_${Math.floor(j / RG)}`;
    if (!regions.has(k)) regions.set(k, fs.existsSync(`public/data/regions/${k}.json`) ? JSON.parse(fs.readFileSync(`public/data/regions/${k}.json`, 'utf8')) : {});
    const ch = regions.get(k)[`${i}_${j}`];
    if (ch && ch.roads) for (const r of ch.roads) if (!r.u && !r.e && r.t !== 'footway' && r.t !== 'path' && r.t !== 'steps' && r.t !== 'pedestrian') out.push(r);
  }
  return out;
};
const segd = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)); return Math.hypot(ax + dx * t - px, az + dz * t - pz); };
const roadClear = (x, z, roads) => { let m = Infinity; for (const r of roads) for (let i = 0; i + 3 < r.p.length; i += 2) m = Math.min(m, segd(x, z, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]) - r.w / 2); return m; };

console.log('monumentos', north.sites.length, 'sólidos', solids.length);
for (const [k, E] of Object.entries(EXPECT)) {
  const s = north.sites.find((q) => q.key === k);
  if (!s) { fail('no se arma:', k); continue; }
  if (s.make === viejo) { fail(k, 'sigue con el modelo viejo'); continue; }
  const [ox, oz] = E.ll ? ll(...E.ll) : [s.x, s.z], off = Math.hypot(s.x - ox, s.z - oz);
  if (off > 3) fail(k, 'lejos de su punto de OSM:', off.toFixed(1), 'm');
  if (!lm.info.some((i) => i.key === k)) fail('falta en el mapa:', k);
  const p = lm.pos[k];
  if (!p || !p.every(Number.isFinite)) { fail('falta ?en=' + k); continue; }
  const sx = p[0] + 25, sz = p[1] + 25, sd = Math.hypot(sx - s.x, sz - s.z);
  if (!E.noStart && (sd < 5 || sd > (E.sdMax || 20))) fail(k, 'el punto de partida queda a', sd.toFixed(1), 'm');
  const roads = E.noRoad ? [] : roadsNear(s.x, s.z);
  const rs = roadClear(sx, sz, roads);
  if (!E.noStart && rs < 0.5) fail(k, 'el punto de partida cae en la calle', rs.toFixed(1));
  const g = s.make(s);
  let tris = 0, nan = 0, top = -Infinity, rmax = 0, minClear = Infinity;
  const v = new THREE.Vector3();
  g.updateMatrixWorld(true);
  g.traverse((m) => {
    if (!m.geometry) return;
    const a = m.geometry.attributes.position;
    tris += (m.geometry.index ? m.geometry.index.count : a.count) / 3;
    if (m.userData.text) return;
    for (let i = 0; i < a.count; i += 3) {
      v.fromBufferAttribute(a, i);
      if (![v.x, v.y, v.z].every(Number.isFinite)) { nan++; continue; }
      top = Math.max(top, v.y);
      rmax = Math.max(rmax, Math.hypot(v.x - s.x, v.z - s.z));
    }
  });
  // las piezas más alejadas del centro no pisan la calle
  g.traverse((m) => {
    if (!m.geometry || m.userData.text) return;
    const a = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i += 7) { v.fromBufferAttribute(a, i); if (v.y < 4.5 && Math.hypot(v.x - s.x, v.z - s.z) > 1.5) minClear = Math.min(minClear, roadClear(v.x, v.z, roads)); }
  });
  const signs = []; g.traverse((m) => { if (m.userData.text) signs.push(m.userData.text); });
  console.log(`${k}: ${Math.round(tris)} triángulos · alto ${top.toFixed(1)} m · radio ${rmax.toFixed(1)} m · a ${off.toFixed(1)} m de OSM · calle más cercana ${roadClear(s.x, s.z, roads).toFixed(1)} m (piezas ${minClear.toFixed(1)} m) · partida a ${sd.toFixed(1)} m, ${rs.toFixed(1)} m de la calle · ${signs.join(' / ')}`);
  if (nan) fail('NaN en', k);
  if (tris < 500) fail('casi vacío:', k);
  if (tris > 60000) fail('demasiados triángulos para el teléfono:', k, tris);
  if (top < E.hMin || top > E.hMax) fail(k, 'alto fuera de rango', top.toFixed(1));
  if (rmax > E.r) fail(k, 'muy ancho', rmax.toFixed(1));
  if (minClear < 0.3) fail(k, 'una pieza pisa la calle', minClear.toFixed(1));
  if (!signs.length) fail('sin letrero:', k);
}
for (const k of ALIAS) if (!lm.pos[k]) fail('falta ?en=' + k);
if (solids.length !== 6) fail('sólidos', solids.length);
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
