// El Suburbio, al oeste del centro entre la Av. Barcelona y el Estero Salado: el Batallón del Suburbio con el terminal
// de la Troncal 4, la piscina de olas artificiales, el mercado y el Cementerio Padre Ángel de María Canales; Puerto
// Lisa con su parque polifuncional; el Cisne II con el complejo deportivo y la plazoleta del Cristo del Consuelo; el
// estadio de béisbol Yeyo Úraga; y La 18 (la calle Salinas en Gómez Rendón). Contornos y puntos de OpenStreetMap para
// lo que arma src/suburbio.js. El Hospital Guayaquil ya lo pone src/hospitals.js y la Troncal 4 pipeline/metro-lines.mjs.
// Lo que OSM no trae no se inventa, queda en notes; lo aproximado queda en aprox.
// Lo llama build-chunks.mjs: suburbioFill para que el relleno de casas no se monte en la plazoleta, la piscina de olas,
// el parque de Puerto Lisa ni el estadio, y suburbio al final (places.suburbio).
import { ORIGIN } from './config.mjs';

// la zona: del Estero Salado a la Av. del Ejército, de la Av. Barcelona al sur del Cisne II
export const SB_ZONE = { south: -2.2340, west: -79.9520, north: -2.1860, east: -79.8935 };
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const [ZX0, ZZ0] = P(SB_ZONE.north, SB_ZONE.west), [ZX1, ZZ1] = P(SB_ZONE.south, SB_ZONE.east);
export const sbIn = (x, z) => x > ZX0 && x < ZX1 && z > ZZ0 && z < ZZ1;

// los ids de OpenStreetMap (con el nombre como respaldo)
const ID = {
  terminal: 1262025840, // Terminal Troncal 4 Metrovía, Batallón del Suburbio
  olas: 1262025841, // Piscina de Olas Artificiales - Batallón del Suburbio (leisure=water_park)
  mercado: 1262025843, // Mercado Municipal "Batallón del Suburbio"
  cementerio: 35094663, // Cementerio Padre Ángel de María Canales (Cementerio del Suburbio)
  chiriboga: 47069067, // Complejo Deportivo Liga Barrial Luis Chiriboga Parra
  cisne: 1462128732, // Complejo Deportivo Municipal - Cisne II
  cristo: 1462128726, // Plazoleta y Monumento al Cristo del Consuelo (building=yes, historic=fort)
  puertolisa: 1537555089, // Parque Polifuncional DASE - Puerto Liza
  acuatico: 1537555078, // Parque Acuático - Puerto Liza
  yeyo: 1537511498, // Estadio de Béisbol Yeyo Úraga (la cancha)
  tribuna: 1568004296, // Tribuna Estadio Yeyo Úraga
  la18: 201415014, // La 18 (el edificio de la esquina de Salinas y Gómez Rendón)
};
const CRISTO_NODE = 5862642608; // historic=monument, Monumento - Cristo del Consuelo

// los barrios del Suburbio (puntos de OpenStreetMap: place=* o el centro de la cooperativa)
export const SB_BARRIOS = [
  { k: 'batallondelsuburbio', n: 'Batallón del Suburbio', lat: -2.2185, lon: -79.9365, r: 700, alias: ['batallon', 'suburbio', 'elsuburbio'] },
  { k: 'puertolisa', n: 'Puerto Lisa', lat: -2.2049, lon: -79.9131, r: 650, alias: ['puertoliza'] },
  { k: 'febrescordero', n: 'Febres Cordero', lat: -2.1951, lon: -79.9225, r: 800, alias: ['febrescorderosuburbio'] },
  { k: 'barriocristodelconsuelo', n: 'Cristo del Consuelo', lat: -2.2196, lon: -79.9035, r: 600, alias: ['parroquiacristodelconsuelo'] },
  { k: 'elcisne', n: 'El Cisne', lat: -2.2205, lon: -79.9180, r: 450, alias: ['cisne', 'elcisne2'] },
  { k: 'letamendi', n: 'Letamendi', lat: -2.2119, lon: -79.9111, r: 600, alias: [] },
];

const closed = (w) => w && w.nodes && w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];
const cen = (r) => { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; };
const boxOf = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; };
const grow = (B, m) => ({ ...B, a: B.a - m, b: B.b - m, c: B.c + m, d: B.d + m });

