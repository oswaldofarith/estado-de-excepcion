// El noroeste, al oeste de la Perimetral por la Av. Casuarina: Flor de Bastión, Valerio Estacio, Janeth Toral, Nueva
// Prosperina, Socio Vivienda 1 a 4 con Sueño Guayaquileño, Sergio Toral, Hogar de Cristo, Valle Esperanza y Monte
// Sinaí. Contornos y puntos de OpenStreetMap para lo que arma src/noroeste.js: el Hospital General de Monte Sinaí
// (OSM trae el terreno con sus vías internas pero no el edificio: va hecho a mano, aproximado), los bloques de
// departamentos de Socio Vivienda 1, su centro de salud, la UE Réplica Vicente Rocafuerte, el mercado TIA de Monte
// Sinaí, el cementerio, la subestación de CELEC, la cantera y el cuartel de las FF. AA. Los UPC salen solos de
// pipeline/build-police.mjs. Lo que OSM no trae no se inventa, queda en notes; lo aproximado queda en aprox.
// Lo llama build-chunks.mjs: noroesteFill para el relleno de casas (casitas iguales en Socio Vivienda, de un piso en
// Monte Sinaí y Sergio Toral, de barrio en el resto; nada dentro del hospital, el cuartel, la cantera, la subestación
// y las depuradoras) y noroeste al final (places.noroeste).
import { ORIGIN } from './config.mjs';

// la zona: las dos cajas nuevas de KEEP (pipeline/config.mjs) juntas
export const NW_ZONE = { south: -2.1440, west: -80.0240, north: -2.0880, east: -79.9600 };
// al oeste de esta longitud las casas son casi todas de un piso (Sergio Toral, Valle Esperanza, Monte Sinaí)
const SINAI_LON = -79.9850;
// los contornos de Socio Vivienda (programa de vivienda del Estado: casitas iguales en hileras)
const SOCIO = [606160955, 606160954, 606160956, 686206873, 1437016807, 1437155026];
// las cooperativas y barrios (puntos de OpenStreetMap: place=* o el contorno landuse=residential con su nombre)
export const NW_BARRIOS = [
  { k: 'flordebastion', n: 'Flor de Bastión', lat: -2.1040, lon: -79.9680, r: 900, alias: ['flordebastian', 'bastionflor'] },
  { k: 'paraisodelaflor', n: 'Paraíso de la Flor', lat: -2.1097, lon: -79.9492, r: 350, alias: ['paraisodeloflor'] },
  { k: 'valerioestacio', n: 'Valerio Estacio', lat: -2.1147, lon: -79.9651, r: 500, alias: [] },
  { k: 'janethtoral', n: 'Janeth Toral', lat: -2.1159, lon: -79.9729, r: 450, alias: [] },
  { k: 'nuevaprosperina', n: 'Nueva Prosperina', lat: -2.1237, lon: -79.9685, r: 600, alias: [] },
  { k: 'sociovivienda', n: 'Socio Vivienda 1', lat: -2.1299, lon: -79.9628, r: 330, alias: ['sociovivienda1', 'socio', 'socio1'] },
  { k: 'sociovivienda2', n: 'Socio Vivienda 2', lat: -2.1313, lon: -79.9701, r: 380, alias: ['socio2'] },
  { k: 'sociovivienda3', n: 'Socio Vivienda 3', lat: -2.1380, lon: -79.9681, r: 330, alias: ['socio3', 'nuevosceibos'] },
  { k: 'sociovivienda4', n: 'Socio Vivienda 4', lat: -2.1406, lon: -79.9749, r: 250, alias: ['socio4'] },
  { k: 'suenoguayaquileno', n: 'Sueño Guayaquileño', lat: -2.1395, lon: -79.9748, r: 220, alias: ['suenoguayaquil'] },
  { k: 'sergiotoral', n: 'Sergio Toral', lat: -2.1207, lon: -79.9783, r: 900, alias: ['toral'] },
  { k: 'hogardecristo', n: 'Hogar de Cristo', lat: -2.1173, lon: -79.9822, r: 300, alias: [] },
  { k: 'valleesperanza', n: 'Valle Esperanza', lat: -2.1258, lon: -79.9879, r: 300, alias: [] },
  { k: 'montesinai', n: 'Monte Sinaí', lat: -2.1253, lon: -79.9962, r: 1100, alias: ['sinai', 'montesinay'] },
];

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const [ZX0, ZZ0] = P(NW_ZONE.north, NW_ZONE.west), [ZX1, ZZ1] = P(NW_ZONE.south, NW_ZONE.east);
const SINAI_X = P(0, SINAI_LON)[0];
export const nwIn = (x, z) => x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1;
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; };

