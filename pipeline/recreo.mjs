// El resto de Durán: El Recreo y la vía a Yaguachi hasta el Redondel La Toma, donde la E49 sale del cantón (el límite de
// la relación administrativa de Durán en OpenStreetMap). El Recreo con sus etapas, el Mercado Municipal Mariana de Jesús,
// la parroquia San Juan XXIII, el centro de salud, la liga de béisbol, la UBE y sus parques; y por la vía, Plaza Tía,
// Plaza Río Durán, el Cerro Grande con su cantera, el complejo acuático Roquetas del Mar, la planta de La Vienesa y las
// urbanizaciones del fondo (Gran Colonia, Villa Hermosa, Villas de Santay y CasaBlanca). Contornos y puntos de
// OpenStreetMap para lo que arma src/recreo.js; las calles y las casas las pone el relleno de build-chunks.mjs.
// Lo que OSM no trae no se inventa, queda en notes. Va aproximado, y así lo dice aprox:
//   - el frente de la cantera del Cerro Grande: OSM marca la concesión entera (más de un kilómetro); los bancos de roca
//     van solo donde el modelo de elevación levanta el cerro, y las máquinas y el patio son aproximados.
// Lo llama build-chunks.mjs: recreoFill para el relleno (casas de barrio en El Recreo, de urbanización en las
// urbanizaciones, nada en la cantera, las industrias, los humedales, los mercados ni los parques), rcIn para que el sur de
// Durán (santay.mjs) no ocupe El Recreo, y recreo al final (places.recreo). build-terrain.mjs levanta el Cerro Grande
// (HILLS: cerrogrande).
import { ORIGIN } from './config.mjs';
import { duranLow } from './duran.mjs';
import { dnIn } from './duranorte.mjs';

// lo que se guarda de El Recreo y la vía (las cajas nuevas de KEEP en config.mjs) y la parte de El Recreo que ya estaba
// en el sur de Durán: al norte de la vía a Yaguachi, de la UBE y la Av. Laurice Antón de Salem a Plaza Río Durán
export const RC_BOXES = [
  { south: -2.1720, west: -79.8200, north: -2.1480, east: -79.7880 },
  { south: -2.1850, west: -79.7880, north: -2.1480, east: -79.7700 },
];
const RC_SOUTH = { south: -2.1900, west: -79.8200, north: -2.1720, east: -79.7880 };
// la calzada sur de la E49 (Vía San Jacinto de Yaguachi - Durán) en OSM, de oeste a este: lo que queda al norte es El Recreo
const E49 = [[-2.1949, -79.8209], [-2.1894, -79.8151], [-2.1855, -79.8109], [-2.1819, -79.8072], [-2.1781, -79.8032],
  [-2.1739, -79.7988], [-2.1716, -79.7963], [-2.1687, -79.7934], [-2.1659, -79.7905], [-2.1615, -79.7857], [-2.1557, -79.7795],
  [-2.1519, -79.7752], [-2.1486, -79.7698]];
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const box = (Z) => { const [x0, z0] = P(Z.north, Z.west), [x1, z1] = P(Z.south, Z.east); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1; };
const boxes = RC_BOXES.map(box), south = box(RC_SOUTH);
const E49XZ = E49.map(([la, lo]) => P(la, lo));
// z de la calzada sur de la E49 en x (z crece hacia el sur)
const e49Z = (x) => {
  if (x <= E49XZ[0][0]) return E49XZ[0][1];
  for (let i = 1; i < E49XZ.length; i++) {
    const [ax, az] = E49XZ[i - 1], [bx, bz] = E49XZ[i];
    if (x <= bx) return az + ((bz - az) * (x - ax)) / (bx - ax || 1);
  }
  return E49XZ[E49XZ.length - 1][1];
};
export const rcIn = (x, z) => (boxes.some((f) => f(x, z)) || (south(x, z) && z < e49Z(x) + 4)) && !dnIn(x, z) && !duranLow(x, z);
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const ringOf = (pts) => pts.map(([lat, lon]) => P(lat, lon));
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; };
const inL = (L, x, z, pir) => L.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pir(x, z, l.r));
const segDist = (x, z, s) => {
  const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
  return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
};
const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

// las urbanizaciones cerradas del fondo: casas de urbanización (dos pisos, lotes parejos)
const URB = [1443106941, 1443106940, 1379620329, 1443106938];
// la cima del Cerro Grande en el modelo de elevación (Copernicus GLO-30) y el frente de la cantera: el cuadro donde el cerro
// pasa de unos 8 m (dentro del contorno de la cantera de OSM)
const CIMA = [-2.17520, -79.78900];
const FRENTE = ringOf([[-2.17150, -79.79270], [-2.17150, -79.78550], [-2.17800, -79.78550], [-2.17800, -79.79270]]);
const QUARRY = [1443106913, 1443106914];
// el redondel de La Toma (la E49 sale de Durán hacia Yaguachi)
const TOMA = [-2.15195, -79.77550];

