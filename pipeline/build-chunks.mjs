// Convierte los datos crudos de OpenStreetMap en chunks listos para el juego.
// Uso: node pipeline/build-chunks.mjs   (lee pipeline/raw/osm.json o osm.json.gz)
// Salida: public/data/{manifest,water,pois,aerovia}.json y public/data/chunks/i_j.json
//
// Coordenadas locales en metros: x = este, z = sur (como Three.js con la cámara mirando al norte).
// Los edificios que OSM no tiene se rellenan de forma procedural (marcados con g:1).

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BBOX, ORIGIN, CHUNK } from './config.mjs';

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
  return null;
}
const AREA_ORDER = { wood: 1, park: 2, pitch: 3, parking: 3, plaza: 4, pier: 5, water: 0 };

// zonas especiales
const LAS_PENAS = proj(-2.1818, -79.8762);
const nearPenas = (x, z) => Math.hypot(x - LAS_PENAS[0], z - LAS_PENAS[1]) < 260;

// colinas (gaussianas). La altura real se escala para que el juego sea manejable.
const HILLS = [
  { name: 'Cerro Santa Ana', at: proj(-2.18085, -79.87548), h: 42, r: 115 },
  { name: 'Cerro del Carmen', at: proj(-2.18017, -79.88348), h: 50, r: 135 },
].map((h) => ({ name: h.name, x: r1(h.at[0]), z: r1(h.at[1]), h: h.h, r: h.r }));

// ---------- áreas ----------
const water = [];
const occAreas = []; // para la grilla de ocupación
function addArea(kind, ring, name) {
  const c = clipRing(ring);
  if (c.length < 3) return;
  const a = Math.abs(ringArea(c));
  if (a < 4) return;
  if (kind === 'water') {
    water.push({ p: flat(c), n: name || undefined });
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
        getChunk(k).areas.push({ k: kind, p: fp, n: name || undefined, o: AREA_ORDER[kind], m: k === main ? 1 : undefined });
      }
    }
  }
  occAreas.push({ kind, ring: c });
}
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  if (t.building) continue;
  if (t.highway && t.highway !== 'pedestrian') continue;
  if (t.highway === 'pedestrian' && t.area !== 'yes') continue;
  const k = areaKind(t);
  if (k) addArea(k, wayRing(w), t.name);
}
for (const r of rels) {
  const t = r.tags || {};
  if (t.type !== 'multipolygon' || t.building) continue;
  const k = areaKind(t);
  if (!k) continue;
  const outers = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => m.ref);
  for (const ring of assembleRings(outers)) addArea(k, ring, t.name);
}

// ---------- calles ----------
const roadSegs = []; // para la grilla
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !t.highway || !(t.highway in ROAD_W)) continue;
  if (t.area === 'yes') continue;
  if (t.tunnel && t.tunnel !== 'no') continue;
  const width = t.width && !isNaN(parseFloat(t.width)) ? Math.min(30, parseFloat(t.width)) : ROAD_W[t.highway];
  const drive = DRIVABLE.has(t.highway);
  const pts = w.nodes.map(P);
  let cur = null, curKey = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (!a || !b) { cur = null; continue; }
    if (!inBox(a[0], a[1], 40) && !inBox(b[0], b[1], 40)) { cur = null; continue; }
    roadSegs.push({ a, b, w: width, drive, type: t.highway });
    const k = chunkKey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if (cur && k === curKey) cur.p.push(r1(b[0]), r1(b[1]));
    else {
      cur = {
        t: t.highway, w: width, p: [r1(a[0]), r1(a[1]), r1(b[0]), r1(b[1])],
        n: t.name || undefined, o: t.oneway === 'yes' || t.junction === 'roundabout' ? 1 : undefined,
        b: t.bridge && t.bridge !== 'no' ? 1 : undefined,
      };
      curKey = k;
      getChunk(k).roads.push(cur);
    }
  }
}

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
function addBuilding(id, t, ring) {
  if (ring.length < 3) return;
  if (!ring.every(([x, z]) => inBox(x, z, 60))) return;
  let a = ringArea(ring);
  if (Math.abs(a) < 8) return;
  if (a < 0) ring = ring.slice().reverse();
  a = Math.abs(a);
  const [cx, cz] = centroid(ring);
  if (!inBox(cx, cz)) return;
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
    else if (kind === 'cathedral') h = 32;
    else if (kind === 'church' || t.amenity === 'place_of_worship') h = 16;
    else if (kind === 'house' || kind === 'hut' || kind === 'shed' || kind === 'kiosk') h = 3.2 * (1 + Math.floor(R() * 2)) + 1;
    else if (penas) h = 3.2 * (2 + Math.floor(R() * 2)) + 1;
    else if (a < 120) h = 3.2 * (2 + Math.floor(R() * 3)) + 1;
    else if (a < 500) h = 3.2 * (3 + Math.floor(R() * 5)) + 1;
    else if (a < 2000) h = 3.2 * (4 + Math.floor(R() * 7)) + 1;
    else h = 3.2 * (3 + Math.floor(R() * 4)) + 1;
  }
  h = Math.max(3, Math.min(160, h));
  let col = t['building:colour'];
  if (!col || !/^#?[0-9a-f]{6}$/i.test(col)) col = (penas ? VIVID : PALETTE)[Math.floor(R() * (penas ? VIVID.length : PALETTE.length))];
  else if (col[0] !== '#') col = '#' + col;
  const b = {
    h: r1(h), c: col, rc: ROOFS[Math.floor(R() * ROOFS.length)], p: flat(ring),
    n: t.name || undefined, r: kind === 'roof' ? 1 : undefined,
  };
  getChunk(chunkKey(cx, cz)).buildings.push(b);
  buildingsAll.push(ring);
}
for (const w of ways.values()) {
  const t = w.tags;
  if (!t || !t.building || !w.nodes || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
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
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let z = Math.max(minZ, z0); z <= Math.min(maxZ, z1); z += CELL) {
    for (let x = Math.max(minX, x0); x <= Math.min(maxX, x1); x += CELL) {
      if (pointInRing(x + CELL / 2, z + CELL / 2, ring)) {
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
for (const a of occAreas) fillRing(a.ring, a.kind === 'water' ? 4 : 2);
for (const b of buildingsAll) fillRing(b, 3);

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
      const penas = nearPenas(cx, cz);
      const lotW = penas ? 6 + R() * 4 : 8 + R() * 9;
      const depth = penas ? 8 + R() * 6 : 16 + R() * 16;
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
          const tall = !penas && R() < 0.06;
          const levels = penas ? 2 + Math.floor(R() * 2) : tall ? 10 + Math.floor(R() * 18) : 2 + Math.floor(R() * 7);
          const pal = penas ? VIVID : PALETTE;
          getChunk(chunkKey(bx, bz)).buildings.push({
            h: r1(levels * 3.2 + 1), c: pal[Math.floor(R() * pal.length)], rc: ROOFS[Math.floor(R() * ROOFS.length)],
            p: flat(ring), g: 1,
          });
          filler++;
          placed = true;
        }
      }
      t += lotW + (placed ? 0.3 : 2);
    }
  }
}