// lo que no lleva casas de relleno: terrenos del hospital, del cuartel, de la cantera, de la subestación, de las
// depuradoras, los bosques y los lotes de los bloques de Socio Vivienda (esos los arma src/noroeste.js)
const noHouses = (t, a) => t.landuse === 'military' || t.landuse === 'quarry' || t.power === 'substation' || t.man_made === 'wastewater_plant'
  || (t.amenity === 'hospital' && a > 3000) || t.natural === 'wood' || (t.landuse === 'residential' && /^(Bloque|Condominios) - Socio Vivienda/i.test(t.name || ''));

export function noroesteFill({ ways, wayRing, pointInRing }) {
  const socio = [], no = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !closed(w)) continue;
    const isSocio = SOCIO.includes(w.id);
    const r = wayRing(w);
    if (!r || r.length < 3 || !nwIn(...cen(r))) continue;
    if (isSocio) socio.push(boxOf(r));
    else if (noHouses(t, area(r))) no.push(boxOf(r));
  }
  const inL = (L, x, z) => L.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
  // 'socio': casitas iguales de Socio Vivienda; 'sinai': casas de un piso; 'barrio': de uno y dos pisos; null: fuera
  const kind = (x, z) => (!nwIn(x, z) ? null : inL(socio, x, z) ? 'socio' : x < SINAI_X ? 'sinai' : 'barrio');
  const noFill = (x, z) => nwIn(x, z) && inL(no, x, z);
  return { kind, noFill };
}