// la plazoleta del Cristo: entre el complejo del Cisne II (al oeste) y la vuelta que dan Buena Fe y la Calle F por el
// borde del brazo del estero (unos 10 000 m²); el contorno sigue esas calles, 4 m adentro de la vereda
function plazaRing(ways, wayRing, nodes, roadSegs) {
  const cx = ways.get(ID.cisne), n = nodes.get(CRISTO_NODE);
  const m = n ? P(n.lat, n.lon) : null;
  if (!m) return null;
  const cis = cx && closed(cx) ? boxOf(wayRing(cx)) : null;
  const x0 = cis ? cis.c + 3 : m[0] - 30;
  const pts = [];
  for (const s of roadSegs || []) {
    if (!s.drive || s.bridge) continue;
    for (const q of [s.a, s.b]) {
      const dx = q[0] - m[0], dz = q[1] - m[1], d = Math.hypot(dx, dz);
      if (d > 110 || d < 5 || q[0] < x0 + 4) continue;
      const k = (d - s.w / 2 - 4) / d;
      let a = Math.atan2(dx, -dz);
      if (a < -Math.PI / 2) a += 2 * Math.PI;
      if (!pts.some((o) => Math.abs(o[2] - a) < 1e-3)) pts.push([m[0] + dx * k, m[1] + dz * k, a]);
    }
  }
  pts.sort((a, b) => a[2] - b[2]);
  let ring;
  if (pts.length >= 3) ring = [[x0, pts[0][1]], ...pts.map((q) => [q[0], q[1]]), [x0, pts[pts.length - 1][1]]];
  else ring = [[x0, m[1] - 55], [m[0] + 45, m[1] - 55], [m[0] + 45, m[1] + 72], [x0, m[1] + 72]];
  return { m, ring };
}

// lo que no lleva casas de relleno: la plazoleta del Cristo, la piscina de olas, el parque y la piscina de Puerto Lisa
// y el estadio Yeyo Úraga (el cementerio y las canchas ya los aparta el relleno por ser parque y cancha)
export function suburbioFill({ ways, wayRing, pointInRing, nodes, roadSegs }) {
  const no = [];
  for (const k of ['olas', 'puertolisa', 'acuatico', 'yeyo', 'tribuna', 'terminal']) {
    const w = ways.get(ID[k]);
    if (closed(w)) no.push(boxOf(wayRing(w)));
  }
  const pl = nodes ? plazaRing(ways, wayRing, nodes, roadSegs) : null;
  if (pl) no.push(boxOf(pl.ring));
  const noFill = (x, z) => sbIn(x, z) && no.some((l) => x >= l.a && x <= l.c && z >= l.b && z <= l.d && pointInRing(x, z, l.r));
  return { noFill };
}

