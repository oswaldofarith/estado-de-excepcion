// Los terrenos baldíos de todo el mapa: dónde va la tierra con maleza que pinta src/baldios.js.
//
// Qué cuenta como baldío:
//   1. lo que OpenStreetMap marca como terreno sin uso: greenfield y brownfield (lotes por construir o abandonados),
//      matorral y pastizal (natural=scrub, grassland, heath) y lo que alguien rotuló «Terreno baldío», «terreno
//      vacío» o parecido;
//   2. los huecos del mapa: suelo abierto donde no hay casa, calle, parque, cancha, plaza, parqueo, colegio, agua,
//      manglar ni bosque, que tenga al menos ANCHO m de ancho y que dé a una calle (o que sea grande). Los patios
//      de adentro de las manzanas, que no dan a la calle, no cuentan.
// Qué no cuenta aunque se vea vacío: lo de adentro de las urbanizaciones cerradas (etapas con muro y garita), los
// lugares hechos a mano (places.json), los terrenos de industrias, comercios, patios de contenedores, cuarteles,
// aeropuertos, canteras, camaroneras, humedales, cementerios, colegios, iglesias, hospitales, clubes, viveros y
// sembríos, y los cuadros de cerro que ya tienen su matorral.
//
// Se trabaja en una grilla de 5 m con un punto en cada esquina de la malla de 40×40 con que world.js arma el suelo
// de un cuadro. Salida: public/data/baldios.json { v, cell, n, ha, chunks: { "i_j": texto } }, donde cada texto son
// los tramos seguidos de puntos sin y con maleza (codificación por corridas) de los 40×40 puntos del cuadro.
// Uso: node pipeline/build-baldios.mjs  (después de build-bosque.mjs; pipeline/smoke-baldios.mjs revisa el resultado)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { ORIGIN, CHUNK } from './config.mjs';
import { codifica } from '../src/baldiosmask.js';

const OUT = new URL('../public/data/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, OUT), 'utf8'));
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const proj = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];

const CELL = 5, N = CHUNK / CELL;
const RADIO = 1; // celdas de la apertura: con 1, lo angosto (menos de ~12 m) se cae
const MIN_LOTE = 9; // celdas (unos 10×10 m de suelo libre): menos que eso es un pasillo o una esquina ancha
// frente: celdas a menos de 9 m de la calzada, comparadas con la raíz del área. Un lote de esquina o entre dos casas
// pasa de 1; el patio de una manzana, que solo se asoma por un pasadizo, no llega a la mitad
const MIN_FRENTE = 3, FRENTE = 0.6;
const GRANDE = 500; // celdas (1,25 ha): un terreno así cuenta aunque dé poco a la calle

const manifest = read('manifest.json');
const B = manifest.bounds;
const CI0 = Math.floor(B.minX / CHUNK) - 1, CI1 = Math.floor(B.maxX / CHUNK) + 1;
const CJ0 = Math.floor(B.minZ / CHUNK) - 1, CJ1 = Math.floor(B.maxZ / CHUNK) + 1;
const X0 = CI0 * CHUNK, Z0 = CJ0 * CHUNK;
const W = (CI1 - CI0 + 1) * N, H = (CJ1 - CJ0 + 1) * N;

// ---------------------------------------------------------------- pintar en la grilla (la celda c es el punto X0+i·5, Z0+j·5)
function fill(p, fn) {
  let zmin = Infinity, zmax = -Infinity;
  for (let k = 1; k < p.length; k += 2) { zmin = Math.min(zmin, p[k]); zmax = Math.max(zmax, p[k]); }
  const j0 = Math.max(0, Math.ceil((zmin - Z0) / CELL)), j1 = Math.min(H - 1, Math.floor((zmax - Z0) / CELL));
  for (let j = j0; j <= j1; j++) {
    const z = Z0 + j * CELL, xs = [];
    for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) {
      const za = p[a + 1], zb = p[b + 1];
      if (za > z !== zb > z) xs.push(p[a] + ((z - za) / (zb - za)) * (p[b] - p[a]));
    }
    xs.sort((u, v) => u - v);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - X0) / CELL)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - X0) / CELL));
      for (let i = i0; i <= i1; i++) fn(j * W + i);
    }
  }
}
function nearLine(p, r, fn, closed = false) {
  const n = p.length / 2;
  for (let k = 0; k < (closed ? n : n - 1); k++) {
    const x0 = p[k * 2], z0 = p[k * 2 + 1], x1 = p[((k + 1) % n) * 2], z1 = p[((k + 1) % n) * 2 + 1];
    // de a 60 m, para que el recuadro de un tramo largo en diagonal no sea enorme
    const T = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 60));
    for (let q = 0; q < T; q++) {
      const ax = x0 + ((x1 - x0) * q) / T, az = z0 + ((z1 - z0) * q) / T, dx = (x1 - x0) / T, dz = (z1 - z0) / T, l2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - r - X0) / CELL)), i1 = Math.min(W - 1, Math.floor((Math.max(ax, ax + dx) + r - X0) / CELL));
      const j0 = Math.max(0, Math.ceil((Math.min(az, az + dz) - r - Z0) / CELL)), j1 = Math.min(H - 1, Math.floor((Math.max(az, az + dz) + r - Z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = X0 + i * CELL, z = Z0 + j * CELL;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const ex = x - ax - dx * t, ez = z - az - dz * t;
        if (ex * ex + ez * ez < r * r) fn(j * W + i);
      }
    }
  }
}

