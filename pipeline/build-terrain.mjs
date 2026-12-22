// Relieve de los cerros de Guayaquil a partir del modelo Copernicus GLO-30 (pipeline/raw/dem.bin.gz).
// El modelo es de superficie: en la ciudad plana marca los techos y los árboles. Por eso solo se usa
// alrededor de cada cerro: se suaviza, se le quita el nivel de la ciudad y se apaga en los bordes y en el agua.
// Las alturas son las reales (no se escalan).
// Salida: public/data/terrain.json (índice y cerros) y public/data/terrain.bin (alturas en decímetros).
// Uso: node pipeline/build-terrain.mjs  (después de build-chunks, que deja water.json y pois.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ORIGIN, CHUNK } from './config.mjs';

const OUT = new URL('../public/data/', import.meta.url);
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const unproj = (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX];

// ---- DEM ----
const raw = gunzipSync(readFileSync(new URL('./raw/dem.bin.gz', import.meta.url)));
const hl = raw.readUInt32LE(0);
const D = JSON.parse(raw.toString('utf8', 4, 4 + hl));
const dem = new Int16Array(raw.buffer.slice(raw.byteOffset + 4 + hl, raw.byteOffset + raw.length));
function demAt(lat, lon) {
  const r = (D.north - lat) / D.dlat, c = (lon - D.west) / D.dlon;
  const r0 = Math.max(0, Math.min(D.rows - 2, Math.floor(r))), c0 = Math.max(0, Math.min(D.cols - 2, Math.floor(c)));
  const fr = Math.max(0, Math.min(1, r - r0)), fc = Math.max(0, Math.min(1, c - c0));
  const v = (rr, cc) => dem[rr * D.cols + cc] * D.unit;
  return (v(r0, c0) * (1 - fc) + v(r0, c0 + 1) * fc) * (1 - fr) + (v(r0 + 1, c0) * (1 - fc) + v(r0 + 1, c0 + 1) * fc) * fr;
}

