// Convierte los datos crudos de OpenStreetMap en chunks listos para el juego.
// Uso: node pipeline/build-chunks.mjs   (lee pipeline/raw/osm.json o osm.json.gz)
// Salida: public/data/{manifest,water,pois,aerovia,stairs,places,elevated}.json y public/data/regions/I_J.json
//
// Coordenadas locales en metros: x = este, z = sur (como Three.js con la cámara mirando al norte).
// Los edificios que OSM no tiene se rellenan de forma procedural (marcados con g:1).

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BBOX, ORIGIN, CHUNK, KEEP } from './config.mjs';
import { north3 } from './north3.mjs';
import { north4 } from './north4.mjs';
import { north5 } from './north5.mjs';
import { circo } from './circo.mjs';
import { south } from './south.mjs';
import { south2 } from './south2.mjs';
import { west } from './west.mjs';
import { coastWater } from './coast.mjs';
import { south3 } from './south3.mjs';
import { ceibos } from './ceibos.mjs';
import { costa } from './costa.mjs';
import { celeste, celesteRings } from './celeste.mjs';
import { rioja } from './bolonia.mjs';
import { samborondon } from './samborondon.mjs';
import { perimetral, perimetralNoFill } from './perimetral.mjs';
import { carga } from './carga.mjs';
import { hospitals } from './hospitals.mjs';
import { trinitaria, mangroveMask } from './trinitaria.mjs';
import { aurora, auroraRings, auroraStreets, AURORA_BOX } from './aurora.mjs';
import { lajoya, lajoyaRings, lajoyaNoFill, LAJOYA_BOX } from './lajoya.mjs';
import { villaclub, villaclubRings, villaclubNoFill, VILLACLUB_BOX } from './villaclub.mjs';
import { viadaule, viadauleRings, viadauleNoFill, laRoca, vdNewArea, CS_BOX } from './viadaule.mjs';
import { duran, duranNoFill, duranLow, duranRoofed } from './duran.mjs';
import { sauces9Fill, inSauces9 } from './sauces9.mjs';
import { mocoli, mocoliRings, mocoliNoFill, mocoliHouses } from './mocoli.mjs';
import { sambonorte, SN_SKIP_BUILDINGS } from './sambonorte.mjs';
import { nuevosamb, nuevosambNoFill } from './nuevosamb.mjs';
import { costa2, costa2Rings, costa2Fill } from './costa2.mjs';
import { noroeste, noroesteFill } from './noroeste.mjs';
import { suburbio, suburbioFill } from './suburbio.mjs';
import { duranorte, duranorteFill, dnLow } from './duranorte.mjs';
import { recreo, recreoFill } from './recreo.mjs';
import { santay, santayFill, SANTAY_ISLAND, SANTAY_BRIDGES } from './santay.mjs';
import { inMalecon, inMaleconFloor, maleconLowH, maleconTall } from './malecon-zona.mjs';
import { despejarTodo, secarAguas, huellasDeLugares } from './despejar-calles.mjs';
import { reverdecer, jardinesHechos } from './reverdecer.mjs';
import { marcarVecinas } from './veredas.mjs';

const RAW = new URL('./raw/osm.json', import.meta.url);
const RAWGZ = new URL('./raw/osm.json.gz', import.meta.url);
const OUT = new URL('../public/data/', import.meta.url);

const raw = JSON.parse(
  existsSync(RAW) ? readFileSync(RAW, 'utf8') : gunzipSync(readFileSync(RAWGZ)).toString('utf8'),
);

// ---------- utilidades ----------
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const r1 = (v) => Math.round(v * 10) / 10;

const [minX, minZ] = proj(BBOX.north, BBOX.west);
const [maxX, maxZ] = proj(BBOX.south, BBOX.east);
const MARGIN = 2;
const inBox = (x, z, m = 0) => x >= minX - m && x <= maxX + m && z >= minZ - m && z <= maxZ + m;
// zonas que se guardan (KEEP): rectángulos y círculos; afuera solo quedan el agua y los puentes
const keepZones = KEEP.map((k) => {
  if (k.r) { const [x, z] = proj(k.lat, k.lon); return { x, z, r: k.r }; }
  const [x0, z0] = proj(k.north, k.west), [x1, z1] = proj(k.south, k.east);
  return { x0, z0, x1, z1 };
});
const keep = (x, z) => keepZones.some((k) => (k.r ? Math.hypot(x - k.x, z - k.z) < k.r : x >= k.x0 && x <= k.x1 && z >= k.z0 && z <= k.z1));

// generador pseudoaleatorio determinista (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (n) => rng(n * 2654435761)();

function ringArea(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % n];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}
function centroid(r) {
  let x = 0, z = 0;
  for (const p of r) { x += p[0]; z += p[1]; }
  return [x / r.length, z / r.length];
}
function pointInRing(x, z, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// recorte Sutherland–Hodgman contra el rectángulo del mundo
function clipRing(ring) {
  const edges = [
    (p) => p[0] >= minX, (p) => p[0] <= maxX, (p) => p[1] >= minZ, (p) => p[1] <= maxZ,
  ];
  const inter = [
    (a, b) => { const t = (minX - a[0]) / (b[0] - a[0]); return [minX, a[1] + t * (b[1] - a[1])]; },
    (a, b) => { const t = (maxX - a[0]) / (b[0] - a[0]); return [maxX, a[1] + t * (b[1] - a[1])]; },
    (a, b) => { const t = (minZ - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), minZ]; },
    (a, b) => { const t = (maxZ - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), maxZ]; },
  ];
  let out = ring;
  for (let e = 0; e < 4; e++) {
    const input = out;
    out = [];
    if (!input.length) break;
    for (let i = 0; i < input.length; i++) {
      const cur = input[i], prev = input[(i + input.length - 1) % input.length];
      const cin = edges[e](cur), pin = edges[e](prev);
      if (cin) {
        if (!pin) out.push(inter[e](prev, cur));
        out.push(cur);
      } else if (pin) out.push(inter[e](prev, cur));
    }
  }
  return out;
}
const flat = (r) => r.flatMap(([x, z]) => [r1(x), r1(z)]);
const chunkKey = (x, z) => `${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`;

// ---------- índices OSM ----------
const nodes = new Map();
const ways = new Map();
const rels = [];
for (const e of raw.elements) {
  if (e.type === 'node') {
    const prev = nodes.get(e.id);
    if (!prev || e.tags) nodes.set(e.id, e);
  } else if (e.type === 'way') {
    const prev = ways.get(e.id);
    if (!prev || e.tags) ways.set(e.id, e);
  } else if (e.type === 'relation') rels.push(e);
}
const P = (id) => {
  const n = nodes.get(id);
  return n ? proj(n.lat, n.lon) : null;
};
function wayRing(w) {
  const pts = w.nodes.map(P).filter(Boolean);
  if (pts.length > 1 && w.nodes[0] === w.nodes[w.nodes.length - 1]) pts.pop();
  return pts;
}
// La Aurora: calles inventadas para las etapas que OSM deja vacías (antes de procesar calles y edificios)
const auroraSynth = auroraStreets({ ways, nodes, P, unproj: (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX], pointInRing, centroid });
console.log(`La Aurora: calles inventadas en ${auroraSynth.length} etapas — ` + auroraSynth.map((e) => `${e.name} ${e.calles} calles ${e.len} m (acceso ${e.accLen} m${e.via ? ' por ' + e.via : ''})`).join('; '));
// La Joya, Villa del Rey y sus vecinas: la misma cuadrícula para las etapas que OSM deja sin calles (pipeline/lajoya.mjs)
const lajoyaSynth = auroraStreets({ ways, nodes, P, unproj: (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX], pointInRing, centroid,
  ringsOf: (o) => lajoyaRings(o).filter((E) => E.urb !== 'paz' && E.urb !== 'torremar'), idBase: -9.2e14 });
console.log(`La Joya: calles inventadas en ${lajoyaSynth.length} etapas` + (lajoyaSynth.length ? ' — ' + lajoyaSynth.map((e) => `${e.name} ${e.calles} calles ${e.len} m`).join('; ') : ''));
// Villa Club, Casa Laguna, Vistana, Bosquira y sus vecinas: la misma cuadrícula (pipeline/villaclub.mjs)
const villaclubSynth = auroraStreets({ ways, nodes, P, unproj: (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX], pointInRing, centroid,
  ringsOf: villaclubRings, idBase: -9.3e14 });
console.log(`Villa Club: calles inventadas en ${villaclubSynth.length} etapas` + (villaclubSynth.length ? ' — ' + villaclubSynth.map((e) => `${e.name} ${e.calles} calles ${e.len} m`).join('; ') : ''));
// la Isla Mocolí y las urbanizaciones de los primeros kilómetros de la vía a Samborondón: la misma cuadrícula (pipeline/mocoli.mjs)
const mocoliSynth = auroraStreets({ ways, nodes, P, unproj: (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX], pointInRing, centroid,
  ringsOf: mocoliRings, idBase: -9.4e14 });
console.log(`Mocolí y la vía a Samborondón: calles inventadas en ${mocoliSynth.length} urbanizaciones` + (mocoliSynth.length ? ' — ' + mocoliSynth.map((e) => `${e.name} ${e.calles} calles ${e.len} m`).join('; ') : ''));
// la Vía a la Costa del km 10 al peaje de Chongón: la misma cuadrícula para las urbanizaciones sin calles (pipeline/costa2.mjs)
const costa2Synth = auroraStreets({ ways, nodes, P, unproj: (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX], pointInRing, centroid,
  ringsOf: costa2Rings, idBase: -9.5e14 });
console.log(`Vía a la Costa: calles inventadas en ${costa2Synth.length} urbanizaciones` + (costa2Synth.length ? ' — ' + costa2Synth.map((e) => `${e.name} ${e.calles} calles ${e.len} m`).join('; ') : ''));
// une los "outer" de una multipolígono en anillos cerrados
function assembleRings(wayIds) {
  const segs = wayIds.map((id) => ways.get(id)).filter((w) => w && w.nodes).map((w) => w.nodes.slice());
  const rings = [];
  while (segs.length) {
    let cur = segs.shift();
    let guard = 0;
    while (cur[0] !== cur[cur.length - 1] && guard++ < 1000) {
      const end = cur[cur.length - 1];
      const i = segs.findIndex((s) => s[0] === end || s[s.length - 1] === end);
      if (i < 0) break;
      let s = segs.splice(i, 1)[0];
      if (s[0] !== end) s = s.reverse();
      cur = cur.concat(s.slice(1));
    }
    const pts = cur.map(P).filter(Boolean);
    if (cur[0] === cur[cur.length - 1]) pts.pop();
    if (pts.length >= 3) rings.push(pts);
  }
  return rings;
}

// ---------- salida por chunk ----------
const chunks = new Map();
const getChunk = (k) => {
  let c = chunks.get(k);
  if (!c) chunks.set(k, (c = { roads: [], buildings: [], areas: [], trees: [] }));
  return c;
};

// ---------- clasificación ----------
const ROAD_W = {
  motorway: 16, trunk: 16, primary: 14, secondary: 12, tertiary: 10,
  motorway_link: 8, trunk_link: 8, primary_link: 8, secondary_link: 7, tertiary_link: 7,
  residential: 8, unclassified: 8, living_street: 6, service: 5, road: 7,
  pedestrian: 6, footway: 3, cycleway: 2.5, path: 2, steps: 3, track: 4, corridor: 2,
  runway: 45, taxiway: 18,
};
const DRIVABLE = new Set([
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link',
  'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified',
  'living_street', 'service', 'road',
]);
function areaKind(t) {
  if (t.natural === 'water' || t.waterway === 'riverbank' || t.leisure === 'swimming_pool') return 'water';
  if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
  if (['park', 'garden', 'playground', 'dog_park', 'nature_reserve'].includes(t.leisure)) return 'park';
  if (['grass', 'village_green', 'recreation_ground', 'meadow', 'flowerbed', 'cemetery'].includes(t.landuse)) return 'park';
  if (['grassland', 'scrub', 'heath'].includes(t.natural)) return 'park';
  if (['pitch', 'track', 'stadium', 'sports_centre'].includes(t.leisure)) return 'pitch';
  if (t.place === 'square' || (t.highway === 'pedestrian') || t.amenity === 'marketplace') return 'plaza';
  if (t.man_made === 'pier') return 'pier';
  if (t.amenity === 'parking') return 'parking';
  if (t.aeroway === 'apron') return 'apron';
  if (t.aeroway === 'aerodrome') return 'airfield';
  if (t.landuse === 'retail' && t.name && MALL_RE.test(t.name)) return 'parking';
  if (['school', 'university', 'college'].includes(t.amenity)) return 'campus';
  if (t.landuse === 'retail' && t.name && PLAZA_RE.test(t.name)) return 'plaza';
  return null;
}
const AREA_ORDER = { airfield: 0.5, campus: 1.5, wood: 1, park: 2, pitch: 3, parking: 3, apron: 3.5, plaza: 4, pier: 5, water: 0 };
const eduType = (t) => (t.amenity === 'university' || t.amenity === 'college' || t.building === 'university' || t.building === 'college' ? 'un' : 'sc');
// nombres con los que la gente conoce algunos colegios (el del mapa va igual en el letrero chico)
const CAMPUS_NAMES = {
  35577311: 'Colegio Guayaquil',
  35425522: 'Colegio Técnico Simón Bolívar',
  46146418: 'Colegio Aguirre Abad',
  52493221: 'Colegio Rita Lecumberri',
  393910467: 'Colegio Vicente Rocafuerte',
  // el lote de canchas y piscinas que Wikimapia marca como el club de Difare (OSM: sede del Liceo San Francisco de Asís)
  1524094743: 'Club Deportivo Difare',
  52493220: 'Colegio Ati II Pillahuazo',
  35693206: 'Academia Naval Guayaquil',
  430872028: 'Colegio Teniente Hugo Ortiz',
};
const fixName = (n) => n && n.replace(/T[ée]cnologico/g, 'Tecnológico').replace(/Ciecias/g, 'Ciencias').replace(/\s+/g, ' ').trim();
const areaName = (id, t) => {
  if (/Malec[oó]n del Salado/i.test(t.wikipedia || '')) return 'Malecón del Salado';
  return CAMPUS_NAMES[id] || fixName(t.name);
};
const campusRings = []; // {ring, e, n, x0..z1}
// centros comerciales y el terminal: su terreno es parqueadero y el edificio lo pone el juego
const MALL_RE = /^(San Marino|Mall del Sol|Terminal Terrestre de Guayaquil)/i;
// plazas comerciales y el mercado del norte: piso de plaza, sin relleno ni árboles (los locales los pone el juego)
const PLAZA_RE = /^(Garzocentro|CC\. Plaza Mayor|Mercado Municipal - Sauces 9)/i;

// zonas especiales
const LAS_PENAS = proj(-2.1818, -79.8762);
const nearPenas = (x, z) => Math.hypot(x - LAS_PENAS[0], z - LAS_PENAS[1]) < 260;

// ---------- áreas ----------
const water = [];
const occAreas = []; // para la grilla de ocupación
const OWN_POOLS = new Set([613152854, 157026776, 880321089]);
// las islas del río que el juego ya pisa: en OSM son anillos interiores del polígono del río. El agua del juego es un
// solo anillo por polígono, así que la isla entra como un agujero unido a la orilla por un corte de ancho cero
// (w.k: los lados del corte, que no son orilla). La Isla Mocolí, dentro del Río Babahoyo, y la Isla Santay, dentro del
// Guayas (pipeline/santay.mjs).
const ISLANDS = new Set([33774386, SANTAY_ISLAND]);
function keyhole(c, h) {
  // la isla en el sentido contrario al del río (así el relleno «nonzero» del mapa también la deja en blanco)
  if (Math.sign(ringArea(c)) === Math.sign(ringArea(h))) h = h.slice().reverse();
  let best = Infinity, bi = 0, bj = 0;
  for (let i = 0; i < c.length; i++) for (let j = 0; j < h.length; j++) {
    const d = Math.hypot(c[i][0] - h[j][0], c[i][1] - h[j][1]);
    if (d < best) { best = d; bi = i; bj = j; }
  }
  const out = [...c.slice(0, bi + 1), ...h.slice(bj), ...h.slice(0, bj + 1), ...c.slice(bi)];
  return { ring: out, slit: [c[bi], h[bj]] };
}
function addArea(kind, ring, name, edu, holes) {
  let c = clipRing(ring);
  if (c.length < 3) return;
  const slits = [];
  if (kind === 'water' && holes) for (const h of holes) {
    if (h.length < 3 || !pointInRing(...centroid(h), c)) continue;
    const k = keyhole(c, h);
    c = k.ring;
    slits.push(k.slit);
  }
  const a = Math.abs(ringArea(c));
  if (a < 4) return;
  if (kind !== 'water' && !keep(...centroid(c))) return;
  if (kind === 'water') {
    const w = { p: flat(c), n: name || undefined };
    if (slits.length) {
      // los lados del corte: los dos que unen, en un sentido y en el otro, la orilla con la isla
      const same = (x, z, q) => Math.abs(x - r1(q[0])) < 0.05 && Math.abs(z - r1(q[1])) < 0.05;
      const n = w.p.length / 2, k = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = w.p[i * 2], az = w.p[i * 2 + 1], bx = w.p[j * 2], bz = w.p[j * 2 + 1];
        for (const [a, b] of slits) if ((same(ax, az, a) && same(bx, bz, b)) || (same(ax, az, b) && same(bx, bz, a))) k.push(i);
      }
      w.k = k;
    }
    water.push(w);
  } else {
    // el área se guarda en todos los chunks que toca (m:1 en el chunk de su centroide),
    // así el terreno de los cerros puede pintarse aunque el área venga de un chunk vecino
    const [cx, cz] = centroid(c);
    const main = chunkKey(cx, cz);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of c) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const fp = flat(c);
    for (let i = Math.floor(x0 / CHUNK); i <= Math.floor(x1 / CHUNK); i++) {
      for (let j = Math.floor(z0 / CHUNK); j <= Math.floor(z1 / CHUNK); j++) {
        const k = `${i}_${j}`;
        getChunk(k).areas.push({ k: kind, p: fp, n: name || undefined, o: AREA_ORDER[kind], m: k === main ? 1 : undefined, e: edu });
      }
    }
    if (kind === 'campus') campusRings.push({ ring: c, e: edu, n: name, x0, z0, x1, z1, a, fp });
  }
  occAreas.push({ kind, ring: c, bare: !!(name && PLAZA_RE.test(name)) });
}
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  if (t.building) continue;
  if (t.highway && t.highway !== 'pedestrian') continue;
  if (t.highway === 'pedestrian' && t.area !== 'yes') continue;
  // las piscinas de la Coviem, los 4 Mosqueteros y Viernes Santo las arma src/trinitaria.js (con su borde y su agua)
  if (OWN_POOLS.has(w.id)) { occAreas.push({ kind: 'pool', ring: wayRing(w), bare: true }); continue; }
  const k = areaKind(t);
  if (k) addArea(k, wayRing(w), areaName(w.id, t), k === 'campus' ? eduType(t) : undefined);
}
for (const r of rels) {
  const t = r.tags || {};
  if (t.type !== 'multipolygon' || t.building) continue;
  const k = areaKind(t);
  if (!k) continue;
  const outers = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref);
  const islands = k === 'water' ? r.members.filter((m) => m.type === 'way' && m.role === 'inner' && ISLANDS.has(m.ref)).map((m) => m.ref) : [];
  const holes = islands.length ? assembleRings(islands).map(clipRing) : null;
  for (const ring of assembleRings(outers)) addArea(k, ring, areaName(r.id, t), k === 'campus' ? eduType(t) : undefined, holes);
}
// el agua del sur (Trinitaria, el Puerto Marítimo y el Guasmo Sur): en OSM es línea de costa, no polígono
for (const box of [
  { south: -2.2950, west: -79.9400, north: -2.2550, east: -79.8668 },
  { south: -2.2550, west: -79.9400, north: -2.2030, east: -79.8900 },
  // al oeste de la Trinitaria: los ramales del Estero Salado entre manglares, por donde pasa la Perimetral
  { south: -2.2950, west: -79.9700, north: -2.2030, east: -79.9400 },
]) {
  for (const w of coastWater({ ways, P, proj, box })) {
    water.push({ p: flat(w.p), b: w.b });
    occAreas.push({ kind: 'water', ring: w.p, bare: false });
  }
}
const inCampus = (x, z) => {
  let best = null;
  for (const c of campusRings) {
    if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1 || !pointInRing(x, z, c.ring)) continue;
    if (!best || c.a < best.a) best = c; // el más chico (una facultad dentro de la ciudadela)
  }
  return best;
};
// un campus dentro de otro más grande no lleva cerca propia (las facultades de la ciudadela)
for (const c of campusRings) {
  const [cx, cz] = centroid(c.ring);
  const outer = campusRings.find((o) => o !== c && o.a > c.a && cx > o.x0 && cx < o.x1 && cz > o.z0 && cz < o.z1 && pointInRing(cx, cz, o.ring));
  if (!outer) continue;
  for (const ch of chunks.values()) for (const a of ch.areas) if (a.p === c.fp) a.i = 1;
}