// los barrios: [clave, nombre, lat, lon, radio, alias, way de OSM si lo hay]
export const RC_BARRIOS = [
  { k: 'elrecreo', n: 'El Recreo', lat: -2.16950, lon: -79.80350, r: 900, alias: ['recreo', 'cdlaelrecreo', 'recreoduran', 'elrecreoduran'] },
  { k: 'recreo1', n: 'El Recreo 1ra etapa', lat: -2.18260, lon: -79.81670, r: 300, alias: ['recreo1raetapa', 'primeraetapadelrecreo', 'elrecreo1'] },
  { k: 'recreo2', n: 'El Recreo 2da etapa', lat: -2.17521, lon: -79.80788, r: 300, alias: ['recreo2daetapa', 'segundaetapadelrecreo', 'elrecreo2'] },
  { k: 'recreo4', n: 'El Recreo 4ta etapa', lat: -2.16490, lon: -79.79285, r: 300, alias: ['recreo4taetapa', 'cuartaetapadelrecreo', 'elrecreo4'] },
  { k: 'recreo5', n: 'El Recreo 5ta etapa', lat: -2.16849, lon: -79.80209, r: 300, alias: ['recreo5taetapa', 'quintaetapadelrecreo', 'elrecreo5'] },
  { k: 'ciudaddoral', n: 'Ciudad Doral', lat: -2.17898, lon: -79.81974, r: 420, alias: ['urbciudaddoral', 'doral', 'doralduran'] },
  { k: 'grancolonia', n: 'Gran Colonia', lat: -2.16809, lon: -79.77561, r: 380, alias: ['cdlagrancolonia', 'grancoloniaduran'] },
  { k: 'villahermosa', n: 'Villa Hermosa', lat: -2.17241, lon: -79.77495, r: 360, alias: ['urbvillahermosa', 'villahermosaduran'] },
  { k: 'villasdesantay', n: 'Villas de Santay', lat: -2.18022, lon: -79.77393, r: 160, alias: ['urbvillasdesantay', 'villassantay'] },
  { k: 'casablanca', n: 'CasaBlanca', lat: -2.14641, lon: -79.78218, r: 180, alias: ['urbcasablanca', 'casablancaduran'] },
];

// los lugares de OSM: clave → [id, nombre que se busca si el id cambia]
const LUGARES = {
  mercadorecreo: [434060309, /Mariana de Jes[uú]s/i],
  sanjuanxxiii: [431225084, /San Juan XXIII/i],
  centrosaludrecreo: [1443093814, /Recreo II/i],
  ligabeisbol: [434060311, /Beisbol|B[eé]isbol/i],
  ube: [1443079022, /Universidad Bolivariana/i],
  plazatiarecreo: [1443079023, /Plaza Tia - Recreo/i],
  plazarioduran: [1443099937, /Plaza R[ií]o Dur[aá]n/i],
  roquetas: [1289703463, /Roquetas/i],
  lavienesa: [1289706843, /Vienesa/i],
  parquerecreo5: [1443087215, /Recreo 5ta/i],
  parquelafamilia: [963818652, /La Familia/i],
  sanalfonso: [431081140, /San Alfonso/i],
  parque28deagosto: [963818660, /28 DE AG/i],
};
// los que tienen parqueadero al frente, con carros que se manejan
const PARQUEO = ['plazatiarecreo', 'plazarioduran', 'mercadorecreo', 'centrosaludrecreo', 'ube'];
// lugares cuyo contorno en OSM es todo el lote (el parqueadero incluido) marcado como edificio: el lote no se levanta
// (los supermercados y la gasolinera de adentro sí, con sus contornos) y el parqueadero va adentro, junto a la vía
const LOTE = ['plazarioduran'];