// ---- los cerros ----
// seed: un punto en el cerro; box: hasta dónde puede crecer (sur, oeste, norte, este); T: altura (m sobre el mar)
// desde la que se considera cerro. Lo que queda debajo se va apagando en FEATHER metros.
const HILLS = [
  { key: 'santaana', name: 'Cerro Santa Ana', seed: [-2.18090, -79.87545], box: [-2.1875, -79.8800, -2.1755, -79.8700], T: 25 },
  { key: 'carmen', name: 'Cerro del Carmen', seed: [-2.18017, -79.88348], box: [-2.1875, -79.8935, -2.1735, -79.8790], T: 25 },
  { key: 'sauces9', name: 'Cerro de Sauces 9', seed: [-2.13350, -79.89150], box: [-2.1400, -79.9000, -2.1260, -79.8850], T: 14 },
  { key: 'lomasurdesa', name: 'Lomas de Urdesa', seed: [-2.16365, -79.90750], box: [-2.1700, -79.9150, -2.1560, -79.8990], T: 18 },
  { key: 'mapasingue', name: 'Cerro de Mapasingue', seed: [-2.15200, -79.92300], box: [-2.1640, -79.9500, -2.1380, -79.9150], T: 18 },
  { key: 'saneduardo', name: 'Cerro San Eduardo', seed: [-2.17231, -79.92701], box: [-2.2000, -79.9570, -2.1640, -79.8950], T: 18 },
  { key: 'miradornorte', name: 'Loma de Mirador del Norte', seed: [-2.13500, -79.91900], box: [-2.1430, -79.9250, -2.1180, -79.9080], T: 22 },
  { key: 'sanfelipe', name: 'Loma de San Felipe', seed: [-2.13000, -79.93000], box: [-2.1430, -79.9500, -2.1050, -79.9250], T: 22 },
  { key: 'cerroazul', name: 'Cerro Azul', seed: [-2.16560, -79.95760], box: [-2.1900, -79.9900, -2.1450, -79.9450], T: 22 },
  // la loma larga entre La Rioja (La Aurora) y La Joya, al oeste del Vial 8 (pipeline/lajoya.mjs)
  { key: 'cerrolajoya', name: 'Cerro entre La Rioja y La Joya', seed: [-2.05100, -79.92400], box: [-2.0600, -79.9290, -2.0340, -79.9180], T: 25 },
  // la cordillera al norte de la Vía a la Costa, del km 10 al peaje (pipeline/costa2.mjs): Cerro Blanco y el Bototillo
  // sobre Puerto Hondo y Holcim, y la cordillera de Chongón con la cantera de Holcim. Solo la sierra: la llanura de
  // las urbanizaciones y la meseta de Chongón (40 a 60 m en el modelo) quedan a nivel, como el resto de la ciudad.
  { key: 'cerroblanco', name: 'Cerro Blanco', seed: [-2.16000, -79.99500], box: [-2.1840, -80.0600, -2.1350, -79.9900], T: 55 },
  { key: 'chongon', name: 'Cordillera de Chongón', seed: [-2.15000, -80.06500], box: [-2.1780, -80.0990, -2.1350, -80.0600], T: 75 },
  // el Cerro Peñón del Río, al norte de Durán a orillas del Babahoyo (pipeline/duranorte.mjs): unos 57 m, con la cantera
  // municipal en la cara oeste
  { key: 'penon', name: 'Cerro Peñón del Río', seed: [-2.12450, -79.83400], box: [-2.1300, -79.8390, -2.1200, -79.8270], T: 15 },
  // el Cerro Grande, en la vía a Yaguachi pasando El Recreo (pipeline/recreo.mjs): unos 80 m en el modelo, con la cantera
  // de la concesión minera Cerro Grande
  { key: 'cerrogrande', name: 'Cerro Grande', seed: [-2.17520, -79.78900], box: [-2.1800, -79.7950, -2.1700, -79.7830], T: 10 },
];
const BASE = 4; // nivel de la ciudad en el modelo (calles a la orilla del río)
const FEATHER = 130; // m en los que el cerro baja a cero fuera de su contorno
const STEP = 10; // resolución de la grilla (m)

// grilla local que cubre todas las cajas
let gx0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gz1 = -Infinity;
for (const h of HILLS) {
  const [s, w, n, e] = h.box;
  const [ax, az] = proj(n, w), [bx, bz] = proj(s, e);
  gx0 = Math.min(gx0, ax - FEATHER); gz0 = Math.min(gz0, az - FEATHER);
  gx1 = Math.max(gx1, bx + FEATHER); gz1 = Math.max(gz1, bz + FEATHER);
}
gx0 = Math.floor(gx0 / CHUNK) * CHUNK; gz0 = Math.floor(gz0 / CHUNK) * CHUNK;
gx1 = Math.ceil(gx1 / CHUNK) * CHUNK; gz1 = Math.ceil(gz1 / CHUNK) * CHUNK;
const NX = (gx1 - gx0) / STEP + 1, NZ = (gz1 - gz0) / STEP + 1;
const idx = (i, j) => j * NX + i;
console.log('grilla', NX, 'x', NZ);

// 1) superficie del modelo en la grilla
let surf = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) surf[idx(i, j)] = demAt(...unproj(gx0 + i * STEP, gz0 + j * STEP));