// ---------- pasos a desnivel ----------
// Un puente que cruza otra calle (no el estero) se eleva; las rampas se arman sobre las vías que llegan a él.
// (Va antes que las calles: los carriles laterales pegados a un paso se apartan de él antes de armarlas.)
const overpasses = [];
const ovInfo = new Map(); // paso -> { c0, c1: primera y última calle que cruza por debajo (distancia en p), lanes, wtag }
{
  const isBridge = (t) => t && t.bridge && t.bridge !== 'no';
  const driveWay = (w) => w.tags && DRIVABLE.has(w.tags.highway) && w.nodes && !(w.tags.tunnel && w.tags.tunnel !== 'no') && w.tags.area !== 'yes';
  const inWaterPt = (x, z) => water.some((wa) => { const r = []; for (let i = 0; i < wa.p.length; i += 2) r.push([wa.p[i], wa.p[i + 1]]); return pointInRing(x, z, r); });
  const waterRings = water.map((wa) => { const r = []; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < wa.p.length; i += 2) { r.push([wa.p[i], wa.p[i + 1]]); x0 = Math.min(x0, wa.p[i]); x1 = Math.max(x1, wa.p[i]); z0 = Math.min(z0, wa.p[i + 1]); z1 = Math.max(z1, wa.p[i + 1]); } return { r, x0, z0, x1, z1 }; });
  const wet = (x, z) => waterRings.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && pointInRing(x, z, w.r));
  void inWaterPt;
  const cross = (a, b, c, d) => {
    const d1 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const d2 = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const d3 = (d[0] - c[0]) * (a[1] - c[1]) - (d[1] - c[1]) * (a[0] - c[0]);
    const d4 = (d[0] - c[0]) * (b[1] - c[1]) - (d[1] - c[1]) * (b[0] - c[0]);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  // índice de las calles a nivel
  const SGI = 40, gridSeg = new Map();
  const bridgeIds = new Set();
  for (const w of ways.values()) if (driveWay(w) && isBridge(w.tags)) bridgeIds.add(w.id);
  for (const w of ways.values()) {
    if (!w.tags || !w.nodes || bridgeIds.has(w.id)) continue;
    const t = w.tags;
    if (!(DRIVABLE.has(t.highway) || t.railway)) continue;
    if (t.tunnel && t.tunnel !== 'no') continue;
    const pts = w.nodes.map(P);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (!a || !b) continue;
      const k = Math.floor((a[0] + b[0]) / 2 / SGI) * 100003 + Math.floor((a[1] + b[1]) / 2 / SGI);
      if (!gridSeg.has(k)) gridSeg.set(k, []);
      gridSeg.get(k).push([a, b, w.nodes[i], w.nodes[i + 1]]);
    }
  }
  // en qué punto del tramo a-b (0..1) pasa por encima de cada calle o riel
  const crossingsAt = (a, b, ida, idb) => {
    const out = [];
    const i0 = Math.floor(Math.min(a[0], b[0]) / SGI) - 1, i1 = Math.floor(Math.max(a[0], b[0]) / SGI) + 1;
    const j0 = Math.floor(Math.min(a[1], b[1]) / SGI) - 1, j1 = Math.floor(Math.max(a[1], b[1]) / SGI) + 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const [c, d, idc, idd] of gridSeg.get(i * 100003 + j) || []) {
      if (idc === ida || idc === idb || idd === ida || idd === idb) continue;
      if (!cross(a, b, c, d)) continue;
      const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
      if (Math.abs(den) > 1e-9) out.push(((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den);
    }
    return out;
  };
  const crossesRoad = (a, b, ida, idb) => {
    const i0 = Math.floor(Math.min(a[0], b[0]) / SGI) - 1, i1 = Math.floor(Math.max(a[0], b[0]) / SGI) + 1;
    const j0 = Math.floor(Math.min(a[1], b[1]) / SGI) - 1, j1 = Math.floor(Math.max(a[1], b[1]) / SGI) + 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const [c, d, idc, idd] of gridSeg.get(i * 100003 + j) || []) {
      if (idc === ida || idc === idb || idd === ida || idd === idb) continue;
      if (cross(a, b, c, d)) return true;
    }
    return false;
  };
  const good = new Map();
  for (const id of bridgeIds) {
    const w = ways.get(id);
    const pts = w.nodes.map(P);
    if (pts.some((p) => !p) || !pts.some(([x, z]) => inBox(x, z))) continue;
    let over = false, wetN = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      if (crossesRoad(pts[i], pts[i + 1], w.nodes[i], w.nodes[i + 1])) over = true;
      if (wet((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)) wetN++;
    }
    if (!wetN) { good.set(id, w); if (over) w.over = true; }
  }
  // une tramos de puente consecutivos (en el sentido de la vía)
  const byFirst = new Map();
  for (const w of good.values()) { const f = w.nodes[0]; if (!byFirst.has(f)) byFirst.set(f, []); byFirst.get(f).push(w); }
  const hasPrev = new Set();
  for (const w of good.values()) for (const n of byFirst.get(w.nodes[w.nodes.length - 1]) || []) if (n !== w && (n.tags.name || '') === (w.tags.name || '')) hasPrev.add(n.id);
  const used = new Set();
  const dir = (pts, atEnd) => { const n = pts.length; const [a, b] = atEnd ? [pts[n - 2], pts[n - 1]] : [pts[1], pts[0]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const byNode = new Map();
  for (const w of ways.values()) if (driveWay(w) && !bridgeIds.has(w.id)) for (const nid of [w.nodes[0], w.nodes[w.nodes.length - 1]]) { if (!byNode.has(nid)) byNode.set(nid, []); byNode.get(nid).push(w); }
  // camina hasta RAMP metros por la vía que sigue más derecho desde el nodo
  const RAMP = 60;
  function extend(nodeId, d, name) {
    const out = [];
    let cur = nodeId, cd = d, left = RAMP, guard = 0;
    while (left > 0 && guard++ < 6) {
      let best = null, bs = 0.55;
      for (const w of byNode.get(cur) || []) {
        const ids = w.nodes[0] === cur ? w.nodes : w.nodes.slice().reverse();
        const p = ids.map(P);
        if (p.some((q) => !q) || p.length < 2) continue;
        const l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1;
        let sc = ((p[1][0] - p[0][0]) * cd[0] + (p[1][1] - p[0][1]) * cd[1]) / l;
        if ((w.tags.name || '') === name) sc += 0.2;
        if (sc > bs) { bs = sc; best = { ids, p }; }
      }
      if (!best) break;
      let i = 1;
      for (; i < best.p.length && left > 0; i++) {
        const a = best.p[i - 1], b = best.p[i];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l >= left) { out.push([a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l]); left = 0; break; }
        out.push(b); left -= l;
      }
      if (left <= 0 || i < best.p.length) break;
      cur = best.ids[best.ids.length - 1];
      cd = dir(best.p, true);
    }
    return out;
  }
  for (const w0 of good.values()) {
    if (used.has(w0.id) || hasPrev.has(w0.id)) continue;
    const chain = [w0];
    used.add(w0.id);
    for (let w = w0, guard = 0; guard < 20; guard++) {
      const nx = (byFirst.get(w.nodes[w.nodes.length - 1]) || []).find((n) => !used.has(n.id) && (n.tags.name || '') === (w0.tags.name || ''));
      if (!nx) break;
      chain.push(nx); used.add(nx.id); w = nx;
    }
    let ids = [];
    for (const w of chain) ids = ids.length ? ids.concat(w.nodes.slice(1)) : w.nodes.slice();
    const mid = ids.map(P);
    let span = 0;
    for (let i = 1; i < mid.length; i++) span += Math.hypot(mid[i][0] - mid[i - 1][0], mid[i][1] - mid[i - 1][1]);
    if (span < 15 || !chain.some((w) => w.over)) continue;
    const name = w0.tags.name || '';
    const before = extend(ids[0], dir(mid, false), name).reverse();
    const after = extend(ids[ids.length - 1], dir(mid, true), name);
    const pts = [...before, ...mid, ...after];
    let s0 = 0;
    for (let i = 1; i <= before.length; i++) s0 += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const layer = Math.max(1, Math.min(2, parseInt(w0.tags.layer, 10) || 1));
    const t0 = w0.tags;
    const lanes = parseInt(t0.lanes, 10);
    const width = Number.isFinite(lanes) ? lanes * 3.4 + 1.2 : ROAD_W[t0.highway] || 8;
    const ov = {
      n: name || undefined, w: r1(Math.min(16, width)), H: layer * 6.5, o: t0.oneway === 'yes' ? 1 : undefined,
      s0: r1(s0), s1: r1(s0 + span), p: flat(pts.map((q) => [r1(q[0]), r1(q[1])])),
    };
    overpasses.push(ov);
    // cruces por debajo, medidos a lo largo del paso
    let c0 = Infinity, c1 = -Infinity, acc = s0;
    for (let i = 0; i < mid.length - 1; i++) {
      const l = Math.hypot(mid[i + 1][0] - mid[i][0], mid[i + 1][1] - mid[i][1]);
      for (const t of crossingsAt(mid[i], mid[i + 1], ids[i], ids[i + 1])) { c0 = Math.min(c0, acc + t * l); c1 = Math.max(c1, acc + t * l); }
      acc += l;
    }
    ovInfo.set(ov, { c0, c1, lanes: Number.isFinite(lanes) ? lanes : 0, wids: new Set(chain.map((w) => w.id)), oneway: t0.oneway === 'yes' });
  }
}


// ---------- carriles laterales pegados a un paso a desnivel ----------
// En OSM el carril lateral que pasa junto a un paso elevado suele estar dibujado a 3–7 m del eje del puente
// (casi debajo del tablero). Con el tablero y la calzada a su ancho real no caben uno junto al otro: el paso tapaba
// los laterales y la rampa quedaba encima de ellos. Aquí se apartan esos nodos hasta dejar el lateral al costado.
let lateralMoved = 0;
{
  const BAR = 1.0, LAT_W = 6, TAPER = 30;
  const unproj = (x, z) => [ORIGIN.lat - z / KZ, ORIGIN.lon + x / KX];
  const geo = overpasses.map((ov) => {
    const pts = []; for (let i = 0; i < ov.p.length; i += 2) pts.push([ov.p[i], ov.p[i + 1]]);
    const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const info = ovInfo.get(ov);
    const w = Math.min(ov.w, info.lanes >= 3 ? info.lanes * 3 + 0.8 : info.lanes === 1 ? 4.6 : 7);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { ov, pts, s, L: s[s.length - 1], T: w / 2 + BAR + LAT_W / 2, x0: x0 - 12, z0: z0 - 12, x1: x1 + 12, z1: z1 + 12 };
  });
  // punto más cercano del eje de un paso: distancia, lado, tangente y posición a lo largo
  const nearest = (g, x, z) => {
    let best = null;
    for (let i = 1; i < g.pts.length; i++) {
      const a = g.pts[i - 1], b = g.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = g.s[i] - g.s[i - 1];
      if (l < 0.5) continue;
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l);
      if (t < 0 || t > 1) continue;
      const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { d, px, pz, ux: dx / l, uz: dz / l, s: g.s[i - 1] + l * t };
    }
    return best;
  };
  const bridgeNodes = new Set();
  for (const info of ovInfo.values()) for (const id of info.wids) for (const nid of ways.get(id).nodes) bridgeNodes.add(nid);
  const move = new Map(); // nodo -> [x, z] nuevo
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !w.nodes || !DRIVABLE.has(t.highway) || t.area === 'yes') continue;
    if ((t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no')) continue;
    const pts = w.nodes.map(P);
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (!q || bridgeNodes.has(w.nodes[i]) || move.has(w.nodes[i])) continue;
      // dirección de la vía en este nodo
      const A = pts[Math.max(0, i - 1)], B = pts[Math.min(pts.length - 1, i + 1)];
      if (!A || !B) continue;
      const wl = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (wl < 1) continue;
      let hit = null, close = 0;
      for (const g of geo) {
        if (q[0] < g.x0 || q[0] > g.x1 || q[1] < g.z0 || q[1] > g.z1) continue;
        const n = nearest(g, q[0], q[1]);
        if (!n || n.d >= g.T) continue;
        close++;
        if (n.d < 2.5) { hit = null; close = 9; break; } // es la misma vía que sube a la rampa
        if (Math.abs(((B[0] - A[0]) * n.ux + (B[1] - A[1]) * n.uz) / wl) < 0.9) continue; // la que cruza no se toca
        hit = { g, n };
      }
      if (!hit || close !== 1) continue; // entre dos tableros no hay hacia dónde apartarlo
      const { g, n } = hit;
      // en las puntas del paso el corrimiento entra de a poco
      const k = Math.min(1, Math.min(n.s, g.L - n.s) / TAPER);
      const to = n.d + (g.T - n.d) * k;
      if (to - n.d < 0.3) continue;
      move.set(w.nodes[i], [n.px + ((q[0] - n.px) / n.d) * to, n.pz + ((q[1] - n.pz) / n.d) * to]);
    }
  }
  for (const [id, [x, z]] of move) { const n = nodes.get(id); [n.lat, n.lon] = unproj(x, z); }
  lateralMoved = move.size;
}

// ---------- calles ----------
const roadSegs = []; // para la grilla
const wayRoads = new Map(); // id de la vía -> sus tramos en los chunks (para marcar los pasos elevados)
const tunnels = [];
const duRoofed = duranRoofed({ ways, wayRing, pointInRing });
for (const w of ways.values()) {
  const t = w.tags;
  if (!t) continue;
  const type = t.highway || (t.aeroway === 'runway' || t.aeroway === 'taxiway' ? t.aeroway : null);
  if (!type || !(type in ROAD_W)) continue;
  if (t.area === 'yes') continue;
  const width = t.width && !isNaN(parseFloat(t.width)) ? Math.min(type === 'runway' ? 60 : 30, parseFloat(t.width)) : ROAD_W[type];
  const drive = DRIVABLE.has(type);
  const pts = w.nodes.map(P);
  // los pasillos y calles de servicio dentro de los mercados y el Municipio de Durán (sólidos): fuera
  if (duRoofed(pts.filter(Boolean), type)) continue;
  const tunnel = t.tunnel && t.tunnel !== 'no';
  if (tunnel) {
    // solo los túneles de verdad (los del cerro); van al grafo para el tráfico pero el juego los dibuja aparte
    const p = pts.filter(Boolean);
    let len = 0;
    for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (!drive || len < 150 || !p.some(([x, z]) => inBox(x, z))) continue;
    const lanes = parseInt(t.lanes, 10);
    const tw = Number.isFinite(lanes) ? lanes * 3.5 + 1 : width;
    tunnels.push({ n: t.name || 'Túnel', w: tw, p: flat(p.map((q) => [r1(q[0]), r1(q[1])])) });
    for (let i = 0; i < p.length - 1; i++) {
      const k = chunkKey((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      getChunk(k).roads.push({ t: type, w: tw, p: [r1(p[i][0]), r1(p[i][1]), r1(p[i + 1][0]), r1(p[i + 1][1])], n: t.name || undefined, o: t.oneway === 'yes' ? 1 : undefined, u: 1 });
    }
    continue;
  }
  // un puente fuera de las zonas se guarda solo si alguno de sus extremos toca una zona
  const wayKept = pts.some((q) => q && keep(q[0], q[1]));
  let cur = null, curKey = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (!a || !b) { cur = null; continue; }
    if (!inBox(a[0], a[1], 40) && !inBox(b[0], b[1], 40)) { cur = null; continue; }
    const isBridge = !!(t.bridge && t.bridge !== 'no');
    if (isBridge ? !wayKept : !keep(a[0], a[1]) && !keep(b[0], b[1])) { cur = null; continue; }
    roadSegs.push({ a, b, w: width, drive, type, name: t.name || '', bridge: isBridge, wid: w.id, one: t.oneway === 'yes' && !t.junction, rec: null, lanes: parseInt(t.lanes, 10) || 0, wtag: !!(t.width && !isNaN(parseFloat(t.width))) });
    const k = chunkKey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if (cur && k === curKey) { cur.p.push(r1(b[0]), r1(b[1])); roadSegs[roadSegs.length - 1].rec = cur; }
    else {
      cur = {
        t: type, w: width, p: [r1(a[0]), r1(a[1]), r1(b[0]), r1(b[1])],
        n: type === 'runway' ? undefined : t.name || undefined, o: t.oneway === 'yes' || t.junction === 'roundabout' ? 1 : undefined,
        b: t.bridge && t.bridge !== 'no' ? 1 : undefined,
        // los puentes peatonales de la Isla Santay: world.js les pone baranda y pilas como a los de carros
        pb: SANTAY_BRIDGES.includes(w.id) ? 1 : undefined,
      };
      curKey = k;
      getChunk(k).roads.push(cur);
      roadSegs[roadSegs.length - 1].rec = cur;
      if (!wayRoads.has(w.id)) wayRoads.set(w.id, []);
      wayRoads.get(w.id).push(cur);
    }
  }
}

// los tramos de puente de cada paso a desnivel no se dibujan a nivel
for (const info of ovInfo.values()) for (const id of info.wids) for (const r of wayRoads.get(id) || []) r.e = 1;

// ---------- edificios OSM ----------
const PALETTE = ['#e9e4d8', '#f1ede4', '#d9d4c7', '#c9c6bd', '#efe3c2', '#dfe7ec', '#e8d3c3', '#cfd8d2', '#f3efe9', '#bfc4c9', '#e6dccb', '#d4cbbb'];
const VIVID = ['#f2c14e', '#f78154', '#4d9de0', '#3bb273', '#e15554', '#7768ae', '#2ec4b6', '#ff9f1c', '#e84a8a', '#58b4ae', '#ffd166', '#ef476f'];
const ROOFS = ['#8c8c8c', '#a39b8f', '#7d7a74', '#b5aea2', '#9a8f80', '#6f7a80'];
function parseH(v) {
  if (!v) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}
const buildingsAll = [];
// iglesias marcadas como punto dentro de un edificio sin etiqueta
const worship = [];
for (const n of nodes.values()) {
  const t = n.tags;
  if (!t || t.amenity !== 'place_of_worship' || (t.religion && t.religion !== 'christian')) continue;
  const [x, z] = proj(n.lat, n.lon);
  if (inBox(x, z)) worship.push({ x, z, n: t.name });
}
const CHURCH = new Set(['church', 'cathedral', 'chapel', 'basilica', 'temple']);
// edificios que el juego modela a mano: el contorno viene del mapa aunque no sea un "building"
const LANDMARKS = {
  35405074: { n: 'Palacio Municipal de Guayaquil', k: 'pm', h: 21 },
  35405075: { n: 'Universidad de las Artes (antigua Gobernación)', k: 'gb', h: 19 },
  431224633: { n: 'Edificio El Telégrafo', k: 'tg', h: 26 },
};
const landmarkRings = [];
function underLandmark(cx, cz) { return landmarkRings.some((r) => pointInRing(cx, cz, r)); }
function addBuilding(id, t, ring) {
  if (ring.length < 3) return;
  if (!ring.every(([x, z]) => inBox(x, z, 60))) return;
  let a = ringArea(ring);
  if (Math.abs(a) < 8) return;
  if (a < 0) ring = ring.slice().reverse();
  a = Math.abs(a);
  const [cx, cz] = centroid(ring);
  if (!inBox(cx, cz) || !keep(cx, cz)) return;
  const LM = LANDMARKS[id];
  if (!LM && underLandmark(cx, cz)) return;
  // la cubierta del peaje de Samborondón la dibuja src/sambonorte.js (OSM la tiene como edificio sobre los carriles)
  if (SN_SKIP_BUILDINGS.has(id)) return;
  const R = rng(id);
  const penas = nearPenas(cx, cz);
  let h = parseH(t.height);
  if (h == null) {
    const lv = parseH(t['building:levels']);
    if (lv != null) h = lv * 3.2 + 1;
  }
  const kind = t.building;
  if (h == null) {
    if (kind === 'roof') h = 5;
    else if (t.leisure === 'bleachers' || kind === 'grandstand') h = 4.5;
    else if (kind === 'stadium') h = 16;
    else if (kind === 'sports_hall' || t.leisure === 'sports_centre' || t.leisure === 'sports_hall') h = 10;
    else if (kind === 'cathedral') h = 32;
    else if (kind === 'church' || t.amenity === 'place_of_worship') h = 16;
    else if (kind === 'house' || kind === 'hut' || kind === 'shed' || kind === 'kiosk') h = 3.2 * (1 + Math.floor(R() * 2)) + 1;
    else if (penas) h = 3.2 * (2 + Math.floor(R() * 2)) + 1;
    else if (a < 120) h = 3.2 * (2 + Math.floor(R() * 3)) + 1;
    else if (a < 500) h = 3.2 * (3 + Math.floor(R() * 5)) + 1;
    else if (a < 2000) h = 3.2 * (4 + Math.floor(R() * 7)) + 1;
    else h = 3.2 * (3 + Math.floor(R() * 4)) + 1;
  }
  // en el Malecón 2000 los edificios de OSM sin altura son pabellones bajos, salvo el cine (pipeline/malecon-zona.mjs)
  if (!maleconTall(t.name) && t.amenity !== 'cinema' && kind !== 'roof' && parseH(t.height) == null && parseH(t['building:levels']) == null && inMaleconFloor(cx, cz)) h = maleconLowH(a);
  h = Math.max(3, Math.min(160, h));
  let col = t['building:colour'];
  if (!col || !/^#?[0-9a-f]{6}$/i.test(col)) col = (penas ? VIVID : PALETTE)[Math.floor(R() * (penas ? VIVID.length : PALETTE.length))];
  else if (col[0] !== '#') col = '#' + col;
  // tipo: iglesia, universidad o colegio (el juego les da otra arquitectura)
  let k, name = fixName(t.name);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const wn = worship.find((w) => w.x > x0 && w.x < x1 && w.z > z0 && w.z < z1 && pointInRing(w.x, w.z, ring));
  if (CHURCH.has(kind) || t.amenity === 'place_of_worship' || wn) { k = 'ch'; if (!name && wn) name = wn.n; }
  else if (['university', 'college'].includes(kind) || ['university', 'college'].includes(t.amenity)) k = 'un';
  else if (kind === 'school' || t.amenity === 'school') k = 'sc';
  else if (kind !== 'house' && kind !== 'roof' && a > 60) { const c = inCampus(cx, cz); if (c) k = c.e; }
  if (k === 'ch' && parseH(t.height) == null && parseH(t['building:levels']) == null) h = Math.max(h, a > 900 ? 18 : 12);
  if (LM) { name = LM.n; k = LM.k; h = LM.h; landmarkRings.push(ring); }
  const b = {
    h: r1(h), c: col, rc: ROOFS[Math.floor(R() * ROOFS.length)], p: flat(ring),
    n: name || undefined, r: kind === 'roof' ? 1 : undefined, k,
  };
  getChunk(chunkKey(cx, cz)).buildings.push(b);
  buildingsAll.push(ring);
}
// primero los modelados a mano, para que lo que queda debajo no se dibuje
for (const id of Object.keys(LANDMARKS)) {
  const w = ways.get(Number(id));
  if (w && w.nodes) addBuilding(w.id, w.tags, wayRing(w));
}
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !t.building || LANDMARKS[w.id] || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  addBuilding(w.id, t, wayRing(w));
}
for (const r of rels) {
  const t = r.tags || {};
  if (t.type !== 'multipolygon' || !t.building) continue;
  const outers = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref);
  for (const ring of assembleRings(outers)) addBuilding(r.id, t, ring);
}
const osmBuildings = buildingsAll.length;