// ocupado: 0 libre; 1 no va nunca; sin: motivo por el que se dejó afuera (para el resumen)
const no = new Uint8Array(W * H), calle = new Uint8Array(W * H), dicho = new Uint8Array(W * H);
const bar = (c) => { no[c] = 1; };

// ---------------------------------------------------------------- OpenStreetMap
const osm = JSON.parse(gunzipSync(readFileSync(new URL('raw/osm.json.gz', import.meta.url))));
const nodes = new Map(), ways = new Map();
for (const e of osm.elements) { if (e.type === 'node') nodes.set(e.id, e); else if (e.type === 'way') ways.set(e.id, e); }
const flatOf = (ids) => ids.map((id) => nodes.get(id)).filter(Boolean).flatMap((n) => proj(n.lat, n.lon));
// polígonos: las vías cerradas y los contornos de afuera de las relaciones
function* poligonos() {
  for (const w of ways.values()) if (w.tags && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1]) yield [w.tags, flatOf(w.nodes), w.id];
  for (const r of osm.elements) {
    if (r.type !== 'relation' || !r.tags || !r.members || r.tags.type !== 'multipolygon') continue;
    const segs = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => ways.get(m.ref)).filter(Boolean).map((w) => w.nodes.slice());
    while (segs.length) {
      let ring = segs.shift();
      for (let hit = true; hit && ring[0] !== ring[ring.length - 1];) {
        hit = false;
        for (let k = 0; k < segs.length; k++) {
          const s = segs[k], e = ring[ring.length - 1];
          if (s[0] === e) ring = ring.concat(s.slice(1)); else if (s[s.length - 1] === e) ring = ring.concat(s.slice().reverse().slice(1)); else continue;
          segs.splice(k, 1); hit = true; break;
        }
      }
      if (ring.length > 3 && ring[0] === ring[ring.length - 1]) yield [r.tags, flatOf(ring), r.id];
    }
  }
}
const VACIO = /bald[ií]o|vald[ií]o|terreno\s+vac[ií]o|terreno\s+propiedad|lote\s+vac[ií]o|por\s+construir/i;
const esBaldio = (t) => ['greenfield', 'brownfield'].includes(t.landuse) || ['scrub', 'grassland', 'heath'].includes(t.natural)
  || (VACIO.test(t.name || t.description || '') && !t.building);
const USO = new Set(['industrial', 'commercial', 'retail', 'military', 'quarry', 'aquaculture', 'cemetery', 'education', 'religious',
  'plant_nursery', 'farmland', 'farmyard', 'orchard', 'allotments', 'basin', 'reservoir', 'port', 'harbour', 'railway', 'depot',
  'landfill', 'garages', 'churchyard', 'recreation_ground', 'village_green', 'grass', 'flowerbed', 'forest', 'institutional', 'civic_admin']);
const SERVICIO = new Set(['school', 'university', 'college', 'kindergarten', 'hospital', 'clinic', 'place_of_worship', 'grave_yard', 'fuel',
  'police', 'fire_station', 'prison', 'marketplace', 'bus_station', 'parking', 'community_centre', 'social_centre', 'social_facility',
  'monastery', 'townhall', 'courthouse', 'research_institute', 'vehicle_inspection', 'car_wash', 'car_rental', 'ferry_terminal', 'events_venue']);