// 2) apertura (mínimo y luego máximo en ±R nodos): borra edificios y copas sueltas, conserva los cerros
function filter(src, R, op) {
  const a = new Float32Array(src.length), b = new Float32Array(src.length);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let v = src[idx(i, j)];
    for (let k = Math.max(0, i - R); k <= Math.min(NX - 1, i + R); k++) v = op(v, src[idx(k, j)]);
    a[idx(i, j)] = v;
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let v = a[idx(i, j)];
    for (let k = Math.max(0, j - R); k <= Math.min(NZ - 1, j + R); k++) v = op(v, a[idx(i, k)]);
    b[idx(i, j)] = v;
  }
  return b;
}
surf = filter(filter(surf, 1, Math.min), 1, Math.max);
// 3) suavizado gaussiano (sigma 10 m)
function blur(src, sigma) {
  const R = Math.ceil((sigma * 2.5) / STEP), w = [];
  let ws = 0;
  for (let k = -R; k <= R; k++) { const v = Math.exp(-((k * STEP) ** 2) / (2 * sigma * sigma)); w.push(v); ws += v; }
  const a = new Float32Array(src.length), b = new Float32Array(src.length);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let s = 0;
    for (let k = -R; k <= R; k++) s += src[idx(Math.max(0, Math.min(NX - 1, i + k)), j)] * w[k + R];
    a[idx(i, j)] = s / ws;
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let s = 0;
    for (let k = -R; k <= R; k++) s += a[idx(i, Math.max(0, Math.min(NZ - 1, j + k)))] * w[k + R];
    b[idx(i, j)] = s / ws;
  }
  return b;
}
surf = blur(surf, 10);

// 4) contorno de cada cerro: lo que está sobre T y conectado con su punto, dentro de su caja
const core = new Uint8Array(NX * NZ);
const hillOf = new Int8Array(NX * NZ).fill(-1);
HILLS.forEach((h, hi) => {
  const [s, w, n, e] = h.box;
  const [bx0, bz0] = proj(n, w), [bx1, bz1] = proj(s, e);
  const inBox = (i, j) => { const x = gx0 + i * STEP, z = gz0 + j * STEP; return x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1; };
  const [sx, sz] = proj(...h.seed);
  // el nodo más alto cerca del punto
  let si = -1, sv = -Infinity;
  const ci = Math.round((sx - gx0) / STEP), cj = Math.round((sz - gz0) / STEP);
  for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) {
    const i = ci + di, j = cj + dj;
    if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
    if (surf[idx(i, j)] > sv) { sv = surf[idx(i, j)]; si = idx(i, j); }
  }
  if (sv < h.T) { console.warn('sin cerro en', h.name, sv); return; }
  const q = [si];
  core[si] = 1; hillOf[si] = hi;
  let count = 0;
  while (q.length) {
    const p = q.pop(); count++;
    const i = p % NX, j = (p / NX) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
      const k = idx(a, b);
      if (core[k] || surf[k] < h.T || !inBox(a, b)) continue;
      core[k] = 1; hillOf[k] = hi; q.push(k);
    }
  }
  h.area = count * STEP * STEP;
});

// 5) distancia a los contornos (chamfer 3-4) y al agua
function distance(seed) {
  const d = new Float32Array(NX * NZ);
  for (let k = 0; k < d.length; k++) d[k] = seed[k] ? 0 : 1e9;
  const a = STEP, b = STEP * Math.SQRT2;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = idx(i, j);
    let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + a);
    if (j > 0) { v = Math.min(v, d[k - NX] + a); if (i > 0) v = Math.min(v, d[k - NX - 1] + b); if (i < NX - 1) v = Math.min(v, d[k - NX + 1] + b); }
    d[k] = v;
  }
  for (let j = NZ - 1; j >= 0; j--) for (let i = NX - 1; i >= 0; i--) {
    const k = idx(i, j);
    let v = d[k];
    if (i < NX - 1) v = Math.min(v, d[k + 1] + a);
    if (j < NZ - 1) { v = Math.min(v, d[k + NX] + a); if (i < NX - 1) v = Math.min(v, d[k + NX + 1] + b); if (i > 0) v = Math.min(v, d[k + NX - 1] + b); }
    d[k] = v;
  }
  return d;
}
const dCore = distance(core);
// agua: polígonos de water.json rellenados por filas
const water = JSON.parse(readFileSync(new URL('./water.json', OUT), 'utf8'));
const wet = new Uint8Array(NX * NZ);
const area = (p) => { let a = 0; for (let k = 0, n = p.length / 2; k < n; k++) { const m = (k + 1) % n; a += p[k * 2] * p[m * 2 + 1] - p[m * 2] * p[k * 2 + 1]; } return Math.abs(a / 2); };
for (const w of water) {
  // solo el río y el estero: las piscinas y lagunitas de los cerros quedan a la altura del cerro
  if (area(w.p) < 30000) continue;
  const p = w.p, n = p.length / 2;
  let z0 = Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (let k = 0; k < n; k++) { z0 = Math.min(z0, p[k * 2 + 1]); z1 = Math.max(z1, p[k * 2 + 1]); x0 = Math.min(x0, p[k * 2]); x1 = Math.max(x1, p[k * 2]); }
  if (x1 < gx0 || x0 > gx1 || z1 < gz0 || z0 > gz1) continue;
  for (let j = Math.max(0, Math.ceil((z0 - gz0) / STEP)); j <= Math.min(NZ - 1, Math.floor((z1 - gz0) / STEP)); j++) {
    const z = gz0 + j * STEP, xs = [];
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const za = p[a * 2 + 1], zb = p[b * 2 + 1];
      if (za > z !== zb > z) xs.push(p[a * 2] + ((z - za) / (zb - za)) * (p[b * 2] - p[a * 2]));
    }
    xs.sort((u, v) => u - v);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let i = Math.max(0, Math.ceil((xs[k] - gx0) / STEP)); i <= Math.min(NX - 1, Math.floor((xs[k + 1] - gx0) / STEP)); i++) wet[idx(i, j)] = 1;
    }
  }
}
const dWater = distance(wet);