// ---------- grilla de ocupación (2 m) para rellenar manzanas ----------
const CELL = 2;
const GW = Math.ceil((maxX - minX) / CELL) + 1;
const GH = Math.ceil((maxZ - minZ) / CELL) + 1;
const grid = new Uint8Array(GW * GH); // 0 libre, 1 calle, 2 área, 3 edificio, 4 agua
const gi = (x, z) => {
  const i = Math.floor((x - minX) / CELL), j = Math.floor((z - minZ) / CELL);
  return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i;
};
function fillRing(ring, v) {
  // relleno por filas (scanline): por cada fila de celdas se cruzan los lados del polígono con el
  // centro de la fila y se pintan los tramos de adentro. Da lo mismo que probar celda por celda
  // con pointInRing, pero no se demora con polígonos enormes (el río).
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const n = ring.length, xs = [];
  const sx0 = Math.max(minX, x0), sx1 = Math.min(maxX, x1);
  for (let z = Math.max(minZ, z0); z <= Math.min(maxZ, z1); z += CELL) {
    const zc = z + CELL / 2;
    xs.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const zi = ring[i][1], zj = ring[j][1];
      if (zi > zc !== zj > zc) xs.push(((ring[j][0] - ring[i][0]) * (zc - zi)) / (zj - zi) + ring[i][0]);
    }
    if (!xs.length) continue;
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      // celdas con el centro (x + CELL/2) entre xs[k] y xs[k+1], recorriendo la misma rejilla que antes
      const a = xs[k], b = xs[k + 1];
      let x = sx0 + Math.max(0, Math.ceil((a - CELL / 2 - sx0) / CELL)) * CELL;
      for (; x <= sx1 && x + CELL / 2 < b; x += CELL) {
        if (x + CELL / 2 <= a) continue;
        const i = gi(x, z);
        if (i >= 0 && grid[i] < v) grid[i] = v;
      }
    }
  }
}
function fillSeg(a, b, half, v) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return;
  const ux = dx / len, uz = dz / len;
  for (let s = -half; s <= len + half; s += CELL * 0.5) {
    for (let o = -half; o <= half; o += CELL * 0.5) {
      const x = a[0] + ux * s - uz * o, z = a[1] + uz * s + ux * o;
      const i = gi(x, z);
      if (i >= 0 && grid[i] < v) grid[i] = v;
    }
  }
}
for (const s of roadSegs) fillSeg(s.a, s.b, s.w / 2 + (s.drive ? 1.2 : 0.3), 1);
for (const a of occAreas) fillRing(a.ring, a.kind === 'water' || a.kind === 'pool' ? 4 : 2);
for (const b of buildingsAll) fillRing(b, 3);
// La Aurora: los muros de las etapas de Villa Italia y La Rioja se calculan aquí, antes del relleno de casas,
// para que ninguna casa quede montada sobre un muro
const auroraEtapas = auroraRings({ ways, wayRing });
const auroraData = aurora({ rings: auroraEtapas, ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1 });
for (const e of auroraData.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
// La Joya, Villa del Rey, Bali, El Condado, Plaza Madeira, Vicrieel, el colegio Torremar y el Parque de la Paz: sus muros
const lajoyaWalls = aurora({ rings: lajoyaRings({ ways, wayRing }), ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras: false });
for (const e of lajoyaWalls.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
// Ciudad Celeste: el muro de cada etapa y sus entradas (pipeline/celeste.mjs → src/celeste.js), antes del relleno de casas
const celesteWalls = aurora({ rings: celesteRings({ ways, wayRing }), ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras: false });
for (const e of celesteWalls.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
const villaclubWalls = aurora({ rings: villaclubRings({ ways, wayRing }), ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras: false });
for (const e of villaclubWalls.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
// la vía a Daule del km 17 al 24: los muros de las etapas de Ciudad Santiago y el recuadro de La Roca, que OSM no tiene
// (pipeline/viadaule.mjs)
const viadauleWalls = aurora({ rings: viadauleRings({ ways, wayRing }), ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras: false });
for (const e of viadauleWalls.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
// la Isla Mocolí y las urbanizaciones de los primeros kilómetros de la vía a Samborondón: sus muros (pipeline/mocoli.mjs)
const mocoliEtapas = mocoliRings({ ways, wayRing });
const mocoliWalls = aurora({ rings: mocoliEtapas, ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras: false });
for (const e of mocoliWalls.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
const moHouses = mocoliHouses(mocoliEtapas, pointInRing);
// la Vía a la Costa del km 10 al peaje de Chongón: los muros de sus urbanizaciones (pipeline/costa2.mjs)
const costa2Walls = aurora({ rings: costa2Rings({ ways, wayRing }), ways, wayRing, proj, flat, centroid, pointInRing, roadSegs, r1, extras: false });
for (const e of costa2Walls.etapas) for (let i = 0; i + 3 < e.w.length; i += 4) fillSeg([e.w[i], e.w[i + 1]], [e.w[i + 2], e.w[i + 3]], 0.8, 3);
const vdRoca = laRoca({ ways, wayRing, roadSegs, pointInRing, centroid });
if (vdRoca) fillRing(vdRoca, 3);

// ---------- parterres: el separador central de las avenidas divididas ----------
// En OSM una avenida dividida son dos vías de un solo sentido, paralelas y con el mismo nombre.
// Se buscan esas parejas, se arma el parterre entre las dos calzadas (con su ancho real, punto por punto)
// y se abre en los cruces. Si las calzadas se pisan (el ancho por defecto es muy grande), se angostan.
const medians = []; // {p:[x,z,w,...]}
let medianM = 0;
{
  const MED_TYPES = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential']);
  const cand = roadSegs.filter((sg) => sg.drive && sg.one && !sg.bridge && sg.name && MED_TYPES.has(sg.type));
  const G = 60, idx = new Map();
  const put = (sg, i, j) => { const k = i * 100003 + j; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(sg); };
  for (const sg of cand) {
    sg.len = Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]);
    sg.ux = (sg.b[0] - sg.a[0]) / (sg.len || 1); sg.uz = (sg.b[1] - sg.a[1]) / (sg.len || 1);
    const i0 = Math.floor(Math.min(sg.a[0], sg.b[0]) / G), i1 = Math.floor(Math.max(sg.a[0], sg.b[0]) / G);
    const j0 = Math.floor(Math.min(sg.a[1], sg.b[1]) / G), j1 = Math.floor(Math.max(sg.a[1], sg.b[1]) / G);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) put(sg, i, j);
  }
  const MAXD = 55;
  // índice de todas las calles (para los cruces, las calzadas que quedan en medio y los pasos a desnivel)
  const allIdx = new Map(), AG = 50;
  for (const sg of roadSegs) {
    if (!sg.drive && sg.type !== 'footway' && sg.type !== 'pedestrian' && sg.type !== 'cycleway') continue;
    const i0 = Math.floor(Math.min(sg.a[0], sg.b[0]) / AG), i1 = Math.floor(Math.max(sg.a[0], sg.b[0]) / AG);
    const j0 = Math.floor(Math.min(sg.a[1], sg.b[1]) / AG), j1 = Math.floor(Math.max(sg.a[1], sg.b[1]) / AG);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 100003 + j; if (!allIdx.has(k)) allIdx.set(k, []); allIdx.get(k).push(sg); }
  }
  const cross = (a, b, c, d) => {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    return t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05 ? t : null;
  };
  // ¿corre otra calzada (de cualquier nombre) por dentro de la franja entre el punto y su vecina? Entonces ahí no va
  // parterre: es una avenida de cuatro calzadas y el parterre taparía la del medio.
  function roadBetween(sg, o, x, z, d, side) {
    const nx = -sg.uz * side, nz = sg.ux * side;
    const A = [x + nx * 1.5, z + nz * 1.5], B = [x + nx * (d - 1.5), z + nz * (d - 1.5)];
    for (let i = Math.floor(Math.min(A[0], B[0]) / AG); i <= Math.floor(Math.max(A[0], B[0]) / AG); i++) for (let j = Math.floor(Math.min(A[1], B[1]) / AG); j <= Math.floor(Math.max(A[1], B[1]) / AG); j++) for (const c of allIdx.get(i * 100003 + j) || []) {
      if (!c.drive || c.bridge || c.wid === sg.wid || c.wid === o.wid) continue;
      const cx = c.b[0] - c.a[0], cz = c.b[1] - c.a[1], cl = Math.hypot(cx, cz);
      if (cl < 1 || Math.abs((cx * sg.ux + cz * sg.uz) / cl) < 0.5) continue; // las que cruzan se cortan después
      if (cross(A, B, c.a, c.b) !== null) return true;
    }
    return false;
  }
  // las calzadas vecinas de un punto, la más cercana por cada lado: mismo nombre, paralela, otra vía.
  // La de sentido contrario es la gemela (parterre central); la del mismo sentido es la calzada lateral
  // o central de al lado (separador entre los carriles centrales y los laterales).
  const SAME_MIN = 7; // dos calzadas del mismo sentido a menos de 7 m son la misma que se abre o se junta
  function sidesAt(sg, x, z) {
    const best = [null, null]; // [izquierda, derecha]
    const i0 = Math.floor((x - MAXD) / G), i1 = Math.floor((x + MAXD) / G), j0 = Math.floor((z - MAXD) / G), j1 = Math.floor((z + MAXD) / G);
    const seen = new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const o of idx.get(i * 100003 + j) || []) {
      if (o === sg || o.wid === sg.wid || o.name !== sg.name || seen.has(o)) continue;
      seen.add(o);
      const dot = sg.ux * o.ux + sg.uz * o.uz;
      if (Math.abs(dot) < 0.9 || o.len < 3) continue;
      const t = ((x - o.a[0]) * o.ux + (z - o.a[1]) * o.uz);
      if (t < -1 || t > o.len + 1) continue;
      const px = o.a[0] + o.ux * t, pz = o.a[1] + o.uz * t, d = Math.hypot(x - px, z - pz);
      if (d < 3 || d > MAXD) continue;
      // del lado izquierdo o derecho de sg
      const side = Math.sign(-sg.uz * (px - x) + sg.ux * (pz - z)) || 1;
      const k = side < 0 ? 0 : 1;
      if (!best[k] || d < best[k].d) best[k] = { o, d, side, same: dot > 0 };
    }
    for (const k of [0, 1]) {
      const b = best[k];
      if (b && ((b.same && b.d < SAME_MIN) || roadBetween(sg, b.o, x, z, b.d, b.side))) best[k] = null;
    }
    return best;
  }
  // 1) muestras cada 4 m de cada calzada que tiene vecina
  const STEP = 4;
  const samples = new Map(); // sg -> [[{t, d, side, o, same} | null, ídem del otro lado]]
  const pairs = new Map(); // "víaA_víaB" -> { a, b, same, ds } (para angostar)
  const wayOf = new Map(); // id de la vía -> un tramo suyo (tipo, carriles)
  for (const sg of cand) {
    if (!wayOf.has(sg.wid)) wayOf.set(sg.wid, sg);
    if (sg.len < 4) continue;
    const list = [];
    const n = Math.max(1, Math.round(sg.len / STEP));
    let any = false;
    for (let k = 0; k <= n; k++) {
      const t = (sg.len * k) / n, x = sg.a[0] + sg.ux * t, z = sg.a[1] + sg.uz * t;
      const tw = sidesAt(sg, x, z);
      for (const q of tw) {
        if (!q) continue;
        q.t = t; any = true;
        const a = Math.min(sg.wid, q.o.wid), b = Math.max(sg.wid, q.o.wid), key = a + '_' + b;
        if (!pairs.has(key)) pairs.set(key, { a, b, same: q.same, ds: [] });
        pairs.get(key).ds.push(q.d);
      }
      list.push(tw);
    }
    if (any) samples.set(sg, list);
  }
  // 2) calzadas demasiado anchas para la separación real: se angostan (mínimo dos carriles). El espacio de cada
  // pareja se reparte según el ancho (o los carriles de OSM) de cada calzada.
  const width = new Map();
  for (const sg of cand) if (!width.has(sg.wid)) width.set(sg.wid, sg.w);
  const want = new Map();
  for (const pr of pairs.values()) {
    if (pr.ds.length < (pr.same ? 20 : 6)) continue; // cada pareja se muestrea desde las dos calzadas
    pr.ds.sort((a, b) => a - b);
    const d20 = pr.ds[Math.floor(pr.ds.length * 0.2)];
    const A = wayOf.get(pr.a), B = wayOf.get(pr.b);
    // se quiere un parterre de al menos 1,6 m (1,2 m si es el separador de los laterales)
    const room = 2 * (d20 - (pr.same ? 1.2 : 1.6));
    if (A.w + B.w <= room) continue;
    const ka = A.lanes ? A.lanes * 3.5 : A.w, kb = B.lanes ? B.lanes * 3.5 : B.w;
    for (const [W, k] of [[A, ka], [B, kb]]) {
      const w = Math.max(W.lanes === 1 ? 4.5 : 6.5, Math.min(W.w, (room * k) / (ka + kb)));
      want.set(W.wid, Math.min(want.get(W.wid) ?? Infinity, w));
    }
  }
  let narrowed = 0;
  for (const [wid, w] of want) if (w < width.get(wid) - 0.2) { width.set(wid, r1(w)); narrowed++; }
  for (const sg of roadSegs) if (width.has(sg.wid) && sg.one) sg.w = width.get(sg.wid);
  for (const [wid, w] of width) for (const r of wayRoads.get(wid) || []) r.w = w;
  // 2b) pasos a desnivel: el tablero y las calzadas que pasan a su lado tienen que caber una junto a la otra.
  // Antes el tablero (hasta 16 m) y los carriles laterales (con el ancho por defecto de su tipo) se pisaban:
  // el paso tapaba toda la avenida y los carros de abajo se subían a la rampa.
  let ovFit = 0, latFit = 0, rampsIn = 0;
  {
    const BAR = 1.0; // la baranda del paso y un respiro
    const recSegs = new Map();
    for (const sg of roadSegs) if (sg.rec) { if (!recSegs.has(sg.rec)) recSegs.set(sg.rec, []); recSegs.get(sg.rec).push(sg); }
    const geo = overpasses.map((ov) => {
      const pts = []; for (let i = 0; i < ov.p.length; i += 2) pts.push([ov.p[i], ov.p[i + 1]]);
      const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { ov, pts, s, L: s[s.length - 1], w0: ov.w };
    });
    const recW = new Map();
    for (const g of geo) {
      const { ov, pts, s, L } = g, info = ovInfo.get(ov);
      const lat = new Map(), twin = new Map(); // rec -> distancias ; otro paso -> distancias
      for (let u = 0; u <= L; u += 4) {
        let i = 1; while (i < pts.length - 1 && s[i] < u) i++;
        const l = (s[i] - s[i - 1]) || 1, f = (u - s[i - 1]) / l;
        const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
        const ux = (pts[i][0] - pts[i - 1][0]) / l, uz = (pts[i][1] - pts[i - 1][1]) / l;
        const best = [null, null];
        const seen = new Set();
        for (let ci = Math.floor((x - 28) / AG); ci <= Math.floor((x + 28) / AG); ci++) for (let cj = Math.floor((z - 28) / AG); cj <= Math.floor((z + 28) / AG); cj++) for (const c of allIdx.get(ci * 100003 + cj) || []) {
          if (seen.has(c) || !c.drive || c.bridge || !c.rec || info.wids.has(c.wid)) continue;
          seen.add(c);
          const cx = c.b[0] - c.a[0], cz = c.b[1] - c.a[1], cl = Math.hypot(cx, cz);
          if (cl < 2 || Math.abs((cx * ux + cz * uz) / cl) < 0.9) continue;
          const t = ((x - c.a[0]) * cx + (z - c.a[1]) * cz) / cl;
          if (t < -1 || t > cl + 1) continue;
          const px = c.a[0] + (cx / cl) * t, pz = c.a[1] + (cz / cl) * t, d = Math.hypot(x - px, z - pz);
          if (d < 2.5 || d > 26) continue; // a menos de 2,5 m es la misma vía que sube a la rampa
          const k = -uz * (px - x) + ux * (pz - z) < 0 ? 0 : 1;
          if (!best[k] || d < best[k].d) best[k] = { c, d };
        }
        for (const b of best) if (b) { if (!lat.has(b.c.rec)) lat.set(b.c.rec, []); lat.get(b.c.rec).push(b.d); }
        // el otro tablero (el del sentido contrario), si corre al lado
        for (const h of geo) {
          if (h === g) continue;
          let bd = Infinity;
          for (let q = 1; q < h.pts.length; q++) {
            const cx = h.pts[q][0] - h.pts[q - 1][0], cz = h.pts[q][1] - h.pts[q - 1][1], cl = Math.hypot(cx, cz);
            if (cl < 2 || Math.abs(h.pts[q][0] - x) + Math.abs(h.pts[q][1] - z) > 600) continue;
            if (Math.abs((cx * ux + cz * uz) / cl) < 0.9) continue;
            const t = ((x - h.pts[q - 1][0]) * cx + (z - h.pts[q - 1][1]) * cz) / cl;
            if (t < 0 || t > cl) continue;
            bd = Math.min(bd, Math.hypot(x - h.pts[q - 1][0] - (cx / cl) * t, z - h.pts[q - 1][1] - (cz / cl) * t));
          }
          if (bd >= 6 && bd < 26) { if (!twin.has(h.ov)) twin.set(h.ov, []); twin.get(h.ov).push(bd); }
        }
      }
      g.lat = lat; g.twin = twin;
    }
    const d20 = (ds) => { ds.sort((a, b) => a - b); return ds[Math.floor(ds.length * 0.2)]; };
    // primero el tablero: baja hasta el ancho de sus carriles si hace falta para dejar pasar los laterales
    for (const g of geo) {
      const { ov } = g, info = ovInfo.get(ov);
      const ovMin = Math.min(ov.w, info.lanes >= 3 ? info.lanes * 3 + 0.8 : info.lanes === 1 ? 4.6 : 7);
      let w = ov.w;
      g.rooms = [];
      for (const [rec, ds] of g.lat) {
        if (ds.length < 4) continue;
        const room = d20(ds) - BAR, sg0 = recSegs.get(rec)[0];
        const soft = Math.min(rec.w, sg0.lanes >= 3 ? sg0.lanes * 3.2 + 0.6 : 7);
        g.rooms.push([rec, room]);
        if (w / 2 + soft / 2 > room) w = Math.max(ovMin, Math.min(w, 2 * (room - soft / 2)));
      }
      g.w = w; g.ovMin = ovMin;
    }
    for (const g of geo) for (const [o2, ds] of g.twin) {
      if (ds.length < 6) continue;
      const h = geo.find((q) => q.ov === o2), d = d20(ds);
      if (g.w / 2 + h.w / 2 + 1.6 > d) g.w = Math.max(g.ovMin, Math.min(g.w, d - 1.6 - Math.min(h.w, d - 1.6) / 2));
    }
    for (const g of geo) {
      const { ov } = g, info = ovInfo.get(ov);
      if (g.w < ov.w - 0.2) {
        ov.w = r1(g.w); ovFit++;
        for (const wid of info.wids) for (const r of wayRoads.get(wid) || []) r.w = Math.min(r.w, ov.w);
      }
      // después los laterales: lo que queda entre la baranda y su propio eje
      for (const [rec, room] of g.rooms) {
        const sg0 = recSegs.get(rec)[0];
        const min = sg0.type === 'service' ? 4 : sg0.one ? 5.5 : Math.max(6.5, sg0.w * 0.6);
        const w = Math.max(min, 2 * (room - ov.w / 2));
        if (w < rec.w - 0.2) recW.set(rec, Math.min(recW.get(rec) ?? Infinity, w));
      }
    }
    for (const [rec, w] of recW) {
      rec.w = r1(w); latFit++;
      for (const sg of recSegs.get(rec)) sg.w = rec.w;
    }
    // rampas: si el puente de OSM es largo (ya trae sus rampas), suben y bajan dentro de él en vez de alargarse
    // 55 m más sobre la avenida que llega. Y empiezan donde el carril lateral ya se abrió de la calzada central:
    // si la rampa arranca antes, el que va al lateral queda atrapado entre las barandas y termina arriba.
    const penAt = (g, u) => {
      const { pts, s, ov } = g, info = ovInfo.get(ov);
      let i = 1; while (i < pts.length - 1 && s[i] < u) i++;
      const l = (s[i] - s[i - 1]) || 1, f = (u - s[i - 1]) / l;
      const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
      const ux = (pts[i][0] - pts[i - 1][0]) / l, uz = (pts[i][1] - pts[i - 1][1]) / l;
      let pen = 0;
      for (let ci = Math.floor((x - 20) / AG); ci <= Math.floor((x + 20) / AG); ci++) for (let cj = Math.floor((z - 20) / AG); cj <= Math.floor((z + 20) / AG); cj++) for (const c of allIdx.get(ci * 100003 + cj) || []) {
        if (!c.drive || c.bridge || info.wids.has(c.wid)) continue;
        const cx = c.b[0] - c.a[0], cz = c.b[1] - c.a[1], cl = Math.hypot(cx, cz);
        if (cl < 2 || Math.abs((cx * ux + cz * uz) / cl) < 0.85) continue;
        const t = Math.max(0, Math.min(cl, ((x - c.a[0]) * cx + (z - c.a[1]) * cz) / cl));
        const d = Math.hypot(x - c.a[0] - (cx / cl) * t, z - c.a[1] - (cz / cl) * t);
        if (d < 2.5) continue; // la vía que sube a la rampa
        pen = Math.max(pen, ov.w / 2 + 0.8 + c.w / 2 - d);
      }
      return pen;
    };
    for (const g of geo) {
      const { ov } = g, info = ovInfo.get(ov);
      if (!Number.isFinite(info.c0)) continue;
      // los puentes altos (13 m) necesitan rampas más largas para no quedar empinados
      const M = 14, R0 = 55, RMIN = ov.H > 8 ? 70 : 45, RMAX = ov.H > 8 ? 110 : 90, ZONE = 24;
      const up = info.c0 - M - ov.s0, dn = ov.s1 - (info.c1 + M);
      // dónde empezar: el primer punto desde el que los primeros 24 m de rampa no pisan ningún lateral
      const start = (from, to, dir) => {
        let best = from, bestN = Infinity;
        for (let u = from; dir > 0 ? u <= to : u >= to; u += 4 * dir) {
          let n = 0;
          for (let q = 0; q <= ZONE; q += 4) if (penAt(g, Math.max(0, Math.min(g.L, u + q * dir))) > 0.3) n++;
          if (n < bestN) { bestN = n; best = u; }
          if (!n) break;
        }
        return best;
      };
      let a, b, e, f;
      if (up >= R0) { const bMax = info.c0 - M; a = start(ov.s0, bMax - RMIN, 1); b = Math.min(bMax, a + RMAX); } else { b = Math.max(ov.s0, info.c0 - M); a = b - R0; }
      if (dn >= R0) { const eMin = info.c1 + M; f = start(ov.s1, eMin + RMIN, -1); e = Math.max(eMin, f - RMAX); } else { e = Math.min(ov.s1, info.c1 + M); f = e + R0; }
      a = Math.max(0, a); f = Math.min(g.L, f);
      // ninguna rampa más corta que 45 m (si el puente empieza o termina pegado al cruce, la cima se corre hacia adentro);
      // y si las dos rampas se encuentran, la cima queda en el medio
      if (b - a < RMIN) b = a + RMIN;
      if (f - e < RMIN) e = f - RMIN;
      if (b > e) b = e = (b + e) / 2;
      if (b - a >= 30 && f - e >= 30 && (a > ov.s0 - R0 + 1 || f < ov.s1 + R0 - 1)) { ov.r = [r1(a), r1(b), r1(e), r1(f)]; rampsIn++; }
    }
    // calzada a nivel bajo el paso: la avenida sigue por abajo con el ancho que traía (o un carril a cada lado del
    // tablero si el mapa no da más), para que quede por dónde pasar junto a las rampas y entre las columnas.
    // Se reserva en la grilla para que no le caigan edificios encima.
    for (const g of geo) {
      const { ov, pts, s } = g;
      const gw = Math.max(g.w0, ov.w + 6.4);
      ov.g = r1(gw);
      const A = ov.r ? Math.min(ov.r[0], ov.s0) : ov.s0 - 55, B = ov.r ? Math.max(ov.r[3], ov.s1) : ov.s1 + 55;
      for (let i = 1; i < pts.length; i++) if (s[i] >= A && s[i - 1] <= B) fillSeg(pts[i - 1], pts[i], gw / 2 + 0.6, 1);
    }
  }
  // 3) cruces: cualquier calle que atraviese el parterre lo corta (con un margen para doblar)
  // tramos elevados: el parterre no pasa por debajo de un paso a desnivel que va a lo largo de la avenida
  const ovSegs = [];
  for (const ov of overpasses) for (let i = 0; i + 3 < ov.p.length; i += 2) ovSegs.push({ a: [ov.p[i], ov.p[i + 1]], b: [ov.p[i + 2], ov.p[i + 3]], w: ov.w });
  const nearOver = (x, z, ux, uz) => ovSegs.some((s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1;
    if (Math.abs((dx * ux + dz * uz) / L) < 0.7) return false;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (L * L)));
    return Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < s.w / 2 + 3;
  });
  // cada parterre se arma una sola vez: desde la calzada con el id de vía menor
  for (const [sg, both] of samples) for (const lado of [0, 1]) {
    const list = both.map((tw) => tw[lado]);
    let run = [], runSame = false, runW = new Set();
    const pieces = [];
    const flush = () => { if (run.length >= 2) { run.same = runSame; run.wids = runW; pieces.push(run); } run = []; runW = new Set(); };
    for (const s0 of list) {
      if (!s0 || s0.o.wid < sg.wid) { flush(); continue; }
      const gap = s0.d - sg.w / 2 - s0.o.w / 2;
      // el separador de los laterales es angosto: si las calzadas del mismo sentido se abren más de 8 m ya no es un separador
      if (gap < 0.9 || (s0.same && gap > 8)) { flush(); continue; }
      if (run.length && runSame !== s0.same) flush();
      runSame = s0.same; runW.add(s0.o.wid);
      const off = (sg.w / 2 + gap / 2) * s0.side;
      const x = sg.a[0] + sg.ux * s0.t - sg.uz * off, z = sg.a[1] + sg.uz * s0.t + sg.ux * off;
      // sin edificios ni parques en medio: entonces no es un parterre sino una manzana
      const gc = grid[gi(x, z)];
      if (gc === 3 || gc === 4 || (gc === 2 && gap > 14) || (sg.type === 'residential' && gap > 10) || !keep(x, z) || nearOver(x, z, sg.ux, sg.uz)) { flush(); continue; }
      run.push([x, z, gap]);
    }
    flush();
    for (const pc of pieces) {
      // cortes en los cruces, sobre la línea central del parterre
      const L = [0];
      for (let i = 1; i < pc.length; i++) L.push(L[i - 1] + Math.hypot(pc[i][0] - pc[i - 1][0], pc[i][1] - pc[i - 1][1]));
      const cuts = [];
      const x0 = Math.min(...pc.map((q) => q[0])) - 5, x1 = Math.max(...pc.map((q) => q[0])) + 5;
      const z0 = Math.min(...pc.map((q) => q[1])) - 5, z1 = Math.max(...pc.map((q) => q[1])) + 5;
      const seen = new Set();
      for (let i = Math.floor(x0 / AG); i <= Math.floor(x1 / AG); i++) for (let j = Math.floor(z0 / AG); j <= Math.floor(z1 / AG); j++) for (const c of allIdx.get(i * 100003 + j) || []) {
        // el separador de los laterales lo corta cualquier calle (también el carril que pasa del centro al lateral)
        if (seen.has(c) || c.wid === sg.wid || (pc.same ? pc.wids.has(c.wid) : c.name === sg.name && c.one && c.type === sg.type)) continue;
        seen.add(c);
        for (let k = 1; k < pc.length; k++) {
          const t = cross(pc[k - 1], pc[k], c.a, c.b);
          if (t === null) continue;
          const mx = pc[k][0] - pc[k - 1][0], mz = pc[k][1] - pc[k - 1][1], ml = Math.hypot(mx, mz) || 1;
          const cl = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) || 1;
          const sin = Math.max(0.35, Math.abs((mx * (c.b[1] - c.a[1]) - mz * (c.b[0] - c.a[0])) / (ml * cl)));
          const at = L[k - 1] + t * ml, half = (c.drive ? c.w / 2 + 2.5 : c.w / 2 + 0.6) / sin;
          cuts.push([at - half, at + half]);
        }
      }
      cuts.sort((a, b) => a[0] - b[0]);
      // recorre el parterre y deja solo lo que no cae en un corte
      const total = L[L.length - 1];
      const keepIv = [];
      let t = 0;
      for (const [a, b] of cuts) { if (a > t) keepIv.push([t, a]); t = Math.max(t, b); }
      if (t < total) keepIv.push([t, total]);
      const at = (u) => {
        let k = 1;
        while (k < L.length - 1 && L[k] < u) k++;
        const f = (u - L[k - 1]) / ((L[k] - L[k - 1]) || 1);
        return [0, 1, 2].map((q) => pc[k - 1][q] + (pc[k][q] - pc[k - 1][q]) * f);
      };
      for (const [a, b] of keepIv) {
        // puntas redondeadas: se retira 0,5 m de cada extremo
        const u0 = a + 0.5, u1 = b - 0.5;
        if (u1 - u0 < 3) continue;
        const pts = [at(u0)];
        for (let k = 0; k < L.length; k++) if (L[k] > u0 && L[k] < u1) pts.push(pc[k]);
        pts.push(at(u1));
        medians.push({ p: pts.flatMap((q) => [r1(q[0]), r1(q[1]), r1(q[2])]), n: sg.name, t: sg.type, lat: pc.same });
        medianM += u1 - u0;
      }
    }
  }
  // el parterre ocupa su lugar en la grilla (nada de relleno encima) y va al chunk de cada tramo
  for (const m of medians) {
    for (let i = 0; i + 5 < m.p.length; i += 3) {
      const a = [m.p[i], m.p[i + 1]], b = [m.p[i + 3], m.p[i + 4]];
      fillSeg(a, b, Math.max(m.p[i + 2], m.p[i + 5]) / 2, 2);
    }
    // se reparte por chunk según el punto medio de cada tramo (los tramos se pegan si siguen en el mismo chunk)
    let cur = null, curK = null;
    for (let i = 0; i + 5 < m.p.length; i += 3) {
      const k = chunkKey((m.p[i] + m.p[i + 3]) / 2, (m.p[i + 1] + m.p[i + 4]) / 2);
      if (cur && k === curK) cur.p.push(m.p[i + 3], m.p[i + 4], m.p[i + 5]);
      else {
        cur = { p: m.p.slice(i, i + 6), s: i === 0 ? 1 : undefined };
        curK = k;
        const ch = getChunk(k);
        (ch.medians || (ch.medians = [])).push(cur);
      }
      if (i + 6 >= m.p.length - 3) cur.e = 1; // último tramo: punta al final
    }
  }
  // las calzadas con parterre llevan los postes solo por la vereda de afuera (los del centro van en el parterre)
  const sideOf = new Map();
  // (manda el parterre central; el separador de los laterales solo cuenta si la calzada no tiene otro)
  for (const [sg, both] of samples) {
    const s = both.flat().filter(Boolean);
    if (s.length < 2) continue;
    const v = s.reduce((acc, q) => acc + q.side * (q.same ? 1 : 1000), 0);
    sideOf.set(sg.rec, (sideOf.get(sg.rec) || 0) + v);
  }
  for (const [rec, v] of sideOf) if (rec && v) rec.m = v > 0 ? 1 : -1;
  console.log('parterres:', medians.length, 'tramos,', Math.round(medianM / 1000), 'km (', Math.round(medians.filter((m) => m.lat).reduce((a, m) => a + m.p.length / 3 * 4, 0) / 1000), 'km de separador lateral ); calzadas angostadas:', narrowed);
  console.log('pasos a desnivel: nodos de laterales apartados', lateralMoved, '; tableros angostados', ovFit, '; tramos laterales angostados', latFit, '; rampas dentro del puente', rampsIn, 'de', overpasses.length);
}

