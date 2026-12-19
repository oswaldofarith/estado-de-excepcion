// Puestos policiales y retenes del estado de excepción: UPC (unidades de policía comunitaria),
// UVC (unidades de vigilancia comunitaria), EAS (estaciones de acción segura del Municipio) y PAI
// (puestos de auxilio inmediato, los más viejos). Lee pipeline/raw/police.json (OSM, ODbL, de
// fetch-police.mjs) y osm.json.gz para las calles; las EAS y PAI que no están en OSM van a mano con
// posición aproximada. Para cada puesto busca la calle más cercana y deja ahí el retén.
// Salida: public/data/police.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BBOX, ORIGIN, KEEP } from './config.mjs';

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const r1 = (v) => Math.round(v * 10) / 10;
const [minX, minZ] = proj(BBOX.north, BBOX.west);
const [maxX, maxZ] = proj(BBOX.south, BBOX.east);
const keepZones = KEEP.map((k) => {
  if (k.r) { const [x, z] = proj(k.lat, k.lon); return { x, z, r: k.r }; }
  const [x0, z0] = proj(k.north, k.west), [x1, z1] = proj(k.south, k.east);
  return { x0, z0, x1, z1 };
});
const inKeep = (x, z) => x > minX + 30 && x < maxX - 30 && z > minZ + 30 && z < maxZ - 30 &&
  keepZones.some((k) => (k.r ? Math.hypot(x - k.x, z - k.z) < k.r - 40 : x > k.x0 + 20 && x < k.x1 - 20 && z > k.z0 + 20 && z < k.z1 - 20));

// ---------- puestos de OSM ----------
const P = new URL('./raw/police.json', import.meta.url);
const raw = existsSync(P) ? JSON.parse(readFileSync(P, 'utf8')).elements : [];
const WANT = /UPC|U\.P\.C|Polic[ií]a Comunitar|UVC|Vigilancia Comunitaria|Acci[oó]n Segura|\bPAI\b|Auxilio Inmediato/i;
// otras dependencias (comisarías, cuarteles, Policía Judicial, cooperativa, parques con el nombre…) no son puestos de barrio
const SKIP = /despensa|pileta|parque|cooperativa|judicial|comisar|distrito|cuartel|bloque|GOE|operaciones|aeropolic|morgue|m[ée]dico|hospital|macional/i;
const posts = [];
for (const e of raw) {
  const t = e.tags || {};
  const name = (t.name || '').trim();
  const c = e.center || e;
  if (!Number.isFinite(c.lat)) continue;
  if (t.amenity !== 'police' && !WANT.test(name)) continue;
  if (SKIP.test(name) || (name && !WANT.test(name))) continue;
  let k = 'upc';
  if (/Acci[oó]n Segura/i.test(name) || /Segura EP/i.test(t.operator || '')) k = 'eas';
  else if (/UVC|Vigilancia/i.test(name)) k = 'uvc';
  else if (/\bPAI\b|Auxilio/i.test(name)) k = 'pai';
  // nombre corto y limpio para el cartel
  let n = name.replace(/Unidad(es)? (DE |de )?Polic[ií]a Comunitar\w*|Unidad Polic[ií]a Comunitaria|Unidad Vigilancia Comunitaria|Unidad de Vigilancia Comunitaria/gi, '')
    .replace(/Estaci[oó]n de Acci[oó]n Segura/i, '').replace(/\bUPC\b\.?|\bUVC\b|\bupc\b/gi, '')
    .replace(/BOTADO/i, '').replace(/[-–|.\s]+$/g, '').replace(/^[-–|.\s]+/g, '').replace(/\s{2,}/g, ' ').trim();
  n = n.replace(/\b([A-ZÁÉÍÓÚÑ]{4,})\b/g, (w) => w[0] + w.slice(1).toLowerCase()); // UNIÓN → Unión
  const [x, z] = proj(c.lat, c.lon);
  posts.push({ k, n, x, z, ap: false, src: `osm:${e.type}/${e.id}` });
}

// ---------- EAS y PAI que no están en OSM (posición aproximada, por la referencia de la prensa) ----------
const MANUAL = [
  { k: 'eas', n: 'Puerto Santa Ana', lat: -2.17935, lon: -79.87660 }, // junto al parqueadero de Puerto Santa Ana
  { k: 'eas', n: 'FAE – Atarazana', lat: -2.16893, lon: -79.88349 }, // en un antiguo PAI de la Ciudadela La FAE (parque #5)
  { k: 'eas', n: 'Barrio Centenario', lat: -2.22243, lon: -79.88961 }, // Parque Barrio Centenario
  { k: 'eas', n: 'Plaza San Francisco', lat: -2.19185, lon: -79.88225 }, // frente a la iglesia de San Francisco, en la 9 de Octubre
  { k: 'eas', n: 'Lomas de Urdesa', lat: -2.16392, lon: -79.90700 }, // junto al complejo deportivo
  { k: 'eas', n: 'Los Ceibos', lat: -2.16503, lon: -79.93729 }, // Parque Los Ceibos
  { k: 'eas', n: 'Parque Samanes', lat: -2.10160, lon: -79.88804 }, // dentro del Parque Samanes
  { k: 'eas', n: 'La Garzota', lat: -2.14690, lon: -79.88830 }, // terreno que mostró la prensa
  { k: 'pai', n: 'Los Esteros (antiguo)', lat: -2.24596, lon: -79.90345 }, // PAI abandonado frente a una escuela de Los Esteros
  { k: 'pai', n: 'Cerro Santa Ana (antiguo)', lat: null, lon: null, stair: 'Escalinata Diego Noboa y Arteta' }, // a media escalinata
  // la UPC de Sauces 9 no está en OSM: ubicación real puesta a mano (coincide con el código V4C3+6P5 de los directorios).
  // Es exacta y es el punto de partida del juego: no lleva retén, para no estorbar al empezar.
  { k: 'upc', n: 'Sauces 9', lat: -2.1294822, lon: -79.8955337, exact: true, noReten: true },
];
const stairs = JSON.parse(readFileSync(new URL('../public/data/stairs.json', import.meta.url), 'utf8'));
for (const m of MANUAL) {
  let x, z;
  if (m.stair) {
    const s = stairs.find((q) => q.n === m.stair);
    if (!s) continue;
    const i = Math.floor(s.p.length / 4) * 2; x = s.p[i] + 4; z = s.p[i + 1];
  } else [x, z] = proj(m.lat, m.lon);
  posts.push({ k: m.k, n: m.n, x, z, ap: !m.exact, src: m.exact ? 'manual' : 'aprox', foot: !!m.stair, noReten: !!m.noReten });
}