// 6) explanadas: la cima del Santa Ana (faro y capilla) y la del Carmen (Sagrado Corazón) quedan planas
const pois = JSON.parse(readFileSync(new URL('./pois.json', OUT), 'utf8'));
const poiAt = (re, fb) => { const p = pois.find((q) => re.test(q.n)); return p ? [p.x, p.z] : fb; };
const PADS = [
  { at: poiAt(/Faro del Cerro Santa Ana/i, [890, -1196.5]), r: 24 },
  { at: poiAt(/Sagrado Coraz/i, [-26.7, -1270.1]), r: 14 },
];

// 7) altura del juego
const smooth = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
const knee = (v) => (v <= 2 ? 0 : v < 8 ? ((v - 2) ** 2) / 12 : v - 5); // quita el ruido de techos a ras del suelo
const hgt = new Float32Array(NX * NZ);
for (let k = 0; k < hgt.length; k++) {
  const w = (1 - smooth(0, FEATHER, dCore[k])) * smooth(12, 60, dWater[k]);
  hgt[k] = w > 0 ? knee(surf[k] - BASE) * w : 0;
}
const at = (x, z) => {
  const fi = (x - gx0) / STEP, fj = (z - gz0) / STEP;
  const i = Math.max(0, Math.min(NX - 2, Math.floor(fi))), j = Math.max(0, Math.min(NZ - 2, Math.floor(fj)));
  const u = fi - i, v = fj - j;
  return (hgt[idx(i, j)] * (1 - u) + hgt[idx(i + 1, j)] * u) * (1 - v) + (hgt[idx(i, j + 1)] * (1 - u) + hgt[idx(i + 1, j + 1)] * u) * v;
};
for (const p of PADS) {
  const [px, pz] = p.at, top = at(px, pz), R = p.r, F = 22;
  p.y = top;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const d = Math.hypot(gx0 + i * STEP - px, gz0 + j * STEP - pz);
    if (d > R + F) continue;
    const t = 1 - smooth(R, R + F, d);
    hgt[idx(i, j)] = hgt[idx(i, j)] * (1 - t) + top * t;
  }
}

