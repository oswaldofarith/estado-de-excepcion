// La Isla Mocolí y las urbanizaciones de los primeros kilómetros de la vía a Samborondón (de La Puntilla y Entre Ríos
// hasta Castelago, Lago Sol y Entre Lagos, antes de El Batán): contornos y puntos de OpenStreetMap para lo que arma
// src/mocoli.js. Cada urbanización con contorno y nombre en OSM (landuse=residential o muro) lleva su muro, sus portadas
// con garita en cada entrada desde la calle pública y su punto de partida, con el mismo cálculo de La Aurora
// (pipeline/aurora.mjs); las que OSM deja sin calles reciben la cuadrícula inventada de auroraStreets. Además:
// sus áreas comunes (las piscinas, parques y canchas que OSM tiene dentro del contorno, con una casa club al lado,
// aproximada), el Mocolí Golf Club con sus greens, el Redondel de Isla Mocolí con el letrero de la isla, la Feria
// Gastronómica, la subestación de CNEL y las torres de departamentos de la isla.
// Todo se busca por id o por nombre y etiqueta al construir: lo que OSM no trae no se inventa, queda en notes.
// Lo llama build-chunks.mjs: mocoliRings para las calles inventadas y los muros (antes del relleno de casas),
// mocoliNoFill para que el relleno no ponga casas en el golf, los parques ni las canchas, mocoliHouses para que el
// relleno dentro de los muros sean casas de urbanización, y mocoli al final (places.mocoli).
import { ORIGIN } from './config.mjs';
import { pick as villaclubPick } from './villaclub.mjs';

// la zona: La Puntilla y Entre Ríos, la franja de la vía hasta el km 8 y la Isla Mocolí (lat/lon)
export const MOCOLI_ZONES = [
  { south: -2.1650, west: -79.8750, north: -2.1180, east: -79.8530 },
  { south: -2.1185, west: -79.8780, north: -2.1000, east: -79.8630 },
  { south: -2.1000, west: -79.8800, north: -2.0855, east: -79.8665 },
  // la isla, que antes quedaba fuera del mapa salvo su orilla oeste (KEEP en config.mjs)
  { south: -2.1185, west: -79.8700, north: -2.0895, east: -79.8520 },
  { south: -2.0895, west: -79.8665, north: -2.0855, east: -79.8600 },
  // los límites del norte (pipeline/sambonorte.mjs): la vía a Salitre de Estancias del Río y Parque Norte hasta Málaga 2
  // (sin Lógare ni Savali, que quedan al norte del límite), con La Gran Vittoria, Piamonte, Vilanova, Milán, Napoli y
  // Cataluña del lado de La Aurora; las de Villa Club (Sambo City, Matices, Casole) siguen en pipeline/villaclub.mjs
  { south: -2.0640, west: -79.8850, north: -2.0185, east: -79.8560 },
  // La Costa Samborondón, al este de Ciudad Celeste (pipeline/nuevosamb.mjs): solo su contorno, junto al Humboldt
  { south: -2.0770, west: -79.8330, north: -2.0720, east: -79.8300 },
  // El Batán y el Buijo, entre Laguna del Sol y la entrada de Ciudad Celeste: Aires de Batán, La Laguna, Vista al
  // Parque, El Cortijo, Vereda del Río, Ribera del Buijo y las demás (las etapas de Ciudad Celeste y Jardines de
  // Parque Magno que caen en la caja quedan fuera: CELESTE, CELESTE_IDS)
  { south: -2.0870, west: -79.8800, north: -2.0640, east: -79.8495 },
];
// las etapas de Ciudad Celeste las arma su propio módulo (pipeline/celeste.mjs, src/celeste.js), no esta zona
const CELESTE = /^(Urb\.?\s*)?(Babor|Estribor|La (Serena|Marina|Brisa|R[ií]a|Pen[ií]nsula|Costanera|Arboleda|Cristalina|Dorada|Riviera|Estela|Coral[ií]a|Delfina))$/i;
const CELESTE_BOX = { south: -2.0850, west: -79.8560, north: -2.0600, east: -79.8250 };
// contornos que cierra pipeline/celeste.mjs (las 16 etapas de Ciudad Celeste y Jardines de Parque Magno, con su
// muro, portada y garita): esta zona no los toca aunque caigan en la caja de El Batán
const CELESTE_IDS = new Set([47573492, 503776197, 1178382299, 1293742193, 1293742195, 1293742242, 1293742243, 1293742244,
  1293742245, 1293742246, 1293742247, 1293742248, 1293742249, 1524506025, 1524506026, 773025353]);