function rectFree(c) {
  // c: 4 esquinas; muestrea cada 1 m
  const [p0, p1, , p3] = c;
  const ux = p1[0] - p0[0], uz = p1[1] - p0[1];
  const vx = p3[0] - p0[0], vz = p3[1] - p0[1];
  const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
  // margen interior: la grilla es de 2 m, así que las celdas del borde pueden tocar la vereda o al vecino
  const iu = Math.min(0.45, 1.1 / lu), iv = Math.min(0.45, 1.1 / lv);
  for (let s = iu; s <= 1.0001 - iu; s += 1 / Math.max(1, Math.ceil(lu))) {
    for (let t = iv; t <= 1.0001 - iv; t += 1 / Math.max(1, Math.ceil(lv))) {
      const x = p0[0] + ux * s + vx * t, z = p0[1] + uz * s + vz * t;
      if (!inBox(x, z, -4)) return false;
      const i = gi(x, z);
      if (i < 0 || grid[i] !== 0) return false;
    }
  }
  return true;
}

// ---------- relleno procedural de fachadas a lo largo de las calles ----------
// Al norte del Cerro del Carmen la ciudad cambia: casas bajas en las ciudadelas (Urdesa, Kennedy,
// Atarazana, la FAE), torres de vidrio en la Francisco de Orellana y locales en la Víctor Emilio Estrada.
const NORTH_Z = proj(-2.1770, ORIGIN.lon)[1];
const HOUSE = ['#f3ead8', '#efe0c4', '#e8eef0', '#f6e7dc', '#e4ead9', '#f2dfd0', '#fbf6ec', '#e9dfcf', '#dfe6ea', '#f4e9b8', '#e7d7e5', '#d9e8e0'];
const GLASS = ['#7fa6bf', '#5f8aa6', '#9cb8c9', '#6d93a8', '#a9c3cf', '#4f7790', '#8fb1b8'];
const SHOPS = ['#f2c14e', '#f78154', '#4d9de0', '#3bb273', '#e15554', '#ffffff', '#f3ead8', '#2ec4b6', '#ff9f1c', '#ef476f'];
const PROFILES = {
  torres: { lot: [12, 10], depth: [20, 14], tall: 0.32, lv: [3, 6], hi: [9, 16], pal: PALETTE, tallPal: GLASS },
  comercio: { lot: [7, 6], depth: [12, 10], tall: 0.05, lv: [1, 2], hi: [4, 4], pal: SHOPS, shop: true },
  avenida: { lot: [9, 9], depth: [14, 14], tall: 0.08, lv: [2, 4], hi: [7, 8], pal: PALETTE, tallPal: GLASS },
  barrio: { lot: [7, 6], depth: [11, 10], tall: 0.025, lv: [1, 2], hi: [3, 3], pal: HOUSE },
  // Monte Sinaí y Sergio Toral: casas de bloque de un piso, alguna de dos (pipeline/noroeste.mjs)
  sinai: { lot: [7, 6], depth: [9, 7], tall: 0.12, lv: [1, 1], hi: [2, 1], pal: HOUSE },
  // Socio Vivienda: las casitas iguales del programa de vivienda, en hilera
  socio: { lot: [6.5, 0.6], depth: [9, 1], tall: 0.06, lv: [1, 1], hi: [2, 1], pal: HOUSE },
};
const TOWER_RE = /Orellana|Juan Tanca Marengo|Joaqu[ií]n Orrantia|Benjam[ií]n Carri[oó]n|Luis Orrantia|Avenida Samborond[oó]n/i;
const SHOP_RE = /V[ií]ctor Emilio Estrada|Rodolfo Baquerizo|Guillermo Pareja|Isidro Ayora|Antonio Parra Velasco/i;
// de Samanes al norte la Orellana pasa entre ciudadelas y el parque: sin torres
const SAMANES_Z = proj(-2.1150, ORIGIN.lon)[1];
// el Parque Samanes (estadio, coliseo, concha, lagunas y canchas) no lleva fachadas de relleno
const [NF_X0, NF_Z0] = proj(-2.0985, -79.9075), [NF_X1, NF_Z1] = proj(-2.1065, -79.8770);
// la Perimetral entre la Trinitaria y la Vía a la Costa pasa entre manglares y lotes industriales:
// ahí no hay calles con casas, así que tampoco fachadas de relleno
const NF_BOXES = [[-2.2790, -79.9660, -2.1985, -79.9480]].map(([s, w, n, e]) => {
  const [x0, z1] = proj(s, w), [x1, z0] = proj(n, e);
  return [x0, x1, z0, z1];
});
// la zona industrial de la Perimetral norte y la vía a Daule: dentro de sus lotes, galpones y no casas (pipeline/perimetral.mjs)
const periNoFill = perimetralNoFill({ ways, proj, wayRing, pointInRing });
// el Parque de la Paz, el colegio Torremar y las plazas de La Joya (pipeline/lajoya.mjs)
const ljNoFill = lajoyaNoFill({ ways, wayRing, pointInRing });
// las plazas, el parque y los colegios de Villa Club y La Aurora (pipeline/villaclub.mjs)
const vcNoFill = villaclubNoFill({ ways, wayRing, pointInRing });
// las cárceles, La Roca, el Parque California, el zoológico y el Country Club (pipeline/viadaule.mjs)
const vdNoFill = viadauleNoFill({ ways, wayRing, pointInRing, roca: vdRoca });
// los mercados, el Municipio, la estación del tren, los parques y el colegio de Durán (pipeline/duran.mjs)
const duNoFill = duranNoFill({ ways, wayRing, pointInRing });
// el golf, los parques, las canchas y la subestación de la Isla Mocolí y la vía a Samborondón (pipeline/mocoli.mjs)
const moNoFill = mocoliNoFill({ ways, wayRing, pointInRing });
// la Vía a la Costa del km 10 al peaje: casas solo en las urbanizaciones, las cooperativas y los pueblos (pipeline/costa2.mjs)
const c2Fill = costa2Fill({ ways, wayRing, pointInRing });
// el noroeste (Flor de Bastión, Socio Vivienda, Sergio Toral, Monte Sinaí): nada dentro del hospital, el cuartel, la
// cantera, la subestación ni las depuradoras (pipeline/noroeste.mjs)
const nwFill = noroesteFill({ ways, wayRing, pointInRing });
// el Suburbio: nada en la plazoleta del Cristo del Consuelo, la piscina de olas, el parque de Puerto Lisa ni el estadio
// Yeyo Úraga (pipeline/suburbio.mjs)
const sbFill = suburbioFill({ ways, wayRing, pointInRing, nodes, roadSegs });
// el norte de Durán: el Club El Pedregal y la cantera del Peñón del Río (pipeline/duranorte.mjs)
const dnFill = duranorteFill();
// el resto de Durán: El Recreo y la vía a Yaguachi hasta La Toma; nada en la cantera del Cerro Grande, las industrias, los
// humedales, los mercados ni los parques (pipeline/recreo.mjs)
const rcFill = recreoFill({ ways, wayRing, pointInRing });
// el sur de Durán: casas solo en las ciudadelas; nada en la Isla Santay, el hospital, el club de Difare ni la UMO
// (pipeline/santay.mjs; aquí también se busca el terreno libre de la UMO, antes del relleno)
const sdFill = santayFill({ ways, wayRing, pointInRing, roadSegs, rectFree, keep });
// el Nuevo Samborondón al este de Ciudad Celeste: arrozales, el Country Club y Santiago, sin casas de relleno salvo
// en el caserío del camino y dentro de La Costa (pipeline/nuevosamb.mjs)
const nsNoFill = nuevosambNoFill({ ways, wayRing });
const noFill = (x, z) => (x >= NF_X0 && x <= NF_X1 && z >= NF_Z0 && z <= NF_Z1) || NF_BOXES.some((b) => x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]) || periNoFill(x, z) || ljNoFill(x, z) || vcNoFill(x, z) || vdNoFill(x, z) || duNoFill(x, z) || inSauces9(x, z) || moNoFill(x, z) || c2Fill.noFill(x, z) || nwFill.noFill(x, z) || sdFill.noFill(x, z) || sbFill.noFill(x, z) || nsNoFill(x, z) || dnFill.noFill(x, z) || rcFill.noFill(x, z);
// Las Malvinas, la Trinitaria y el sur del Suburbio: casas de uno y dos pisos, sin torres
const [LB_X0, LB_Z1] = proj(-2.2790, -79.9450), [LB_X1, LB_Z0] = proj(-2.1995, -79.9000);
const lowBarrio = (x, z) => x >= LB_X0 && x <= LB_X1 && z >= LB_Z0 && z <= LB_Z1;
// Villa Italia y La Rioja: casas de urbanización, de dos pisos y lotes parejos
const [AU_X0, AU_Z1] = proj(AURORA_BOX.south, AURORA_BOX.west), [AU_X1, AU_Z0] = proj(AURORA_BOX.north, AURORA_BOX.east);
PROFILES.urbanizacion = { lot: [8, 2], depth: [12, 3], tall: 0, lv: [2, 1], hi: [2, 1], pal: HOUSE };
// La Joya y Villa del Rey: también casas de urbanización
const [LJ_X0, LJ_Z1] = proj(LAJOYA_BOX.south, LAJOYA_BOX.west), [LJ_X1, LJ_Z0] = proj(LAJOYA_BOX.north, LAJOYA_BOX.east);
// Villa Club, Casa Laguna, Vistana y sus vecinas: también
const [VC_X0, VC_Z1] = proj(VILLACLUB_BOX.south, VILLACLUB_BOX.west), [VC_X1, VC_Z0] = proj(VILLACLUB_BOX.north, VILLACLUB_BOX.east);
// Ciudad Santiago: también
const [CS_X0, CS_Z1] = proj(CS_BOX.south, CS_BOX.west), [CS_X1, CS_Z0] = proj(CS_BOX.north, CS_BOX.east);
// Plaza Tía de El Recreo: de ahí al este, la vía a Yaguachi pasa entre bodegas, industrias y la cantera
const RC_TIA_X = proj(-2.1690, -79.7935)[0];
function profileFor(seg, z, x = seg.a[0]) {
  // dentro del muro de una urbanización de Samborondón o de la Isla Mocolí (pipeline/mocoli.mjs)
  if (!['trunk', 'primary', 'secondary'].includes(seg.type) && moHouses(x, z)) return PROFILES.urbanizacion;
  if (seg.a[0] >= AU_X0 && seg.a[0] <= AU_X1 && z >= AU_Z0 && z <= AU_Z1 && !['trunk', 'primary', 'secondary'].includes(seg.type)) return PROFILES.urbanizacion;
  if (seg.a[0] >= LJ_X0 && seg.a[0] <= LJ_X1 && z >= LJ_Z0 && z <= LJ_Z1 && !['trunk', 'primary', 'secondary'].includes(seg.type)) return PROFILES.urbanizacion;
  if (seg.a[0] >= VC_X0 && seg.a[0] <= VC_X1 && z >= VC_Z0 && z <= VC_Z1 && !['trunk', 'primary', 'secondary'].includes(seg.type)) return PROFILES.urbanizacion;
  if (seg.a[0] >= CS_X0 && seg.a[0] <= CS_X1 && z >= CS_Z0 && z <= CS_Z1 && !['trunk', 'primary', 'secondary'].includes(seg.type)) return PROFILES.urbanizacion;
  // la Vía a la Costa del km 10 al peaje: casas de urbanización en las cerradas, de pueblo en Puerto Hondo y Chongón
  const c2 = c2Fill.kind(seg.a[0], z);
  if (c2) return c2 === 'urb' && !['trunk', 'primary', 'secondary'].includes(seg.type) ? PROFILES.urbanizacion : PROFILES.barrio;
  // el noroeste: locales en las avenidas; casitas de Socio Vivienda, de un piso en Monte Sinaí, de barrio en el resto
  const nw = nwFill.kind(seg.a[0], z);
  if (nw) return ['trunk', 'primary', 'secondary'].includes(seg.type) ? PROFILES.comercio : PROFILES[nw];
  // El Recreo y la vía a Yaguachi: locales en las avenidas de El Recreo, nada en la vía pasando Plaza Tía (bodegas e
  // industrias), casas de urbanización en las urbanizaciones y de barrio en el resto (pipeline/recreo.mjs)
  const rc = rcFill.kind(seg.a[0], z);
  if (rc) {
    if (['trunk', 'primary', 'primary_link', 'trunk_link'].includes(seg.type)) return seg.a[0] < RC_TIA_X ? PROFILES.comercio : null;
    if (rc === 'urb') return PROFILES.urbanizacion;
    return ['secondary', 'tertiary'].includes(seg.type) ? PROFILES.comercio : PROFILES.barrio;
  }
  // el sur de Durán: casas de barrio en las ciudadelas, locales en las avenidas (pipeline/santay.mjs)
  if (sdFill.kind(seg.a[0], z)) return ['primary', 'secondary', 'tertiary'].includes(seg.type) ? PROFILES.comercio : seg.type === 'trunk' ? null : PROFILES.barrio;
  // Durán: casas de barrio de uno y dos pisos, locales en las avenidas (pipeline/duran.mjs)
  if (duranLow(seg.a[0], z)) return ['trunk', 'primary', 'secondary', 'tertiary'].includes(seg.type) ? PROFILES.comercio : PROFILES.barrio;
  // el norte de Durán, hasta el Peñón del Río: lo mismo (pipeline/duranorte.mjs)
  if (dnLow(seg.a[0], z)) return ['trunk', 'primary', 'secondary', 'tertiary'].includes(seg.type) ? PROFILES.comercio : PROFILES.barrio;
  if (lowBarrio(seg.a[0], z)) return ['trunk', 'primary'].includes(seg.type) ? PROFILES.comercio : PROFILES.barrio;
  if (z > NORTH_Z) return null;
  if (TOWER_RE.test(seg.name)) return z < SAMANES_Z ? PROFILES.avenida : PROFILES.torres;
  if (SHOP_RE.test(seg.name)) return PROFILES.comercio;
  if (['trunk', 'primary', 'secondary'].includes(seg.type)) return PROFILES.avenida;
  return PROFILES.barrio;
}
// Sauces 9: casas adosadas frente a las peatonales, bloques en U y los frentes con reja (pipeline/sauces9.mjs);
// el relleno genérico no entra ahí (noFill)
const sauces9Data = sauces9Fill({ roadSegs, grid, gi, fillRing, rectFree, getChunk, chunkKey, flat, ringArea, centroid, r1, rng, ways, wayRing });
console.log('sauces 9:', sauces9Data.stats);
let filler = 0;
const R = rng(20261215);
const FRONT = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian', 'steps', 'footway', 'service']);
for (const s of roadSegs) {
  if (!FRONT.has(s.type)) continue;
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1];
  const len = Math.hypot(dx, dz);
  if (len < 6) continue;
  const ux = dx / len, uz = dz / len;
  for (const side of [-1, 1]) {
    const nx = -uz * side, nz = ux * side; // normal hacia el lado
    const off = s.w / 2 + (s.drive ? 2.6 : 1.2);
    let t = 1 + R() * 2;
    while (t < len - 4) {
      const mid = s.a;
      const cx = mid[0] + ux * t, cz = mid[1] + uz * t;
      // la vía a Daule del km 17 al norte pasa entre potreros, cárceles e industrias: sin fachadas a lo largo de la troncal
      if (!keep(cx, cz) || noFill(cx, cz) || (/^trunk/.test(s.type) && vdNewArea(cx, cz))) { t += 6; continue; }
      const penas = nearPenas(cx, cz);
      const prof = penas ? null : profileFor(s, cz, cx);
      const lotW = penas ? 6 + R() * 4 : prof ? prof.lot[0] + R() * prof.lot[1] : 8 + R() * 9;
      const depth = penas ? 8 + R() * 6 : prof ? prof.depth[0] + R() * prof.depth[1] : 16 + R() * 16;
      if (t + lotW > len + 2) break;
      const p0 = [cx + nx * off, cz + nz * off];
      const p1 = [p0[0] + ux * lotW, p0[1] + uz * lotW];
      const p2 = [p1[0] + nx * depth, p1[1] + nz * depth];
      const p3 = [p0[0] + nx * depth, p0[1] + nz * depth];
      let placed = false;
      for (let shrink = 1; shrink >= 0.5 && !placed; shrink -= 0.25) {
        const q2 = [p1[0] + nx * depth * shrink, p1[1] + nz * depth * shrink];
        const q3 = [p0[0] + nx * depth * shrink, p0[1] + nz * depth * shrink];
        const rect = [p0, p1, q2, q3];
        if (rectFree(rect)) {
          let ring = rect;
          if (ringArea(ring) < 0) ring = ring.slice().reverse();
          fillRing(ring, 3);
          // marca también el contorno por si la muestra fue gruesa
          const [bx, bz] = centroid(ring);
          let levels, pal, shop;
          if (prof) {
            const tall = R() < prof.tall;
            levels = tall ? prof.hi[0] + Math.floor(R() * prof.hi[1]) : prof.lv[0] + Math.floor(R() * prof.lv[1]);
            pal = tall && prof.tallPal ? prof.tallPal : prof.pal;
            shop = prof.shop;
          } else {
            const tall = !penas && R() < 0.06;
            levels = penas ? 2 + Math.floor(R() * 2) : tall ? 10 + Math.floor(R() * 18) : 2 + Math.floor(R() * 7);
            pal = penas ? VIVID : PALETTE;
          }
          const fb = {
            h: r1(levels * 3.2 + 1), c: pal[Math.floor(R() * pal.length)], rc: ROOFS[Math.floor(R() * ROOFS.length)],
            p: flat(ring), g: 1, s: shop ? 1 : undefined,
          };
          // en el Malecón 2000 no hay fachadas de relleno; el lote se arma igual (mismos números al azar y la misma
          // grilla) para que el resto de la ciudad no cambie, pero no se guarda (pipeline/malecon-zona.mjs)
          if (!inMalecon(bx, bz)) getChunk(chunkKey(bx, bz)).buildings.push(fb);
          filler++;
          placed = true;
        }
      }
      t += lotW + (placed ? 0.3 : 2);
    }
  }
}