// 7a) explanadas rectangulares que pide el mapa (places.json → <zona>.pads: estadios y canchas en ladera),
// a la altura media de su rectángulo (o la de su centro, con low)
let placesJson = {};
try { placesJson = JSON.parse(readFileSync(new URL('./places.json', OUT), 'utf8')); } catch { /* sin lugares */ }
const RECTS = Object.values(placesJson).flatMap((s) => (s && Array.isArray(s.pads) ? s.pads : []));
for (const r of RECTS) {
  const F = r.f || 18, ext = Math.hypot(r.hl, r.hw) + F;
  let sum = 0, cnt = 0;
  for (let u = -r.hl; u <= r.hl; u += STEP) for (let v = -r.hw; v <= r.hw; v += STEP) { sum += at(r.cx + u * r.ux - v * r.uz, r.cz + u * r.uz + v * r.ux); cnt++; }
  // at: a la altura de ese punto (la entrada de una planta al pie del cerro); low: a la del centro; si no, la media
  const top = r.at ? at(r.at[0], r.at[1]) : r.low ? at(r.cx, r.cz) : cnt ? sum / cnt : 0;
  r.y = top;
  const i0 = Math.max(0, Math.floor((r.cx - ext - gx0) / STEP)), i1 = Math.min(NX - 1, Math.ceil((r.cx + ext - gx0) / STEP));
  const j0 = Math.max(0, Math.floor((r.cz - ext - gz0) / STEP)), j1 = Math.min(NZ - 1, Math.ceil((r.cz + ext - gz0) / STEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const dx = gx0 + i * STEP - r.cx, dz = gz0 + j * STEP - r.cz;
    const u = dx * r.ux + dz * r.uz, v = -dx * r.uz + dz * r.ux;
    const d = Math.hypot(Math.max(0, Math.abs(u) - r.hl), Math.max(0, Math.abs(v) - r.hw));
    if (d > F) continue;
    const t = 1 - smooth(0, F, d);
    hgt[idx(i, j)] = hgt[idx(i, j)] * (1 - t) + top * t;
  }
}
if (RECTS.length) console.log('  explanadas del mapa:', RECTS.map((r) => Math.round(r.y) + ' m').join(', '));

// 7a') contornos que quedan planos (places.json → <zona>.flats: urbanizaciones al pie de un cerro): adentro, a la
// altura más baja de su borde; afuera se mezcla con el cerro en f metros
// (cada uno trae su contorno p, o la clave de una de las etapas de su zona)
const FLATS = Object.values(placesJson).flatMap((s) => (s && Array.isArray(s.flats) ? s.flats.map((r) => (r.p ? r : { ...r, p: ((s.etapas || []).find((e) => e.key === r.key) || {}).p })).filter((r) => Array.isArray(r.p)) : []));
for (const r of FLATS) {
  const p = r.p, n = p.length / 2, F = r.f || 40;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = Infinity;
  for (let k = 0; k < n; k++) { x0 = Math.min(x0, p[k * 2]); x1 = Math.max(x1, p[k * 2]); z0 = Math.min(z0, p[k * 2 + 1]); z1 = Math.max(z1, p[k * 2 + 1]); top = Math.min(top, at(p[k * 2], p[k * 2 + 1])); }
  r.y = top;
  const inside = (x, z) => { let c = false; for (let a = 0, b = n - 1; a < n; b = a++) { const za = p[a * 2 + 1], zb = p[b * 2 + 1]; if (za > z !== zb > z && x < p[a * 2] + ((z - za) / (zb - za)) * (p[b * 2] - p[a * 2])) c = !c; } return c; };
  const edge = (x, z) => { let d = Infinity; for (let a = 0, b = n - 1; a < n; b = a++) { const ax = p[b * 2], az = p[b * 2 + 1], dx = p[a * 2] - ax, dz = p[a * 2 + 1] - az, L = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
  const i0 = Math.max(0, Math.floor((x0 - F - gx0) / STEP)), i1 = Math.min(NX - 1, Math.ceil((x1 + F - gx0) / STEP));
  const j0 = Math.max(0, Math.floor((z0 - F - gz0) / STEP)), j1 = Math.min(NZ - 1, Math.ceil((z1 + F - gz0) / STEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = gx0 + i * STEP, z = gz0 + j * STEP, k = idx(i, j);
    if (hgt[k] <= top) continue;
    const d = inside(x, z) ? 0 : edge(x, z);
    if (d > F) continue;
    const t = 1 - smooth(0, F, d);
    hgt[k] = hgt[k] * (1 - t) + top * t;
  }
}
if (FLATS.length) console.log('  contornos planos:', FLATS.length, 'sobre', FLATS.filter((r) => r.y > 0.5).length, 'a más de medio metro');

// 7b) bocas de túnel: el modelo de 30 m no ve el corte por donde la vía entra al cerro, y la boca
// quedaría a media ladera. Para cada túnel se sigue la vía que sale de cada boca (hasta 1,2 km) y se
// talla una trinchera con pendiente máxima del 3,5 %: la calzada (±12 m) queda a la altura de la vía
// y las paredes del corte suben a 45°. La boca queda a la altura que deja esa rampa.
const GRADE = 0.035, HALF = 12, REACH = 1200;
const osmRaw = JSON.parse(gunzipSync(readFileSync(new URL('./raw/osm.json.gz', import.meta.url))).toString('utf8'));
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const nodeXY = new Map(), ways = [];
for (const e of osmRaw.elements) {
  if (e.type === 'node') nodeXY.set(e.id, proj(e.lat, e.lon));
  else if (e.type === 'way' && e.tags && DRIVE.has(e.tags.highway) && e.nodes) ways.push(e);
}
const isTunnel = (w) => w.tags.tunnel && w.tags.tunnel !== 'no';
const byNode = new Map();
for (const w of ways) if (!isTunnel(w)) for (const n of w.nodes) { if (!byNode.has(n)) byNode.set(n, []); byNode.get(n).push(w); }
const hAt = (x, z) => at(x, z);
// camino hacia afuera desde el nodo n (sin volver al túnel), por la vía más larga que salga de ahí
function outward(n) {
  const best = [];
  for (const w of byNode.get(n) || []) {
    const k = w.nodes.indexOf(n);
    for (const dir of [1, -1]) {
      const pts = [nodeXY.get(n)];
      let len = 0;
      for (let m = k + dir; m >= 0 && m < w.nodes.length && len < REACH; m += dir) {
        const q = nodeXY.get(w.nodes[m]); if (!q) break;
        len += Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]); pts.push(q);
      }
      if (pts.length > 1) best.push({ pts, len });
    }
  }
  return best;
}
const cuts = [];
for (const w of ways) {
  if (!isTunnel(w)) continue;
  const p = w.nodes.map((n) => nodeXY.get(n)).filter(Boolean);
  let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  if (len < 150) continue;
  for (const end of [w.nodes[0], w.nodes[w.nodes.length - 1]]) for (const path of outward(end)) {
    // muestras cada 5 m a lo largo del camino
    const S = [];
    for (let i = 1; i < path.pts.length; i++) {
      const [ax, az] = path.pts[i - 1], [bx, bz] = path.pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 5));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n; S.push([ax + (bx - ax) * t, az + (bz - az) * t]); }
    }
    let s = 0; const ss = S.map((q, i) => (i ? (s += Math.hypot(q[0] - S[i - 1][0], q[1] - S[i - 1][1])) : 0));
    const T = S.map(([x, z]) => hAt(x, z));
    // rasante: envolvente inferior con pendiente máxima (nunca más alta que el terreno)
    const g = T.map((_, i) => { let m = Infinity; for (let j = 0; j < T.length; j++) m = Math.min(m, T[j] + GRADE * Math.abs(ss[i] - ss[j])); return m; });
    if (Math.max(...T.map((t, i) => t - g[i])) < 0.5) continue;
    cuts.push({ S, g });
  }
}
for (const { S, g } of cuts) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of S) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const M = 120;
  const i0 = Math.max(0, Math.floor((x0 - M - gx0) / STEP)), i1 = Math.min(NX - 1, Math.ceil((x1 + M - gx0) / STEP));
  const j0 = Math.max(0, Math.floor((z0 - M - gz0) / STEP)), j1 = Math.min(NZ - 1, Math.ceil((z1 + M - gz0) / STEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = gx0 + i * STEP, z = gz0 + j * STEP;
    let lim = Infinity;
    for (let k = 0; k < S.length; k++) { const d = Math.hypot(x - S[k][0], z - S[k][1]); lim = Math.min(lim, g[k] + Math.max(0, d - HALF)); }
    if (hgt[idx(i, j)] > lim) hgt[idx(i, j)] = lim;
  }
}
console.log(`bocas de túnel talladas: ${cuts.length}`);