export function noroeste({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, barrios: [], bloques: [] };
  const R2 = (v) => Math.round(v * 100) / 100;
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
  const all = [...ways.values()].filter((w) => w.tags && closed(w));
  const named = (re, extra = () => true) => { const w = all.find((q) => re.test(q.tags.name || '') && extra(q.tags) && nwIn(...cen(wayRing(q)))); return w ? wayRing(w) : null; };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const nearRoad = (cx, cz, test = () => true, maxD = 600) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || !test(s)) continue;
      if (Math.abs(s.a[0] - cx) > maxD || Math.abs(s.a[1] - cz) > maxD) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (!best || d < best.d) best = { d, px, pz, s };
    }
    return best;
  };
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (nwIn(x / n, z / n)) blds.push({ x: x / n, z: z / n });
  }
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const spot = (k, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) S.spots[k] = [r1(x), r1(z)]; };
  // la dirección hacia la calle más cercana (para la fachada) y el punto de la calle
  const toStreet = (r, test) => {
    const [cx, cz] = centroid(r);
    const b = nearRoad(cx, cz, test, 900);
    if (!b) return { f: [0, 1], at: [cx, cz] };
    const fx = b.px - cx, fz = b.pz - cz, l = Math.hypot(fx, fz) || 1;
    return { f: [R2(fx / l), R2(fz / l)], at: [b.px, b.pz] };
  };
  // un punto a la orilla de la calle frente a (x, z), corrido hacia (x, z)
  const offRoad = (x, z, d = 12, test) => {
    const b = nearRoad(x, z, test, 900);
    if (!b) return [x, z];
    const ux = x - b.px, uz = z - b.pz, l = Math.hypot(ux, uz) || 1;
    return [b.px + (ux / l) * Math.min(d, l), b.pz + (uz / l) * Math.min(d, l)];
  };
  // donde una calle cruza el contorno (ahí el muro o la cerca deja un hueco)
  const crossings = (r) => {
    const { a, b, c, d } = boxOf(r), out = [];
    const X = (p1, p2, p3, p4) => {
      const d1x = p2[0] - p1[0], d1z = p2[1] - p1[1], d2x = p4[0] - p3[0], d2z = p4[1] - p3[1], den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-9) return null;
      const t = ((p3[0] - p1[0]) * d2z - (p3[1] - p1[1]) * d2x) / den, u = ((p3[0] - p1[0]) * d1z - (p3[1] - p1[1]) * d1x) / den;
      return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [p1[0] + d1x * t, p1[1] + d1z * t] : null;
    };
    for (const s of roadSegs) {
      if (s.bridge || Math.max(s.a[0], s.b[0]) < a || Math.min(s.a[0], s.b[0]) > c || Math.max(s.a[1], s.b[1]) < b || Math.min(s.a[1], s.b[1]) > d) continue;
      for (let i = 0; i < r.length; i++) { const q = X(s.a, s.b, r[i], r[(i + 1) % r.length]); if (q) out.push([r1(q[0]), r1(q[1])]); }
    }
    return out;
  };
  // el claro más grande dentro de un contorno, lejos de sus vías internas: centro y radio libre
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

  // ---------- el Hospital General de Monte Sinaí (MSP) ----------
  {
    const lot = byId(605392862) || named(/Hospital General de Monte Sina/i, (t) => t.amenity === 'hospital');
    if (lot) {
      const cl = clearing(lot);
      const st = toStreet(lot, (s) => /^(primary|secondary|tertiary|unclassified|residential)/.test(s.type));
      S.hospital = { p: flat(lot), c: [r1(cl.x), r1(cl.z)], m: r1(cl.m), f: st.f };
      hideIn(lot);
      S.aprox.push('hospital');
      spot('hospitalmontesinai', ...offRoad(cl.x, cl.z, 16, (s) => s.type === 'service'));
    } else S.notes.push('OSM no trae el Hospital General de Monte Sinaí');
  }

  // ---------- Socio Vivienda 1: los bloques de departamentos y los condominios ----------
  for (const w of all) {
    const t = w.tags;
    if (t.landuse !== 'residential' || !/^(Bloque|Condominios) - Socio Vivienda/i.test(t.name || '')) continue;
    const r = wayRing(w);
    if (!r || r.length < 4 || !nwIn(...cen(r))) continue;
    S.bloques.push({ p: flat(r), k: /^Bloque/i.test(t.name) ? 'b' : 'c' });
    hideIn(r);
  }
  if (!S.bloques.length) S.notes.push('sin los bloques de Socio Vivienda 1');

  // ---------- los lugares de un solo edificio: centro de salud, la escuela réplica y el mercado TIA ----------
  {
    const one = (k, id, re, extra, n) => {
      const r = byId(id) || named(re, extra);
      if (!r) { S.notes.push('sin ' + n); return; }
      const st = toStreet(r);
      S[k] = { p: flat(r), f: st.f };
      hideIn(r);
      const [cx, cz] = centroid(r);
      // a la orilla de la calle, frente al edificio pero nunca dentro de él
      let q = offRoad(cx, cz, 0);
      for (const d of [10, 6, 3]) { const t = offRoad(cx, cz, d); if (!pointInRing(t[0], t[1], r)) { q = t; break; } }
      spot(k, ...q);
    };
    one('salud', 1437023131, /Centro de Salud - Socio Vivienda/i, (t) => t.amenity === 'hospital', 'el Centro de Salud de Socio Vivienda');
    one('replica', 1437019265, /Replica - Vicente Rocafuerte|Réplica - Vicente Rocafuerte/i, (t) => t.amenity === 'school', 'la UE Réplica Vicente Rocafuerte');
    one('tia', 1514168933, /^TIA - Monte Sina/i, () => true, 'el TIA de Monte Sinaí');
  }

  // ---------- el cementerio de Monte Sinaí: muro, portada y nichos ----------
  {
    const r = byId(1514106075) || named(/Cementerio Municipal - Monte Sina/i, (t) => t.landuse === 'cemetery');
    if (r) {
      const [cx, cz] = centroid(r);
      const b = nearRoad(cx, cz, (s) => s.type !== 'service' && s.type !== 'track', 900);
      // la portada: el punto del borde más cercano a la calle
      let gate = null;
      if (b) {
        let bd = Infinity;
        for (let i = 0; i < r.length; i++) {
          const [d, px, pz] = segDist(b.px, b.pz, { a: r[i], b: r[(i + 1) % r.length] });
          if (d < bd) { bd = d; const ex = r[(i + 1) % r.length][0] - r[i][0], ez = r[(i + 1) % r.length][1] - r[i][1], el = Math.hypot(ex, ez) || 1; let ox = -ez / el, oz = ex / el; if (ox * (px - cx) + oz * (pz - cz) < 0) { ox = -ox; oz = -oz; } gate = [r1(px), r1(pz), R2(ox), R2(oz)]; }
        }
      }
      // los caminos internos (para dejar libres los nichos)
      const inner = roadSegs.filter((s) => pointInRing((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, r)).map((s) => [r1(s.a[0]), r1(s.a[1]), r1(s.b[0]), r1(s.b[1])]);
      S.cementerio = { p: flat(r), c: [r1(cx), r1(cz)], gate, paths: inner, gaps: crossings(r) };
      hideIn(r);
      if (!gate) S.aprox.push('cementerio');
      spot('cementeriomontesinai', ...(gate ? [gate[0] + gate[2] * 14, gate[1] + gate[3] * 14] : [cx, cz]));
    } else S.notes.push('sin el cementerio de Monte Sinaí');
  }

  // ---------- la subestación Nueva Prosperina (CELEC) ----------
  {
    const r = byId(405581868) || named(/Subestaci[oó]n El[eé]ctrica Nueva Prosperina/i, (t) => t.power === 'substation');
    if (r) {
      const cl = clearing(r);
      S.subestacion = { p: flat(r), c: [r1(cl.x), r1(cl.z)], m: r1(cl.m), gaps: crossings(r) };
      const [cx, cz] = centroid(r);
      spot('subestacion', ...offRoad(cx, cz, 0, (s) => s.type !== 'service'));
    } else S.notes.push('sin la subestación Nueva Prosperina');
  }

  // ---------- el cuartel de las FF. AA. (Unidad Especial de Seguridad Sinaí): muro y portón ----------
  {
    const r = byId(1514091191) || named(/Unidad Especial de Seguridad Sina/i, (t) => t.landuse === 'military');
    if (r) {
      const [cx, cz] = centroid(r);
      const st = toStreet(r, (s) => s.type !== 'service');
      S.militar = { p: flat(r), c: [r1(cx), r1(cz)], f: st.f, at: [r1(st.at[0]), r1(st.at[1])], gaps: crossings(r) };
      spot('cuartelsinai', st.at[0] - st.f[0] * 6, st.at[1] - st.f[1] * 6);
    } else S.notes.push('sin el cuartel de Monte Sinaí');
  }

  // ---------- la cantera (sin nombre en OSM) ----------
  {
    const r = byId(1514249757) || named(/^Cantera/i, (t) => t.landuse === 'quarry');
    if (r) {
      const [cx, cz] = centroid(r);
      const b = nearRoad(cx, cz, (s) => /^(secondary|tertiary|unclassified|residential|service|track)/.test(s.type), 1200);
      let mouth = null;
      if (b) { let bd = Infinity; for (let i = 0; i < r.length; i++) { const [d, px, pz] = segDist(b.px, b.pz, { a: r[i], b: r[(i + 1) % r.length] }); if (d < bd) { bd = d; mouth = [r1(px), r1(pz)]; } } }
      S.cantera = { k: 'canterasinai', n: 'Cantera de Monte Sinaí', p: flat(r), c: [r1(cx), r1(cz)], mouth };
      hideIn(r);
      spot('canterasinai', ...(mouth || [cx, cz]));
    }
  }

  // ---------- los parques con nombre (solo el punto para ?en=) ----------
  {
    const at = (k, id, re) => { const r = byId(id) || named(re); if (r) { const [x, z] = centroid(r); spot(k, ...offRoad(x, z, 10)); } };
    at('polifuncionalsergiotoral', 1514057774, /Centro Polifuncional - Sergio Toral/i);
    at('complejomontesinai', 1524370297, /COMPLEJO DEPORTIVO MONTE SINAI/i);
    at('laspiscinas', 1514168926, /Complejo - Las Piscinas/i);
  }

  // ---------- los barrios: un punto en la calle para ?en= y el letrero de entrada ----------
  for (const B of NW_BARRIOS) {
    const [x, z] = P(B.lat, B.lon);
    const b = nearRoad(x, z, (s) => !/^(trunk|motorway)/.test(s.type), 500);
    const px = b ? b.px : x, pz = b ? b.pz : z;
    // el letrero mira a lo largo de la calle (a la orilla, del lado del barrio)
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
  return S;
}