// ---------- campus: pabellones donde el mapa no trae edificios, y la puerta hacia la calle ----------
const segGrid = new Map();
const SG = 50;
for (const sg of roadSegs) {
  if (!sg.drive) continue;
  const i0 = Math.floor(Math.min(sg.a[0], sg.b[0]) / SG), i1 = Math.floor(Math.max(sg.a[0], sg.b[0]) / SG);
  const j0 = Math.floor(Math.min(sg.a[1], sg.b[1]) / SG), j1 = Math.floor(Math.max(sg.a[1], sg.b[1]) / SG);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = i * 100003 + j;
    if (!segGrid.has(k)) segGrid.set(k, []);
    segGrid.get(k).push(sg);
  }
}
function nearestDrive(x, z) {
  let best = Infinity;
  const i0 = Math.floor(x / SG) - 1, j0 = Math.floor(z / SG) - 1;
  for (let i = i0; i <= i0 + 2; i++) for (let j = j0; j <= j0 + 2; j++) for (const sg of segGrid.get(i * 100003 + j) || []) {
    const dx = sg.b[0] - sg.a[0], dz = sg.b[1] - sg.a[1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - sg.a[0]) * dx + (z - sg.a[1]) * dz) / l2));
    best = Math.min(best, Math.hypot(x - sg.a[0] - dx * t, z - sg.a[1] - dz * t) - sg.w / 2);
  }
  return best;
}
function freeIn(rect, ring) {
  const [p0, p1, , p3] = rect;
  const ux = p1[0] - p0[0], uz = p1[1] - p0[1], vx = p3[0] - p0[0], vz = p3[1] - p0[1];
  const nu = Math.ceil(Math.hypot(ux, uz) / 2), nv = Math.ceil(Math.hypot(vx, vz) / 2);
  for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
    const x = p0[0] + (ux * a) / nu + (vx * b) / nv, z = p0[1] + (uz * a) / nu + (vz * b) / nv;
    if (!pointInRing(x, z, ring)) return false;
    const i = gi(x, z);
    if (i < 0 || grid[i] === 1 || grid[i] >= 3) return false;
  }
  return true;
}
const SCHOOL_COL = ['#f1ead6', '#e8eef2', '#f3e2b8', '#dfe9e1', '#f6efe4'];
let pavilions = 0;
const campusByFp = new Map(campusRings.map((c) => [c.fp, c]));
for (const c of campusRings) {
  // puerta: el punto del borde más cerca de una calle
  const ring = c.ring;
  let gate = null, gd = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 8) continue;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const d = nearestDrive(mx, mz) - Math.min(len, 60) * 0.02;
    if (d < gd) { gd = d; gate = [r1(mx), r1(mz), +((b[0] - a[0]) / len).toFixed(3), +((b[1] - a[1]) / len).toFixed(3)]; }
  }
  c.gate = gd < 40 ? gate : null;
  // pabellones
  if (c.a < 1500) continue;
  let covered = 0, cells = 0;
  for (let z = c.z0; z <= c.z1; z += CELL) for (let x = c.x0; x <= c.x1; x += CELL) {
    if (!pointInRing(x, z, ring)) continue;
    cells++;
    if (grid[gi(x, z)] === 3) covered++;
  }
  if (!cells || covered / cells > 0.18) continue;
  let le = 0, ux = 1, uz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > le) { le = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; }
  }
  const vx = -uz, vz = ux;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) { const u = x * ux + z * uz, v = x * vx + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const R = rng(Math.round(c.x0 * 7 + c.z0 * 13));
  const max = Math.min(6, 1 + Math.floor(c.a / 3000));
  const L = Math.max(18, Math.min(60, (u1 - u0) * 0.45)), D = c.e === 'un' ? 14 : 11;
  let placed = 0, area = covered * CELL * CELL;
  for (let v = v0 + 7; v + D < v1 - 5 && placed < max; v += D + 16) {
    for (let u = u0 + 7; u + L < u1 - 5 && placed < max; u += L + 12) {
      const P = (uu, vv) => [ux * uu + vx * vv, uz * uu + vz * vv];
      let rect = [P(u, v), P(u + L, v), P(u + L, v + D), P(u, v + D)];
      if (!freeIn(rect, ring)) continue;
      if ((area + L * D) / c.a > 0.32) break;
      if (ringArea(rect) < 0) rect = rect.slice().reverse();
      fillRing(rect, 3);
      const [bx, bz] = centroid(rect);
      const lv = c.e === 'un' ? 3 + Math.floor(R() * 3) : 2 + Math.floor(R() * 2);
      getChunk(chunkKey(bx, bz)).buildings.push({
        h: r1(lv * 3.4 + 1), c: SCHOOL_COL[Math.floor(R() * SCHOOL_COL.length)], rc: '#9a8f80',
        p: flat(rect.map((q) => [r1(q[0]), r1(q[1])])), g: 1, k: c.e,
      });
      area += L * D; placed++; pavilions++;
    }
  }
}
for (const ch of chunks.values()) for (const a of ch.areas) {
  const c = a.k === 'campus' && campusByFp.get(a.p);
  if (c && c.gate && a.m) a.gt = c.gate;
}

// ---------- árboles ----------
let trees = 0;
for (const n of nodes.values()) {
  if (n.tags && n.tags.natural === 'tree') {
    const [x, z] = proj(n.lat, n.lon);
    if (inBox(x, z) && keep(x, z)) { getChunk(chunkKey(x, z)).trees.push(r1(x), r1(z)); trees++; }
  }
}
for (const w of ways.values()) {
  if (!w.tags || w.tags.natural !== 'tree_row') continue;
  const pts = w.nodes.map(P).filter(Boolean);
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < len; s += 9) {
      const x = a[0] + ((b[0] - a[0]) * s) / len, z = a[1] + ((b[1] - a[1]) * s) / len;
      if (inBox(x, z) && keep(x, z)) { getChunk(chunkKey(x, z)).trees.push(r1(x), r1(z)); trees++; }
    }
  }
}
for (const a of occAreas) {
  if ((a.kind !== 'park' && a.kind !== 'wood' && a.kind !== 'plaza') || a.bare) continue;
  const area = Math.abs(ringArea(a.ring));
  const dens = a.kind === 'wood' ? 70 : a.kind === 'park' ? 160 : 450;
  const n = Math.min(400, Math.floor(area / dens));
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of a.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  let placed = 0, tries = 0;
  while (placed < n && tries++ < n * 20) {
    const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
    if (!pointInRing(x, z, a.ring)) continue;
    const i = gi(x, z);
    if (i < 0 || grid[i] === 1 || grid[i] === 3 || grid[i] === 4) continue;
    getChunk(chunkKey(x, z)).trees.push(r1(x), r1(z));
    placed++; trees++;
  }
}

// palmeras a los lados (y en el parterre) de las avenidas principales
const PALM_RE = /Am[eé]ricas|Orellana|Avenida Kennedy|V[ií]ctor Emilio Estrada|Juan Tanca Marengo|Carlos Julio Arosemena|Pedro Men[eé]ndez|Narcisa de Jes[uú]s|Las Monjas|Del Periodista|San Jorge|Malec[oó]n/i;
let palms = 0;
for (const s of roadSegs) {
  if (!s.drive || !PALM_RE.test(s.name)) continue;
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1];
  const len = Math.hypot(dx, dz);
  if (len < 8) continue;
  const ux = dx / len, uz = dz / len;
  for (const side of [-1, 1]) {
    const off = s.w / 2 + 2.2;
    for (let t = 6 + hash(Math.round(s.a[0] * 7 + side)) * 8; t < len - 3; t += 15) {
      const x = s.a[0] + ux * t - uz * side * off, z = s.a[1] + uz * t + ux * side * off;
      if (!inBox(x, z) || !keep(x, z)) continue;
      const i = gi(x, z);
      if (i < 0 || grid[i] !== 0) continue;
      grid[i] = 2;
      const c = getChunk(chunkKey(x, z));
      (c.palms || (c.palms = [])).push(r1(x), r1(z));
      palms++;
    }
  }
}

// ---------- puntos de interés ----------
const pois = [];
const POI_KEYS = ['tourism', 'historic', 'man_made', 'amenity', 'leisure', 'memorial', 'artwork_type', 'aerialway', 'natural', 'building'];
const seenNames = new Set();
function addPoi(name, t, x, z) {
  if (!name || !inBox(x, z) || !keep(x, z)) return;
  const key = name + '|' + Math.round(x / 30) + '|' + Math.round(z / 30);
  if (seenNames.has(key)) return;
  seenNames.add(key);
  const k = POI_KEYS.find((k) => t[k]);
  pois.push({ n: name, k: k ? `${k}=${t[k]}` : '', x: r1(x), z: r1(z) });
}
for (const n of nodes.values()) if (n.tags && n.tags.name) addPoi(n.tags.name, n.tags, ...proj(n.lat, n.lon));
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !t.name || t.highway) continue;
  if (!POI_KEYS.some((k) => t[k]) && !t.place) continue;
  const ring = wayRing(w);
  if (ring.length) addPoi(t.name, t, ...centroid(ring));
}