// 8) mosaicos de 200 m (21×21 alturas, bordes compartidos) donde hay relieve.
// Cada altura es un byte: lo + byte × q, con lo y q propios del mosaico (precisión de unos 10-40 cm).
const N = CHUNK / STEP + 1;
const cells = [], maxes = [], los = [], qs = [], blobs = [];
for (let cj = gz0 / CHUNK; cj < gz1 / CHUNK; cj++) for (let ci = gx0 / CHUNK; ci < gx1 / CHUNK; ci++) {
  const i0 = (ci * CHUNK - gx0) / STEP, j0 = (cj * CHUNK - gz0) / STEP;
  let mx = 0, mn = Infinity;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = Math.max(0, hgt[idx(i0 + i, j0 + j)]);
    mx = Math.max(mx, v); mn = Math.min(mn, v);
  }
  if (mx < 0.3) continue;
  const lo = Math.floor(mn * 100) / 100, q = Math.max(0.01, Math.ceil(((mx - lo) / 255) * 1000) / 1000);
  const t = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = Math.max(0, hgt[idx(i0 + i, j0 + j)]);
    t[j * N + i] = Math.max(0, Math.min(255, Math.round((v - lo) / q)));
  }
  cells.push(ci, cj); maxes.push(Math.round(mx * 10) / 10); los.push(lo); qs.push(q); blobs.push(Buffer.from(t.buffer));
}
writeFileSync(new URL('./terrain.bin', OUT), Buffer.concat(blobs));

