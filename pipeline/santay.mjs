// La Isla Santay, sus dos puentes peatonales y el sur de Durán. Contornos y puntos de OpenStreetMap para lo que arma
// src/santay.js:
// - la isla (el anillo interior del Río Guayas, way 33419728, que build-chunks.mjs deja como un agujero del agua), con la
//   Eco Aldea de palafitos, el centro de visitantes (museo), la cocodrilera, el restaurante y el patio de comidas, la
//   escuela, el mirador y el muelle;
// - el puente basculante de Guayaquil a la isla y el de la isla a Durán (ciclovías con bridge=*: el tablero, la baranda y
//   las pilas los pone world.js; aquí van los extremos y el punto donde va el tramo basculante, aproximado);
// - los barrios del sur de Durán (Los Helechos, El Bosque, Brisas de Santay, Panorama, La Delia) para el relleno de casas
//   y los letreros; las fábricas y bodegas las pone pipeline/perimetral.mjs (PERI_DURAN);
// - el Hospital General Dr. Enrique Ortega Moreira (OSM trae el terreno con sus vías internas, no el edificio: va hecho
//   a mano, aproximado), el Club Deportivo Difare (OSM marca el lote de canchas y piscinas como sede del Liceo San
//   Francisco de Asís; el club va en ese lote por el punto de Wikimapia, aproximado), la Unidad de Mantenimiento del
//   Orden de la Zona 8 de la Policía (no está en ningún mapa: las noticias dicen que ocupa el antiguo CEAR de Durán, entre
//   las industrias de la vía Durán–Tambo; va en un terreno libre junto a la E40, aproximado) y el Imperio Night Club
//   (el edificio de OSM, con su letrero).
// Lo que OSM no trae no se inventa, queda en notes; lo aproximado queda en aprox.
// Lo llama build-chunks.mjs: santayFill para el relleno de casas (de barrio en las ciudadelas, nada en la isla, el
// hospital, el club ni la UMO) y santay al final (places.santay).
import { ORIGIN } from './config.mjs';
import { duranLow } from './duran.mjs';
import { rcIn } from './recreo.mjs';

export const SANTAY_ISLAND = 33419728;
// las ciclovías sobre el agua: el basculante (Guayaquil) y los dos tramos del de Durán
export const SANTAY_BRIDGES = [288653661, 270206895, 802863351];
// el sur de Durán: las cajas nuevas de KEEP (pipeline/config.mjs) al este de la isla
export const SD_BOXES = [
  { south: -2.2000, west: -79.8600, north: -2.1700, east: -79.8300 },
  { south: -2.2100, west: -79.8300, north: -2.1700, east: -79.8030 },
  { south: -2.2250, west: -79.8250, north: -2.2000, east: -79.8000 },
  { south: -2.2050, west: -79.8030, north: -2.1700, east: -79.7880 },
];
// las ciudadelas (puntos y contornos de OSM)
export const SD_BARRIOS = [
  { k: 'loshelechos', n: 'Los Helechos', way: 1524119603, lat: -2.1847, lon: -79.8445, r: 300, alias: ['helechos', 'cdlaloshelechos'] },
  { k: 'elbosque', n: 'El Bosque', way: 1524124609, lat: -2.1801, lon: -79.8352, r: 250, alias: ['cdlaelbosque', 'bosqueduran'] },
  { k: 'brisasdesantay', n: 'Brisas de Santay', lat: -2.2034, lon: -79.8211, r: 450, alias: ['brisasdelsantay', 'brisassantay'] },
  { k: 'panorama', n: 'Panorama', lat: -2.1890, lon: -79.8206, r: 450, alias: ['cdlapanorama', 'panoramareal'] },
  { k: 'ladelia', n: 'La Delia', way: 1202021254, lat: -2.2161, lon: -79.8098, r: 350, alias: ['delia', 'fincasdelia'] },
];
// el terreno de canchas y piscinas que Wikimapia marca como el Club Difare
const DIFARE_LOT = 1524094743;
const HOSPITAL_LOT = 1443060434;
const IMPERIO = 1443290080;

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const boxFn = (Z) => { const [x0, z0] = P(Z.north, Z.west), [x1, z1] = P(Z.south, Z.east); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1; };
const sdBoxes = SD_BOXES.map(boxFn);
// El Recreo, al norte de la vía a Yaguachi, lo arma pipeline/recreo.mjs
export const sdIn = (x, z) => sdBoxes.some((f) => f(x, z)) && !duranLow(x, z) && !rcIn(x, z);
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; };
const inL = (L, x, z, pir) => L.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pir(x, z, l.r));
const segDist = (x, z, s) => {
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
  return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
};