// ---------- Aerovía ----------
const aerovia = { lines: [], stations: [], pylons: [] };
for (const w of ways.values()) {
  if (w.tags && ['gondola', 'cable_car'].includes(w.tags.aerialway)) {
    aerovia.lines.push({ n: w.tags.name, p: flat(w.nodes.map(P).filter(Boolean)) });
  }
}
for (const n of nodes.values()) {
  if (!n.tags) continue;
  if (n.tags.aerialway === 'station') {
    const [x, z] = proj(n.lat, n.lon);
    aerovia.stations.push({ n: n.tags.name || 'Estación', x: r1(x), z: r1(z) });
  }
}
// el edificio de cada estación (way aerialway=station): su rectángulo orientado, para dibujar la estación con su
// tamaño y quitar el edificio genérico que OSM pone ahí (bx, bz = el centro con que world.js lo reconoce)
for (const w of ways.values()) {
  if (!w.tags || w.tags.aerialway !== 'station' || !w.tags.building) continue;
  const ring = wayRing(w);
  if (ring.length < 3) continue;
  let best = null;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of ring) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0);
    if (!best || A < best.A) { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; best = { A, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, a: Math.atan2(uz, ux), L: u1 - u0, W: v1 - v0 }; }
  }
  if (!best) continue;
  const [bx, bz] = centroid(ring);
  let st = null, sd = 45;
  for (const s of aerovia.stations) { const d = Math.hypot(s.x - best.cx, s.z - best.cz); if (d < sd) { sd = d; st = s; } }
  const hall = { x: r1(best.cx), z: r1(best.cz), a: Math.round(best.a * 1000) / 1000, L: r1(best.L), W: r1(best.W), bx: r1(bx), bz: r1(bz) };
  if (st && !st.hall) st.hall = hall;
  else (aerovia.halls || (aerovia.halls = [])).push({ ...hall, tech: /technical/i.test(w.tags.note || '') ? 1 : 0 });
}
// las calles con carros junto a cada estación (x1, z1, x2, z2, ancho): la torre de la escalera va donde no estorbe (aerovia.js)
for (const st of aerovia.stations) {
  if (!st.hall) continue;
  const near = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !DRIVABLE.has(t.highway) || t.area === 'yes' || !w.nodes) continue;
    if (t.tunnel && t.tunnel !== 'no') continue;
    const lanes = parseInt(t.lanes, 10);
    const width = Number.isFinite(lanes) ? lanes * 3.4 + 1.2 : ROAD_W[t.highway] || 8;
    const pts = w.nodes.map(P).filter(Boolean);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((st.hall.x - x1) * dx + (st.hall.z - z1) * dz) / l2));
      if (Math.hypot(x1 + dx * k - st.hall.x, z1 + dz * k - st.hall.z) > 70) continue;
      near.push(r1(x1), r1(z1), r1(x2), r1(z2), r1(width));
    }
  }
  st.roads = near;
}
// las torres son nodos del cable; las marcamos desde la línea
for (const w of ways.values()) {
  if (!w.tags || w.tags.aerialway !== 'gondola') continue;
  for (const id of w.nodes) {
    const n = nodes.get(id);
    if (n && n.tags && n.tags.aerialway === 'pylon') aerovia.pylons.push(...proj(n.lat, n.lon).map(r1));
  }
}

// ---------- escalinatas de Las Peñas (Cerro Santa Ana) ----------
// Se guardan aparte para numerar los escalones y decorar el recorrido.
const stairs = [];
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || t.highway !== 'steps' || !t.name || !/escalinata/i.test(t.name)) continue;
  const pts = w.nodes.map(P).filter(Boolean);
  if (pts.length < 2 || !pts.some(([x, z]) => inBox(x, z))) continue;
  const count = parseInt(t.step_count, 10);
  stairs.push({ n: t.name, steps: Number.isFinite(count) ? count : undefined, p: flat(pts) });
}
// une los tramos que comparten nombre y extremo (la de Diego Noboa viene en dos partes)
for (let changed = true; changed; ) {
  changed = false;
  for (let i = 0; i < stairs.length && !changed; i++) for (let j = 0; j < stairs.length && !changed; j++) {
    if (i === j || stairs[i].n !== stairs[j].n) continue;
    const a = stairs[i].p, b = stairs[j].p;
    if (Math.hypot(a[a.length - 2] - b[0], a[a.length - 1] - b[1]) < 10) {
      stairs[i].p = a.concat(b.slice(2));
      stairs.splice(j, 1);
      changed = true;
    }
  }
}

// ---------- lugares del norte modelados a mano: contornos que el juego necesita ----------
// (estadio, coliseo, aeropuerto, terminal terrestre y centros comerciales)
const places = { malls: [], airport: { taxiways: [], aprons: [], stands: [], bridges: [] } };
const ringOf = (w) => flat(wayRing(w));
const relRing = (r) => { const o = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref); const rr = assembleRings(o); return rr.length ? flat(rr.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0]) : null; };
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !w.nodes) continue;
  const closed = w.nodes[0] === w.nodes[w.nodes.length - 1];
  if (t.leisure === 'stadium' && /Estadio Modelo/i.test(t.name || '')) places.stadium = ringOf(w);
  if (t.building && /Coliseo Cerrado Voltaire/i.test(t.name || '')) places.coliseo = ringOf(w);
  if (t.aeroway === 'runway') places.airport.runway = { p: flat(w.nodes.map(P).filter(Boolean)), w: parseFloat(t.width) || 45, ref: t.ref };
  if (t.aeroway === 'taxiway') places.airport.taxiways.push(flat(w.nodes.map(P).filter(Boolean)));
  if (t.aeroway === 'apron' && closed) places.airport.aprons.push(ringOf(w));
  if (t.aeroway === 'terminal' && closed) places.airport.terminal = ringOf(w);
  if (t.aeroway === 'jet_bridge') places.airport.bridges.push(flat(w.nodes.map(P).filter(Boolean)));
  if (t.landuse === 'retail' && closed && MALL_RE.test(t.name || '')) places.malls.push({ n: t.name, area: ringOf(w) });
  // el edificio de la Terminal Terrestre; en OSM a veces pierde el nombre, por eso también va por su id (way 1133404068)
  if (t['building:part'] && (/Terminal Terrestre/i.test(t.name || '') || w.id === 1133404068)) places.terminal = ringOf(w);
  if (t.building && /^Policentro$/i.test(t.name || '')) places.malls.push({ n: 'Policentro', b: ringOf(w) });
}
for (const n of nodes.values()) {
  if (n.tags && n.tags.aeroway === 'parking_position') places.airport.stands.push(proj(n.lat, n.lon).map(r1));
}
for (const w of ways.values()) {
  // las posiciones suelen ser líneas: punto de parada (primer nodo) y hacia dónde mira el avión (último)
  if (!w.tags || w.tags.aeroway !== 'parking_position' || !w.nodes) continue;
  const pts = w.nodes.map(P).filter(Boolean);
  if (pts.length >= 2) places.airport.stands.push([r1(pts[0][0]), r1(pts[0][1]), r1(pts[pts.length - 1][0]), r1(pts[pts.length - 1][1])]);
}
for (const r of rels) {
  const t = r.tags || {};
  // el Estadio Modelo; en OSM la relación del edificio pasó a llamarse "Estadio Alberto Spencer"
  if (t.building && /Estadio (Modelo|Alberto Spencer)/i.test(t.name || '')) places.stadiumBuilding = relRing(r);
}
// la terminal de pasajeros está al lado oeste de la pista; se guarda solo lo que cae en el mapa
places.airport.stands = places.airport.stands.filter((v) => inBox(v[0], v[1]));

// Para San Marino, Mall del Sol y el Terminal Terrestre OSM no trae el edificio principal (o solo un pedazo):
// se busca el rectángulo más grande dentro del predio que no pise ninguna calle, y ahí va el modelo.
function obox(p) {
  const n = p.length / 2; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = Math.atan2(p[j * 2 + 1] - p[i * 2 + 1], p[j * 2] - p[i * 2]);
    const ux = Math.cos(a), uz = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k++) { const u = p[k * 2] * ux + p[k * 2 + 1] * uz, v = -p[k * 2] * uz + p[k * 2 + 1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    if (!best || (u1 - u0) * (v1 - v0) < best.area) {
      let L = u1 - u0, W = v1 - v0, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, ang = a;
      const cx = cu * ux - cv * uz, cz = cu * uz + cv * ux;
      if (W > L) { [L, W] = [W, L]; ang += Math.PI / 2; }
      best = { area: (u1 - u0) * (v1 - v0), L, W, ang, cx, cz };
    }
  }
  return best;
}
function freeRect(ring) {
  const ob = obox(ring), ux = Math.cos(ob.ang), uz = Math.sin(ob.ang);
  const loc = [];
  for (const s of roadSegs) {
    if (!s.drive) continue;
    const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), k = Math.max(1, Math.ceil(L / 3));
    for (let i = 0; i <= k; i++) {
      const dx = s.a[0] + (s.b[0] - s.a[0]) * i / k - ob.cx, dz = s.a[1] + (s.b[1] - s.a[1]) * i / k - ob.cz;
      if (Math.abs(dx) > 400 || Math.abs(dz) > 400) continue;
      loc.push(dx * ux + dz * uz, -dx * uz + dz * ux, s.w / 2 + 3);
    }
  }
  let best = null;
  for (let cu = -ob.L / 2; cu <= ob.L / 2; cu += 6) for (let cv = -ob.W / 2; cv <= ob.W / 2; cv += 6) for (let L = 50; L <= ob.L; L += 6) {
    const W = Math.min(L * 0.62, ob.W);
    if (Math.abs(cu) + L / 2 > ob.L / 2 || Math.abs(cv) + W / 2 > ob.W / 2) break;
    let hit = false;
    for (let i = 0; i < loc.length; i += 3) if (Math.abs(loc[i] - cu) < L / 2 + loc[i + 2] && Math.abs(loc[i + 1] - cv) < W / 2 + loc[i + 2]) { hit = true; break; }
    if (hit) break;
    if (!best || L * W > best.L * best.W) best = { cu, cv, L, W };
  }
  if (!best) return null;
  return { x: r1(ob.cx + best.cu * ux - best.cv * uz), z: r1(ob.cz + best.cu * uz + best.cv * ux), L: r1(best.L), W: r1(best.W), a: Math.round(ob.ang * 1000) / 1000 };
}
// puntos del Estero Salado para los botes: agua abierta, lejos de puentes y calles
{
  const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const est = water.filter((w) => !(w.n && /Guayas|Daule/i.test(w.n)) && w.p.length / 2 > 40);
  const inW = (x, z) => est.some((w) => pip(x, z, w.p));
  const roadNear = (x, z, r) => roadSegs.some((s) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1; let t = ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < r + s.w / 2; });
  const spots = [];
  for (const w of est) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < w.p.length; i += 2) { x0 = Math.min(x0, w.p[i]); x1 = Math.max(x1, w.p[i]); z0 = Math.min(z0, w.p[i + 1]); z1 = Math.max(z1, w.p[i + 1]); }
    for (let x = x0 + 30; x < x1; x += 40) for (let z = z0 + 30; z < z1; z += 40) {
      if (!inBox(x, z) || spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 300)) continue;
      let d = null;
      if ([-25, 0, 25].every((o) => inW(x + o, z) && inW(x + o, z + 7) && inW(x + o, z - 7))) d = 0;
      else if ([-25, 0, 25].every((o) => inW(x, z + o) && inW(x + 7, z + o) && inW(x - 7, z + o))) d = 1;
      if (d === null || roadNear(x, z, 45)) continue;
      spots.push([r1(x), r1(z), d]);
    }
  }
  places.boats = spots;
}

// ---------- puentes: aberturas en la orilla ----------
// Las orillas del agua son paredes en el juego. Donde un puente (o su rampa) cruza la orilla se deja
// una abertura del ancho del tablero: w.g = [lado, t0, t1, ...] (t: fracción del lado del polígono).
{
  // (también los dos puentes peatonales de la Isla Santay, que se caminan)
  const walk = (s) => s.drive || SANTAY_BRIDGES.includes(s.wid);
  const bridges = roadSegs.filter((s) => walk(s) && s.bridge);
  const ends = bridges.flatMap((s) => [s.a, s.b]);
  const nearBridge = (p) => ends.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 60);
  const cands = roadSegs.filter((s) => walk(s) && (s.bridge || nearBridge(s.a) || nearBridge(s.b)));
  // intersección de la recta a→b (param t) con la recta c→d (param u)
  const cross = (ax, az, bx, bz, cx, cz, dx, dz) => {
    const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    return [((cx - ax) * sz - (cz - az) * sx) / den, ((cx - ax) * rz - (cz - az) * rx) / den];
  };
  let gaps = 0;
  for (const w of water) {
    const p = w.p, n = p.length / 2;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    const segs = cands.filter((s) => Math.max(s.a[0], s.b[0]) > x0 - 20 && Math.min(s.a[0], s.b[0]) < x1 + 20 && Math.max(s.a[1], s.b[1]) > z0 - 20 && Math.min(s.a[1], s.b[1]) < z1 + 20);
    if (!segs.length) continue;
    const g = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.01) continue;
      for (const s of segs) {
        const c = cross(ax, az, bx, bz, s.a[0], s.a[1], s.b[0], s.b[1]);
        if (!c || c[0] < 0 || c[0] > 1 || c[1] < -0.02 || c[1] > 1.02) continue;
        const sl = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, nx = -(s.b[1] - s.a[1]) / sl, nz = (s.b[0] - s.a[0]) / sl;
        const ts = [c[0]];
        for (const o of [-1, 1]) {
          const h = o * (s.w / 2 + 1.4);
          const k = cross(ax, az, bx, bz, s.a[0] + nx * h, s.a[1] + nz * h, s.b[0] + nx * h, s.b[1] + nz * h);
          if (k) ts.push(k[0]);
        }
        let t0 = Math.max(0, Math.min(...ts) - 0.5 / L), t1 = Math.min(1, Math.max(...ts) + 0.5 / L);
        if ((t1 - t0) * L > 80) continue; // cruce casi paralelo a la orilla: no es una entrada al puente
        g.push(i, Math.round(t0 * 1e5) / 1e5, Math.round(t1 * 1e5) / 1e5);
        gaps++;
      }
    }
    if (g.length) w.g = g;
  }
  console.log('aberturas de puentes en la orilla:', gaps);
  // el agua sacada de la línea de costa: los lados sobre el recuadro del corte no son orilla
  for (const w of water) {
    if (!w.b) continue;
    if (w.b.length) w.g = (w.g || []).concat(w.b.flatMap((i) => [i, 0, 1]));
    delete w.b;
  }
}

// ---------- norte: Garzota, Alborada, Sauces y los puentes (modelos hechos a mano en src/sauces.js) ----------
{
  const N = {};
  const wayById = (id) => ways.get(id);
  const ptsOf = (w) => w.nodes.map(P).filter(Boolean);
  const findWay = (test) => [...ways.values()].find((w) => w.tags && test(w.tags, w));
  const ringBy = (test) => { const w = findWay((t, w) => test(t) && w.nodes[0] === w.nodes[w.nodes.length - 1]); return w ? flat(wayRing(w)) : null; };
  N.garzocentro = ringBy((t) => t.landuse === 'retail' && /^Garzocentro/i.test(t.name || ''));
  if (N.garzocentro) {
    // edificios de OSM dentro del Garzocentro (se dibujan con locales y portales)
    const gz = []; for (let i = 0; i < N.garzocentro.length; i += 2) gz.push([N.garzocentro[i], N.garzocentro[i + 1]]);
    N.garzoBlds = [...ways.values()].filter((w) => w.tags && w.tags.building && w.nodes[0] === w.nodes[w.nodes.length - 1])
      .map((w) => wayRing(w)).filter((r) => r.length > 2 && pointInRing(...centroid(r), gz)).map(flat);
  }
  N.plazaMayor = [...ways.values()].filter((w) => w.tags && w.tags.landuse === 'retail' && /^CC\. Plaza Mayor/i.test(w.tags.name || '')).map((w) => flat(wayRing(w)));
  N.alborada = ringBy((t) => t.building && /Santuario.*Alborada/i.test(t.name || ''));
  N.mercado = ringBy((t) => t.amenity === 'marketplace' && /Sauces 9/i.test(t.name || ''));
  const node = (re, key = 'name') => [...nodes.values()].find((n) => n.tags && re.test(n.tags[key] || ''));
  const ni = node(/Santa Isabel Madre del Precursor/i);
  if (ni) {
    // la iglesia mira a la calle más cercana
    const [x, z] = proj(ni.lat, ni.lon);
    let best = null;
    for (const sg of roadSegs) {
      if (!sg.drive) continue;
      const dx = sg.b[0] - sg.a[0], dz = sg.b[1] - sg.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - sg.a[0]) * dx + (z - sg.a[1]) * dz) / L2));
      const d = Math.hypot(x - sg.a[0] - dx * t, z - sg.a[1] - dz * t);
      if (!best || d < best.d) best = { d, a: Math.atan2(dz, dx), fx: sg.a[0] + dx * t - x, fz: sg.a[1] + dz * t - z };
    }
    N.santaIsabel = { x: r1(x), z: r1(z), a: best ? Math.round(best.a * 1000) / 1000 : 0, f: best ? [r1(best.fx), r1(best.fz)] : [0, 1] };
  }
  const nc = node(/H[eé]roes del Cenepa/i);
  // redondeles: centro y radio a partir de la calle que da la vuelta
  const ringOfRoads = (re) => {
    const pts = [...ways.values()].filter((w) => w.tags && w.tags.highway && re.test(w.tags.name || '')).flatMap(ptsOf);
    if (!pts.length) return null;
    const [cx, cz] = centroid(pts);
    const r = pts.reduce((s, p) => s + Math.hypot(p[0] - cx, p[1] - cz), 0) / pts.length;
    return { x: r1(cx), z: r1(cz), r: r1(r) };
  };
  N.cenepa = ringOfRoads(/^Redondel de los H[eé]roes del Cenepa/i);
  if (N.cenepa && nc) { const [x, z] = proj(nc.lat, nc.lon); N.cenepa.m = [r1(x), r1(z)]; }
  N.bosque = ringOfRoads(/^Redondel Antonio Parra Velasco/i);
  // puentes con nombre (cada calzada por separado)
  N.bridges = [...ways.values()].filter((w) => w.tags && w.tags.bridge && w.tags.bridge !== 'no' && w.tags.highway && /Puente (Unidad Nacional|Guasamda|Guayaquil ?- ?Daule)/i.test(w.tags.name || ''))
    .map((w) => ({ n: w.tags.name, w: parseFloat(w.tags.width) || ROAD_W[w.tags.highway] || 12, p: flat(ptsOf(w)) }));
  places.north2 = N;
  console.log('norte 2:', Object.fromEntries(Object.entries(N).map(([k, v]) => [k, Array.isArray(v) ? v.length : v ? 'ok' : 'FALTA'])));
}