const baldiosOsm = [];
let nOsm = 0;
for (const [t, p] of poligonos()) {
  if (p.length < 6) continue;
  if (esBaldio(t)) { baldiosOsm.push(p); nOsm++; continue; }
  if (USO.has(t.landuse) || SERVICIO.has(t.amenity) || (t.leisure && t.leisure !== 'nature_reserve') || t.power || t.tourism
    || t.natural === 'water' || t.natural === 'wetland' || t.natural === 'wood' || t.natural === 'sand' || t.waterway === 'riverbank'
    || t.aeroway || (t.man_made && t.man_made !== 'bridge') || t.place === 'square' || t.healthcare || t.sport || t.historic) fill(p, bar);
}
// ríos chicos, canales y rieles: el cauce y el terraplén no llevan maleza de lote
for (const w of ways.values()) if (w.tags && (w.tags.waterway || (w.tags.railway && !/subway/.test(w.tags.railway)))) nearLine(flatOf(w.nodes), 5, bar);
for (const w of read('water.json')) fill(w.p, bar), nearLine(w.p, 5, bar, true);

// ---------------------------------------------------------------- los lugares hechos a mano y las urbanizaciones cerradas
const places = read('places.json');
const FUERA = /(^|\.)(hide|w|fach|noLadera|route|salidas|gaps|greens|aprox)(\.|$)/;
(function anda(v, path) {
  if (Array.isArray(v)) {
    const plano = v.length >= 6 && v.length % 2 === 0 && v.every(Number.isFinite);
    const pares = v.length >= 3 && v.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite));
    if (plano || pares) {
      const p = plano ? v : v.flat();
      // hay listas que no son un contorno (medidas, o x, z y rumbo de corrido): se reconocen por los saltos
      let ok = true;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        if (Math.abs(p[i]) + Math.abs(p[i + 1]) < 60 || Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]) > 1100) { ok = false; break; }
      }
      if (ok) { fill(p, bar); nearLine(p, 4, bar, true); } else if (process.env.VER && p.length > 8 && p.length < 200) console.log('no es un contorno:', path, p.length / 2, p.slice(0, 6).join(' '));
      return;
    }
    if (v.length === 2 && v.every(Number.isFinite)) return; // un punto suelto
    v.forEach((q, i) => anda(q, `${path}.${i}`));
  } else if (v && typeof v === 'object') {
    for (const k in v) if (!FUERA.test(k)) anda(v[k], path ? `${path}.${k}` : k);
    if (Number.isFinite(v.x) && Number.isFinite(v.z) && Math.abs(v.x) + Math.abs(v.z) > 150) nearLine([v.x, v.z, v.x, v.z], Math.min(60, (Number.isFinite(v.r) ? v.r : 8) + 6), bar);
  }
})(places, '');
// los arrozales del Nuevo Samborondón (src/arrozal.js)
{
  const [x0, z0] = proj(-2.0340, -79.8480), [x1, z1] = proj(-2.1000, -79.7900), [cx1, cz0] = proj(-2.0615, -79.8296);
  fill([x0, z0, x1, z0, x1, z1, cx1, z1, cx1, cz0, x0, cz0], bar);
}

// ---------------------------------------------------------------- lo que hay en cada cuadro del juego
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link',
  'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const bosque = read('bosque.json');