// ---------- árboles ----------
let trees = 0;
for (const n of nodes.values()) {
  if (n.tags && n.tags.natural === 'tree') {
    const [x, z] = proj(n.lat, n.lon);
    if (inBox(x, z)) { getChunk(chunkKey(x, z)).trees.push(r1(x), r1(z)); trees++; }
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
      if (inBox(x, z)) { getChunk(chunkKey(x, z)).trees.push(r1(x), r1(z)); trees++; }
    }
  }
}
for (const a of occAreas) {
  if (a.kind !== 'park' && a.kind !== 'wood' && a.kind !== 'plaza') continue;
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

// ---------- puntos de interés ----------
const pois = [];
const POI_KEYS = ['tourism', 'historic', 'man_made', 'amenity', 'leisure', 'memorial', 'artwork_type', 'aerialway', 'natural', 'building'];
const seenNames = new Set();
function addPoi(name, t, x, z) {
  if (!name || !inBox(x, z)) return;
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

// ---------- escritura ----------
rmSync(new URL('./chunks/', OUT), { recursive: true, force: true });
mkdirSync(new URL('./chunks/', OUT), { recursive: true });
const index = {};
let bytes = 0;
for (const [k, c] of chunks) {
  c.areas.sort((a, b) => a.o - b.o);
  for (const a of c.areas) delete a.o;
  const s = JSON.stringify(c);
  bytes += s.length;
  writeFileSync(new URL(`./chunks/${k}.json`, OUT), s);
  index[k] = [c.buildings.length, c.roads.length];
}
const manifest = {
  version: 1,
  generated: new Date().toISOString(),
  osm_fetched_at: raw.fetched_at || null,
  origin: ORIGIN,
  bounds: { minX: r1(minX), minZ: r1(minZ), maxX: r1(maxX), maxZ: r1(maxZ) },
  chunk: CHUNK,
  chunks: index,
  hills: HILLS,
  attribution: 'Datos del mapa © colaboradores de OpenStreetMap (ODbL) · openstreetmap.org/copyright',
};
writeFileSync(new URL('./manifest.json', OUT), JSON.stringify(manifest));
writeFileSync(new URL('./water.json', OUT), JSON.stringify(water));
writeFileSync(new URL('./pois.json', OUT), JSON.stringify(pois));
writeFileSync(new URL('./aerovia.json', OUT), JSON.stringify(aerovia));
writeFileSync(new URL('./stairs.json', OUT), JSON.stringify(stairs));
console.log({
  chunks: chunks.size, kb: Math.round(bytes / 1024), osmBuildings, filler, trees,
  water: water.length, pois: pois.length, aerovia: aerovia.lines.length, pylons: aerovia.pylons.length / 2, stairs: stairs.length,
});