// ---------- Metrovía: estaciones de las troncales ----------
// Paradas de las rutas troncales (T1, T2, T3 y el expreso) y las áreas de parada de la red Metrovía.
// Cada estación sale como un andén orientado: centro, ángulo, largo, ancho y de qué lado paran los buses.
{
  // rectángulo de área mínima (L a lo largo de u, el lado largo)
  const orientedBox = (pts) => {
    let best = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.5) continue;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of pts) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const A = (u1 - u0) * (v1 - v0);
      if (!best || A < best.A) {
        const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, cx = cu * ux - cv * uz, cz = cu * uz + cv * ux;
        best = u1 - u0 >= v1 - v0 ? { A, cx, cz, ux, uz, L: u1 - u0, W: v1 - v0 } : { A, cx, cz, ux: -uz, uz: ux, L: v1 - v0, W: u1 - u0 };
      }
    }
    return best || { cx: pts[0][0], cz: pts[0][1], ux: 1, uz: 0, L: 0, W: 0 };
  };
  const isMetro = (t) => /metrov/i.test((t.network || '') + ' ' + (t.name || '') + ' ' + (t.operator || ''));
  const trunk = rels.filter((r) => r.tags && /^(bus|trolleybus)$/.test(r.tags.route || '') && (isMetro(r.tags) || /^T[1-3]\b|Troncal|Express/i.test(r.tags.name || '')) && /^T[1-3]\b|Troncal|Express/i.test((r.tags.name || '') + ' ' + (r.tags.ref || '')));
  const areas = rels.filter((r) => r.tags && r.tags.public_transport === 'stop_area' && isMetro(r.tags) && r.tags.name);
  const memberPts = (m) => {
    if (m.type === 'node') { const p = P(m.ref); return p ? { pts: [p], way: null } : null; }
    if (m.type === 'way') { const w = ways.get(m.ref); if (!w) return null; const pts = w.nodes.map(P).filter(Boolean); return pts.length ? { pts, way: w } : null; }
    return null;
  };
  const items = []; // { pts, way, name, area }
  const used = new Set();
  for (const a of areas) for (const m of a.members) {
    const r = memberPts(m); if (!r) continue;
    used.add(m.type[0] + m.ref);
    items.push({ ...r, name: a.tags.name, area: a.id });
  }
  for (const r of trunk) for (const m of r.members) {
    if (!/stop|platform/.test(m.role) || used.has(m.type[0] + m.ref)) continue;
    used.add(m.type[0] + m.ref);
    const q = memberPts(m); if (!q) continue;
    const src = m.type === 'node' ? nodes.get(m.ref) : ways.get(m.ref);
    let name = (src && src.tags && src.tags.name) || '';
    name = name.replace(/^(Estaci[oó]n\s+)?Metrov[ií]a\s*/i, '').trim();
    items.push({ ...q, name, area: null });
  }
  // agrupa por área o por cercanía (40 m)
  const groups = [];
  for (const it of items) {
    const [cx, cz] = centroid(it.pts);
    if (!inBox(cx, cz) || !keep(cx, cz)) continue;
    let g = it.area ? groups.find((g) => g.area === it.area) : null;
    if (!g) g = groups.find((g) => Math.hypot(g.x - cx, g.z - cz) < 40 && (!it.area || !g.area));
    if (!g) { g = { area: it.area, x: cx, z: cz, items: [] }; groups.push(g); }
    g.items.push(it);
    const all = g.items.flatMap((i) => i.pts); [g.x, g.z] = centroid(all);
  }
  // une grupos muy cercanos (dos áreas de la misma estación, una por sentido)
  const busSegs = roadSegs.filter((s) => s.drive);
  const nearestRoad = (x, z, R = 30) => {
    let best = null;
    for (const s of busSegs) {
      if (Math.min(s.a[0], s.b[0]) > x + R || Math.max(s.a[0], s.b[0]) < x - R || Math.min(s.a[1], s.b[1]) > z + R || Math.max(s.a[1], s.b[1]) < z - R) continue;
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
      const px = s.a[0] + dx * t, pz = s.a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (!best || d - s.w / 2 < best.e) best = { s, d, e: d - s.w / 2, px, pz, ux: dx / Math.sqrt(L2), uz: dz / Math.sqrt(L2) };
    }
    return best;
  };
  // ¿el andén (caja orientada) pisa alguna calzada? devuelve cuánto
  const overlap = (x, z, ux, uz, L, W) => {
    let worst = 0;
    for (let k = -2; k <= 2; k++) {
      const qx = x + ux * (L / 2 - 1) * (k / 2), qz = z + uz * (L / 2 - 1) * (k / 2);
      const r = nearestRoad(qx, qz, 20);
      if (r && r.e < W / 2) worst = Math.max(worst, W / 2 - r.e);
    }
    return worst;
  };
  let _stops = null;
  const namedStops = () => _stops || (_stops = [...nodes.values(), ...ways.values()].filter((e) => e.tags && e.tags.name && !/^\d+$/.test(e.tags.name) && (e.tags.public_transport === 'platform' || e.tags.highway === 'bus_stop')).map((e) => {
    const p = e.type === 'node' ? P(e.id) : centroid((e.nodes || []).map(P).filter(Boolean));
    return p && { n: e.tags.name.replace(/^(Parada|Paradero)\s+(de\s+)?(Metrov[ií]a\s+)?/i, '').trim(), x: p[0], z: p[1] };
  }).filter((q) => q && isFinite(q.x)));
  const out = [];
  let moved = 0, loose = 0;
  for (const g of groups) {
    const names = g.items.map((i) => i.name).filter(Boolean);
    let name = names.sort((a, b) => names.filter((n) => n === b).length - names.filter((n) => n === a).length)[0] || '';
    if (/terminal/i.test(name)) continue; // las terminales son edificios grandes, no andenes
    // eje: el lado más largo del andén de OSM, o la calle más cercana
    const pw = g.items.find((i) => i.way && i.pts.length >= 3);
    let x = g.x, z = g.z, ux, uz, L = 30, W = 4.2;
    if (pw) {
      const ob = orientedBox(pw.pts);
      ux = ob.ux; uz = ob.uz; [x, z] = [ob.cx, ob.cz];
      L = Math.max(22, Math.min(40, ob.L)); W = Math.max(3.4, Math.min(6, ob.W));
    }
    const r = nearestRoad(x, z);
    if (!r) continue;
    if (!pw) { ux = r.ux; uz = r.uz; }
    if (ux * r.ux + uz * r.uz < 0) { ux = -ux; uz = -uz; }
    // fuera de la calzada: se corre hacia el lado donde ya está (o al parterre / a la derecha)
    let nx = -uz, nz = ux;
    let side = Math.sign((x - r.px) * nx + (z - r.pz) * nz);
    if (!side || r.d < 1) side = r.s.rec && r.s.rec.m ? r.s.rec.m : -1;
    let ov = overlap(x, z, ux, uz, L, W), tries = 0;
    while (ov > 0.05 && tries < 12) { x += nx * side * (ov + 0.3); z += nz * side * (ov + 0.3); ov = overlap(x, z, ux, uz, L, W); tries++; moved++; }
    const solid = ov <= 0.05;
    if (!solid) loose++;
    // de qué lados hay calzada pegada al andén: 1 izquierda (normal), 2 derecha, 3 ambos
    let doors = 0;
    for (const sd of [1, -1]) {
      const qx = x + nx * sd * (W / 2 + 2.5), qz = z + nz * sd * (W / 2 + 2.5);
      const q = nearestRoad(qx, qz, 15);
      if (q && q.e < 1.5) doors |= sd > 0 ? 1 : 2;
    }
    if (!doors) doors = side > 0 ? 2 : 1;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 8)) continue; // misma estación en dos áreas
    name = name.replace(/^[-–\s]+/, '').replace(/Ciudadella/g, 'Ciudadela').replace(/^(Parada|Paradero)\s+(de\s+)?(Metrov[ií]a\s+)?/i, '');
    // andenes del Expreso que en OSM solo tienen número: el nombre de la parada más cercana
    const clean = (n) => n.replace(/^(Parada|Paradero)\s+(de\s+)?(Metrov[ií]a\s+)?/i, '').trim();
    if (!name || /^\d+$/.test(name)) { const alt = names.map(clean).find((n) => n && !/^\d+$/.test(n)); if (alt) name = alt; }
    if (!name || /^\d+$/.test(name)) { const q = namedStops().filter((n) => !/^\d+$/.test(n.n)).find((n) => Math.hypot(n.x - x, n.z - z) < 60); if (q) name = q.n; }
    name = name.replace(/^Abd[oó]n Calder[oó]n$/i, 'Abdón Calderón');
    out.push({ n: name, x: r1(x), z: r1(z), a: Math.round(Math.atan2(uz, ux) * 1000) / 1000, l: r1(L), w: r1(W), d: doors, ...(solid ? { s: 1 } : {}) });
  }
  // Estaciones fijadas (pipeline/metro-fijas.json): quedan donde ya estaban aunque cambien los anchos de las calles o los
  // parterres, porque las rutas, las paradas y los buses (metroroutes.json) se arman a partir de estos puntos. Al angostar
  // calzadas, el corrimiento de arriba llegó a mover 24 estaciones (Gallegos Lara, 100 m). Para recolocar una, se quita de esa lista.
  let pinned = 0;
  {
    const F = new URL('./metro-fijas.json', import.meta.url);
    const fijas = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : [];
    const libre = new Set(fijas);
    for (let i = 0; i < out.length; i++) {
      let best = null, bd = 150;
      for (const f of libre) { if (f.n !== out[i].n) continue; const d = Math.hypot(f.x - out[i].x, f.z - out[i].z); if (d < bd) { bd = d; best = f; } }
      if (best) { libre.delete(best); out[i] = { ...best }; pinned++; }
    }
  }
  places.metro = out;
  console.log('Metrovía: estaciones fijadas', pinned, 'de', out.length);
  console.log('Metrovía:', trunk.length, 'rutas troncales,', areas.length, 'áreas;', out.length, 'estaciones (corridas', moved, ', sin sólido', loose + ')');
}

// ---------- Parque Samanes: estadio, coliseo, concha acústica, lagunas y canchas (src/samanes.js) ----------
{
  const S = { pitches: [], lagoons: [], hide: [] };
  const [ax, az] = proj(-2.0985, -79.9075), [bx, bz] = proj(-2.1065, -79.8770);
  const inPark = (x, z) => x >= ax && x <= bx && z >= az && z <= bz;
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
    const r = wayRing(w);
    if (r.length < 3) continue;
    const [cx, cz] = centroid(r);
    if (!inPark(cx, cz)) continue;
    if (t.leisure === 'stadium' && /Benítez|Benitez/i.test(t.name || '')) S.stadium = flat(r);
    else if (/Abel Jim[eé]nez/i.test(t.name || '')) S.coliseo = flat(r);
    else if (t.amenity === 'theatre' && /Concha/i.test(t.name || '')) S.concha = flat(r);
    else if (t.natural === 'water' && !t.water?.match(/river|canal/)) S.lagoons.push(flat(r));
    else if (t.leisure === 'pitch' && !t.access) S.pitches.push({ s: (t.sport || '').split(';')[0], p: flat(r) });
  }
  // los edificios de OSM dentro del estadio (graderías) se reemplazan por el modelo
  if (S.stadium) {
    const sr = []; for (let i = 0; i < S.stadium.length; i += 2) sr.push([S.stadium[i], S.stadium[i + 1]]);
    for (const w of ways.values()) {
      if (!w.tags || !w.tags.building || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
      const r = wayRing(w); if (r.length < 3) continue;
      const [cx, cz] = centroid(r);
      if (pointInRing(cx, cz, sr)) S.hide.push([r1(cx), r1(cz)]);
    }
  }
  // las canchas que caen dentro del estadio son su propia cancha
  if (S.stadium) {
    const sr = []; for (let i = 0; i < S.stadium.length; i += 2) sr.push([S.stadium[i], S.stadium[i + 1]]);
    S.pitches = S.pitches.filter((p) => { let x = 0, z = 0; for (let i = 0; i < p.p.length; i += 2) { x += p.p[i]; z += p.p[i + 1]; } return !pointInRing((x * 2) / p.p.length, (z * 2) / p.p.length, sr); });
  }
  places.samanes = S;
  console.log('Samanes:', { estadio: !!S.stadium, coliseo: !!S.coliseo, concha: !!S.concha, lagunas: S.lagoons.length, canchas: S.pitches.length, ocultos: S.hide.length });
}