// el terreno de la UMO: un rectángulo libre de 150 × 105 m junto a la E40 entre las industrias (se busca una vez, antes
// del relleno, con la grilla de ocupación: sin calles, edificios, áreas ni agua)
const UMO_L = 150, UMO_D = 105;
function findUmo({ roadSegs, rectFree, keep }) {
  const [xa] = P(0, -79.8150), [xb] = P(0, -79.7930);
  const road = roadSegs.filter((s) => s.type === 'trunk' && !s.bridge && /E40|Lapentti/.test(s.name || '') || (s.type === 'trunk' && !s.bridge && !s.name && Math.min(s.a[0], s.b[0]) > xa));
  let best = null;
  for (const s of road) {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ux = dx / L, uz = dz / L;
    for (let t = 0; t < L; t += 15) {
      const px = s.a[0] + ux * t, pz = s.a[1] + uz * t;
      if (px < xa || px > xb) continue;
      for (const side of [1, -1]) for (const off of [s.w / 2 + 12, s.w / 2 + 30, s.w / 2 + 60]) {
        const nx = -uz * side, nz = ux * side;
        // el frente del terreno a off m de la calle, el fondo UMO_D más allá
        const c = [[-UMO_L / 2, off], [UMO_L / 2, off], [UMO_L / 2, off + UMO_D], [-UMO_L / 2, off + UMO_D]]
          .map(([u, v]) => [px + ux * u + nx * v, pz + uz * u + nz * v]);
        if (!c.every(([x, z]) => keep(x, z))) continue;
        if (!rectFree(c)) continue;
        // lo más cerca posible de la calle y al oeste (hacia Durán)
        const score = off + (px - xa) * 0.05;
        if (!best || score < best.score) best = { score, c, f: [-nx, -nz], at: [px + nx * (s.w / 2 + 1), pz + nz * (s.w / 2 + 1)] };
      }
    }
  }
  return best;
}

export function santayFill({ ways, wayRing, pointInRing, roadSegs, rectFree, keep }) {
  const res = [], no = [];
  let island = null;
  for (const w of ways.values()) {
    const t = w.tags;
    if (w.id === SANTAY_ISLAND) { island = boxOf(wayRing(w)); continue; }
    if (!t || !closed(w)) continue;
    const r = wayRing(w);
    if (!r || r.length < 3 || !sdIn(...cen(r))) continue;
    if (w.id === HOSPITAL_LOT || w.id === DIFARE_LOT) no.push(boxOf(r));
    else if (t.landuse === 'residential' || SD_BARRIOS.some((B) => B.way === w.id)) res.push(boxOf(r));
  }
  const barrioC = SD_BARRIOS.map((B) => [...P(B.lat, B.lon), B.r * 0.8]);
  const umo = findUmo({ roadSegs, rectFree, keep });
  if (umo) no.push(boxOf(umo.c));
  const onIsland = (x, z) => island && x >= island.a && x <= island.c && z >= island.b && z <= island.d && pointInRing(x, z, island.r);
  // 'barrio' dentro de las ciudadelas (contorno residencial de OSM o cerca del punto del barrio); fuera de ellas, en la
  // zona industrial y en los humedales, nada
  const kind = (x, z) => {
    if (!sdIn(x, z) || onIsland(x, z)) return null;
    if (inL(res, x, z, pointInRing) || barrioC.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r)) return 'barrio';
    return null;
  };
  const noFill = (x, z) => onIsland(x, z) || (sdIn(x, z) && (inL(no, x, z, pointInRing) || !kind(x, z)));
  return { kind, noFill, umo, island: island && island.r };
}