// cima de cada cerro cerca de su punto (para el minimapa y ?en=): el punto más alto a menos de 160 m
const hills = HILLS.map((h, hi) => {
  if (!h.area) return null;
  const [sx, sz] = proj(...h.seed);
  let best = -1, bv = -1;
  for (let k = 0; k < hgt.length; k++) {
    if (hillOf[k] !== hi || hgt[k] <= bv) continue;
    if (Math.hypot(gx0 + (k % NX) * STEP - sx, gz0 + Math.floor(k / NX) * STEP - sz) > 160) continue;
    bv = hgt[k]; best = k;
  }
  if (best < 0) return null;
  const x = gx0 + (best % NX) * STEP, z = gz0 + Math.floor(best / NX) * STEP;
  return { key: h.key, name: h.name, x, z, h: Math.round(bv), sea: Math.round(surf[best]), km2: Math.round(h.area / 1e4) / 100 };
}).filter(Boolean);
const meta = {
  cell: CHUNK, step: STEP, n: N, cells, max: maxes, lo: los, q: qs, hills,
  attribution: 'Relieve: Copernicus DEM GLO-30 © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA',
};
writeFileSync(new URL('./terrain.json', OUT), JSON.stringify(meta));
if (process.env.TERRAIN_DEBUG) writeFileSync(process.env.TERRAIN_DEBUG, Buffer.concat([Buffer.from(new Int32Array([NX, NZ, gx0, gz0]).buffer), Buffer.from(hgt.buffer)]));
console.log('terreno:', cells.length / 2, 'mosaicos,', Math.round((blobs.length * N * N) / 1024), 'KB');
for (const h of hills) console.log(' ', h.name, `${h.h} m en el juego (${h.sea} m s. n. m.), ${h.km2} km² sobre ${HILLS.find((q) => q.key === h.key).T} m`);
for (const p of PADS) console.log('  explanada', p.at.map(Math.round), 'a', Math.round(p.y), 'm');