export function recreoFill({ ways, wayRing, pointInRing }) {
  const no = [], urb = [];
  for (const w of ways.values()) {
    const t = w.tags;
    if (!t || !closed(w)) continue;
    if (!(QUARRY.includes(w.id) || URB.includes(w.id) || t.landuse || t.man_made === 'works' || t.natural === 'wetland' || t.amenity || t.leisure || t.shop === 'mall')) continue;
    const r = wayRing(w);
    if (!r || r.length < 3) continue;
    const [cx, cz] = cen(r);
    if (!rcIn(cx, cz) && !QUARRY.includes(w.id)) continue;
    if (URB.includes(w.id)) { urb.push(boxOf(r)); continue; }
    if (QUARRY.includes(w.id) || ['industrial', 'quarry', 'commercial', 'cemetery', 'military', 'religious'].includes(t.landuse) || t.man_made === 'works' || t.natural === 'wetland'
      || ['marketplace', 'hospital', 'university', 'school', 'college', 'fuel', 'bus_station', 'parking', 'police'].includes(t.amenity)
      || ['park', 'pitch', 'sports_centre', 'playground', 'stadium'].includes(t.leisure) || t.shop === 'mall') no.push(boxOf(r));
  }
  // casas: de urbanización dentro de las urbanizaciones, de barrio en el resto de El Recreo; nada en lo de arriba
  const kind = (x, z) => {
    if (!rcIn(x, z) || inL(no, x, z, pointInRing)) return null;
    return inL(urb, x, z, pointInRing) ? 'urb' : 'barrio';
  };
  const noFill = (x, z) => rcIn(x, z) && !kind(x, z);
  return { kind, noFill };
}

