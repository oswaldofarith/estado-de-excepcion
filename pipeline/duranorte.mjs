// El norte de Durán, del Cementerio General y el Santuario del Divino Niño hasta el Cerro Peñón del Río, a orillas del
// río Babahoyo: Primavera 1 con sus parques y zonas de juegos, Abel Gilbert Pontón 1, Pedro Menéndez Gilbert, La Unión,
// Héctor Cobos, Los Arbolitos, San Gabriel, el SECAP y el complejo Max Cortez, el Club El Pedregal (el parque acuático
// con piscina de olas junto al río) y el Peñón del Río con su cerro y la cantera municipal. Contornos y puntos de
// OpenStreetMap para lo que arma src/duranorte.js; las calles y las casas las pone el relleno de build-chunks.mjs.
// Lo que OSM no trae no se inventa, queda en notes, salvo dos cosas que van aproximadas y así lo dice aprox:
//   - el Club El Pedregal: OSM no lo tiene; va en el punto que da Wikimapia (entre la orilla del río y la calle
//     Samuel Cisneros), con un lote de unos 60 × 230 m;
//   - la cantera del Peñón: la prensa (Expreso, El Universo) cuenta que el Municipio explota el cerro con voladuras y
//     volquetas, pero no dice de qué lado; va en la cara oeste, la más empinada en el modelo de elevación, junto a las
//     calles de tierra que OSM marca en el cerro.
// Lo llama build-chunks.mjs: duranorteFill para que el relleno no ponga casas en el club ni en la cantera, dnLow para que
// las casas de relleno sean de barrio (uno o dos pisos) y duranorte al final (places.duranorte). build-terrain.mjs levanta
// el cerro (HILLS: penon) y aplana el patio de la cantera (pads); build-laderas.mjs no pone casas en la cantera (noLadera).
import { ORIGIN } from './config.mjs';

// lo que se guarda del norte de Durán (los mismos recuadros que KEEP en config.mjs)
export const DN_BOXES = [
  { south: -2.1720, west: -79.8440, north: -2.1550, east: -79.8150 },
  { south: -2.1550, west: -79.8420, north: -2.1180, east: -79.8200 },
];
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const box = (Z) => { const [x0, z0] = P(Z.north, Z.west), [x1, z1] = P(Z.south, Z.east); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1; };
const boxes = DN_BOXES.map(box);
export const dnIn = (x, z) => boxes.some((f) => f(x, z));
export const dnLow = dnIn;
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const ringOf = (pts) => pts.map(([lat, lon]) => P(lat, lon));
const pif = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const inRing = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

// el Club El Pedregal (Wikimapia: -2.149525, -79.839986): el lote entre la orilla y la calle Samuel Cisneros
const PEDREGAL = ringOf([[-2.15040, -79.84030], [-2.15040, -79.83975], [-2.14830, -79.83965], [-2.14830, -79.84025]]);
// la cara oeste del Cerro Peñón del Río (la cantera) y el patio de carga al pie, junto a la calle que sube por la orilla
const CANTERA = ringOf([[-2.12280, -79.83720], [-2.12280, -79.83520], [-2.12820, -79.83500], [-2.12820, -79.83720]]);
const TRACK = 892199357; // el camino de tierra que entra al club
const PATIO = { lat: -2.12550, lon: -79.83790, hl: 22, hw: 13 };
// sin casas de relleno: el club, la cantera y el patio (con un margen), y la falda del cerro
const NO_FILL = [PEDREGAL, ringOf([[-2.12200, -79.83880], [-2.12200, -79.83350], [-2.12900, -79.83350], [-2.12900, -79.83880]])];