export function suburbio({ ways, nodes, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { hide: [], notes: [], aprox: [], spots: {}, barrios: [] };
  const R2 = (v) => Math.round(v * 100) / 100;
  const byId = (id) => { const w = ways.get(id); return w && closed(w) ? wayRing(w) : null; };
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
    if (sbIn(x / n, z / n)) blds.push({ x: x / n, z: z / n, n: b.n });
  }
  const hideIn = (r, keep = () => false) => { if (r) for (const o of blds) if (pointInRing(o.x, o.z, r) && !keep(o)) S.hide.push([r1(o.x), r1(o.z)]); };
  const spot = (k, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) S.spots[k] = [r1(x), r1(z)]; };
  const toStreet = (r, test) => {
    const [cx, cz] = centroid(r);
    const b = nearRoad(cx, cz, test, 900);
    if (!b) return { f: [0, 1], at: [cx, cz], d: 0 };
    const fx = b.px - cx, fz = b.pz - cz, l = Math.hypot(fx, fz) || 1;
    return { f: [R2(fx / l), R2(fz / l)], at: [b.px, b.pz], d: l };
  };
  // un punto a la orilla de la calle frente a (x, z), corrido hacia (x, z), nunca dentro de r
  const offRoad = (x, z, d = 12, test, r) => {
    const b = nearRoad(x, z, test, 900);
    if (!b) return [x, z];
    const ux = x - b.px, uz = z - b.pz, l = Math.hypot(ux, uz) || 1;
    for (const dd of [d, d / 2, 2, 0]) {
      const q = [b.px + (ux / l) * Math.min(dd, l), b.pz + (uz / l) * Math.min(dd, l)];
      if (!r || !pointInRing(q[0], q[1], r)) return q;
    }
    return [b.px, b.pz];
  };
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
        gate = [r1(px), r1(pz), R2(ox), R2(oz)];
      }
    }
    return gate;
  };
  // las canchas (leisure=pitch) dentro de un contorno, con su deporte
  const pitches = [...ways.values()].filter((w) => w.tags && w.tags.leisure === 'pitch' && closed(w));
  const pitchesIn = (r) => {
    const out = [];
    for (const w of pitches) {
      const q = wayRing(w);
      if (!q || q.length < 4) continue;
      const [x, z] = centroid(q);
      if (pointInRing(x, z, r)) out.push({ p: flat(q), s: (w.tags.sport || '').split(';')[0], lit: w.tags.lit === 'yes' ? 1 : 0 });
    }
    return out;
  };
  const main = (s) => !['service', 'track', 'footway', 'path', 'pedestrian', 'steps'].includes(s.type);

  // ---------- la plazoleta y el monumento del Cristo del Consuelo ----------
  {
    const pl = plazaRing(ways, wayRing, nodes, roadSegs);
    if (pl) {
      const ring = pl.ring;
      hideIn(ring);
      // la entrada: por la calle más cercana a la plazoleta (Buena Fe, al norte)
      const g = gateOf(ring, main);
      S.cristo = { m: [r1(pl.m[0]), r1(pl.m[1])], p: flat(ring), gate: g };
      S.aprox.push('cristo');
      spot('cristodelconsuelo', ...(g ? [g[0] - g[2] * 10, g[1] - g[3] * 10] : [pl.m[0], pl.m[1] - 30]));
    } else S.notes.push('sin el monumento del Cristo del Consuelo');
    const f = byId(ID.cristo);
    if (f) hideIn(f);
  }

  // ---------- el Complejo Deportivo Municipal Cisne II ----------
  {
    const r = byId(ID.cisne);
    if (r) {
      const g = gateOf(r, main);
      const [cx, cz] = centroid(r);
      S.cisne = { p: flat(r), c: [r1(cx), r1(cz)], gate: g, pitches: pitchesIn(r), gaps: crossings(r) };
      spot('cisne2', ...(g ? [g[0] + g[2] * 4, g[1] + g[3] * 4] : offRoad(cx, cz, 0)));
    } else S.notes.push('sin el complejo del Cisne II');
  }

  // ---------- la piscina de olas artificiales del Batallón del Suburbio ----------
  {
    const r = byId(ID.olas);
    if (r) {
      hideIn(r);
      const st = toStreet(r, main);
      const [cx, cz] = centroid(r);
      S.olas = { p: flat(r), c: [r1(cx), r1(cz)], f: st.f };
      S.aprox.push('olas');
      spot('piscinadeolas', ...offRoad(cx, cz, 6, main, r));
    } else S.notes.push('sin la piscina de olas');
  }

  // ---------- el terminal de la Troncal 4 y el mercado municipal ----------
  {
    const t = byId(ID.terminal);
    if (t) { const [cx, cz] = centroid(t); spot('terminalt4', ...offRoad(cx, cz, 0, main)); spot('terminalbatallon', ...offRoad(cx, cz, 0, main)); }
    const r = byId(ID.mercado);
    if (r) {
      const st = toStreet(r, main);
      const [cx, cz] = centroid(r);
      // el mercado lo tapa: OSM trae el lote, no el galpón
      hideIn(r);
      S.mercado = { p: flat(r), c: [r1(cx), r1(cz)], f: st.f };
      S.aprox.push('mercado');
      spot('mercadobatallon', ...offRoad(cx, cz, 6, main, r));
    } else S.notes.push('sin el mercado del Batallón');
  }

  // ---------- el Cementerio del Suburbio (Padre Ángel de María Canales): muro, portada y nichos ----------
  {
    const r = byId(ID.cementerio);
    if (r) {
      const [cx, cz] = centroid(r);
      const gate = gateOf(r, main);
      const inner = roadSegs.filter((s) => pointInRing((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, r)).map((s) => [r1(s.a[0]), r1(s.a[1]), r1(s.b[0]), r1(s.b[1])]);
      S.cementerio = { p: flat(r), c: [r1(cx), r1(cz)], gate, paths: inner, gaps: crossings(r) };
      hideIn(r);
      S.aprox.push('cementerio');
      spot('cementeriodelsuburbio', ...(gate ? [gate[0] + gate[2] * 12, gate[1] + gate[3] * 12] : [cx, cz]));
    } else S.notes.push('sin el Cementerio del Suburbio');
  }

  // ---------- el parque polifuncional de Puerto Lisa ----------
  {
    const r = byId(ID.puertolisa);
    if (r) {
      const [cx, cz] = centroid(r);
      const g = gateOf(r, main);
      const ac = byId(ID.acuatico);
      hideIn(r);
      S.puertolisa = { p: flat(r), c: [r1(cx), r1(cz)], gate: g, acuatico: ac ? flat(ac) : null, pitches: pitchesIn(r), gaps: crossings(r) };
      S.aprox.push('puertolisa');
      spot('parquepuertolisa', ...(g ? [g[0] + g[2] * 4, g[1] + g[3] * 4] : offRoad(cx, cz, 0)));
    } else S.notes.push('sin el parque de Puerto Lisa');
  }

  // ---------- el estadio de béisbol Yeyo Úraga ----------
  {
    const r = byId(ID.yeyo), t = byId(ID.tribuna);
    if (r) {
      const [cx, cz] = centroid(r);
      hideIn(r);
      if (t) hideIn(t);
      // el home: el vértice de la cancha más cercano a la tribuna (en OSM la tribuna va detrás del home)
      let home = null;
      if (t) {
        const [tx, tz] = centroid(t);
        let bd = Infinity;
        for (const q of r) { const d = Math.hypot(q[0] - tx, q[1] - tz); if (d < bd) { bd = d; home = q; } }
      }
      S.yeyo = { p: flat(r), c: [r1(cx), r1(cz)], trib: t ? flat(t) : null, home: home ? [r1(home[0]), r1(home[1])] : null };
      S.aprox.push('yeyo');
      spot('yeyouraga', ...offRoad(cx, cz, 4, main, r));
    } else S.notes.push('sin el estadio Yeyo Úraga');
  }

  // ---------- La 18: la cuadra de la calle Salinas en Gómez Rendón ----------
  {
    const r = byId(ID.la18);
    if (r) {
      const [cx, cz] = centroid(r);
      // la calle Salinas (peatonal en esa cuadra) y los frentes a los dos lados
      const sal = ways.get(55947680);
      let axis = null;
      if (sal && sal.nodes) {
        const pts = sal.nodes.map((id) => nodes.get(id)).filter(Boolean).map((n) => P(n.lat, n.lon));
        if (pts.length >= 2) { const a = pts[0], b = pts[pts.length - 1]; axis = [r1(a[0]), r1(a[1]), r1(b[0]), r1(b[1])]; }
      }
      hideIn(r);
      S.la18 = { p: flat(r), c: [r1(cx), r1(cz)], axis };
      S.aprox.push('la18');
      const b = nearRoad(cx, cz, main, 300);
      spot('la18', ...(b ? [b.px, b.pz] : [cx, cz]));
    } else S.notes.push('sin La 18');
  }

  // ---------- los barrios: un punto en la calle para ?en= y el letrero de entrada ----------
  for (const B of SB_BARRIOS) {
    const [x, z] = P(B.lat, B.lon);
    const b = nearRoad(x, z, (s) => !/^(trunk|motorway|service)/.test(s.type), 500);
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
  // dónde se para el personaje al llegar con ?en= (mirando el lugar): se camina desde el punto hacia el lugar hasta
  // quedar fuera de la calzada, para no aparecer en medio de la calle
  S.stand = {};
  const looks = { cristodelconsuelo: S.cristo && S.cristo.m, cisne2: S.cisne && S.cisne.c, piscinadeolas: S.olas && S.olas.c, mercadobatallon: S.mercado && S.mercado.c,
    cementeriodelsuburbio: S.cementerio && S.cementerio.c, parquepuertolisa: S.puertolisa && S.puertolisa.c, yeyouraga: S.yeyo && S.yeyo.c, la18: S.la18 && S.la18.axis && S.la18.axis.slice(0, 2) };
  const clear = (x, z) => {
    let m = Infinity;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || Math.abs(s.a[0] - x) > 200 || Math.abs(s.a[1] - z) > 200) continue;
      m = Math.min(m, segDist(x, z, s)[0] - s.w / 2);
    }
    return m;
  };
  for (const [k, look] of Object.entries(looks)) {
    const p = S.spots[k];
    if (!p || !look) continue;
    const d = Math.hypot(look[0] - p[0], look[1] - p[1]) || 1, ux = (look[0] - p[0]) / d, uz = (look[1] - p[1]) / d;
    let st = null;
    for (let t = 0; t <= Math.min(45, d - 3); t += 0.5) { const x = p[0] + ux * t, z = p[1] + uz * t; if (clear(x, z) >= 2.2) { st = [r1(x), r1(z)]; break; } }
    if (st) S.stand[k] = st; else S.notes.push('sin punto fuera de la calle para ' + k);
  }
  return S;
}