export function recreo({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water = [] }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, stand: {}, barrios: [], lugares: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const byId = (id, re) => {
    const w = ways.get(id);
    if (w && closed(w)) return wayRing(w);
    if (re) for (const v of ways.values()) if (closed(v) && v.tags && re.test(v.tags.name || '')) { const r = wayRing(v); const [x, z] = centroid(r); if (rcIn(x, z)) return r; }
    return null;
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
  const main = (s) => !['service', 'track', 'footway', 'path', 'pedestrian', 'steps'].includes(s.type);
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    x /= n; z /= n;
    if (rcIn(x, z) || inRing(x, z, FRENTE)) blds.push({ x, z, p: b.p, g: !!b.g });
  }
  const pipFlat = (x, z, f) => {
    let ins = false;
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
      const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
    }
    return ins;
  };
  const inOsm = (x, z) => blds.some((o) => !o.g && Math.abs(o.x - x) < 60 && Math.abs(o.z - z) < 60 && pipFlat(x, z, o.p));
  const inBld = (x, z) => blds.some((o) => Math.abs(o.x - x) < 60 && Math.abs(o.z - z) < 60 && pipFlat(x, z, o.p));
  const clear = (x, z) => {
    let m = Infinity;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || Math.abs(s.a[0] - x) > 200 || Math.abs(s.a[1] - z) > 200) continue;
      m = Math.min(m, segDist(x, z, s)[0] - s.w / 2);
    }
    return m;
  };
  const hideIn = (r, gen = false) => { if (r) for (const o of blds) if ((!gen || o.g) && pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
  const spot = (k, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) S.spots[k] = [r1(x), r1(z)]; };
  // el punto del borde de r más cercano a la calle, con la normal hacia afuera
  const gateOf = (r, test) => {
    const [cx, cz] = centroid(r);
    const b = nearRoad(cx, cz, test, 900);
    if (!b) return null;
    let bd = Infinity, gate = null;
    for (let i = 0; i < r.length; i++) {
      const q = r[(i + 1) % r.length];
      const [d, px, pz] = segDist(b.px, b.pz, { a: r[i], b: q });
      if (d < bd) {
        bd = d;
        const ex = q[0] - r[i][0], ez = q[1] - r[i][1], el = Math.hypot(ex, ez) || 1;
        let ox = -ez / el, oz = ex / el;
        if (ox * (px - cx) + oz * (pz - cz) < 0) { ox = -ox; oz = -oz; }
        gate = [r1(px), r1(pz), R2(ox), R2(oz), r1(b.d)];
      }
    }
    return gate;
  };
  // los puestos de un parqueadero entre la fachada y la calle: filas paralelas al borde de la entrada, cada puesto
  // fuera de la calzada, de los edificios y del contorno; se queda con los que caben (como mucho n)
  const stalls = (r, gate, n = 10, lote = null) => {
    if (!gate) return [];
    const [gx, gz, ox, oz, gd] = gate, tx = -oz, tz = ox, out = [];
    const inOsm = (x, z) => blds.some((o) => !o.g && o !== lote && Math.abs(o.x - x) < 60 && Math.abs(o.z - z) < 60 && pipFlat(x, z, o.p));
    const fuera = (x, z) => (lote ? !inRing(x, z, r) || !inRing(x - ox * 4, z - oz * 4, r) : inRing(x, z, r));
    for (const off of lote ? [-7, -12.5, -18] : [5, 10.5]) {
      if (!lote && off + 3 > gd) break;
      for (let u = 0; u <= 40 && out.length < n; u += 2.9) for (const sgn of u ? [1, -1] : [1]) {
        const x = gx + ox * off + tx * u * sgn, z = gz + oz * off + tz * u * sgn;
        if (clear(x, z) < 3.2 || inOsm(x, z) || fuera(x, z)) continue;
        if (out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2.6)) continue;
        out.push([r1(x), r1(z), R2(lote ? Math.atan2(oz, ox) : Math.atan2(-oz, -ox))]);
        // las casas de relleno que caían en el parqueadero se quitan (OSM no las tiene: son del juego)
        for (const o of blds) if (o.g && Math.abs(o.x - x) < 30 && Math.abs(o.z - z) < 30 && (pipFlat(x, z, o.p) || Math.hypot(o.x - x, o.z - z) < 7)) S.hide.push([r1(o.x), r1(o.z)]);
        if (out.length >= n) break;
      }
    }
    return out;
  };

  // ---------- el Cerro Grande y el frente de su cantera ----------
  {
    const q = QUARRY.map((id) => byId(id)).filter(Boolean);
    if (!q.length) S.notes.push('sin la cantera del Cerro Grande en OSM');
    const r = FRENTE;
    const [cx, cz] = centroid(r);
    hideIn(r, true);
    const [hx, hz] = P(...CIMA);
    // el patio de carga: al pie del cerro, del lado de la vía (oeste), donde llega la calle más cercana
    const b = nearRoad(cx, cz, main, 900);
    let patio = b ? [b.px, b.pz] : [cx - 250, cz];
    // se mete 25 m hacia el cerro desde la calle
    { const dx = hx - patio[0], dz = hz - patio[1], l = Math.hypot(dx, dz) || 1; patio = [patio[0] + (dx / l) * 25, patio[1] + (dz / l) * 25]; }
    S.cantera = { k: 'cerrogrande', p: flat(r), c: [r1(cx), r1(cz)], cima: [r1(hx), r1(hz)], patio: [r1(patio[0]), r1(patio[1])], q: q.map((x) => flat(x)) };
    S.aprox.push('frente de la cantera');
    spot('cerrogrande', ...(b ? [b.px, b.pz] : patio));
    const t = nearRoad(hx, hz, () => true, 600);
    spot('cimacerrogrande', ...(t ? [t.px, t.pz] : [hx, hz]));
  }

  // ---------- el Redondel La Toma: el fin del cantón (y del mapa) por la vía a Yaguachi ----------
  {
    let ring = null;
    for (const w of ways.values()) if (w.tags && w.tags.junction === 'roundabout' && w.tags.ref === 'E49') { const r = wayRing(w); const [x, z] = centroid(r); const [tx, tz] = P(...TOMA); if (Math.hypot(x - tx, z - tz) < 120) { ring = r; break; } }
    const [tx, tz] = ring ? centroid(ring) : P(...TOMA);
    let rr = 18;
    if (ring) rr = Math.max(...ring.map(([x, z]) => Math.hypot(x - tx, z - tz)));
    else S.notes.push('sin el redondel de La Toma en OSM (va en el punto)');
    S.toma = { c: [r1(tx), r1(tz)], r: r1(rr) };
    // ?en=latoma: en la vía, del lado de Durán (al suroeste del redondel)
    const b = nearRoad(tx - 60, tz + 60, (s) => s.type === 'primary' || s.type === 'primary_link', 200);
    spot('latoma', ...(b ? [b.px, b.pz] : [tx - 40, tz + 40]));
  }

  // ---------- los lugares con nombre ----------
  for (const [k, [id, re]] of Object.entries(LUGARES)) {
    const r = byId(id, re);
    if (!r) { S.notes.push('sin ' + k); continue; }
    const [cx, cz] = centroid(r);
    const g = gateOf(r, main);
    const L = { p: flat(r), c: [r1(cx), r1(cz)], gate: g };
    if (LOTE.includes(k)) L.lote = 1;
    let lote = null;
    if (LOTE.includes(k)) {
      lote = blds.find((o) => !o.g && Math.hypot(o.x - cx, o.z - cz) < 3) || null;
      if (lote) { S.hide.push([r1(lote.x), r1(lote.z)]); S.aprox.push('parqueadero de ' + k + ' (dentro del lote)'); }
    }
    if (PARQUEO.includes(k)) { L.stalls = stalls(r, g, k.startsWith('plaza') ? 12 : 6, lote); if (!L.stalls.length) S.notes.push('sin puestos de parqueo frente a ' + k); }
    S.lugares[k] = L;
    // el lote ya no se levanta: tampoco cuenta como edificio para los letreros ni para dónde pararse
    if (lote) blds.splice(blds.indexOf(lote), 1);
    // ?en=: en la entrada, del lado de la calle (en un lote, adentro, en el parqueadero)
    const sv = L.lote ? -4 : 3;
    spot(k, ...(g ? [g[0] + g[2] * sv, g[1] + g[3] * sv] : [cx, cz]));
  }

  // ---------- los barrios: un punto en la calle para ?en= y el letrero de entrada ----------
  for (const B of RC_BARRIOS) {
    const [x, z] = P(B.lat, B.lon);
    const b = nearRoad(x, z, (s) => !/^(trunk|motorway|service|track)/.test(s.type), 500);
    const px = b ? b.px : x, pz = b ? b.pz : z;
    let sg = null;
    if (b) {
      const dx = b.s.b[0] - b.s.a[0], dz = b.s.b[1] - b.s.a[1], l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l;
      let ox = -uz, oz = ux;
      if (ox * (x - px) + oz * (z - pz) < 0) { ox = -ox; oz = -oz; }
      // el letrero va de través a la calle (src/recreo.js lo hace de 3 a 9 m de ancho): todo él fuera de la calzada
      const half = Math.min(9, 3 + B.n.length * 0.38) / 2, off = b.s.w / 2 + 1.2 + half;
      const at = (sd, o) => [r1(px + ox * sd * o), r1(pz + oz * sd * o), R2(ux), R2(uz)];
      // los puntos del letrero (de punta a punta y un poco a los lados); un edificio de OSM lo impide, una casa de
      // relleno se quita
      const pts = (q, sd) => { const o = []; for (let t = -half - 0.6; t <= half + 0.6; t += 1) for (const e of [-0.8, 0, 0.8]) o.push([q[0] + ox * sd * t + ux * e, q[1] + oz * sd * t + uz * e]); return o; };
      const osm = (q, sd) => pts(q, sd).some(([a, c]) => inOsm(a, c));
      const ok = (q, sd) => !osm(q, sd) && clear(q[0] - ox * sd * half, q[1] - oz * sd * half) > 0.8;
      sg = at(1, off);
      let sd = 1;
      if (!ok(sg, 1)) { const o2 = at(-1, off); if (ok(o2, -1)) { sg = o2; sd = -1; } else S.notes.push('letrero de ' + B.n + ' junto a edificios'); }
      for (const o of blds) if (o.g && Math.abs(o.x - sg[0]) < 40 && Math.abs(o.z - sg[1]) < 40 && pts(sg, sd).some(([a, c]) => pipFlat(a, c, o.p))) S.hide.push([r1(o.x), r1(o.z)]);
    } else S.notes.push('sin calle para el letrero de ' + B.n);
    S.barrios.push({ k: B.k, n: B.n, c: [r1(x), r1(z)], r: B.r, at: [r1(px), r1(pz)], sign: sg, alias: B.alias });
  }

  // dónde se para el personaje al llegar con ?en= (mirando el lugar), fuera de la calzada y de los edificios
  const looks = { cerrogrande: S.cantera.cima, cimacerrogrande: S.cantera.cima, latoma: S.toma.c };
  for (const [k, L] of Object.entries(S.lugares)) looks[k] = L.c;
  for (const [k, look] of Object.entries(looks)) {
    const p = S.spots[k];
    if (!p || !look) continue;
    const d = Math.hypot(look[0] - p[0], look[1] - p[1]) || 1, ux = (look[0] - p[0]) / d, uz = (look[1] - p[1]) / d;
    const ok = (x, z) => clear(x, z) >= 2.2 && !inBld(x, z);
    let st = null;
    for (let t = 0; t <= Math.min(45, d - 3); t += 0.5) { const x = p[0] + ux * t, z = p[1] + uz * t; if (ok(x, z)) { st = [r1(x), r1(z)]; break; } }
    for (let rr = 2; !st && rr <= 40; rr += 2)
      for (let i = 0; i < 24 && !st; i++) { const a = (i / 24) * Math.PI * 2, x = p[0] + Math.cos(a) * rr, z = p[1] + Math.sin(a) * rr; if (ok(x, z)) st = [r1(x), r1(z)]; }
    if (st) S.stand[k] = st; else S.notes.push('sin punto fuera de la calle para ' + k);
  }
  // el letrero de la 3ra etapa no va: OSM no trae dónde queda
  S.notes.push('El Recreo 3ra etapa: OSM no la ubica');
  void water;
  void nodes;
  return S;
}
