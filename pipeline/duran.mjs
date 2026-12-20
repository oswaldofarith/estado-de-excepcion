// La primera parte de Durán, al otro lado del puente de la Unidad Nacional: contornos y puntos de OpenStreetMap para lo
// que arma src/duran.js. El Monumento del Pez al pie del puente (OSM lo marca a la entrada, en el Parque Lineal de la
// Cdla. Río Guayas; ninguna fuente pública dice cuál es «el monumento de la entrada», así que es el supuesto), los
// parques lineales junto a la bajada del puente, la estación del tren (la Estación Antigua con sus vías de patio y el
// comienzo de la línea férrea hacia el este), La Ferroviaria (I, II y III), el centro (el Municipio en la calle Loja,
// el Antiguo Mercado César Yánez y el Mercado Las Manuelas), el malecón con el monumento a Eloy Alfaro, Primavera II
// con su parque, Abel Gilbert Pontón 3, la Unidad Educativa Isla Santay (no está en OSM: va en el punto que da el
// directorio de colegios, aproximado) y la estación de la Aerovía con el parque Malecón Dr. Roberto Gilbert, el vagón
// del ferrocarril y la salida del puente peatonal a la Isla Santay.
// Todo se busca por id y, si cambia, por nombre: lo que OSM no trae no se inventa, queda en notes (salvo el colegio, que
// va aproximado y así lo dice aprox).
// Lo llama build-chunks.mjs: duranNoFill para que el relleno no ponga casas en los mercados, el Municipio, la estación,
// los parques y el colegio; duranLow para que las casas de relleno sean de barrio (uno o dos pisos), y duran al final
// (places.duran).
import { ORIGIN } from './config.mjs';

export const DURAN_BOXES = [
  { south: -2.1890, west: -79.8600, north: -2.1580, east: -79.8440 },
  { south: -2.1815, west: -79.8440, north: -2.1640, east: -79.8380 },
];
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const box = (Z) => { const [x0, z0] = P(Z.north, Z.west), [x1, z1] = P(Z.south, Z.east); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1; };
const boxes = DURAN_BOXES.map(box);
const inDu = (x, z) => boxes.some((f) => f(x, z));
export const duranLow = inDu;
const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };

// los lugares: [clave, id de OSM, nombre que se busca si el id cambia, prueba de etiquetas]
const LOTS = {
  cesar1: [1530446496, /C[eé]sar Y[aá]nez.*N1|Antiguo Mercado.*N1/i],
  cesar2: [1530446497, /C[eé]sar Y[aá]nez.*N2|Antiguo Mercado.*N2/i],
  manuelas: [1450412451, /Las Manuelas/i],
  municipio: [1530446488, /Sede Municipal|GAD Dur[aá]n|Municipio/i, (t) => t.amenity === 'townhall' || t.building],
  malecon: [1450412447, null, (t) => t.leisure === 'park'],
  aeroparque: [270206716, /Roberto Gilbert/i, (t) => t.leisure === 'park'],
  primavera: [390559741, /Primavera II\b/i, (t) => t.landuse === 'residential'],
  parqueprim: [390559742, null, (t) => t.leisure === 'park'],
  abel: [1524115194, /Abel Gilbert Pont[oó]n 3/i, (t) => t.landuse === 'residential'],
  ferro1: [1524202728, /Ferroviaria I$/i, (t) => t.landuse === 'residential'],
  ferro2: [1524202729, /Ferroviaria II$/i, (t) => t.landuse === 'residential'],
  ferro3: [1524202730, /Ferroviaria III$/i, (t) => t.landuse === 'residential'],
  estacionLot: [1523757892, /Estaci[oó]n Antigua del Tren/i],
  dosdemayo: [1524115197, /2 de Mayo/i, (t) => t.landuse === 'residential'],
};
// la estación: los tres edificios de OSM en fila junto a las vías (el del medio es «Estación de Ferrocarriles Durán»)
const STATION_BLDS = [763492024, 149557334, 763492026];
// los parques lineales junto a la bajada del puente
const LINEAL = [560256782, 1523757893, 1523757894];
// puntos: [id del nodo, nombre que se busca, lat, lon de respaldo]
const PTS = {
  pez: [13889435060, /Monumento del Pez/i],
  alfaro: [4980458624, /^Eloy alfaro$/i],
  aerovia: [8274195956, null],
  bagon: [13302681849, /Bag[oó]n|Ferrocarril/i],
  yo: [null, /Yo.*Dur[aá]n/i],
};
// la Unidad Educativa Isla Santay: no está en OSM; el directorio de colegios (Micole) la pone en la calle Z, Cdla. 2 de Mayo
const ISLA = [-2.1821047, -79.8458767];