const hayDatos = new Uint8Array((CI1 - CI0 + 1) * (CJ1 - CJ0 + 1));
const verde = []; // parques sin nombre que en OSM son matorral: salen de baldiosOsm
let nCasas = 0;
for (const f of readdirSync(new URL('regions/', OUT))) {
  const reg = read('regions/' + f);
  for (const [k, d] of Object.entries(reg)) {
    const [ci, cj] = k.split('_').map(Number);
    if (!d.monte) hayDatos[(cj - CJ0) * (CI1 - CI0 + 1) + ci - CI0] = 1;
    for (const b of d.buildings || []) { nCasas++; fill(b.p, bar); nearLine(b.p, 1.6, bar, true); }
    for (const r of d.roads || []) {
      if (r.u || r.e) continue;
      nearLine(r.p, r.w / 2 + (DRIVE.has(r.t) ? 2.4 : 0.9), bar);
      if (DRIVE.has(r.t) || r.t === 'track' || r.t === 'pedestrian' || r.t === 'path') nearLine(r.p, r.w / 2 + 9, (c) => { calle[c] = 1; });
    }
    for (const a of d.areas || []) if (a.m && a.k !== 'pier') verde.push(a);
    for (const m of d.medians || []) if (m.p) { const q = []; for (let i = 0; i + 2 < m.p.length; i += 3) q.push(m.p[i], m.p[i + 1]); if (q.length >= 4) nearLine(q, 6, bar); }
    // el manglar (la máscara d.mg de world.js, celdas de 12,5 m) y los cuadros que solo son orilla de manglar
    if (d.mg) {
      if (!(d.roads || []).length && !(d.buildings || []).length) hayDatos[(cj - CJ0) * (CI1 - CI0 + 1) + ci - CI0] = 0;
      const bits = Buffer.from(d.mg, 'base64');
      for (let q = 0; q < 256; q++) if ((bits[q >> 3] >> (q & 7)) & 1) {
        const x = ci * CHUNK + (q % 16 + 0.5) * 12.5, z = cj * CHUNK + (Math.floor(q / 16) + 0.5) * 12.5;
        nearLine([x - 4, z, x + 4, z], 9, bar);
      }
    }
  }
}
// las áreas del juego (parques, canchas, planteles…) no son baldíos, salvo las que en OSM son matorral o lotes por
// construir, que hasta ahora se dibujaban como césped de parque
const clave = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;
const osmKeys = new Set();
for (const p of baldiosOsm) for (let i = 0; i < p.length; i += 2) osmKeys.add(`${Math.round(p[i])},${Math.round(p[i + 1])}`);
const salen = [];
for (const a of verde) {
  let hit = 0;
  for (let i = 0; i < a.p.length; i += 2) if (osmKeys.has(clave([a.p[i], a.p[i + 1]]))) hit++;
  if (a.k === 'park' && hit * 2 >= a.p.length / 2 * 1.6) { salen.push(a); continue; }
  fill(a.p, bar); nearLine(a.p, 1.5, bar, true);
}
for (const p of baldiosOsm) fill(p, (c) => { dicho[c] = 1; });
// el bosque de los cerros
{
  const S = bosque.cell / CELL;
  for (const [k, [, b64]] of Object.entries(bosque.chunks)) {
    const [ci, cj] = k.split('_').map(Number), bits = Buffer.from(b64, 'base64');
    for (let r = 0; r < bosque.n; r++) for (let q = 0; q < bosque.n; q++) {
      const bit = r * bosque.n + q;
      if (!((bits[bit >> 3] >> (bit & 7)) & 1)) continue;
      for (let a = 0; a <= S; a++) for (let e = 0; e <= S; e++) {
        const i = (ci - CI0) * N + q * S + e, j = (cj - CJ0) * N + r * S + a;
        if (i >= 0 && j >= 0 && i < W && j < H) no[j * W + i] = 1;
      }
    }
  }
}
// el campo abierto: cuadros llanos que el mapa del juego no trae porque no tienen nada, a menos de 400 m de uno que sí
// (más allá no se llega a ver). baldios.js los arma con su tierra y su maleza. No junto a los cuadros de puro manglar,
// ni en los cerros, que tienen su matorral
let nCampo = 0;
{
  const NI = CI1 - CI0 + 1, NJ = CJ1 - CJ0 + 1, tm = read('terrain.json'), loma = new Set(), F = tm.cell / CHUNK;
  for (let k = 0; k < tm.max.length; k++) if (tm.max[k] >= 1.5) for (let a = 0; a < F; a++) for (let b = 0; b < F; b++) loma.add(`${tm.cells[k * 2] * F + a}_${tm.cells[k * 2 + 1] * F + b}`);
  const campo = [];
  for (let cj = 2; cj < NJ - 2; cj++) for (let ci = 2; ci < NI - 2; ci++) {
    const k = `${ci + CI0}_${cj + CJ0}`;
    if (k in manifest.chunks || loma.has(k)) continue;
    let datos = 0, manglar = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const v = `${ci + CI0 + b}_${cj + CJ0 + a}`; if (v in manifest.chunks) hayDatos[(cj + a) * NI + ci + b] ? datos++ : manglar++; }
    if (datos && !manglar) campo.push(cj * NI + ci);
  }
  for (const c of campo) { hayDatos[c] = 1; nCampo++; }
}
// fuera de los cuadros con datos no se dibuja suelo propio (o es cerro con su matorral)
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!hayDatos[Math.floor(j / N) * (CI1 - CI0 + 1) + Math.floor(i / N)]) no[j * W + i] = 1;