// los barrios del norte de Durán (puntos de OpenStreetMap: place=*, el lote residencial o sus parques)
export const DN_BARRIOS = [
  { k: 'primavera1', n: 'Primavera 1', lat: -2.16400, lon: -79.84150, r: 350, alias: ['primaverai', 'laprimavera1', 'ciudadelaprimavera1'] },
  { k: 'abelgilbert1', n: 'Abel Gilbert Pontón 1', lat: -2.16050, lon: -79.83750, r: 400, alias: ['abelgilbertponton1', 'ciudadelaabelgilbert1'] },
  { k: 'pedromenendezgilbert', n: 'Pedro Menéndez Gilbert', lat: -2.16829, lon: -79.83428, r: 300, alias: ['pedromenendez', 'ciudadelapedromenendez'] },
  { k: 'launion', n: 'La Unión', lat: -2.16776, lon: -79.83017, r: 300, alias: ['ciudadelalaunion', 'launionduran'] },
  { k: 'hectorcobos', n: 'Héctor Cobos', lat: -2.14760, lon: -79.83330, r: 650, alias: ['ciudadelahectorcobos', 'hectorcobosduran'] },
  { k: 'arbolitos', n: 'Los Arbolitos', lat: -2.14789, lon: -79.83130, r: 350, alias: ['losarbolitos', 'elarbolito'] },
  { k: 'sangabriel', n: 'San Gabriel', lat: -2.15650, lon: -79.82361, r: 400, alias: ['urbanizacionsangabriel', 'sangabrielduran'] },
  { k: 'penondelrio', n: 'Peñón del Río', lat: -2.12790, lon: -79.83900, r: 700, alias: ['elpenon', 'penondelrioduran', 'parroquiapenondelrio'] },
];

// los lugares de OSM: [clave, id, nombre que se busca si el id cambia]
const LUGARES = {
  divinonino: [266150671, /Divino Ni[ñn]o/i],
  parquedivinonino: [266150684, /Parque Divino Ni[ñn]o/i],
  secap: [1523804329, /SECAP/i],
  maxcortez: [1523804320, /Max Cort[eé]z/i],
  cementerio: [1524065159, /Cementerio General/i],
  sangabriel: [124163847, /San Gabriel/i],
  hectorcobos: [60878784, /H[eé]ctor Cobos/i],
};
// los parques con juegos de Primavera 1 y Abel Gilbert 1
const JUEGOS = [
  ['parquelaprimavera', 'Parque La Primavera', 432272167],
  ['juegosprimavera1', 'Zona de Juegos Primavera 1', 830931982],
  ['areacomunprimavera1', 'Área Común 1 de Primavera 1', 830931879],
  ['parquerecreacionalprimavera1', 'Parque recreacional de Primavera 1', 830932562],
  ['juegosabelgilbert1', 'Zona de Juegos 1 de Abel Gilbert 1', 830933023],
  ['juegos2abelgilbert1', 'Zona de Juegos 2 de Abel Gilbert 1', 830933138],
  ['parqueabelgilbert1', 'Parque Abel Gilbert 1', 830933341],
  ['parque2abelgilbert1', 'Parque 2 de Abel Gilbert 1', 830933451],
  ['juegos3abelgilbert1', 'Zona de juegos 3 de Abel Gilbert 1', 830966423],
];

export function duranorteFill() {
  const no = NO_FILL.map((r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; });
  const noFill = (x, z) => no.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && inRing(x, z, l.r));
  return { noFill };
}