// La Garzota, Las Américas, Kennedy y Urdesa (pipeline/north3.mjs)
places.north3 = north3({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Kennedy/Urdesa:', Object.fromEntries(Object.entries(places.north3).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])));
// Academia y Liceo Naval, Hugo Ortiz, gimnasios, City Mall, City Office, La Rotonda, cementerios y La Joya (pipeline/north4.mjs)
places.north4 = north4({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Norte 4:', Object.fromEntries(Object.entries(places.north4).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])));
// Albán Borja, el complejo de Fedeguayas en Miraflores, Fedenador, los colegios 28 de Mayo y Dolores Sucre y el Club Nacional (pipeline/north5.mjs)
places.north5 = north5({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Miraflores:', Object.fromEntries(Object.entries(places.north5).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])), places.north5.notes);
// el circo y la feria de la explanada de la Joaquín Orrantia y la Av. de las Américas (pipeline/circo.mjs)
places.circo = circo({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, chunks, r1 });
console.log('Circo:', places.circo.lot ? places.circo.lot.length / 2 : 0, 'puntos,', (places.circo.hide || []).length, 'edificios ocultos', places.circo.notes);

// El sur: Capwell, Parque Forestal, Mall del Sur, Salesiana, Armada, Molinera… (pipeline/south.mjs)
places.south = south({ ways, nodes, rels, relRing, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Sur:', Object.fromEntries(Object.entries(places.south).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])), places.south.notes);
// El oeste: Monumental, Ciudad Deportiva, la embajada, la Católica, El Salitral, túneles y puentes (pipeline/west.mjs)
// Más al sur: Mercado Caraguay, Terminal 25 de Julio, Riocentro Sur, Complejo Judicial, Registro Civil, De Prati (pipeline/south2.mjs)
places.south2 = south2({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Sur 2:', Object.fromEntries(Object.entries(places.south2).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])), places.south2.notes);
// El Guasmo Sur y el Puerto Marítimo: ANDEC, la Maternidad, el Planetario, la Base Naval Sur, el puerto… (pipeline/south3.mjs)
places.south3 = south3({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
console.log('Sur 3:', Object.fromEntries(Object.entries(places.south3).map(([k, v]) => [k, Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : typeof v])), places.south3.notes,
  'contenedores:', Object.fromEntries(Object.entries(places.south3.yards).map(([k, v]) => [k, v.length])));
places.west = west({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Oeste:', Object.fromEntries(Object.entries(places.west).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])), places.west.notes);
// Los Ceibos y la ESPOL: campus Gustavo Galindo, colegios, Riocentro Ceibos, La Piazza, IESS, Centro de Arte, karts y moteles (pipeline/ceibos.mjs)
places.ceibos = ceibos({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Ceibos:', Object.fromEntries(Object.entries(places.ceibos).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])), places.ceibos.notes, places.ceibos.aprox);
// la Vía a la Costa: Puerto Azul con el Yacht Club, las urbanizaciones, el panteón, el terminal y Cerro Azul (pipeline/costa.mjs)
places.costa = costa({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
console.log('Costa:', Object.fromEntries(Object.entries(places.costa).map(([k, v]) => [k, Array.isArray(v) ? v.length : typeof v])), places.costa.routeLen, places.costa.notes, places.costa.aprox, places.costa.gates.map((g) => g.key));
// Ciudad Celeste y El Batán en la vía a Samborondón: centros comerciales, colegios, el Parque Bicentenario,
// las portadas de Parque Magno y Estribor, e Isla Celeste con el club de Babor (pipeline/celeste.mjs)
places.celeste = celeste({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
{
  const C = places.celeste, gm = Object.fromEntries(celesteRings({ ways, wayRing }).map((E) => [E.key, E.gm]));
  C.etapas = celesteWalls.etapas.map((e) => ({ ...e, gm: gm[e.key] }));
  C.egates = celesteWalls.gates; C.espots = celesteWalls.spots;
  C.notes.push(...celesteWalls.notes);
  // las fachadas de Ciudad Celeste (los seis modelos de las fotos que mandó Oswaldo) en las casas de relleno de las
  // etapas: cada casa de una o dos plantas lleva el frente hacia la calle más cercana y un modelo al azar
  // [frente A (x, z), frente B (x, z), fondo con signo, alto, modelo], de siete en siete (Estribor va en sus solares)
  C.fach = [];
  for (const E of celesteRings({ ways, wayRing })) {
    if (E.key === 'estribor') continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of E.ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    const segs = roadSegs.filter((r) => !r.bridge && Math.max(r.a[0], r.b[0]) > x0 - 40 && Math.min(r.a[0], r.b[0]) < x1 + 40 && Math.max(r.a[1], r.b[1]) > z0 - 40 && Math.min(r.a[1], r.b[1]) < z1 + 40);
    const roadD = (x, z) => {
      let m = Infinity;
      for (const r of segs) {
        const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / L2));
        m = Math.min(m, Math.hypot(x - r.a[0] - dx * t, z - r.a[1] - dz * t) - r.w / 2);
      }
      return m;
    };
    for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) for (let cz = Math.floor(z0 / CHUNK); cz <= Math.floor(z1 / CHUNK); cz++) {
      const c = chunks.get(`${cx}_${cz}`);
      if (!c) continue;
      for (const b of c.buildings) {
        if (b.g !== 1 || b.h > 7.6 || b.p.length !== 8 || b.s) continue;
        const Q = [[b.p[0], b.p[1]], [b.p[2], b.p[3]], [b.p[4], b.p[5]], [b.p[6], b.p[7]]];
        const mx = (Q[0][0] + Q[2][0]) / 2, mz = (Q[0][1] + Q[2][1]) / 2;
        if (!pointInRing(mx, mz, E.ring)) continue;
        let fi = 0, fd = Infinity;
        for (let k = 0; k < 4; k++) { const d = roadD((Q[k][0] + Q[(k + 1) % 4][0]) / 2, (Q[k][1] + Q[(k + 1) % 4][1]) / 2); if (d < fd) { fd = d; fi = k; } }
        if (fd > 14) continue;
        const A = Q[fi], B = Q[(fi + 1) % 4], W = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (W < 5.5) continue;
        let nx = -(B[1] - A[1]) / W, nz = (B[0] - A[0]) / W, sg = 1;
        if ((mx - A[0]) * nx + (mz - A[1]) * nz < 0) { nx = -nx; nz = -nz; sg = -1; }
        let D = 0;
        for (const [x, z] of Q) D = Math.max(D, (x - A[0]) * nx + (z - A[1]) * nz);
        const hs = Math.sin(mx * 12.9898 + mz * 78.233) * 43758.5453;
        C.fach.push(A[0], A[1], B[0], B[1], r1(D * sg), b.h, Math.floor((hs - Math.floor(hs)) * 6));
      }
    }
  }
  console.log(`Ciudad Celeste: ${C.fach.length / 7} casas con fachada de las fotos`);
  console.log(`Ciudad Celeste: ${C.etapas.length} etapas con muro (${celesteWalls.wallLen} m), ${C.egates.length} entradas: ${C.egates.map((g) => g.key + (g.via ? '>' + g.via : g.lane != null ? '~' : '')).join(', ')}`);
}
console.log('Celeste:', Object.keys(places.celeste).filter((k) => Array.isArray(places.celeste[k]) && !['hide', 'notes', 'aprox', 'gates'].includes(k)).join(','), 'tapados', places.celeste.hide.length, 'portadas', places.celeste.gates.map((g) => g.key), 'aprox', places.celeste.aprox, places.celeste.notes);
// los primeros kilómetros de la vía a Samborondón: Riocentro Entre Ríos, Las Terrazas, Village Plaza, La Piazza, La Torre,
// Bocca, Arcos Plaza, el Business Center, el Teatro Sánchez Aguilar, la Clínica Kennedy, la UEES, los colegios, Alhambra,
// Marbol, Plaza Navona y Plaza Lagos (pipeline/samborondon.mjs)
places.sambo = samborondon({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
console.log('Samborondón:', Object.keys(places.sambo).filter((k) => Array.isArray(places.sambo[k]) && !['hide', 'notes', 'aprox', 'osm'].includes(k)).join(','), 'tapados', places.sambo.hide.length, 'con OSM', places.sambo.osm.join(','), places.sambo.notes);
// la Perimetral norte y la vía a Daule: el Mall El Fortín, el Hospital Universitario, la Entrada de la 8 y la zona
// industrial hasta Pascuales y el puente Vicente Rocafuerte (pipeline/perimetral.mjs)
places.peri = perimetral({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
console.log('Perimetral:', ['mall', 'hosp', 'ocho'].filter((k) => places.peri[k]).join(','), 'industrias', places.peri.ind.length, '(con nombre', places.peri.ind.filter((o) => o.n).length + ')',
  'galpones', places.peri.ind.reduce((a, o) => a + o.sh.length, 0), 'tapados', places.peri.hide.length, 'aprox', places.peri.aprox, places.peri.notes);
// Hospitales: Luis Vernaza, Roberto Gilbert, Alfredo Paulson, Lorenzo Ponce, Hospital Guayaquil, Teodoro Maldonado Carbo,
// Clínica Panamericana y Clínica San Francisco, con los puestos de sus ambulancias (pipeline/hospitals.mjs)
places.hospitals = hospitals({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
console.log('Hospitales:', Object.fromEntries(Object.entries(places.hospitals).filter(([, v]) => v && v.blds).map(([k, v]) => [k, `${v.blds.length} edif., ${v.amb.length} ambulancias`])), places.hospitals.notes);

// Las Malvinas, la Isla Trinitaria y la Perimetral sur: piscinas, mercado, parques, Tres Bocas y el puente (pipeline/trinitaria.mjs)
places.trinitaria = trinitaria({ ways, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
places.aurora = auroraData;
// La Rioja por dentro: Bolonia con los solares de su croquis, su parque y su casa club, y las fachadas de las fotos en
// las casas de todas las etapas de La Rioja (pipeline/bolonia.mjs → src/riojafach.js)
{
  const R = rioja({ rings: auroraEtapas, chunks, roadSegs, pointInRing, r1, flat, water });
  auroraData.rioja = { fach: R.fach, bolonia: R.bolonia };
  auroraData.notes.push(...R.notes);
  console.log(`La Rioja: ${R.casas || 0} casas en los solares de Bolonia (${R.quitados} de relleno quitadas), ${R.relleno} casas de relleno con fachada de La Rioja`);
}
// La Joya y Villa del Rey: muros y portadas de sus etapas y vecinas, el Parque de la Paz, Torremar y las plazas (pipeline/lajoya.mjs)
places.lajoya = { ...lajoyaWalls, ...lajoya({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas: lajoyaWalls }) };
places.lajoya.notes = [...lajoyaWalls.notes, ...places.lajoya.notes];
// Sauces 9 con más detalle (pipeline/sauces9.mjs → src/sauces9.js)
places.sauces9 = sauces9Data;
console.log(`La Joya: ${lajoyaWalls.etapas.length} contornos (${lajoyaWalls.etapas.map((e) => e.n).join(', ')}), ${lajoyaWalls.gates.length} entradas, ${lajoyaWalls.wallLen} m de muro; plazas ${['plazatia', 'taurus', 'design', 'vivantino'].filter((k) => places.lajoya[k]).join(',') || 'ninguna'}; tapados ${places.lajoya.hide.length} — ${places.lajoya.notes.join('; ')}`);
// Villa Club y sus vecinas de La Aurora: muros y portadas, las plazas, El Dorado, Ciudad Millenium, el parque de La Aurora
// y el colibrí (pipeline/villaclub.mjs)
places.villaclub = { ...villaclubWalls, ...villaclub({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas: villaclubWalls }) };
places.villaclub.notes = [...villaclubWalls.notes, ...places.villaclub.notes];
console.log(`Villa Club: ${villaclubWalls.etapas.length} contornos (${villaclubWalls.etapas.map((e) => e.n).join(', ')}), ${villaclubWalls.gates.length} entradas, ${villaclubWalls.wallLen} m de muro; lugares ${['piazza', 'plazalaguna', 'plazalaguna2', 'plazacl', 'ppshops', 'plazole', 'eldorado', 'platinum', 'parque', 'colibri'].filter((k) => places.villaclub[k]).join(',') || 'ninguno'}; tapados ${places.villaclub.hide.length} — ${places.villaclub.notes.join('; ')}`);
// la Vía a la Costa del km 10 al peaje de Chongón: urbanizaciones, Holcim, las canteras, Puerto Hondo, el peaje y Chongón
// (pipeline/costa2.mjs)
{
  const C2 = costa2({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas: costa2Walls });
  places.costa2 = { ...costa2Walls, ...C2, spots: { ...costa2Walls.spots, ...C2.spots }, notes: [...costa2Walls.notes, ...C2.notes] };
  // las urbanizaciones quedan planas aunque su contorno suba al pie del cerro (build-terrain → flats)
  // un contorno sin nombre con muy poco muro (casi todo da a la vía o al agua) no es una urbanización cerrada
  const C2short = new Set(places.costa2.etapas.filter((e) => e.n === 'Urbanización' && e.w.length < 40).map((e) => e.key));
  places.costa2.etapas = places.costa2.etapas.filter((e) => !C2short.has(e.key));
  places.costa2.gates = places.costa2.gates.filter((g) => !C2short.has(g.key));
  places.costa2.flats = places.costa2.etapas.map((e) => ({ key: e.key, f: 40 }));
  const V = places.costa2;
  console.log(`Vía a la Costa (km 10 al peaje): ${V.etapas.length} urbanizaciones (${V.etapas.map((e) => e.n).join(', ')}), ${V.gates.length} entradas; urbs ${Object.keys(V.urbs).length}; Holcim ${V.holcim ? 'sí' : 'no'}; canteras ${V.quarries.map((q) => q.n).join(', ')}; peaje ${V.peaje ? V.peaje.lanes.length + ' carriles' : 'no'}; Puerto Hondo ${V.ph && V.ph.park ? 'parque' : '-'} ${V.ph ? V.ph.pools.length + ' piscinas' : ''}; Chongón ${V.chongon ? 'sí' : 'no'}; spots ${Object.keys(V.spots).length}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')} — ${V.notes.join('; ')}`);
}
// el noroeste: el Hospital General de Monte Sinaí, los bloques de Socio Vivienda, su centro de salud, la UE Réplica
// Vicente Rocafuerte, el TIA de Monte Sinaí, el cementerio, la subestación, el cuartel, la cantera y los barrios
// (pipeline/noroeste.mjs)
places.noroeste = noroeste({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
{
  const V = places.noroeste;
  console.log(`Noroeste: ${['hospital', 'salud', 'replica', 'tia', 'cementerio', 'subestacion', 'militar', 'cantera'].filter((k) => V[k]).join(',')}; bloques ${V.bloques.length}; barrios ${V.barrios.length}; spots ${Object.keys(V.spots).length}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')}${V.notes.length ? ' — ' + V.notes.join('; ') : ''}`);
}
// el Suburbio: el Cristo del Consuelo, el Cisne II, la piscina de olas, el mercado y el cementerio del Batallón, el parque
// de Puerto Lisa, el estadio Yeyo Úraga, La 18 y los barrios (pipeline/suburbio.mjs)
places.suburbio = suburbio({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
{
  const V = places.suburbio;
  console.log(`Suburbio: ${['cristo', 'cisne', 'olas', 'mercado', 'cementerio', 'puertolisa', 'yeyo', 'la18'].filter((k) => V[k]).join(',')}; barrios ${V.barrios.length}; spots ${Object.keys(V.spots).length}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')}${V.notes.length ? ' — ' + V.notes.join('; ') : ''}`);
}
// la Isla Santay con sus puentes peatonales y el sur de Durán: la Eco Aldea, el muelle, la cocodrilera, los barrios, el
// Hospital Ortega Moreira, el Club Difare, la UMO de la Policía y el Imperio (pipeline/santay.mjs)
places.santay = santay({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water, umo: sdFill.umo });
{
  const V = places.santay;
  console.log(`Santay: ${['isla', 'muelle', 'hospital', 'difare', 'umo', 'imperio'].filter((k) => V[k]).join(',')}; casas ${V.casas.length}; puentes ${V.puentes.map((p) => p.k + ' ' + p.L + ' m').join(', ')}; barrios ${V.barrios.length}; pueblos ${(V.pueblos || []).map((p) => p.n).join(', ')}; spots ${Object.keys(V.spots).length}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')}${V.notes.length ? ' — ' + V.notes.join('; ') : ''}`);
}
// la vía a Daule del km 17 al 24 y el Parque California: las cárceles con su puesto militar, La Roca, Ciudad Santiago, el
// zoológico, el Lago de Capeira y el Country Club (pipeline/viadaule.mjs)
places.viadaule = { ...viadauleWalls, ...viadaule({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas: viadauleWalls, roca: vdRoca }) };
places.viadaule.notes = [...viadauleWalls.notes, ...places.viadaule.notes];
{
  const V = places.viadaule;
  console.log(`Vía a Daule: cárceles ${V.carceles.map((c) => `${c.n} (${c.bl.length} pabellones${c.post ? ', puesto' : ''}, ${c.guards.length} guardias)`).join('; ')}; Ciudad Santiago ${viadauleWalls.etapas.length} etapas (${viadauleWalls.etapas.map((e) => e.n).join(', ')}), ${viadauleWalls.gates.length} entradas; California ${V.cal.map((c) => `${c.n} ${c.bl.length} bloques`).join(', ')}; zoo ${V.zoo ? 'sí' + (V.zoo.aprox ? ' (aprox)' : '') : 'no'}; spots ${Object.keys(V.spots).join(',')}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')} — ${V.notes.join('; ')}`);
}
// la primera parte de Durán: el Monumento del Pez, la estación del tren y sus vías, La Ferroviaria, el Municipio, los
// mercados, el malecón, Primavera II, Abel Gilbert, la Unidad Educativa Isla Santay y la Aerovía (pipeline/duran.mjs)
// la Isla Mocolí y las urbanizaciones de los primeros kilómetros de la vía a Samborondón: muros y portadas, áreas comunes
// con su casa club, el golf, el redondel, la feria, la subestación y las torres (pipeline/mocoli.mjs)
places.mocoli = { ...mocoliWalls, ...mocoli({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas: mocoliWalls }) };
places.mocoli.notes = [...mocoliWalls.notes, ...places.mocoli.notes];
// las que no tienen calles en OSM: las suyas son las trazadas a mano (auroraStreets)
for (const e of places.mocoli.etapas) if (mocoliSynth.some((q) => q.name === e.n)) e.inv = 1;
{
  const M = places.mocoli;
  console.log(`Mocolí y la vía a Samborondón: ${M.etapas.length} urbanizaciones (${M.isla} en la isla), ${M.gates.length} entradas, ${M.wallLen} m de muro; áreas comunes ${M.areas.length}, casas club ${M.clubs.length}; golf ${M.golf ? M.golf.greens.length + ' greens' + (M.golf.club ? ' con casa club' : '') : 'no'}; redondel ${M.redondel ? 'sí' : 'no'}; puente ${M.puente ? M.puente.L + ' m' : 'no'}; feria ${M.feria ? 'sí' : 'no'}; torres ${M.towers.map((t) => t.key).join(',') || 'ninguna'}; tapados ${M.hide.length} — ${M.notes.join('; ')}`);
}
// el norte de Samborondón hasta los límites del mapa: los peajes de Samborondón y del PAN, el redondel, el Puente
// Alterno Norte, la ECOTEC, el CC Plaza Málaga, los parqueaderos y los lugares conocidos (pipeline/sambonorte.mjs)
places.sambonorte = sambonorte({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
{
  const N = places.sambonorte;
  console.log(`Norte de Samborondón: peajes ${N.peajes.map((p) => p.key + ' (' + p.lanes.length + ' carriles)').join(', ') || 'ninguno'}; redondel ${N.redondel ? 'sí' : 'no'}; PAN ${N.pan ? N.pan.L + ' m' : 'no'}; ECOTEC ${N.ecotec ? 'sí' : 'no'}; Plaza Málaga ${N.malaga ? (N.malaga.osm ? 'con edificios de OSM' : 'edificio aproximado') : 'no'}; parqueaderos ${N.parking.length} (${N.parking.reduce((s, p) => s + p.s.length, 0)} puestos); lugares ${Object.keys(N.lugares).length}; spots ${Object.keys(N.spots).join(',')}; tapados ${N.hide.length}; aprox ${N.aprox.join(', ')}${N.notes.length ? ' — ' + N.notes.join('; ') : ''}`);
}
// el Nuevo Samborondón: la casa club de La Costa, el Guayaquil Country Club con su golf y Santiago con el Hospital
// Santiago, las torres y el Hombre Renacido (pipeline/nuevosamb.mjs)
places.nuevosamb = nuevosamb({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
{
  const N = places.nuevosamb, T = N.santiago || {}, G = N.club || {};
  console.log(`Nuevo Samborondón: La Costa ${N.lacosta ? (N.lacosta.club ? 'con casa club' : 'sin casa club') : 'no'}; club ${G.greens ? G.greens.length + ' greens, ' + G.lagos.length + ' lagos' + (G.portada ? ', portada' : '') : 'no'}; Santiago ${['hospital', 'consultorios', 'oficinas', 'puente', 'bulevar'].filter((k) => T[k]).join(',')}; renacido ${T.renacido ? 'r=' + T.renacido.r : 'no'}; parqueos ${N.parking.map((p) => p.id + ' ' + p.s.length).join(', ')}; spots ${Object.keys(N.spots).join(',')}; tapados ${N.hide.length}; aprox ${N.aprox.join(', ')}${N.notes.length ? ' — ' + N.notes.join('; ') : ''}`);
}
places.duran = duran({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 });
{
  const D = places.duran;
  console.log(`Durán: ${['pez', 'estacion', 'loco', 'km0', 'municipio', 'cesar', 'manuelas', 'malecon', 'alfaro', 'yo', 'primavera', 'abel', 'isla', 'aeroparque', 'aerovia', 'bagon', 'santay'].filter((k) => D[k]).join(',')}; vías ${D.rails.length}; Ferroviaria ${D.ferro.map((f) => f.n + (f.gate ? ' (' + f.gate.calle + ')' : '')).join(', ')}; parques lineales ${D.lineal.length}; spots ${Object.keys(D.spots).join(',')}; tapados ${D.hide.length}; aprox ${D.aprox.join(',')}${D.notes.length ? ' — ' + D.notes.join('; ') : ''}`);
}
// el norte de Durán: Primavera 1 y Abel Gilbert 1 con sus zonas de juegos, los barrios hasta el Peñón del Río, el Club
// El Pedregal y la cantera del cerro (pipeline/duranorte.mjs)
places.duranorte = duranorte({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
{
  const V = places.duranorte;
  console.log(`Norte de Durán: ${['pedregal', 'cantera'].filter((k) => V[k]).join(',')}; lugares ${Object.keys(V.lugares).join(',')}; juegos ${V.juegos.length}; barrios ${V.barrios.length}; spots ${Object.keys(V.spots).length}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')}${V.notes.length ? ' — ' + V.notes.join('; ') : ''}`);
}
// el resto de Durán: El Recreo con sus etapas, el mercado, la parroquia y las plazas, y la vía a Yaguachi con el Cerro Grande
// y su cantera, Roquetas del Mar y las urbanizaciones hasta el Redondel La Toma (pipeline/recreo.mjs)
places.recreo = recreo({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water });
{
  const V = places.recreo;
  console.log(`El Recreo y la vía a Yaguachi: ${['cantera', 'toma'].filter((k) => V[k]).join(',')}; lugares ${Object.keys(V.lugares).join(',')}; parqueos ${Object.values(V.lugares).reduce((a, L) => a + (L.stalls ? L.stalls.length : 0), 0)}; barrios ${V.barrios.length}; spots ${Object.keys(V.spots).length}; tapados ${V.hide.length}; aprox ${V.aprox.join(',')}${V.notes.length ? ' — ' + V.notes.join('; ') : ''}`);
}
console.log(`La Aurora: ${auroraData.etapas.length} etapas, ${auroraData.gates.length} entradas, ${auroraData.wallLen} m de muro${auroraData.notes.length ? ' — ' + auroraData.notes.join('; ') : ''}`);
console.log('Trinitaria:', Object.keys(places.trinitaria.spots), places.trinitaria.notes, 'ocultos:', places.trinitaria.hide.length);
// el bosque de manglar alrededor de la Perimetral sur y la Trinitaria (máscara por chunk)
{
  const mg = mangroveMask({ ways, rels, wayRing, assembleRings, proj, grid, gi, keep, CHUNK, boxes: [
    { south: -2.2790, west: -79.9400, north: -2.2165, east: -79.9080 },
    { south: -2.2790, west: -79.9660, north: -2.2165, east: -79.9400 },
    { south: -2.2165, west: -79.9660, north: -2.1985, east: -79.9450 },
    // la Isla Santay entera (pipeline/santay.mjs)
    { south: -2.2560, west: -79.8830, north: -2.1920, east: -79.8290 },
  ], fill: [
    // la orilla de la Perimetral, de la Vía a la Costa a Tres Bocas
    { south: -2.2420, west: -79.9660, north: -2.1985, east: -79.9480 },
    // las islas de manglar entre la Perimetral y la Trinitaria, y el sur de la isla
    { south: -2.2790, west: -79.9660, north: -2.2420, east: -79.9400 },
    { south: -2.2790, west: -79.9400, north: -2.2500, east: -79.9080 },
  ], fadeWest: -79.9660, fadeNorth: -2.1985, island: { ring: sdFill.island, band: 110, inner: 1 } });
  for (const [k, b64] of mg.masks) getChunk(k).mg = b64;
  console.log('manglar:', mg.sources, 'polígonos,', mg.cells, 'celdas en', mg.masks.size, 'chunks');
}

// los tráileres y camiones de carga: sus rutas por la Perimetral hasta los puertos, los patios de contenedores y
// la fila en la entrada de cada puerto (pipeline/carga.mjs; va al final, cuando ya están todas las calles)
places.carga = carga({ ways, proj, wayRing, flat, centroid, pointInRing, chunks, r1 });
console.log('Carga:', places.carga.stats.marked, 'vértices con ruta en', places.carga.stats.records, 'tramos;', places.carga.depots.map((d) => d.n + ' ' + d.blocks.length).join(', '),
  '; filas', places.carga.queues.map((q) => q.k + ' ' + q.s.length).join(', '), '; ocultos', places.carga.hide.length, places.carga.notes);

for (const m of places.malls) if (m.area) m.fp = freeRect(m.area);
if (places.terminal) places.terminalFp = freeRect(places.terminal);

// ---------- escritura ----------
// Los chunks se agrupan en regiones de REGION×REGION (800 m): menos archivos y menos pedidos al servidor.
// El juego baja la región entera y arma solo los chunks cercanos.
const REGION = 4;
rmSync(new URL('./chunks/', OUT), { recursive: true, force: true });
rmSync(new URL('./regions/', OUT), { recursive: true, force: true });
mkdirSync(new URL('./regions/', OUT), { recursive: true });
// ninguna casa metida en la calzada, ni árbol, ni vía de servicio por dentro de un edificio; y las lagunas que ya son
// lotizaciones dejan de ser agua (despejar-calles.mjs)
{
  const pf = new URL('./places.json', OUT);
  despejarTodo(chunks, { huellas: existsSync(pf) ? huellasDeLugares(JSON.parse(readFileSync(pf, 'utf8'))) : [] });
  secarAguas(water, chunks);
  // árboles y matas en los parques y bosques que quedaron pelados (reverdecer.mjs)
  const bq = new URL('../public/data/bosque.json', import.meta.url);
  reverdecer(chunks, water, {
    bosque: existsSync(bq) ? JSON.parse(readFileSync(bq, 'utf8')) : null,
    hechos: existsSync(pf) ? jardinesHechos(JSON.parse(readFileSync(pf, 'utf8'))) : [],
  });
}
const index = {};
const regions = new Map();
let bytes = 0;
for (const [k, c] of chunks) {
  c.areas.sort((a, b) => a.o - b.o);
  for (const a of c.areas) delete a.o;
  if (!c.buildings.length && !c.roads.length && !c.areas.length && !c.trees.length && !c.mg) continue;
  const [i, j] = k.split('_').map(Number);
  const rk = `${Math.floor(i / REGION)}_${Math.floor(j / REGION)}`;
  if (!regions.has(rk)) regions.set(rk, {});
  regions.get(rk)[k] = c;
  index[k] = [c.buildings.length, c.roads.length];
}
// calles de los otros archivos que pasan junto a cada cuadro, para que las veredas formen la esquina (veredas.mjs)
console.log('veredas:', JSON.stringify(marcarVecinas(Object.keys(index), (i, j) => regions.get(`${Math.floor(i / REGION)}_${Math.floor(j / REGION)}`)?.[`${i}_${j}`])));
let maxRegion = 0;
for (const [rk, r] of regions) {
  const s = JSON.stringify(r);
  bytes += s.length;
  maxRegion = Math.max(maxRegion, s.length);
  writeFileSync(new URL(`./regions/${rk}.json`, OUT), s);
}
const manifest = {
  version: 1,
  generated: new Date().toISOString(),
  osm_fetched_at: raw.fetched_at || null,
  origin: ORIGIN,
  bounds: { minX: r1(minX), minZ: r1(minZ), maxX: r1(maxX), maxZ: r1(maxZ) },
  chunk: CHUNK,
  region: REGION,
  chunks: index,
  attribution: 'Datos del mapa © colaboradores de OpenStreetMap (ODbL) · openstreetmap.org/copyright',
};
writeFileSync(new URL('./manifest.json', OUT), JSON.stringify(manifest));
writeFileSync(new URL('./water.json', OUT), JSON.stringify(water));
writeFileSync(new URL('./pois.json', OUT), JSON.stringify(pois));
// los edificios que se dibujan alrededor de cada estación (contorno y altura): la torre de la escalera no se mete
// en uno, y el personaje no llega detrás de uno alto que lo tape (aerovia.js). Sin el edificio de la estación.
for (const st of aerovia.stations) {
  if (!st.hall) continue;
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    if (!b.p || b.p.length < 6) continue;
    let cx = 0, cz = 0;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    cx /= b.p.length / 2; cz /= b.p.length / 2;
    if (Math.hypot(cx - st.hall.x, cz - st.hall.z) > 90) continue;
    if (Math.hypot(cx - st.hall.bx, cz - st.hall.bz) < 4) continue;
    blds.push({ h: r1(b.h || 8), p: b.p.map(r1) });
  }
  st.blds = blds;
}
writeFileSync(new URL('./aerovia.json', OUT), JSON.stringify(aerovia));
writeFileSync(new URL('./stairs.json', OUT), JSON.stringify(stairs));
writeFileSync(new URL('./places.json', OUT), JSON.stringify(places));
writeFileSync(new URL('./elevated.json', OUT), JSON.stringify({ tunnels, overpasses }));
console.log({
  chunks: Object.keys(index).length, regions: regions.size, kb: Math.round(bytes / 1024), maxRegionKb: Math.round(maxRegion / 1024), palms, osmBuildings, filler, trees,
  campus: campusRings.length, pavilions, worship: worship.length, water: water.length, pois: pois.length, aerovia: aerovia.lines.length, pylons: aerovia.pylons.length / 2, stairs: stairs.length,
  tunnels: tunnels.length, overpasses: overpasses.length,
});