export function santay({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water, umo }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, barrios: [], casas: [], puentes: [] };
  // punto dentro de un contorno plano [x,z,x,z…]
  const pif = (x, z, f) => { let c = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) if ((f[i + 1] > z) !== (f[j + 1] > z) && x < ((f[j] - f[i]) * (z - f[i + 1])) / (f[j + 1] - f[i + 1]) + f[i]) c = !c; return c; };
  const R2 = (v) => Math.round(v * 100) / 100;
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const node = (id) => { const n = nodes.get(id); return n ? P(n.lat, n.lon) : null; };
  const spot = (k, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) S.spots[k] = [r1(x), r1(z)]; };
  const nearRoad = (cx, cz, test = () => true, maxD = 600) => {
    let best = null;
    for (const s of roadSegs) {
      if (s.bridge || !test(s)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    return best;
  };
  const toStreet = (r, test) => {
    const [cx, cz] = centroid(r);
    const b = nearRoad(cx, cz, (s) => s.drive && test(s), 900);
    if (!b) return { f: [0, 1], at: [cx, cz] };
    const fx = b.px - cx, fz = b.pz - cz, l = Math.hypot(fx, fz) || 1;
    return { f: [R2(fx / l), R2(fz / l)], at: [b.px, b.pz] };
  };
  const offRoad = (x, z, d = 12, test = (s) => s.drive) => {
    const b = nearRoad(x, z, test, 900);
    if (!b) return [x, z];
    const ux = x - b.px, uz = z - b.pz, l = Math.hypot(ux, uz) || 1;
    return [b.px + (ux / l) * Math.min(d, l), b.pz + (uz / l) * Math.min(d, l)];
  };
  const clearing = (r) => {
    const { a, b, c, d } = boxOf(r);
    const segs = roadSegs.filter((s) => Math.max(s.a[0], s.b[0]) > a - 20 && Math.min(s.a[0], s.b[0]) < c + 20 && Math.max(s.a[1], s.b[1]) > b - 20 && Math.min(s.a[1], s.b[1]) < d + 20);
    const edges = r.map((p, i) => ({ a: p, b: r[(i + 1) % r.length], w: 0 }));
    const [gx, gz] = centroid(r);
    let best = null;
    for (let x = a + 5; x < c; x += 6) for (let z = b + 5; z < d; z += 6) {
      if (!pointInRing(x, z, r)) continue;
      let m = Infinity;
      for (const s of segs) m = Math.min(m, segDist(x, z, s)[0] - s.w / 2 - 2);
      for (const s of edges) m = Math.min(m, segDist(x, z, s)[0] - 3);
      const score = m - Math.hypot(x - gx, z - gz) * 0.02;
      if (!best || score > best.score) best = { x, z, m, score };
    }
    return best;
  };
  // los edificios de OSM de los chunks (para taparlos donde el juego pone los suyos)
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    blds.push({ x: x / n, z: z / n, p: b.p });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };

  // ---------- la isla ----------
  const isle = byId(SANTAY_ISLAND);
  if (!isle) { S.notes.push('OSM no trae la Isla Santay'); return S; }
  {
    const [cx, cz] = centroid(isle);
    const bb = boxOf(isle);
    S.isla = { c: [r1(cx), r1(cz)], r: r1(Math.max(bb.c - bb.a, bb.d - bb.b) / 2) };
    // ¿el río quedó con la isla como agujero? (si no, la isla sigue siendo agua)
    if (water.some((w) => pif(cx, cz, w.p))) S.notes.push('el río no dejó el agujero de la isla');
  }
  // los edificios de OSM en la isla: el juego los cambia por palafitos (tapados aquí)
  const NAMES = {
    449596613: ['museo', 'Centro de Visitantes'],
    449596603: ['cocodrilera', 'Cocodrilera'],
    449596612: ['restaurante', 'Restaurante Santay'],
    449596602: ['comida', 'Patio de Comidas'],
    449596594: ['escuela', 'Escuela de la isla'],
  };
  for (const o of blds) {
    if (!pointInRing(o.x, o.z, isle)) continue;
    const id = [...Object.keys(NAMES)].find((k) => { const r = byId(Number(k)); return r && pointInRing(o.x, o.z, r); });
    S.casas.push({ p: o.p, k: id ? NAMES[id][0] : 'casa' });
    S.hide.push([r1(o.x), r1(o.z)]);
  }
  // la Eco Aldea (punto de información de OSM) y los demás puntos
  const pts = {
    ecoaldea: node(4287052189) || P(-2.2280, -79.8687),
    museo: node(5894238706) || P(-2.2284, -79.8695),
    cocodrilera: node(5894238705) || P(-2.2295, -79.8676),
    mirador: node(7965998362) || P(-2.2243, -79.8659),
    muelle: node(1905006875) || P(-2.2279, -79.8712),
  };
  for (const [k, p] of Object.entries(pts)) S[k] = [r1(p[0]), r1(p[1])];
  // el muelle: del punto más cercano de la orilla hacia el agua
  {
    const [mx, mz] = pts.muelle;
    let bd = Infinity, at = null;
    for (let i = 0; i < isle.length; i++) {
      const s = { a: isle[i], b: isle[(i + 1) % isle.length] };
      const [d, px, pz] = segDist(mx, mz, s);
      if (d < bd) { bd = d; at = [px, pz, s]; }
    }
    if (at) {
      const [px, pz, s] = at, ex = s.b[0] - s.a[0], ez = s.b[1] - s.a[1], el = Math.hypot(ex, ez) || 1;
      let ox = -ez / el, oz = ex / el;
      // hacia afuera de la isla
      if (pointInRing(px + ox * 5, pz + oz * 5, isle)) { ox = -ox; oz = -oz; }
      S.muelle = [r1(px), r1(pz), R2(ox), R2(oz)];
    }
  }
  // la cocodrilera: el corral alrededor de la poza que OSM dibuja como agua (si está), o al lado del edificio
  // (el edificio, el punto y la poza son de OSM; el corral es aproximado)
  S.aprox.push('cocodrilera', 'palafitos');
  {
    const [x, z] = S.cocodrilera;
    const w = water.find((w) => w.p && w.p.length < 200 && pif(x, z, w.p)) ||
      water.find((w) => w.p && w.p.length < 200 && /cocodril/i.test(w.n || '') && Math.hypot(w.p[0] - x, w.p[1] - z) < 120);
    if (w) {
      let cx = 0, cz = 0; const n = w.p.length / 2;
      for (let i = 0; i < w.p.length; i += 2) { cx += w.p[i]; cz += w.p[i + 1]; }
      cx /= n; cz /= n;
      let r = 0; for (let i = 0; i < w.p.length; i += 2) r = Math.max(r, Math.hypot(w.p[i] - cx, w.p[i + 1] - cz));
      if (r < 60) S.poza = { c: [r1(cx), r1(cz)], r: r1(r) };
    }
  }
  // el pueblo de Santay (la comuna de la isla, al norte) y San Francisco: puntos de OSM
  S.pueblos = [];
  for (const n of nodes.values()) {
    const t = n.tags;
    if (!t || !t.place || !t.name) continue;
    const [x, z] = P(n.lat, n.lon);
    if (pointInRing(x, z, isle)) S.pueblos.push({ n: t.name, c: [r1(x), r1(z)] });
  }
  spot('islasantay', ...pts.ecoaldea);

  // ---------- los dos puentes peatonales ----------
  {
    const NAME = { 288653661: ['basculante', 'Puente basculante Guayaquil–Isla Santay'], 270206895: ['duran', 'Puente Durán–Isla Santay'], 802863351: ['duran', 'Puente Durán–Isla Santay'] };
    const by = {};
    for (const id of SANTAY_BRIDGES) {
      const w = ways.get(id);
      if (!w) { S.notes.push('sin la vía ' + id + ' del puente'); continue; }
      const p = w.nodes.map((n) => nodes.get(n)).filter(Boolean).map((n) => P(n.lat, n.lon));
      const [k, n] = NAME[id];
      (by[k] = by[k] || { k, n, p: [] }).p.push(...p);
    }
    for (const B of Object.values(by)) {
      // el tramo ordenado de un extremo al otro (la vía de Durán viene en dos pedazos)
      const pts2 = B.p;
      let a = pts2[0], bD = 0;
      for (const q of pts2) for (const r of pts2) { const d = Math.hypot(q[0] - r[0], q[1] - r[1]); if (d > bD) { bD = d; a = q; } }
      pts2.sort((q, r) => Math.hypot(q[0] - a[0], q[1] - a[1]) - Math.hypot(r[0] - a[0], r[1] - a[1]));
      const L = bD;
      // el extremo en la isla primero
      // (los extremos pueden quedar fuera del contorno, sobre el manglar: decide la distancia al centro de la isla)
      {
        const ic = centroid(isle), f = pts2[0], l = pts2[pts2.length - 1];
        const din = (q) => (pointInRing(q[0], q[1], isle) ? -1e6 : 0) + Math.hypot(q[0] - ic[0], q[1] - ic[1]);
        if (din(l) < din(f)) pts2.reverse();
      }
      const e0 = pts2[0], e1 = pts2[pts2.length - 1];
      const ux = (e1[0] - e0[0]) / (L || 1), uz = (e1[1] - e0[1]) / (L || 1);
      const out = { k: B.k, n: B.n, a: [r1(e0[0]), r1(e0[1])], b: [r1(e1[0]), r1(e1[1])], u: [R2(ux), R2(uz)], L: Math.round(L) };
      // un punto del tablero a s metros del extremo de la isla, siguiendo la vía (el de Durán no es recto)
      const cum = [0];
      for (let i = 1; i < pts2.length; i++) cum.push(cum[i - 1] + Math.hypot(pts2[i][0] - pts2[i - 1][0], pts2[i][1] - pts2[i - 1][1]));
      const tot = cum[cum.length - 1];
      const at = (sx) => {
        sx = Math.max(0, Math.min(tot, sx));
        let i = 1; while (i < cum.length - 1 && cum[i] < sx) i++;
        const t = (sx - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        return [pts2[i - 1][0] + (pts2[i][0] - pts2[i - 1][0]) * t, pts2[i - 1][1] + (pts2[i][1] - pts2[i - 1][1]) * t];
      };
      // el basculante: el tramo móvil a media travesía, sobre el canal (aproximado)
      if (B.k === 'basculante') { const m = at(tot / 2); out.m = [r1(m[0]), r1(m[1])]; S.aprox.push('tramo basculante'); }
      S.puentes.push(out);
      // en el tablero, a 30 m de la orilla de la ciudad, y a media travesía
      spot(B.k === 'basculante' ? 'puentebasculante' : 'puenteduranisla', ...at(tot - 30));
      spot(B.k === 'basculante' ? 'puentebasculantemedio' : 'puentesantaymedio', ...at(tot / 2));
      spot(B.k === 'basculante' ? 'puentebasculanteisla' : 'puenteduranladoisla', ...at(30));
    }
  }

  // ---------- los barrios del sur de Durán ----------
  for (const B of SD_BARRIOS) {
    const r = B.way ? byId(B.way) : null;
    const [x, z] = r ? centroid(r) : P(B.lat, B.lon);
    const b = nearRoad(x, z, (s) => s.drive && !/^(trunk|motorway)/.test(s.type), 500);
    const px = b ? b.px : x, pz = b ? b.pz : z;
    let sg = null;
    if (b) {
      const dx = b.s.b[0] - b.s.a[0], dz = b.s.b[1] - b.s.a[1], l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l;
      let ox = -uz, oz = ux;
      if (ox * (x - px) + oz * (z - pz) < 0) { ox = -ox; oz = -oz; }
      const off = b.s.w / 2 + 2.5;
      sg = [r1(px + ox * off), r1(pz + oz * off), R2(ux), R2(uz)];
    }
    S.barrios.push({ k: B.k, n: B.n, c: [r1(x), r1(z)], r: B.r, at: [r1(px), r1(pz)], sign: sg, alias: B.alias });
  }

  // ---------- el Hospital General Dr. Enrique Ortega Moreira ----------
  {
    const lot = byId(HOSPITAL_LOT);
    if (lot) {
      const cl = clearing(lot);
      const st = toStreet(lot, (s) => /^(trunk|primary|secondary|tertiary)/.test(s.type));
      S.hospital = { p: flat(lot), c: [r1(cl.x), r1(cl.z)], m: r1(cl.m), f: st.f };
      hideIn(lot);
      S.aprox.push('hospital');
    } else S.notes.push('OSM no trae el Hospital Ortega Moreira');
  }

  // ---------- el Club Deportivo Difare ----------
  {
    const lot = byId(DIFARE_LOT);
    if (lot) {
      const [cx, cz] = centroid(lot);
      const st = toStreet(lot, (s) => s.type !== 'service' && s.type !== 'track');
      // la portada: el punto del borde más cercano a la calle
      let gate = null, bd = Infinity;
      for (let i = 0; i < lot.length; i++) {
        const [d, px, pz] = segDist(st.at[0], st.at[1], { a: lot[i], b: lot[(i + 1) % lot.length] });
        if (d < bd) { bd = d; gate = [r1(px), r1(pz)]; }
      }
      // la casa club: el claro del lote, lejos de canchas y piscinas
      const used = [...ways.values()].filter((w) => w.tags && (w.tags.leisure === 'pitch' || w.tags.leisure === 'swimming_pool' || w.tags.leisure === 'playground') && closed(w)).map((w) => wayRing(w)).filter((r) => r && pointInRing(...centroid(r), lot));
      const bb = boxOf(lot);
      let club = null;
      for (let x = bb.a + 8; x < bb.c - 8; x += 4) for (let z = bb.b + 8; z < bb.d - 8; z += 4) {
        if (!pointInRing(x, z, lot)) continue;
        let m = Infinity;
        for (const r of used) for (let i = 0; i < r.length; i++) m = Math.min(m, segDist(x, z, { a: r[i], b: r[(i + 1) % r.length] })[0] * (pointInRing(x, z, r) ? -1 : 1));
        for (let i = 0; i < lot.length; i++) m = Math.min(m, segDist(x, z, { a: lot[i], b: lot[(i + 1) % lot.length] })[0] - 2);
        const score = m - (gate ? Math.hypot(x - gate[0], z - gate[1]) * 0.05 : 0);
        if (!club || score > club.score) club = { x, z, m, score };
      }
      S.difare = { p: flat(lot), c: [r1(cx), r1(cz)], f: st.f, gate, club: club && club.m > 6 ? [r1(club.x), r1(club.z), r1(club.m)] : null };
      hideIn(lot);
      S.aprox.push('difare');
    } else S.notes.push('sin el lote del Club Difare');
  }

  // ---------- la UMO de la Zona 8 (antiguo CEAR de Durán) ----------
  if (umo) {
    S.umo = { p: flat(umo.c), f: [R2(umo.f[0]), R2(umo.f[1])], at: [r1(umo.at[0]), r1(umo.at[1])] };
    S.aprox.push('umo');
  } else S.notes.push('no hubo terreno libre para la UMO junto a la E40');

  // ---------- el Imperio Night Club ----------
  {
    const r = byId(IMPERIO);
    if (r) {
      const st = toStreet(r, (s) => s.type !== 'service');
      S.imperio = { p: flat(r), f: st.f };
      hideIn(r);
    } else S.notes.push('OSM no trae el Imperio');
  }
  return S;
}