export function duranNoFill({ ways, wayRing, pointInRing }) {
  const lots = [];
  const add = (r) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
    lots.push({ r, a, b, c, d });
  };
  for (const k of ['cesar1', 'cesar2', 'manuelas', 'municipio', 'malecon', 'aeroparque', 'parqueprim']) {
    const w = ways.get(LOTS[k][0]);
    if (w && closed(w)) { const r = wayRing(w); if (r && r.length > 2) add(r); }
  }
  for (const id of LINEAL) { const w = ways.get(id); if (w && closed(w)) { const r = wayRing(w); if (r && r.length > 2) add(r); } }
  // la estación y su patio de vías
  for (const id of [...STATION_BLDS]) { const w = ways.get(id); if (w && closed(w)) { const r = wayRing(w); if (r && r.length > 2) add(r); } }
  // el colegio, aproximado: un recuadro alrededor de su punto
  const [ix, iz] = P(...ISLA);
  add([[ix - 24, iz - 24], [ix + 24, iz - 24], [ix + 24, iz + 24], [ix - 24, iz + 24]]);
  return (x, z) => inDu(x, z) && lots.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
}

// las calles de servicio y los pasillos que OSM dibuja dentro de los mercados y el Municipio (que son sólidos): no se
// dibujan ni llevan tráfico
export function duranRoofed({ ways, wayRing, pointInRing }) {
  const rings = [];
  for (const k of ['cesar1', 'cesar2', 'manuelas', 'municipio']) {
    const w = ways.get(LOTS[k][0]);
    if (w && closed(w)) { const r = wayRing(w); if (r && r.length > 2) rings.push(r); }
  }
  // un tramo cuenta como de adentro si casi todos sus puntos caen dentro de un mismo contorno
  return (pts, type) => !/^(trunk|primary|secondary|tertiary)/.test(type) && pts.length > 1 &&
    rings.some((r) => pts.filter(([x, z]) => pointInRing(x, z, r)).length >= Math.max(2, pts.length - 1));
}