export function duranorte({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1, water = [] }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, stand: {}, barrios: [], juegos: [], lugares: {}, pads: [], noLadera: [] };
  const R2 = (v) => Math.round(v * 100) / 100;
  const byId = (id, re) => {
    const w = ways.get(id);
    if (w && closed(w)) return wayRing(w);
    if (re) for (const v of ways.values()) if (closed(v) && v.tags && re.test(v.tags.name || '')) { const r = wayRing(v); const [x, z] = centroid(r); if (dnIn(x, z)) return r; }
    return null;
  };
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
  const main = (s) => !['service', 'track', 'footway', 'path', 'pedestrian', 'steps'].includes(s.type);
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (dnIn(x / n, z / n)) blds.push({ x: x / n, z: z / n, p: b.p });
  }
  const pipFlat = (x, z, f) => {
    let ins = false;
    for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
      const xi = f[i], zi = f[i + 1], xj = f[j], zj = f[j + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
    }
    return ins;
  };
  const hideIn = (r) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r)) S.hide.push([r1(o.x), r1(o.z)]); };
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
  // calles que cruzan el contorno (para avisar: el lote aproximado no debe tapar una calle)
  const crosses = (r) => {
    let n = 0;
    for (const s of roadSegs) {
      if (s.bridge || !s.drive) continue;
      const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
      if (inRing(s.a[0], s.a[1], r) || inRing(s.b[0], s.b[1], r) || inRing(m[0], m[1], r)) n++;
    }
    return n;
  };
  const wet = (r) => r.filter(([x, z]) => water.some((w) => w.p && pif(x, z, w.p))).length;

  // ---------- el Club El Pedregal: piscina de olas, toboganes, la piscina de los niños y el parqueadero ----------
  {
    const r = PEDREGAL;
    const [cx, cz] = centroid(r);
    // la entrada: donde llega el camino de tierra que sale de la calle de Héctor Cobos (OSM 892199357, al sur del lote);
    // si no está, por la calle más cercana
    let gate = null;
    const tk = ways.get(TRACK);
    const tp = tk && tk.nodes ? tk.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => P(n.lat, n.lon)) : [];
    if (tp.length) {
      // el punto del camino más cercano al lote y, en el borde del lote, el más cercano a ese punto
      let best = null;
      for (const q of tp) for (let i = 0; i < r.length; i++) { const [d, qx, qz] = segDist(q[0], q[1], { a: r[i], b: r[(i + 1) % r.length] }); if (!best || d < best.d) best = { d, q, qx, qz, i }; }
      const a = r[best.i], b = r[(best.i + 1) % r.length], ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez) || 1;
      let ox = -ez / el, oz = ex / el;
      if (ox * (best.qx - cx) + oz * (best.qz - cz) < 0) { ox = -ox; oz = -oz; }
      gate = [r1(best.qx), r1(best.qz), R2(ox), R2(oz), r1(best.d)];
      S.pedregal = { p: flat(r), c: [r1(cx), r1(cz)], gate, f: [1, 0], camino: [r1(best.q[0]), r1(best.q[1])] };
    } else {
      gate = gateOf(r, main);
      S.notes.push('sin el camino de entrada del Club El Pedregal');
      S.pedregal = { p: flat(r), c: [r1(cx), r1(cz)], gate, f: [1, 0] };
    }
    hideIn(r);
    S.aprox.push('pedregal');
    const nc = crosses(r), nw = wet(r);
    if (nc) S.notes.push(`el lote del Club El Pedregal toca ${nc} tramos de calle`);
    if (nw) S.notes.push(`el lote del Club El Pedregal tiene ${nw} esquinas en el agua`);
    spot('clubelpedregal', ...(S.pedregal.camino || (gate ? [gate[0] + gate[2] * 5, gate[1] + gate[3] * 5] : [cx + 40, cz])));
  }

  // ---------- el Cerro Peñón del Río y su cantera ----------
  {
    const r = CANTERA;
    const [cx, cz] = centroid(r);
    const [px, pz] = P(PATIO.lat, PATIO.lon);
    hideIn(r);
    // el patio de carga: plano, a la altura de su centro (build-terrain.mjs → pads); el largo va norte-sur
    S.pads.push({ cx: r1(px), cz: r1(pz), ux: 0, uz: 1, hl: PATIO.hl, hw: PATIO.hw, f: 14, low: 1 });
    S.noLadera.push({ k: 'canteradelpenon', p: flat(NO_FILL[1]) });
    // la boca: el punto del borde de la cantera más cercano al patio
    let mouth = null, bd = Infinity;
    for (let i = 0; i < r.length; i++) { const [d, qx, qz] = segDist(px, pz, { a: r[i], b: r[(i + 1) % r.length] }); if (d < bd) { bd = d; mouth = [r1(qx), r1(qz)]; } }
    const [hx, hz] = P(-2.12450, -79.83400);
    S.cantera = { k: 'canteradelpenon', p: flat(r), c: [r1(cx), r1(cz)], mouth, patio: [r1(px), r1(pz)], cima: [r1(hx), r1(hz)] };
    S.aprox.push('cantera');
    // al patio se llega por la calle que sube por la orilla desde la Samuel Cisneros
    const b = nearRoad(px, pz, () => true, 300);
    spot('canteradelpenon', ...(b ? [b.px, b.pz] : [px - 30, pz]));
    const t = nearRoad(hx, hz, () => true, 400);
    spot('cerropenon', ...(t ? [t.px, t.pz] : [hx, hz]));
  }

  // ---------- los lugares con nombre ----------
  for (const [k, [id, re]] of Object.entries(LUGARES)) {
    const r = byId(id, re);
    if (!r) { S.notes.push('sin ' + k); continue; }
    const [cx, cz] = centroid(r);
    const g = gateOf(r, main);
    S.lugares[k] = { p: flat(r), c: [r1(cx), r1(cz)], gate: g };
    spot(k, ...(g ? [g[0] + g[2] * 3, g[1] + g[3] * 3] : [cx, cz]));
  }
  {
    const jd = [...nodes.values()].find((n) => n.tags && /Jardines de Dur[aá]n/i.test(n.tags.name || ''));
    if (jd) { const [x, z] = P(jd.lat, jd.lon); const b = nearRoad(x, z, main, 300); S.lugares.jardines = { c: [r1(x), r1(z)] }; spot('jardines', ...(b ? [b.px, b.pz] : [x, z])); }
    else S.notes.push('sin el Camposanto Jardines de Durán');
  }

  // ---------- los parques con juegos de Primavera 1 y Abel Gilbert 1 ----------
  for (const [k, n, id] of JUEGOS) {
    const r = byId(id);
    if (!r) { S.notes.push('sin ' + n); continue; }
    const [cx, cz] = centroid(r);
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    const g = gateOf(r, () => true);
    S.juegos.push({ k, n, p: flat(r), c: [r1(cx), r1(cz)], w: r1(c - a), h: r1(d - b), gate: g });
    hideIn(r);
    spot(k, ...(g ? [g[0] + g[2] * 2, g[1] + g[3] * 2] : [cx, cz]));
  }

  // ---------- los barrios: un punto en la calle para ?en= y el letrero de entrada ----------
  for (const B of DN_BARRIOS) {
    const [x, z] = P(B.lat, B.lon);
    const b = nearRoad(x, z, (s) => !/^(trunk|motorway|service|track)/.test(s.type), 500);
    const px = b ? b.px : x, pz = b ? b.pz : z;
    let sg = null;
    if (b) {
      const dx = b.s.b[0] - b.s.a[0], dz = b.s.b[1] - b.s.a[1], l = Math.hypot(dx, dz) || 1;
      const ux = dx / l, uz = dz / l;
      let ox = -uz, oz = ux;
      if (ox * (x - px) + oz * (z - pz) < 0) { ox = -ox; oz = -oz; }
      const off = b.s.w / 2 + 2.5;
      sg = [r1(px + ox * off), r1(pz + oz * off), R2(ux), R2(uz)];
    } else S.notes.push('sin calle para el letrero de ' + B.n);
    S.barrios.push({ k: B.k, n: B.n, c: [r1(x), r1(z)], r: B.r, at: [r1(px), r1(pz)], sign: sg, alias: B.alias });
  }

  // dónde se para el personaje al llegar con ?en= (mirando el lugar), fuera de la calzada
  const looks = { clubelpedregal: S.pedregal.c, canteradelpenon: S.cantera.c, cerropenon: S.cantera.cima };
  for (const [k, L] of Object.entries(S.lugares)) looks[k] = L.c;
  for (const J of S.juegos) looks[J.k] = J.c;
  const clear = (x, z) => {
    let m = Infinity;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || Math.abs(s.a[0] - x) > 200 || Math.abs(s.a[1] - z) > 200) continue;
      m = Math.min(m, segDist(x, z, s)[0] - s.w / 2);
    }
    return m;
  };
  const inBld = (x, z) => blds.some((o) => Math.abs(o.x - x) < 60 && Math.abs(o.z - z) < 60 && pipFlat(x, z, o.p));
  for (const [k, look] of Object.entries(looks)) {
    const p = S.spots[k];
    if (!p || !look) continue;
    const d = Math.hypot(look[0] - p[0], look[1] - p[1]) || 1, ux = (look[0] - p[0]) / d, uz = (look[1] - p[1]) / d;
    const ok = (x, z) => clear(x, z) >= 2.2 && !inBld(x, z);
    let st = null;
    for (let t = 0; t <= Math.min(45, d - 3); t += 0.5) { const x = p[0] + ux * t, z = p[1] + uz * t; if (ok(x, z)) { st = [r1(x), r1(z)]; break; } }
    // si mirando derecho al lugar no hay vereda libre (la puerta da a la calle o hay casas pegadas), se busca alrededor
    for (let rr = 2; !st && rr <= 40; rr += 2)
      for (let i = 0; i < 24 && !st; i++) { const a = (i / 24) * Math.PI * 2, x = p[0] + Math.cos(a) * rr, z = p[1] + Math.sin(a) * rr; if (ok(x, z)) st = [r1(x), r1(z)]; }
    if (st) S.stand[k] = st; else S.notes.push('sin punto fuera de la calle para ' + k);
  }
  return S;
}