// ---------- uno por lugar: si un punto y un edificio son el mismo puesto, queda el de OSM con nombre ----------
const kept = [];
for (const p of posts.sort((a, b) => (a.ap - b.ap) || (!!b.n - !!a.n))) {
  if (!inKeep(p.x, p.z)) continue;
  if (kept.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (q.k === p.k ? 60 : 25))) continue;
  kept.push(p);
}

// ---------- calles para el retén ----------
const osm = JSON.parse(gunzipSync(readFileSync(new URL('./raw/osm.json.gz', import.meta.url))).toString('utf8'));
const nodes = new Map();
for (const e of osm.elements) if (e.type === 'node') nodes.set(e.id, e);
const DRIVE = /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|primary_link|secondary_link|tertiary_link)$/;
const ROAD_W = { trunk: 14, primary: 12, secondary: 10, tertiary: 9, residential: 7, unclassified: 7, living_street: 6 };
const RANK = { trunk: 0.8, primary: 1, secondary: 1, tertiary: 1, residential: 1.15, unclassified: 1.15, living_street: 1.3 };
const segs = [];
const S = 50, grid = new Map();
for (const e of osm.elements) {
  const t = e.tags;
  if (e.type !== 'way' || !t || !DRIVE.test(t.highway || '') || t.bridge || t.tunnel || (t.layer && t.layer !== '0') || t.access === 'private') continue;
  const lanes = parseInt(t.lanes, 10);
  const w = Number.isFinite(lanes) ? lanes * 3.4 + 1.2 : ROAD_W[t.highway.replace('_link', '')] || 8;
  const pts = e.nodes.map((i) => nodes.get(i)).filter(Boolean).map((n) => proj(n.lat, n.lon));
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const s = { ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), w, o: t.oneway === 'yes', rank: RANK[t.highway.replace('_link', '')] || 1.2, name: t.name || '' };
    if (s.len < 1) continue;
    segs.push(s);
    for (let gi = Math.floor(Math.min(ax, bx) / S); gi <= Math.floor(Math.max(ax, bx) / S); gi++)
      for (let gj = Math.floor(Math.min(az, bz) / S); gj <= Math.floor(Math.max(az, bz) / S); gj++) {
        const k = gi * 100003 + gj; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
      }
  }
}
function nearRoad(x, z, R = 70) {
  let best = null, bs = Infinity;
  const seen = new Set();
  for (let gi = Math.floor((x - R) / S); gi <= Math.floor((x + R) / S); gi++)
    for (let gj = Math.floor((z - R) / S); gj <= Math.floor((z + R) / S); gj++)
      for (const s of grid.get(gi * 100003 + gj) || []) {
        if (seen.has(s)) continue; seen.add(s);
        if (s.len < 16) continue; // el retén necesita un tramo recto
        const dx = s.bx - s.ax, dz = s.bz - s.az;
        // en medio del tramo, lejos de las esquinas
        const m = Math.min(0.45, 8 / s.len);
        const t = Math.max(m, Math.min(1 - m, ((x - s.ax) * dx + (z - s.az) * dz) / (s.len * s.len)));
        const px = s.ax + dx * t, pz = s.az + dz * t, d = Math.hypot(x - px, z - pz);
        if (d > R) continue;
        const score = d * s.rank;
        if (score < bs) { bs = score; best = { s, px, pz, d }; }
      }
  return best;
}

const out = [];
const counts = { upc: 0, uvc: 0, eas: 0, pai: 0 };
for (const p of kept) {
  const o = { k: p.k, n: p.n, x: r1(p.x), z: r1(p.z), ap: p.ap ? 1 : 0, src: p.src };
  const r = p.foot ? null : nearRoad(p.x, p.z);
  if (r) {
    const { s } = r;
    const a = Math.atan2(s.bz - s.az, s.bx - s.ax);
    const nx = -Math.sin(a), nz = Math.cos(a);
    const side = Math.sign((p.x - r.px) * nx + (p.z - r.pz) * nz) || 1;
    o.r = { x: r1(r.px), z: r1(r.pz), a: Math.round(a * 1000) / 1000, w: r1(s.w), s: side, o: s.o ? 1 : 0, st: s.name };
    if (p.noReten) o.r.none = 1; // la calle queda (el juego empieza ahí), pero sin retén
    // la garita, en la vereda del lado del puesto
    o.b = { x: r1(r.px + nx * side * (s.w / 2 + 2.6)), z: r1(r.pz + nz * side * (s.w / 2 + 2.6)) };
  } else o.b = { x: o.x, z: o.z };
  counts[p.k]++;
  out.push(o);
}
writeFileSync(new URL('../public/data/police.json', import.meta.url), JSON.stringify({ posts: out }));
console.log('Puestos policiales:', out.length, counts, 'aproximados:', out.filter((p) => p.ap).length, 'sin retén:', out.filter((p) => !p.r).length);