export function duran({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, rails: [], ferro: [], lineal: [] };
  const roofed = []; // los contornos de los mercados y el Municipio (ningún ?en= cae adentro)
  const R2 = (v) => Math.round(v * 100) / 100;
  const all = [...ways.values()].filter((w) => w.tags);
  const ringOf = (w) => { const r = w && closed(w) ? wayRing(w) : null; return r && r.length > 2 ? r : null; };
  const lot = (k) => {
    const [id, re, test = () => true] = LOTS[k];
    let w = ways.get(id);
    if (!(w && w.tags && test(w.tags) && ringOf(w))) {
      w = null;
      if (re) { let ba = 0; for (const v of all) if (closed(v) && re.test(v.tags.name || '') && test(v.tags)) { const r = ringOf(v); if (r && inDu(...cen(r)) && area(r) > ba) { w = v; ba = area(r); } } }
    }
    const r = ringOf(w);
    return r && inDu(...cen(r)) ? r : null;
  };
  const pt = (k) => {
    const [id, re] = PTS[k];
    let n = id ? nodes.get(id) : null;
    if (!(n && n.lat != null)) {
      n = null;
      if (re) for (const v of nodes.values()) if (v.tags && re.test(v.tags.name || '') && inDu(...P(v.lat, v.lon))) { n = v; break; }
    }
    return n ? P(n.lat, n.lon) : null;
  };
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const drive = roadSegs.filter((s) => s.drive && !s.bridge && inDu((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  const nearRoad = (x, z, re, maxD = 400, test = () => true) => {
    // nunca un punto dentro de un edificio hecho a mano (los mercados, el Municipio)
    const avoid = roofed.length ? roofed : null;
    let best = null;
    for (const s of drive) {
      if (re && !re.test(s.name)) continue;
      if (!test(s)) continue;
      if (Math.abs(s.a[0] - x) > maxD + 300 || Math.abs(s.a[1] - z) > maxD + 300) continue;
      const [d, px, pz] = segDist(x, z, s);
      if (avoid && avoid.some((r) => pointInRing(px, pz, r))) continue;
      if (d <= maxD && (!best || d < best.d)) best = { d, px, pz, s };
    }
    return best;
  };
  const roadAt = (x, z, pad = 2) => drive.some((s) => Math.abs(s.a[0] - x) < 200 && Math.abs(s.a[1] - z) < 200 && segDist(x, z, s)[0] < s.w / 2 + pad);
  // un punto en la calle (para ?en=): la más cercana con ese nombre, o cualquiera
  const spotNear = (k, x, z, re, maxD = 300) => {
    const q = (re && nearRoad(x, z, re, maxD)) || nearRoad(x, z, null, maxD, (s) => !/^trunk/.test(s.type)) || nearRoad(x, z, null, maxD);
    if (q) { S.spots[k] = [r1(q.px), r1(q.pz)]; return q; }
    S.notes.push('sin calle para ?en=' + k);
    return null;
  };
  // hacia dónde mira un lote: hacia la calle más cercana a su centro (o la que se pide)
  const frontOf = (r, re) => {
    const [cx, cz] = centroid(r);
    const q = (re && nearRoad(cx, cz, re, 200)) || nearRoad(cx, cz, null, 200, (s) => !/^trunk/.test(s.type)) || nearRoad(cx, cz, null, 300);
    if (!q) return [0, 1];
    const dx = q.px - cx, dz = q.pz - cz, l = Math.hypot(dx, dz) || 1;
    return [R2(dx / l), R2(dz / l)];
  };

  // ---------- edificios de los chunks (para taparlos donde va un modelo) ----------
  const blds = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (inDu(x / n, z / n)) blds.push({ x: x / n, z: z / n, g: !!b.g, p: b.p });
  }
  const hidden = new Set();
  const hideIn = (r, onlyFill = false) => {
    for (const o of blds) {
      if ((onlyFill && !o.g) || !pointInRing(o.x, o.z, r)) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const osmB = all.filter((w) => w.tags.building && closed(w)).map((w) => { const r = ringOf(w); return r && inDu(...centroid(r)) ? { r, id: w.id } : null; }).filter(Boolean);
  // ¿cabe un recuadro libre (sin calles ni edificios de OSM)?
  const rectAt = (x, z, L, D, a) => {
    const c = Math.cos(a), s = Math.sin(a), o = [];
    for (const [u, v] of [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]]) o.push([x + u * c - v * s, z + u * s + v * c]);
    return o;
  };
  const freeRect = (r) => {
    const pts = [...r, ...r.map((p, i) => { const q = r[(i + 1) % 4]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }), cen(r)];
    if (pts.some(([x, z]) => roadAt(x, z, 1.5))) return false;
    // ninguna calle (tampoco peatonal) puede cruzar el lote: se recorre cada tramo cercano cada 2 m
    const [rx, rz] = cen(r);
    for (const sg of roadSegs) {
      if (Math.abs(sg.a[0] - rx) > 250 || Math.abs(sg.a[1] - rz) > 250) continue;
      const L = Math.hypot(sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]), n = Math.max(1, Math.ceil(L / 2));
      for (let k = 0; k <= n; k++) { const t = k / n; if (pointInRing(sg.a[0] + (sg.b[0] - sg.a[0]) * t, sg.a[1] + (sg.b[1] - sg.a[1]) * t, r)) return false; }
    }
    return !osmB.some((o) => o.r.some(([x, z]) => pointInRing(x, z, r)) || pts.some(([x, z]) => pointInRing(x, z, o.r)));
  };
  // un oriented box de un conjunto de puntos, con el eje largo a lo largo de dirección (ux, uz)
  const obAlong = (pts, ux, uz) => {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of pts) { const u = x * ux + z * uz, v = -x * uz + z * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    return { x: um * ux - vm * uz, z: um * uz + vm * ux, L: u1 - u0, D: v1 - v0 };
  };

  // el portón o la entrada de un contorno: donde una calle (no la troncal) cruza el borde, de preferencia la más importante
  // y la más cercana a la avenida
  const RANK = { primary: 4, secondary: 4, tertiary: 3, unclassified: 2, residential: 1, living_street: 1 };
  const big = drive.filter((s) => /^(trunk|primary|secondary|tertiary)$/.test(s.type));
  const dBig = (x, z) => { let d = Infinity; for (const s of big) if (Math.abs(s.a[0] - x) < 700 && Math.abs(s.a[1] - z) < 700) d = Math.min(d, segDist(x, z, s)[0]); return d; };
  const gateOf = (ring) => {
    const n = ring.length, [cx, cz] = centroid(ring);
    let best = null;
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      for (const s of drive) {
        if (/^trunk/.test(s.type)) continue;
        if (Math.abs(s.a[0] - cx) > 1200 || Math.abs(s.a[1] - cz) > 1200) continue;
        const rx = q[0] - p[0], rz = q[1] - p[1], sx = s.b[0] - s.a[0], sz = s.b[1] - s.a[1], den = rx * sz - rz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.a[0] - p[0]) * sz - (s.a[1] - p[1]) * sx) / den, u = ((s.a[0] - p[0]) * rz - (s.a[1] - p[1]) * rx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = p[0] + rx * t, z = p[1] + rz * t;
        let nx = rz, nz = -rx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        if (pointInRing(x + nx * 2, z + nz * 2, ring)) { nx = -nx; nz = -nz; }
        // la calle entra (no corre a lo largo del borde)
        const sl = Math.hypot(sx, sz) || 1, cross = Math.abs((sx / sl) * nx + (sz / sl) * nz);
        if (cross < 0.5) continue;
        const score = (RANK[s.type] || 1) * 400 - dBig(x, z);
        if (!best || score > best.score) best = { x, z, nx, nz, w: s.w, score, name: s.name };
      }
    }
    if (!best) return null;
    return { x: r1(best.x), z: r1(best.z), ox: R2(best.nx), oz: R2(best.nz), w: r1(Math.max(6, Math.min(best.w || 8, 14))), calle: best.name };
  };
  const radius = (r) => { const [cx, cz] = centroid(r); let m = 0; for (const [x, z] of r) m = Math.max(m, Math.hypot(x - cx, z - cz)); return m; };

  // ---------- el Monumento del Pez, al pie del puente ----------
  {
    const p = pt('pez');
    if (p) {
      // mira hacia la bajada del puente (el tramo de la troncal más cercano)
      const q = nearRoad(p[0], p[1], /Lapentti|Puente/i, 400) || nearRoad(p[0], p[1], null, 200);
      const f = q ? [q.px - p[0], q.pz - p[1]] : [0, -1], l = Math.hypot(...f) || 1;
      S.pez = { x: r1(p[0]), z: r1(p[1]), face: [R2(f[0] / l), R2(f[1] / l)] };
      hideIn([[p[0] - 7, p[1] - 7], [p[0] + 7, p[1] - 7], [p[0] + 7, p[1] + 7], [p[0] - 7, p[1] + 7]]);
      spotNear('pez', p[0], p[1], /Europa|Suiza/i, 120);
      S.aprox.push('pez');
    } else S.notes.push('Monumento del Pez: no está en los datos de OSM');
  }
  // los parques lineales junto a la bajada del puente
  for (const id of LINEAL) {
    const r = ringOf(ways.get(id));
    if (!r || !inDu(...cen(r))) continue;
    hideIn(r, true);
    S.lineal.push({ p: flat(r), c: centroid(r).map(r1), n: (ways.get(id).tags.name || 'Parque Lineal').replace(/\s+-\s+/, ' · ') });
  }
  if (!S.lineal.length) S.notes.push('los parques lineales del puente no están en los datos de OSM');
  // el pie del puente: la avenida Nicolás Lapentti al bajar
  {
    const [bx, bz] = P(-2.16290, -79.84580);
    spotNear('bajada', bx, bz, /Lapentti/i, 200);
  }

  // ---------- la estación del tren y las vías ----------
  {
    const bl = STATION_BLDS.map((id) => ringOf(ways.get(id))).filter((r) => r && inDu(...cen(r)));
    // si cambian los ids: el edificio de la estación por nombre
    if (!bl.length) for (const w of all) if (closed(w) && w.tags.building && /Estaci[oó]n de Ferrocarriles/i.test(w.tags.name || '')) { const r = ringOf(w); if (r && inDu(...cen(r))) bl.push(r); }
    // las vías (railway=rail) dentro de Durán, partidas donde salen de la zona
    const rails = all.filter((w) => w.tags.railway === 'rail' && !w.tags.bridge);
    for (const w of rails) {
      const pts = w.nodes.map((id) => { const n = nodes.get(id); return n ? P(n.lat, n.lon) : null; }).filter(Boolean);
      let cur = [];
      const push = () => { if (cur.length > 1) S.rails.push({ p: flat(cur), main: w.tags.usage === 'main' || /Via del Tren/i.test(w.tags.name || ''), yard: w.tags.service === 'yard' }); cur = []; };
      for (const q of pts) { if (inDu(q[0], q[1])) cur.push(q); else push(); }
      push();
    }
    if (!S.rails.length) S.notes.push('las vías del tren no están en los datos de OSM');
    if (bl.length) {
      const pts = bl.flat(), [cx, cz] = cen(pts);
      // el eje: el lado más largo del edificio más grande
      const b0 = bl.slice().sort((a, b) => area(b) - area(a))[0];
      let best = 0, ux = 1, uz = 0;
      for (let i = 0; i < b0.length; i++) { const p = b0[i], q = b0[(i + 1) % b0.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ux = (q[0] - p[0]) / l; uz = (q[1] - p[1]) / l; } }
      const ob = obAlong(pts, ux, uz);
      // el andén mira hacia la vía más cercana
      let rd = Infinity, rp = null;
      for (const r of S.rails) for (let i = 0; i + 3 < r.p.length; i += 2) {
        const s = { a: [r.p[i], r.p[i + 1]], b: [r.p[i + 2], r.p[i + 3]] }, [d, px, pz] = segDist(cx, cz, s);
        if (d < rd) { rd = d; rp = [px, pz]; }
      }
      let nx = -uz, nz = ux;
      if (rp && (rp[0] - ob.x) * nx + (rp[1] - ob.z) * nz < 0) { nx = -nx; nz = -nz; }
      S.estacion = { x: r1(ob.x), z: r1(ob.z), L: r1(Math.max(30, ob.L)), D: r1(Math.max(9, Math.min(16, ob.D))), a: R2(Math.atan2(uz, ux)), n: [R2(nx), R2(nz)], track: rp ? r1(rd) : null };
      for (const r of bl) hideIn(r);
      // la locomotora y un coche, en la vía más cercana frente al andén: un tramo recto de unos 30 m
      if (rp) {
        let pick = null;
        for (const r of S.rails) for (let i = 0; i + 3 < r.p.length; i += 2) {
          const a = [r.p[i], r.p[i + 1]], b = [r.p[i + 2], r.p[i + 3]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 26) continue;
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.hypot(m[0] - ob.x, m[1] - ob.z);
          if (d > 140 || roadAt(m[0], m[1], 4)) continue;
          if (!pick || d < pick.d) pick = { d, x: m[0], z: m[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]), L };
        }
        if (pick) S.loco = { x: r1(pick.x), z: r1(pick.z), a: R2(pick.a), L: r1(pick.L) };
      }
      spotNear('estacion', ob.x, ob.z, /Abel Gilbert|Ponce/i, 160);
    } else S.notes.push('la estación del tren: no está en los datos de OSM');
    // el comienzo de la línea: el extremo oeste de la vía principal (o de la más larga)
    const main = S.rails.filter((r) => r.main);
    if (main.length) {
      let w0 = null;
      for (const r of main) for (const k of [0, r.p.length - 2]) { const x = r.p[k], z = r.p[k + 1]; if (!w0 || x < w0[0]) w0 = [x, z, k === 0 ? [r.p[2] - x, r.p[3] - z] : [r.p[k - 2] - x, r.p[k - 1] - z]]; }
      if (w0) { const l = Math.hypot(...w0[2]) || 1; S.km0 = { x: r1(w0[0]), z: r1(w0[1]), dir: [R2(w0[2][0] / l), R2(w0[2][1] / l)] }; }
    }
  }

  // ---------- La Ferroviaria ----------
  for (const [k, roman] of [['ferro1', 'I'], ['ferro2', 'II'], ['ferro3', 'III']]) {
    const r = lot(k);
    if (!r) { S.notes.push(`Cdla. Ferroviaria ${roman}: no está en los datos de OSM`); continue; }
    const G = gateOf(r);
    S.ferro.push({ k, n: 'Ferroviaria ' + roman, c: centroid(r).map(r1), r: r1(radius(r)), gate: G });
    if (G) S.spots[k] = [r1(G.x + G.ox * 12), r1(G.z + G.oz * 12)];
    else spotNear(k, ...centroid(r), null, 300);
  }

  // ---------- el centro: el Municipio, los mercados, el malecón y Eloy Alfaro ----------
  {
    const r = lot('municipio');
    if (r) {
      const f = frontOf(r, /^Loja$/i);
      S.municipio = { p: flat(r), c: centroid(r).map(r1), f, a: Math.round(area(r)) };
      roofed.push(r);
      hideIn(r);
      spotNear('municipio', ...centroid(r), /^Loja$/i, 150);
    } else S.notes.push('el Municipio de Durán: no está en los datos de OSM');
  }
  {
    const rs = ['cesar1', 'cesar2'].map(lot).filter(Boolean);
    if (rs.length) {
      S.cesar = rs.map((r) => ({ p: flat(r), c: centroid(r).map(r1), f: frontOf(r), a: Math.round(area(r)) }));
      roofed.push(...rs);
      for (const r of rs) hideIn(r);
      spotNear('cesar', ...centroid(rs[0]), null, 150);
    } else S.notes.push('el Antiguo Mercado César Yánez: no está en los datos de OSM');
  }
  {
    const r = lot('manuelas');
    if (r) {
      S.manuelas = { p: flat(r), c: centroid(r).map(r1), f: frontOf(r), a: Math.round(area(r)) };
      roofed.push(r);
      hideIn(r);
      spotNear('manuelas', ...centroid(r), null, 150);
    } else S.notes.push('el Mercado Las Manuelas: no está en los datos de OSM');
  }
  {
    const r = lot('malecon');
    const st = all.filter((w) => /^Malec[oó]n$/i.test(w.tags.name || '') && w.tags.highway).map((w) => w.nodes.map((id) => { const n = nodes.get(id); return n ? P(n.lat, n.lon) : null; }).filter(Boolean)).filter((p) => p.length > 1 && inDu(...cen(p)));
    if (r) {
      // el río queda del lado contrario a la calle del Malecón
      const [cx, cz] = centroid(r);
      const q = nearRoad(cx, cz, /Malec[oó]n/i, 200) || nearRoad(cx, cz, null, 200);
      let rv = [-1, 0];
      if (q) { const dx = cx - q.px, dz = cz - q.pz, l = Math.hypot(dx, dz) || 1; rv = [R2(dx / l), R2(dz / l)]; }
      S.malecon = { p: flat(r), c: [r1(cx), r1(cz)], river: rv, st: st.map(flat) };
      hideIn(r);
      spotNear('malecon', cx, cz, /Malec[oó]n/i, 150);
    } else if (st.length) {
      const c = cen(st.flat());
      S.malecon = { p: null, c: c.map(r1), river: [-1, 0], st: st.map(flat) };
      spotNear('malecon', ...c, /Malec[oó]n/i, 150);
    } else S.notes.push('el malecón de Durán: no está en los datos de OSM');
    const a = pt('alfaro');
    if (a) {
      const f = S.malecon ? [-S.malecon.river[0], -S.malecon.river[1]] : [1, 0];
      S.alfaro = { x: r1(a[0]), z: r1(a[1]), face: f };
    } else S.notes.push('el monumento a Eloy Alfaro del malecón: no está en los datos de OSM');
    const y = pt('yo');
    if (y && !roadAt(y[0], y[1], 1)) {
      const q = nearRoad(y[0], y[1], null, 80), f = q ? [q.px - y[0], q.pz - y[1]] : [0, 1], l = Math.hypot(...f) || 1;
      S.yo = { x: r1(y[0]), z: r1(y[1]), face: [R2(f[0] / l), R2(f[1] / l)] };
    }
    // el centro: la calle Loja frente al Municipio
    if (S.municipio) S.centro = S.municipio.c;
  }

  // ---------- Primavera II y su parque; Abel Gilbert ----------
  {
    const r = lot('primavera');
    if (r) {
      const G = gateOf(r);
      S.primavera = { c: centroid(r).map(r1), r: r1(radius(r)), gate: G };
      const pk = lot('parqueprim');
      if (pk && pointInRing(...centroid(pk), r)) {
        S.primavera.park = { p: flat(pk), c: centroid(pk).map(r1), a: Math.round(area(pk)) };
        hideIn(pk);
        spotNear('parqueprim', ...centroid(pk), null, 150);
      } else S.notes.push('el parque de Primavera II: no está en los datos de OSM');
      S.aprox.push('parque lineal de Primavera II');
      if (G) S.spots.primavera = [r1(G.x + G.ox * 12), r1(G.z + G.oz * 12)];
      else spotNear('primavera', ...centroid(r), null, 300);
    } else S.notes.push('Cdla. Primavera II: no está en los datos de OSM');
  }
  {
    const r = lot('abel');
    if (r) {
      const G = gateOf(r);
      S.abel = { c: centroid(r).map(r1), r: r1(radius(r)), gate: G };
      if (G) S.spots.abel = [r1(G.x + G.ox * 12), r1(G.z + G.oz * 12)];
      else spotNear('abel', ...centroid(r), null, 300);
    } else S.notes.push('Cdla. Abel Gilbert Pontón 3: no está en los datos de OSM');
  }

  // ---------- la Unidad Educativa Isla Santay (aproximada) ----------
  {
    const [ix, iz] = P(...ISLA);
    // las calles cercanas al punto, de la más cercana a la más lejana; el primer lote libre (sin calles ni edificios de
    // OSM) junto a una de ellas, del más grande al más chico
    const cands = [];
    for (const s of drive) {
      if (/^trunk/.test(s.type) || Math.abs(s.a[0] - ix) > 300 || Math.abs(s.a[1] - iz) > 300) continue;
      const [d, px, pz] = segDist(ix, iz, s);
      if (d < 140) cands.push({ d, px, pz, s });
    }
    cands.sort((a, b) => a.d - b.d);
    let done = null;
    for (const [L, D] of [[36, 22], [30, 18], [24, 15]]) {
      for (const q of cands.slice(0, 8)) {
        const a = Math.atan2(q.s.b[1] - q.s.a[1], q.s.b[0] - q.s.a[0]), ux = Math.cos(a), uz = Math.sin(a);
        for (const side of [1, -1]) {
          const nx = -uz * side, nz = ux * side;
          for (const dv of [0, 6, -6, 12, -12, 18, -18, 24, -24, 32, -32, 40, -40]) for (const back of [0, 3]) {
            const base = q.s.w / 2 + 3 + back + D / 2, x = q.px + ux * dv + nx * base, z = q.pz + uz * dv + nz * base;
            if (Math.hypot(x - ix, z - iz) > 110) continue;
            const R = rectAt(x, z, L, D, a);
            if (freeRect(R)) { done = { R, x, z, a, f: [-nx, -nz], L, D, d: Math.hypot(x - ix, z - iz) }; break; }
          }
          if (done) break;
        }
        if (done) break;
      }
      if (done) break;
    }
    if (done) {
      S.isla = { p: flat(done.R), c: [r1(done.x), r1(done.z)], a: R2(done.a), f: [R2(done.f[0]), R2(done.f[1])], L: done.L, D: done.D, off: Math.round(done.d) };
      hideIn(done.R);
      S.spots.isla = [r1(done.x + done.f[0] * (done.D / 2 + 6)), r1(done.z + done.f[1] * (done.D / 2 + 6))];
    } else S.notes.push('la Unidad Educativa Isla Santay: no hubo un lote libre cerca de su punto');
    S.aprox.push('isla');
  }

  // ---------- la Aerovía: la estación de Durán y su parque ----------
  {
    const st = pt('aerovia');
    const r = lot('aeroparque');
    if (r) {
      const [cx, cz] = centroid(r);
      S.aeroparque = { p: flat(r), c: [r1(cx), r1(cz)], a: Math.round(area(r)) };
      hideIn(r);
    } else S.notes.push('el parque Malecón Dr. Roberto Gilbert: no está en los datos de OSM');
    if (st) S.aerovia = { x: r1(st[0]), z: r1(st[1]) };
    const b = pt('bagon');
    if (b) {
      // el vagón a lo largo del parque (su lado largo)
      let a = 0;
      if (r) { let best = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } } }
      S.bagon = { x: r1(b[0]), z: r1(b[1]), a: R2(a) };
    }
    // la salida del puente peatonal a la Isla Santay
    for (const w of all) if (/Isla Santay/i.test(w.tags.name || '') && w.tags.highway) {
      const ids = [w.nodes[0], w.nodes[w.nodes.length - 1]].map((id) => nodes.get(id)).filter(Boolean).map((n) => P(n.lat, n.lon)).filter((p) => inDu(...p));
      if (ids.length) { S.santay = ids[0].map(r1); break; }
    }
    const c = st || (r && centroid(r));
    if (c) spotNear('aerovia', c[0], c[1], null, 200);
  }
  return S;
}
