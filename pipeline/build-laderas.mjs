// Casas en las laderas habitadas de los cerros.
// El relleno de build-chunks.mjs pone casas al filo de las calles; en los cerros eso deja vacío el interior de las
// manzanas y las laderas que solo tienen escaleras o callejones. Aquí se llenan esas laderas con casas de bloque de
// uno a tres pisos, alineadas con las curvas de nivel, pero solo donde hay señales de que la ladera está habitada:
//   - dentro de un área residencial de OpenStreetMap (landuse=residential), a menos de 70 m de una calle,
//     escalera o callejón; o
//   - a menos de 35 m de una calle, escalera o callejón con al menos 4 casas ya puestas a 60 m a la redonda.
// No se construye en los bosques protectores y otras áreas protegidas, bosques, matorrales, pastizales, canteras,
// parques, canchas, cementerios, terrenos industriales o institucionales, ni donde la pendiente pasa de MAX_SLOPE.
// Las casas son aproximadas: OSM casi no tiene el contorno de las casas de los cerros, así que su número y su
// tamaño salen de una regla, no de un catastro.
// Salida: añade { g: 1, lad: 1 } (relleno procedural, de ladera) a los edificios de public/data/regions y actualiza los conteos de manifest.json.
// Uso: node pipeline/build-laderas.mjs  (después de build-terrain.mjs y build-sectors.mjs; se puede correr otra vez: borra las suyas)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ORIGIN, CHUNK } from './config.mjs';
import { loadTerrain } from './terrain-node.mjs';
import { inSauces9 } from './sauces9.mjs';
import { Sectors } from '../src/sectors.js';
import { zoneOf, tierOf } from '../src/zones.js';

const OUT = new URL('../public/data/', import.meta.url);
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];