// ---------------------------------------------------------------- lotes: apertura, componentes y frente a la calle
const nucleo = new Uint8Array(W * H);
for (let j = RADIO; j < H - RADIO; j++) for (let i = RADIO; i < W - RADIO; i++) {
  const c = j * W + i;
  if (no[c]) continue;
  let ok = 1;
  for (let a = -RADIO; a <= RADIO && ok; a++) for (let b = -RADIO; b <= RADIO; b++) if (no[c + a * W + b]) { ok = 0; break; }
  nucleo[c] = ok;
}
const abierto = new Uint8Array(W * H);
for (let j = RADIO; j < H - RADIO; j++) for (let i = RADIO; i < W - RADIO; i++) {
  if (!nucleo[j * W + i]) continue;
  for (let a = -RADIO; a <= RADIO; a++) for (let b = -RADIO; b <= RADIO; b++) abierto[(j + a) * W + i + b] = 1;
}
const mask = new Uint8Array(W * H), visto = new Uint8Array(W * H), pila = new Int32Array(W * H);
const st = { lotes: 0, celdas: 0, patios: 0, patiosC: 0, chicos: 0, osm: 0, grandes: 0, tam: [] };
for (let c0 = 0; c0 < W * H; c0++) {
  if (!abierto[c0] || visto[c0]) continue;
  let n = 0, top = 0, frente = 0, osmC = 0;
  const lote = [];
  pila[top++] = c0; visto[c0] = 1;
  while (top) {
    const c = pila[--top];
    lote.push(c); n++;
    if (calle[c]) frente++;
    if (dicho[c]) osmC++;
    for (const e of [c - 1, c + 1, c - W, c + W]) if (abierto[e] && !visto[e]) { visto[e] = 1; pila[top++] = e; }
  }
  if (n < MIN_LOTE && !osmC) { st.chicos++; continue; }
  if (!osmC && (frente < MIN_FRENTE || frente < FRENTE * Math.sqrt(n)) && n < GRANDE) { st.patios++; st.patiosC += n; continue; }
  st.lotes++; st.celdas += n; st.osm += osmC; st.tam.push(n);
  for (const c of lote) mask[c] = 1;
}
// donde se acaban los cuadros con datos, el suelo sigue liso: la maleza termina en un borde irregular y no en una raya
{
  const NI = CI1 - CI0 + 1, NJ = CJ1 - CJ0 + 1;
  const azar = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const suave = (u, v) => {
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
    return (azar(i, j) * (1 - p) + azar(i + 1, j) * p) * (1 - q) + (azar(i, j + 1) * (1 - p) + azar(i + 1, j + 1) * p) * q;
  };
  for (let cj = 1; cj < NJ - 1; cj++) for (let ci = 1; ci < NI - 1; ci++) {
    if (!hayDatos[cj * NI + ci]) continue;
    const vacio = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && !hayDatos[(cj + a) * NI + ci + b]) vacio.push([b, a]);
    if (!vacio.length) continue;
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      let d = 99;
      for (const [b, a] of vacio) d = Math.min(d, Math.hypot(b < 0 ? q : b > 0 ? N - q : 0, a < 0 ? r : a > 0 ? N - r : 0));
      const i = ci * N + q, j = cj * N + r;
      if (d < 1.5 + 9 * suave(i / 5, j / 5) + 3 * azar(i, j)) mask[j * W + i] = 0;
    }
  }
}
// lo que OSM dice que es baldío entra aunque sea angosto, si no hay nada encima
for (let c = 0; c < W * H; c++) if (dicho[c] && !no[c]) mask[c] = 1;

// ---------------------------------------------------------------- salida
const chunks = {};
let celdas = 0, nc = 0;
for (let cj = CJ0; cj <= CJ1; cj++) for (let ci = CI0; ci <= CI1; ci++) {
  if (!hayDatos[(cj - CJ0) * (CI1 - CI0 + 1) + ci - CI0]) continue;
  const m = new Uint8Array(N * N);
  let any = 0;
  for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) if (mask[((cj - CJ0) * N + r) * W + (ci - CI0) * N + q]) { m[r * N + q] = 1; any++; }
  if (!any) continue;
  chunks[`${ci}_${cj}`] = codifica(m);
  celdas += any; nc++;
}
const ha = Math.round(celdas * CELL * CELL / 1e4);
const salida = { v: 1, cell: CELL, n: N, ha, lotes: st.lotes, fuera: salen.map((a) => a.p.slice(0, 2).map((v) => Math.round(v * 10) / 10)), chunks };
writeFileSync(new URL('baldios.json', OUT), JSON.stringify(salida));
st.tam.sort((a, b) => a - b);
console.log(`baldíos: ${st.lotes} lotes en ${nc} cuadros, ${ha} ha; ${nOsm} polígonos de OSM (${Math.round(st.osm / 400)} ha), ${salen.length} áreas dejan de ser césped; ${nCampo} cuadros de campo`);
console.log(`fuera: ${st.patios} patios sin frente (${Math.round(st.patiosC / 400)} ha), ${st.chicos} pedazos chicos; mediana ${(st.tam[st.tam.length >> 1] || 0) * 25} m²; ${nCasas} casas`);
if (process.env.VER) {
  const { writeFileSync: wf } = await import('node:fs');
  wf(process.env.VER, Buffer.concat([Buffer.from(Int32Array.from([W, H, X0, Z0]).buffer), Buffer.from(mask), Buffer.from(no), Buffer.from(abierto)]));
}