// la vía a Salitre (para el letrero y la descripción): lo de esa zona al norte de Celeste
const SALITRE = { south: -2.0640, west: -79.8850, north: -2.0185, east: -79.8560 };
// la isla (para el nombre de la urbanización y los colores)
const ISLA = { south: -2.1185, west: -79.8686, north: -2.0900, east: -79.8530 };

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const box = (b) => { const [x0, z0] = P(b.north, b.west), [x1, z1] = P(b.south, b.east); return { x0, z0, x1, z1 }; };
const ZB = MOCOLI_ZONES.map(box), IB = box(ISLA), SB = box(SALITRE), CB = box(CELESTE_BOX);
const inCeleste = (x, z) => x >= CB.x0 && x <= CB.x1 && z >= CB.z0 && z <= CB.z1;
export const inMocoli = (x, z) => ZB.some((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
const inIsla = (x, z) => x >= IB.x0 && x <= IB.x1 && z >= IB.z0 && z <= IB.z1;
const inSalitre = (x, z) => x >= SB.x0 && x <= SB.x1 && z >= SB.z0 && z <= SB.z1;
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const RESID = (t) => t.barrier === 'wall' || t.landuse === 'residential' || t.place === 'neighbourhood';
// nombres que no son urbanizaciones (barrios de Guayaquil al otro lado del Daule y de Durán al otro lado del Babahoyo)
// y el pueblo del Buijo Histórico, que no es urbanización cerrada (Ágora City Park, en el Buijo, sí lo es aunque OSM le
// diga «Cdla.»)
const NOT = /^(Ciudadela La FAE|Ciudadela Santa Leonor|Urbanizaci[oó]n R[ií]o Guayas|Cdla\.(?! [ÁA]gora)|Ejemplo|Buij[oó] Hist[oó]rico)/i;
// el nombre que va en el letrero: sin «Urbanización», «Conjunto Residencial» ni «Ciudadela»
// (y sin el guion que a veces queda delante, «Urbanización - Recreo»), con la primera letra en mayúscula
export const shortName = (n) => {
  const s = n.replace(/^(Urbanizaci[oó]n|Urb\.|Conjunto Residencial|Ciudadela|Cdla\.|Condominios?\s*-?)\s+/i, '').replace(/^[\s\-–]+/, '').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// los contornos con muro (para aurora() y auroraStreets())
export function mocoliRings({ ways, wayRing }) {
  const out = [];
  for (const w of ways.values()) {
    if (!w.tags || !closed(w) || !w.tags.name || !RESID(w.tags)) continue;
    const t = w.tags;
    if (t.landuse === 'retail' || t.landuse === 'commercial' || t.amenity || t.building || NOT.test(t.name) || villaclubPick(t.name)) continue;
    const ring = wayRing(w);
    if (!ring || ring.length < 3) continue;
    const [cx, cz] = cen(ring);
    if (!inMocoli(cx, cz)) continue;
    if (CELESTE_IDS.has(w.id) || /Jardines de Parque Magno/i.test(t.name) || (CELESTE.test(t.name) && inCeleste(cx, cz))) continue;
    const a = area(ring);
    // los condominios chicos (un edificio, unas pocas casas) no llevan muro propio
    if (a < 2500) continue;
    const name = shortName(t.name);
    out.push({ key: 'mo-' + slug(name), name, urb: inIsla(cx, cz) ? 'isla' : inSalitre(cx, cz) ? 'salitre' : 'via', id: w.id, wall: t.barrier === 'wall', ring, a, full: t.name });
  }
  // dos contornos con el mismo nombre: cada uno con su clave
  out.sort((p, q) => q.a - p.a);
  const seen = new Map(), res = [];
  for (const E of out) {
    const n = (seen.get(E.key) || 0) + 1;
    seen.set(E.key, n);
    res.push(n === 1 ? E : { ...E, key: E.key + n });
  }
  return res.sort((p, q) => (p.key < q.key ? -1 : 1));
}

// el golf, los parques, las canchas, la feria y la subestación no llevan casas de relleno
export function mocoliNoFill({ ways, wayRing, pointInRing }) {
  const lots = [];
  for (const w of ways.values()) {
    if (!w.tags || !closed(w)) continue;
    const t = w.tags;
    if (!(t.leisure === 'golf_course' || t.leisure === 'park' || t.leisure === 'pitch' || t.leisure === 'swimming_pool' || t.power === 'substation' || t.natural === 'water' || t.landuse === 'grass')) continue;
    const r = wayRing(w);
    if (!r || r.length < 3 || !inMocoli(...cen(r))) continue;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    lots.push({ r, a, b, c, d });
  }
  return (x, z) => inMocoli(x, z) && lots.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

// dentro de un muro: casas de urbanización (dos pisos, lotes parejos), no torres al azar
export function mocoliHouses(rings, pointInRing) {
  const R = rings.filter((E) => !/torre|towers|edificio/i.test(E.full || E.name)).map((E) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of E.ring) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    return { r: E.ring, a, b, c, d };
  });
  return (x, z) => inMocoli(x, z) && R.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

// los lugares: las áreas comunes de cada urbanización, el golf, el redondel, la feria, la subestación y las torres
export function mocoli({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, etapas }) {
  const S = { hide: [], notes: [], aprox: [], clubs: [], areas: [], towers: [], urbs: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const byId = (id, test = () => true) => { const w = ways.get(id); if (!w || !closed(w) || !test(w.tags)) return null; const r = wayRing(w); return r && r.length > 2 && inMocoli(...centroid(r)) ? { r, w } : null; };
  const named = (re, test = () => true) => {
    let out = null, ba = 0;
    for (const w of all) if (re.test(w.tags.name || '') && test(w.tags)) { const r = wayRing(w); if (r && r.length > 2 && inMocoli(...centroid(r)) && area(r) > ba) { out = { r, w }; ba = area(r); } }
    return out;
  };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const near = roadSegs.filter((s) => s.drive && inMocoli((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  const nearRoad = (cx, cz, maxD = 300, test = () => true) => {
    let best = null;
    for (const s of near) {
      if (s.bridge || !test(s)) continue;
      if (Math.abs(s.a[0] - cx) > maxD + 200 || Math.abs(s.a[1] - cz) > maxD + 200) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (d <= maxD && (!best || d < best.d)) best = { d, px, pz, s };
    }
    return best;
  };
  const rect = (cx, cz, L, D, fx, fz) => {
    const tx = -fz, tz = fx;
    return [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]].map(([u, v]) => [cx + tx * u + fx * v, cz + tz * u + fz * v]);
  };
  const segX = (p, q, a, b) => {
    const d = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
    return d(p, q, a) * d(p, q, b) < 0 && d(a, b, p) * d(a, b, q) < 0;
  };
  const clearOfRoads = (r, pad = 2) => {
    const [cx, cz] = centroid(r);
    const pts = [...r, [cx, cz]];
    return !near.some((s) => Math.abs(s.a[0] - cx) < 200 && Math.abs(s.a[1] - cz) < 200 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r) || r.some((p, i) => segX(p, r[(i + 1) % r.length], s.a, s.b))));
  };
  // edificios de OSM (no se tapan) y los del relleno (se tapan donde va la casa club)
  const osmB = [], fill = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (!inMocoli(x / n, z / n)) continue;
    const ring = []; for (let i = 0; i < b.p.length; i += 2) ring.push([b.p[i], b.p[i + 1]]);
    (b.g ? fill : osmB).push({ x: x / n, z: z / n, r: ring });
  }
  const hidden = new Set();
  const hideIn = (r) => {
    for (const o of fill) {
      if (!pointInRing(o.x, o.z, r) && !o.r.some(([x, z]) => pointInRing(x, z, r))) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const hitsOsm = (r) => osmB.some((o) => pointInRing(o.x, o.z, r) || o.r.some(([x, z]) => pointInRing(x, z, r)) || r.some(([x, z]) => pointInRing(x, z, o.r)));

  // ---------- las áreas comunes: piscinas, parques y canchas dentro de cada urbanización ----------
  const es = etapas.etapas || [];
  const inEt = (x, z) => {
    let best = null;
    for (const e of es) {
      if (Math.abs(e.c[0] - x) > e.r + 5 || Math.abs(e.c[1] - z) > e.r + 5) continue;
      const ring = []; for (let i = 0; i < e.p.length; i += 2) ring.push([e.p[i], e.p[i + 1]]);
      if (pointInRing(x, z, ring) && (!best || e.r < best.r)) best = e; // la más chica que lo contiene
    }
    return best;
  };
  const placedClubs = [];
  for (const w of all) {
    const t = w.tags;
    const kind = t.leisure === 'swimming_pool' ? 'pool' : t.leisure === 'pitch' ? 'pitch' : t.leisure === 'park' || t.leisure === 'playground' ? 'park' : null;
    if (!kind) continue;
    const r = wayRing(w);
    if (!r || r.length < 3) continue;
    const [cx, cz] = centroid(r);
    if (!inMocoli(cx, cz)) continue;
    const e = inEt(cx, cz);
    if (!e) continue;
    const a = area(r);
    if (a < 30) continue;
    S.areas.push({ key: e.key, k: kind, p: flat(r), c: [r1(cx), r1(cz)], a: Math.round(a), s: (t.sport || '').split(';')[0] || undefined, n: t.name || undefined });
  }
  // la casa club de cada urbanización con áreas comunes: junto a la piscina más grande (o al parque, o a la cancha),
  // en el primer sitio libre de calles y edificios, de frente a la piscina. OSM no trae estas casas: van aproximadas.
  const byEt = new Map();
  for (const A of S.areas) { if (!byEt.has(A.key)) byEt.set(A.key, []); byEt.get(A.key).push(A); }
  for (const [key, list] of byEt) {
    const e = es.find((q) => q.key === key);
    const ring = []; for (let i = 0; i < e.p.length; i += 2) ring.push([e.p[i], e.p[i + 1]]);
    const rank = { pool: 0, park: 1, pitch: 2 };
    const A = list.slice().sort((p, q) => rank[p.k] - rank[q.k] || q.a - p.a)[0];
    if (A.k === 'pitch' && list.length === 1 && A.a < 400) continue;
    const ar = []; for (let i = 0; i < A.p.length; i += 2) ar.push([A.p[i], A.p[i + 1]]);
    const [ax, az] = A.c;
    let rad = 0; for (const [x, z] of ar) rad = Math.max(rad, Math.hypot(x - ax, z - az));
    let best = null;
    for (let k = 0; k < 24 && !best; k++) {
      const ang = (k / 24) * Math.PI * 2;
      for (const d of [rad + 9, rad + 13, rad + 18]) {
        const x = ax + Math.cos(ang) * d, z = az + Math.sin(ang) * d;
        const fx = (ax - x) / d, fz = (az - z) / d; // de frente al área común
        const rc = rect(x, z, 14, 9, fx, fz);
        if (!rc.every(([a, b]) => pointInRing(a, b, ring))) continue;
        if (!clearOfRoads(rc, 1.5) || hitsOsm(rc)) continue;
        if (list.some((q) => { const qr = []; for (let i = 0; i < q.p.length; i += 2) qr.push([q.p[i], q.p[i + 1]]); return rc.some(([a, b]) => pointInRing(a, b, qr)) || qr.some(([a, b]) => pointInRing(a, b, rc)); })) continue;
        if (placedClubs.some((q) => Math.hypot(q[0] - x, q[1] - z) < 20)) continue;
        best = { x, z, fx, fz, rc };
        break;
      }
    }
    if (!best) { S.notes.push(`${e.n}: sin sitio para la casa club`); continue; }
    placedClubs.push([best.x, best.z]);
    hideIn(rect(best.x, best.z, 18, 13, best.fx, best.fz));
    S.clubs.push({ key, x: r1(best.x), z: r1(best.z), fx: R2(best.fx), fz: R2(best.fz), p: flat(best.rc), pool: list.some((q) => q.k === 'pool') ? 1 : 0 });
  }
  // el relleno no va encima de las piscinas ni de los parques de adentro
  for (const A of S.areas) { const ar = []; for (let i = 0; i < A.p.length; i += 2) ar.push([A.p[i], A.p[i + 1]]); hideIn(ar); }

  // ---------- el Mocolí Golf Club: el campo, los greens, los búnkeres y la casa club ----------
  const golf = byId(47486427, (t) => t.leisure === 'golf_course') || named(/Mocol[ií] Golf/i, (t) => t.leisure === 'golf_course');
  if (golf) {
    const r = golf.r, [cx, cz] = centroid(r);
    hideIn(r);
    // los lagos del campo (agua de OSM dentro del contorno)
    const lakes = [];
    for (const w of all) {
      if (w.tags.natural !== 'water') continue;
      const q = wayRing(w);
      if (q && q.length > 2 && pointInRing(...centroid(q), r)) lakes.push(q);
    }
    const inLake = (x, z) => lakes.some((q) => pointInRing(x, z, q));
    // a qué distancia del borde y de las calles queda un punto
    const edge = (x, z) => { let d = Infinity; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; d = Math.min(d, segDist(x, z, { a, b })[0]); } return d; };
    const roadD = (x, z) => { const b = nearRoad(x, z, 60); return b ? b.d : 99; };
    // greens: puntos del campo lejos del borde, de las calles y de los lagos, separados entre sí (no hay fuente con
    // el trazado de los hoyos: van aproximados)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cand = [];
    for (let x = x0 + 20; x < x1 - 20; x += 23) for (let z = z0 + 20; z < z1 - 20; z += 23) {
      if (!pointInRing(x, z, r) || inLake(x, z) || edge(x, z) < 30 || roadD(x, z) < 25) continue;
      if (osmB.some((o) => Math.hypot(o.x - x, o.z - z) < 30)) continue;
      cand.push([x, z]);
    }
    // de lejos a lejos: el primero en el centro del campo y cada uno a más de 110 m de los demás
    cand.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz));
    const greens = [];
    for (const p of cand) { if (greens.length >= 9) break; if (greens.every((g) => Math.hypot(g[0] - p[0], g[1] - p[1]) > 110)) greens.push(p); }
    // la casa club: junto a la calle con nombre más cercana al centro, en un sitio libre del campo
    let club = null;
    for (const s of near) {
      if (!s.name || s.bridge) continue;
      for (let t = 0; t <= 1; t += 0.1) {
        const px = s.a[0] + (s.b[0] - s.a[0]) * t, pz = s.a[1] + (s.b[1] - s.a[1]) * t;
        // hacia adentro del campo, a 25 m de la calle
        const dx = cx - px, dz = cz - pz, l = Math.hypot(dx, dz) || 1, fx = -dx / l, fz = -dz / l;
        const x = px - fx * 26, z = pz - fz * 26;
        if (!pointInRing(x, z, r) || inLake(x, z)) continue;
        const rc = rect(x, z, 30, 16, fx, fz);
        if (!rc.every(([a, b]) => pointInRing(a, b, r)) || !clearOfRoads(rc, 2) || hitsOsm(rc)) continue;
        const d = Math.hypot(x - cx, z - cz);
        if (!club || d < club.d) club = { d, x, z, fx, fz, rc, st: s.name };
      }
    }
    S.golf = { p: flat(r), c: [r1(cx), r1(cz)], greens: greens.map(([x, z]) => [r1(x), r1(z)]), lakes: lakes.length };
    if (club) { S.golf.club = { x: r1(club.x), z: r1(club.z), fx: R2(club.fx), fz: R2(club.fz), p: flat(club.rc), st: club.st }; hideIn(club.rc); }
    else S.notes.push('Mocolí Golf Club: sin sitio para la casa club');
    S.aprox.push('golf: hoyos y casa club');
  } else S.notes.push('Mocolí Golf Club: no está en los datos de OSM de la zona');

  // ---------- el Redondel de Isla Mocolí: el césped con el letrero de la isla ----------
  const rd = byId(35671372, (t) => t.junction === 'roundabout') || named(/Redondel de Isla Mocol/i, (t) => t.junction === 'roundabout');
  if (rd) {
    const [x, z] = centroid(rd.r);
    let rr = Infinity; for (const [px, pz] of rd.r) rr = Math.min(rr, Math.hypot(px - x, pz - z));
    // la isla central es el redondel menos media calzada
    S.redondel = { c: [r1(x), r1(z)], r: r1(Math.max(4, rr - 5)) };
  } else S.notes.push('Redondel de Isla Mocolí: no está en los datos de OSM');
  // el puente: el extremo del lado de la isla, para el punto de partida y el aviso
  const br = [...ways.values()].filter((w) => w.tags && w.tags.bridge && w.tags.bridge !== 'no' && /Isla Mocol/i.test(w.tags.name || ''));
  if (br.length) {
    const pts = [];
    for (const w of br) for (const id of w.nodes) { const n = nodes.get(id); if (n) pts.push(proj(n.lat, n.lon)); }
    // el extremo más al este es el de la isla
    pts.sort((p, q) => q[0] - p[0]);
    const [ex, ez] = pts[0], [wx, wz] = pts[pts.length - 1];
    const l = Math.hypot(ex - wx, ez - wz) || 1;
    S.puente = { a: [r1(wx), r1(wz)], b: [r1(ex), r1(ez)], d: [R2((ex - wx) / l), R2((ez - wz) / l)], L: Math.round(l) };
  } else S.notes.push('Puente de Isla Mocolí: no está en los datos de OSM');

  // ---------- la Feria Gastronómica, la subestación y las torres ----------
  const fe = byId(711890703, (t) => t.leisure === 'park') || named(/Feria Gastron/i, (t) => t.leisure === 'park');
  if (fe) {
    const [x, z] = centroid(fe.r);
    const b = nearRoad(x, z, 200);
    const fx = b ? (b.px - x) : 0, fz = b ? (b.pz - z) : 1, l = Math.hypot(fx, fz) || 1;
    S.feria = { p: flat(fe.r), c: [r1(x), r1(z)], f: [R2(fx / l), R2(fz / l)] };
    hideIn(fe.r);
    S.aprox.push('feria: kioscos y mesas');
  } else S.notes.push('Feria Gastronómica: no está en los datos de OSM');
  const sub = byId(550248958, (t) => t.power === 'substation') || named(/Subestaci[oó]n.*Mocol/i, (t) => t.power === 'substation');
  if (sub) { S.sub = { p: flat(sub.r), c: centroid(sub.r).map(r1) }; hideIn(sub.r); }
  for (const [key, id, re] of [['mocoli360', 1250549784, /Mocol[ií] 360/i], ['pacifica1000', 1211025137, /Pacifica 1000/i]]) {
    const f = byId(id, (t) => t.building) || named(re, (t) => t.building);
    if (!f) { S.notes.push(`${key}: no está en los datos de OSM`); continue; }
    S.towers.push({ key, n: f.w.tags.name, c: centroid(f.r).map(r1), lv: +f.w.tags['building:levels'] || 0 });
  }

  // ---------- las urbanizaciones: su centro y su entrada principal ----------
  for (const e of es) {
    const G = (etapas.gates || []).filter((g) => g.key === e.key && g.main && !g.via).sort((a, b) => b.w - a.w)[0];
    if (!G) continue;
    // adentro, pasando la garita, donde no haya un edificio de OSM; una casa del relleno ahí se tapa
    const inB = (list, x, z) => list.find((o) => Math.abs(o.x - x) < 40 && Math.abs(o.z - z) < 40 && pointInRing(x, z, o.r));
    let at = null;
    for (const d of [14, 10, 18, 7, 24, 30]) {
      const x = G.x + G.ox * d, z = G.z + G.oz * d;
      if (inB(osmB, x, z)) continue;
      at = [x, z];
      break;
    }
    if (!at) at = [G.x + G.ox * 14, G.z + G.oz * 14];
    const f = inB(fill, at[0], at[1]);
    if (f) { const k = r1(f.x) + ',' + r1(f.z); if (!hidden.has(k)) { hidden.add(k); S.hide.push([r1(f.x), r1(f.z)]); } }
    S.urbs[e.key] = [r1(at[0]), r1(at[1])];
  }
  S.isla = es.filter((e) => e.u === 'isla').length;
  return S;
}