const MAX_SLOPE = 0.55; // ≈ 29°: más empinado que eso, ladera sin casas
const MIN_SLOPE = 0.05; // ≈ 3°: menos que eso ya no es ladera
const MAX_STEP = 4.5; // m de desnivel entre las esquinas de una casa
const MIN_H = 2.5; // m sobre el nivel de la ciudad para contar como ladera
const RES = 0.5; // m por celda de la grilla de ocupación
const M = 14; // margen de la grilla alrededor del chunk
const GRID = 2.5; // separación de los puntos donde se prueba una casa
const ACCESS = new Set(['residential', 'unclassified', 'living_street', 'service', 'steps', 'footway', 'path', 'pedestrian', 'track', 'tertiary']);
const FOOT = new Set(['steps', 'footway', 'path', 'pedestrian', 'track', 'cycleway']);
// colores del relleno: facades.js los cambia por los del barrio
const PALETTE = ['#e9e4d8', '#f1ede4', '#d9d4c7', '#c9c6bd', '#efe3c2', '#dfe7ec', '#e8d3c3', '#cfd8d2', '#f3efe9', '#bfc4c9', '#e6dccb', '#d4cbbb'];
const ROOFS = ['#8c8c8c', '#a39b8f', '#7d7a74', '#b5aea2', '#9a8f80', '#6f7a80'];
const r1 = (v) => Math.round(v * 10) / 10;
const hash = (x, z, k = 0) => {
  let h = Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663) ^ Math.imul(k + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

// ---------- datos ----------
const manifest = JSON.parse(readFileSync(new URL('manifest.json', OUT)));
const regions = new Map();
const chunks = new Map();
for (const f of readdirSync(new URL('regions/', OUT))) {
  if (!f.endsWith('.json')) continue;
  const r = JSON.parse(readFileSync(new URL(`regions/${f}`, OUT)));
  regions.set(f, r);
  for (const k of Object.keys(r)) {
    const c = r[k];
    c.buildings = c.buildings.filter((b) => !b.lad); // las de una corrida anterior
    chunks.set(k, c);
  }
}
const terrain = loadTerrain(OUT);
const water = JSON.parse(readFileSync(new URL('water.json', OUT)));
const sectors = new Sectors(JSON.parse(readFileSync(new URL('sectors.json', OUT))));
// ciudadelas y urbanizaciones trazadas (Lomas de Urdesa, Los Ceibos, Colinas de la Alborada, El Paraíso, La Rioja,
// La Joya…): lotes con la casa al filo de la calle, que ya pone el relleno, y el resto de la loma en jardín o monte;
// ahí no se rellena. Tampoco en el campus de la ESPOL (OSM no tiene su contorno) ni en hospitales o parques.
const INSTITUCION = /ESPOL|Universidad|Campus|Hospital|Cementerio|Parque|Bosque|Reserva/i;
const trazada = (x, z) => {
  const n = sectors.at(x, z);
  if (n && INSTITUCION.test(n)) return true;
  const t = tierOf(n, x, z, zoneOf(n));
  return t === 'alto' || t === 'medio';
};

// los chunks con ladera
const hillKeys = [];
for (const k of chunks.keys()) {
  const [i, j] = k.split('_').map(Number);
  if (terrain.maxAt(i, j) > MIN_H + 2) hillKeys.push(k);
}
let hx0 = Infinity, hz0 = Infinity, hx1 = -Infinity, hz1 = -Infinity;
for (const k of hillKeys) {
  const [i, j] = k.split('_').map(Number);
  hx0 = Math.min(hx0, i * CHUNK); hz0 = Math.min(hz0, j * CHUNK);
  hx1 = Math.max(hx1, (i + 1) * CHUNK); hz1 = Math.max(hz1, (j + 1) * CHUNK);
}

// ---------- OSM: zonas residenciales y zonas donde no se construye ----------
const raw = JSON.parse(gunzipSync(readFileSync(new URL('./raw/osm.json.gz', import.meta.url))).toString('utf8'));
const nodes = new Map(), ways = new Map(), rels = [];
for (const e of raw.elements) {
  if (e.type === 'node') nodes.set(e.id, e);
  else if (e.type === 'way') ways.set(e.id, e);
  else if (e.type === 'relation') rels.push(e);
}
const wayPts = (w) => (w.nodes || []).map((id) => nodes.get(id)).filter(Boolean).map((n) => proj(n.lat, n.lon));
function joinRings(segs) {
  segs = segs.filter((s) => s.length > 1).map((s) => s.slice());
  const out = [];
  const eq = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
  while (segs.length) {
    let cur = segs.shift();
    for (let guard = 0; !eq(cur[0], cur[cur.length - 1]) && guard < 10000; guard++) {
      const end = cur[cur.length - 1];
      const i = segs.findIndex((s) => eq(s[0], end) || eq(s[s.length - 1], end));
      if (i < 0) break;
      const s = segs.splice(i, 1)[0];
      cur = cur.concat((eq(s[0], end) ? s : s.slice().reverse()).slice(1));
    }
    if (cur.length > 3) out.push(cur);
  }
  return out;
}
const NO_NATURAL = new Set(['wood', 'scrub', 'grassland', 'heath', 'water', 'wetland', 'bare_rock', 'cliff', 'scree']);
const NO_LANDUSE = new Set(['forest', 'grass', 'meadow', 'greenfield', 'quarry', 'cemetery', 'military', 'industrial', 'commercial', 'retail', 'religious', 'education', 'recreation_ground', 'landfill', 'village_green', 'plant_nursery', 'brownfield', 'reservoir', 'basin', 'construction', 'railway', 'farmland', 'orchard']);
const NO_AMENITY = new Set(['school', 'university', 'college', 'hospital', 'grave_yard', 'prison', 'police', 'fire_station', 'clinic', 'kindergarten', 'parking']);
function kindOf(t) {
  if (t.boundary === 'protected_area' || t.boundary === 'national_park' || t.leisure === 'nature_reserve' || t.protect_class) return 'protegida';
  if (t.natural === 'wood' || t.landuse === 'forest') return 'bosque';
  if (NO_NATURAL.has(t.natural)) return 'matorral';
  if (t.landuse === 'quarry') return 'cantera';
  if (NO_LANDUSE.has(t.landuse) || t.leisure || NO_AMENITY.has(t.amenity) || t.man_made === 'reservoir_covered' || t.man_made === 'water_tank') return 'otro uso';
  if (t.landuse === 'residential') return 'res';
  return null;
}
const polys = [];
function addPoly(id, t, rings, inner) {
  const kind = kindOf(t);
  if (!kind || !rings.length) return;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of rings) for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  if (x1 < hx0 - M || x0 > hx1 + M || z1 < hz0 - M || z0 > hz1 + M) return;
  polys.push({ id, kind, name: t.name, rings: rings.concat(inner), box: [x0, z0, x1, z1] });
}
for (const w of ways.values()) {
  if (!w.tags || !w.nodes || w.nodes.length < 4 || w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  addPoly(w.id, w.tags, [wayPts(w)], []);
}
for (const r of rels) {
  if (!r.tags || !r.members || (r.tags.type !== 'multipolygon' && r.tags.type !== 'boundary')) continue;
  const outer = [], inner = [];
  for (const m of r.members) {
    if (m.type !== 'way') continue;
    const w = ways.get(m.ref);
    if (w) (m.role === 'inner' ? inner : outer).push(wayPts(w));
  }
  addPoly('r' + r.id, r.tags, joinRings(outer), joinRings(inner));
}

// las zonas sin casas que pide el mapa y que OSM no trae (places.json → <zona>.noLadera: la cantera del Peñón del Río)
try {
  const pj = JSON.parse(readFileSync(new URL('places.json', OUT)));
  for (const [zk, z] of Object.entries(pj)) for (const q of (z && z.noLadera) || []) {
    const ring = []; for (let i = 0; i + 1 < q.p.length; i += 2) ring.push([q.p[i], q.p[i + 1]]);
    addPoly(zk + ':' + (q.k || ''), { landuse: 'quarry', name: q.k }, [ring], []);
  }
} catch { /* sin lugares */ }

// ---------- grilla ----------
const S = Math.round((CHUNK + 2 * M) / RES);
const occ = new Uint8Array(S * S); // 1: ocupado (casa, calle, agua, parque)
const nob = new Uint8Array(S * S); // tipo de zona sin casas (índice en NOB_KINDS + 1)
const res = new Uint8Array(S * S); // 1: área residencial
const NOB_KINDS = ['protegida', 'bosque', 'matorral', 'cantera', 'otro uso'];
let GX = 0, GZ = 0; // esquina de la grilla
const cellOf = (x, z) => {
  const i = Math.floor((x - GX) / RES), j = Math.floor((z - GZ) / RES);
  return i < 0 || j < 0 || i >= S || j >= S ? -1 : j * S + i;
};
// relleno par-impar de varios anillos con barrido por filas; llama a put(idx) en cada celda adentro.
// Cada borde reparte sus cruces en las filas que atraviesa: así un polígono enorme (el río, un bosque
// protector) cuesta lo que sus bordes dentro de la grilla.
const rowX = Array.from({ length: S }, () => []);
function fillRings(rings, put) {
  const gz1 = GZ + S * RES;
  let any = false;
  for (const r of rings) {
    const n = r.length;
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const za = r[a][1], zb = r[b][1];
      if (za === zb) continue;
      const lo = Math.min(za, zb), hi = Math.max(za, zb);
      if (hi < GZ || lo > gz1) continue;
      const j0 = Math.max(0, Math.ceil((lo - GZ) / RES - 0.5)), j1 = Math.min(S - 1, Math.floor((hi - GZ) / RES - 0.5));
      for (let row = j0; row <= j1; row++) {
        const z = GZ + (row + 0.5) * RES;
        if ((za > z) === (zb > z)) continue;
        rowX[row].push(r[a][0] + ((z - za) / (zb - za)) * (r[b][0] - r[a][0]));
        any = true;
      }
    }
  }
  if (!any) return;
  for (let row = 0; row < S; row++) {
    const xs = rowX[row];
    if (!xs.length) continue;
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - GX) / RES - 0.5)), c1 = Math.min(S - 1, Math.floor((xs[k + 1] - GX) / RES - 0.5));
      for (let c = c0; c <= c1; c++) put(row * S + c);
    }
    xs.length = 0;
  }
}
function markSeg(ax, az, bx, bz, r, arr = occ, v = 1) {
  const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - GX) / RES)), x1 = Math.min(S - 1, Math.floor((Math.max(ax, bx) + r - GX) / RES));
  const z0 = Math.max(0, Math.floor((Math.min(az, bz) - r - GZ) / RES)), z1 = Math.min(S - 1, Math.floor((Math.max(az, bz) + r - GZ) / RES));
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, r2 = r * r;
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const px = GX + (i + 0.5) * RES, pz = GZ + (j + 0.5) * RES;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
    const ex = ax + t * dx - px, ez = az + t * dz - pz;
    if (ex * ex + ez * ez <= r2) arr[j * S + i] = v;
  }
}
const toRing = (p) => { const r = []; for (let i = 0; i < p.length; i += 2) r.push([p[i], p[i + 1]]); return r; };
function markPoly(p, pad) {
  const r = toRing(p);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  if (x1 < GX - pad || z1 < GZ - pad || x0 > GX + S * RES + pad || z0 > GZ + S * RES + pad) return;
  if (r.length > 24 || (x1 - x0) * (z1 - z0) > 4000) fillRings([r], (i) => { occ[i] = 1; });
  else {
  // relleno directo en la caja del polígono (los edificios son chicos)
  const i0 = Math.max(0, Math.floor((x0 - GX) / RES)), i1 = Math.min(S - 1, Math.floor((x1 - GX) / RES));
  const j0 = Math.max(0, Math.floor((z0 - GZ) / RES)), j1 = Math.min(S - 1, Math.floor((z1 - GZ) / RES));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (pip(GX + (i + 0.5) * RES, GZ + (j + 0.5) * RES, r)) occ[j * S + i] = 1;
  }
  if (pad > 0) for (let a = 0, b = r.length - 1; a < r.length; b = a++) markSeg(r[b][0], r[b][1], r[a][0], r[a][1], pad);
}
function pip(x, z, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// ---------- los cerros (para las cuentas) ----------
const hills = terrain.hills;
const hillOf = (x, z) => {
  let best = null, bd = Infinity;
  for (const h of hills) { const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h; } }
  return best ? best.name : '?';
};
const stats = new Map();
const stat = (x, z) => {
  const n = hillOf(x, z);
  let s = stats.get(n);
  if (!s) stats.set(n, (s = { casas: 0, puntos: 0, ocupado: 0, alto: 0, plano: 0, habitado: 0, sinSenal: 0, empinado: 0, sauces9: 0, ...Object.fromEntries(NOB_KINDS.map((k) => [k, 0])), zonas: new Map() }));
  return s;
};

// ---------- casas ----------
const placed = new Map(); // chunk -> casas nuevas (para no pisarlas desde el vecino)
let total = 0;
hillKeys.sort();
for (const key of hillKeys) {
  const [ci, cj] = key.split('_').map(Number);
  const X0 = ci * CHUNK, Z0 = cj * CHUNK;
  GX = X0 - M; GZ = Z0 - M;
  occ.fill(0); nob.fill(0); res.fill(0);
  const nearRoads = [], nearB = [];
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const nk = `${ci + di}_${cj + dj}`, c = chunks.get(nk);
    if (c) {
      for (const b of c.buildings) { markPoly(b.p, b.lad ? 0.35 : 0.8); if (!b.lad) nearB.push(b); } // las nuevas no cuentan como señal
      for (const a of c.areas) markPoly(a.p, 0.5);
      for (const rd of c.roads) {
        nearRoads.push(rd);
        const cl = rd.t === 'steps' || FOOT.has(rd.t) ? 0.6 : 2.5;
        for (let k = 0; k + 3 < rd.p.length; k += 2) markSeg(rd.p[k], rd.p[k + 1], rd.p[k + 2], rd.p[k + 3], rd.w / 2 + cl);
      }
    }
  }
  for (const w of water) markPoly(w.p, 1);
  const gx1 = GX + S * RES, gz1 = GZ + S * RES;
  for (const p of polys) {
    if (p.box[2] < GX || p.box[0] > gx1 || p.box[3] < GZ || p.box[1] > gz1) continue;
    if (p.kind === 'res') fillRings(p.rings, (i) => { res[i] = 1; });
    else { const v = NOB_KINDS.indexOf(p.kind) + 1; fillRings(p.rings, (i) => { if (!nob[i] || v < nob[i]) nob[i] = v; }); }
  }
  // casas ya puestas, contadas en celdas de 10 m
  const CC = 10, CN = Math.ceil((CHUNK + 140) / CC), cnt = new Uint16Array(CN * CN), CX = X0 - 70, CZ = Z0 - 70;
  for (const b of nearB) {
    let x = 0, z = 0;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    x /= b.p.length / 2; z /= b.p.length / 2;
    const i = Math.floor((x - CX) / CC), j = Math.floor((z - CZ) / CC);
    if (i >= 0 && j >= 0 && i < CN && j < CN) cnt[j * CN + i]++;
  }
  const housesNear = (x, z) => {
    const i0 = Math.floor((x - CX) / CC), j0 = Math.floor((z - CZ) / CC);
    let s = 0;
    for (let j = j0 - 6; j <= j0 + 6; j++) for (let i = i0 - 6; i <= i0 + 6; i++) {
      if (i < 0 || j < 0 || i >= CN || j >= CN || (i - i0) ** 2 + (j - j0) ** 2 > 36) continue;
      s += cnt[j * CN + i];
    }
    return s;
  };
  // segmentos de acceso (calles de barrio, escaleras, callejones)
  const acc = [];
  for (const rd of nearRoads) if (ACCESS.has(rd.t)) for (let k = 0; k + 3 < rd.p.length; k += 2) acc.push([rd.p[k], rd.p[k + 1], rd.p[k + 2], rd.p[k + 3]]);
  const nearestAcc = (x, z, lim) => {
    let bd = lim * lim, best = null;
    for (const s of acc) {
      const [ax, az, bx, bz] = s;
      if (Math.min(ax, bx) - lim > x || Math.max(ax, bx) + lim < x || Math.min(az, bz) - lim > z || Math.max(az, bz) + lim < z) continue;
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const ex = ax + t * dx - x, ez = az + t * dz - z, d2 = ex * ex + ez * ez;
      if (d2 < bd) { bd = d2; best = s; }
    }
    return best ? { d: Math.sqrt(bd), s: best } : null;
  };

  // puntos de prueba, en un orden que no deja filas
  const cand = [];
  for (let z = Z0 + GRID / 2; z < Z0 + CHUNK; z += GRID) for (let x = X0 + GRID / 2; x < X0 + CHUNK; x += GRID) {
    const px = x + (hash(x, z, 1) - 0.5) * GRID * 0.8, pz = z + (hash(x, z, 2) - 0.5) * GRID * 0.8;
    cand.push([px, pz, hash(px, pz, 3)]);
  }
  cand.sort((a, b) => a[2] - b[2]);
  const mine = [];
  const c = chunks.get(key);
  for (const [x, z] of cand) {
    const h = terrain.heightAt(x, z);
    if (h < MIN_H) continue;
    const st = stat(x, z);
    st.puntos++;
    const ci0 = cellOf(x, z);
    if (ci0 < 0) continue;
    if (occ[ci0]) { st.ocupado++; continue; }
    if (inSauces9(x, z)) { st.sauces9++; continue; } // tiene su propio trazado (pipeline/sauces9.mjs)
    if (nob[ci0]) { st[NOB_KINDS[nob[ci0] - 1]]++; continue; }
    if (trazada(x, z)) { st.alto++; continue; }
    const inRes = !!res[ci0];
    const a = nearestAcc(x, z, inRes ? 70 : 35);
    if (!a || (!inRes && housesNear(x, z) < 4)) { st.sinSenal++; continue; }
    const sl = terrain.slopeAt(x, z);
    if (sl.s > MAX_SLOPE) { st.empinado++; continue; }
    if (sl.s < MIN_SLOPE) { st.plano++; continue; } // el pie del cerro: ahí basta el relleno de las calles
    st.habitado++;
    // menos casas mientras más empinado (quedan huecos de monte entre ellas)
    if (hash(x, z, 4) < 0.1 + 0.4 * (sl.s / MAX_SLOPE)) continue;
    // orientación: el frente mira cuesta abajo; en lo plano, hacia la calle más cercana
    let ux, uz; // eje del frente (a lo largo de la curva de nivel)
    if (sl.s > 0.08) { ux = -sl.gz / sl.s; uz = sl.gx / sl.s; }
    else { const [ax, az, bx, bz] = a.s, L = Math.hypot(bx - ax, bz - az) || 1; ux = (bx - ax) / L; uz = (bz - az) / L; }
    const vx = -uz, vz = ux;
    const W = 5.5 + hash(x, z, 5) * 2.5;
    let D = 10 - 4 * (sl.s / MAX_SLOPE) + (hash(x, z, 6) - 0.5) * 2;
    let corners = null;
    for (const dd of [D, 6]) {
      if (corners || dd > D) break;
      D = dd;
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a1, b1]) => [x + (ux * W * a1 + vx * D * b1) / 2, z + (uz * W * a1 + vz * D * b1) / 2]);
      let lo = Infinity, hi = -Infinity;
      for (const [qx, qz] of q) { const hh = terrain.heightAt(qx, qz); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
      if (hi - lo <= MAX_STEP) corners = q;
    }
    if (!corners) { st.empinado++; continue; }
    // la casa entera libre (con 35 cm de holgura) y fuera de las zonas sin casas
    const pad = 0.35, hw = W / 2 + pad, hd = D / 2 + pad;
    const rx = Math.abs(ux) * hw + Math.abs(vx) * hd, rz = Math.abs(uz) * hw + Math.abs(vz) * hd;
    const i0 = Math.floor((x - rx - GX) / RES), i1 = Math.floor((x + rx - GX) / RES);
    const j0 = Math.floor((z - rz - GZ) / RES), j1 = Math.floor((z + rz - GZ) / RES);
    if (i0 < 0 || j0 < 0 || i1 >= S || j1 >= S) continue;
    const cells = [];
    let ok = true;
    for (let j = j0; j <= j1 && ok; j++) for (let i = i0; i <= i1; i++) {
      const px = GX + (i + 0.5) * RES - x, pz = GZ + (j + 0.5) * RES - z;
      if (Math.abs(px * ux + pz * uz) > hw || Math.abs(px * vx + pz * vz) > hd) continue;
      const k = j * S + i;
      if (occ[k] || nob[k]) { ok = false; break; }
      cells.push(k);
    }
    if (!ok) continue;
    for (const k of cells) occ[k] = 1;
    const r = hash(x, z, 7);
    const lv = r < 0.5 ? 1 : r < 0.92 || sl.s > 0.3 ? 2 : 3;
    const b = {
      h: r1(lv * 3.2 + 1),
      c: PALETTE[Math.floor(hash(x, z, 8) * PALETTE.length)],
      rc: ROOFS[Math.floor(hash(x, z, 9) * ROOFS.length)],
      p: corners.flatMap(([qx, qz]) => [r1(qx), r1(qz)]),
      g: 1,
      lad: 1,
    };
    mine.push(b);
    st.casas++;
  }
  if (!mine.length) continue;
  placed.set(key, mine);
  c.buildings.push(...mine);
  // los árboles que quedaron dentro de una casa nueva
  if (c.trees && c.trees.length) {
    const keep = [];
    for (let i = 0; i < c.trees.length; i += 2) {
      const k = cellOf(c.trees[i], c.trees[i + 1]);
      let inside = false;
      if (k >= 0 && occ[k]) for (const b of mine) if (pip(c.trees[i], c.trees[i + 1], toRing(b.p))) { inside = true; break; }
      if (!inside) keep.push(c.trees[i], c.trees[i + 1]);
    }
    c.trees = keep;
  }
  manifest.chunks[key] = [c.buildings.length, c.roads.length];
  total += mine.length;
}

for (const [f, r] of regions) writeFileSync(new URL(`regions/${f}`, OUT), JSON.stringify(r));
writeFileSync(new URL('manifest.json', OUT), JSON.stringify(manifest));

// cuentas por cerro: cuántos puntos de ladera había y por qué quedaron sin casa
const rows = [...stats].filter(([, s]) => s.puntos > 200).sort((a, b) => b[1].casas - a[1].casas);
console.log(`laderas: ${total} casas nuevas en ${placed.size} chunks`);
for (const [n, s] of rows) {
  const pct = (v) => `${Math.round((100 * v) / s.puntos)}%`;
  console.log(`  ${n}: ${s.casas} casas | ladera: ya ocupada ${pct(s.ocupado)}, habitada ${pct(s.habitado)}, protegida ${pct(s.protegida)}, bosque ${pct(s.bosque)}, matorral ${pct(s.matorral)}, cantera ${pct(s.cantera)}, otro uso ${pct(s['otro uso'])}, empinada ${pct(s.empinado)}, sin señales de casas ${pct(s.sinSenal)}, urbanización ${pct(s.alto)}, pie del cerro ${pct(s.plano)}${s.sauces9 ? `, Sauces 9 ${pct(s.sauces9)}` : ''}`);
}
