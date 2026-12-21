// El Nuevo Samborondón, al este de Ciudad Celeste (km 9 de la vía a Samborondón, hasta la orilla del Babahoyo): la casa
// club de La Costa Samborondón, el Guayaquil Country Club con su campo de golf, y Santiago del Nuevo Samborondón con el
// Hospital Santiago, la torre de consultorios unida al hospital por un puente sobre el bulevar, la torre de oficinas y
// el monumento del Hombre Renacido en el redondel del bulevar. La urbanización La Costa (muro, portadas, garita y casas)
// la arma pipeline/mocoli.mjs (MOCOLI_ZONES).
// OpenStreetMap trae las calles, el contorno de La Costa, el del club y sus piscinas; el campo de golf, los lagos, los
// edificios del club, el hospital, las torres y el monumento no están en OSM: van trazados sobre la foto aérea de Esri
// (World Imagery y su archivo Wayback, diciembre de 2026) y con lo que dicen las páginas de los proyectos, y quedan en
// «aprox». Lo llama build-chunks.mjs: nuevosambNoFill antes del relleno de casas y nuevosamb al final (places.nuevosamb).

import { ORIGIN } from './config.mjs';

// la zona (lat/lon): la misma caja de KEEP en config.mjs, más el borde este de La Costa

export const NS_ZONE = { south: -2.0960, west: -79.8288, north: -2.0600, east: -79.8020 };
// donde sí hay casas de relleno: el caserío del camino que baja a Santiago (se ven en la foto aérea)
const CASERIO = [{ south: -2.0888, west: -79.8142, north: -2.0815, east: -79.8112 }];
// la foto aérea del club (Esri World Imagery): píxel → lat/lon (1 px = 0,0000125°, unos 1,4 m)
const FOTO = (px, py) => [-2.062 - py * 0.0000125, -79.820 + px * 0.0000125];

// ---------- el Guayaquil Country Club, trazado sobre la foto ----------
// el contorno del campo de golf (con la parte sur, que estaba terminándose)
const GOLF = [[150, 330], [200, 255], [330, 215], [470, 190], [640, 165], [800, 140], [905, 145], [950, 260], [952, 400], [850, 500],
  [840, 620], [780, 740], [700, 840], [600, 870], [520, 840], [430, 760], [410, 650], [300, 640], [230, 700], [200, 740], [160, 720], [145, 560]];
// los lagos del campo
const LAGOS = [
  [[230, 330], [270, 290], [330, 255], [380, 250], [420, 235], [470, 200], [500, 215], [490, 290], [440, 340], [400, 400], [340, 450], [260, 470], [240, 420]],
  [[300, 95], [420, 95], [560, 110], [680, 105], [700, 125], [560, 140], [420, 150], [330, 160]],
  [[118, 360], [148, 352], [150, 520], [120, 530]],
  [[895, 340], [935, 345], [945, 380], [935, 415], [880, 425], [838, 420], [835, 395], [870, 385], [890, 360]],
  [[752, 178], [800, 163], [862, 158], [880, 168], [868, 182], [815, 190], [798, 210], [755, 212]],
  [[168, 505], [250, 492], [332, 480], [322, 518], [172, 560]],
  [[470, 700], [560, 688], [640, 738], [650, 800], [560, 830], [480, 790]],
  [[600, 600], [700, 582], [722, 640], [640, 680]],
];
// la casa club (techos inclinados que se montan uno sobre otro), el salón de eventos de techo blanco, las canchas de
// tenis de arcilla y las de cemento, los pabellones deportivos con la pista de equitación, y el muelle sobre el río
const CLUB = {
  // el cuerpo principal, de techo oscuro; los dos cuerpos más bajos que bajan hacia la piscina van con los pabellones
  casa: [[850, 242], [880, 245], [882, 270], [872, 292], [852, 292], [849, 268]],
  salon: [[884, 226], [920, 224], [922, 262], [886, 264]],
  piscinas: [[[880, 290], [905, 290], [905, 312], [880, 312]], [[850, 335], [872, 335], [872, 357], [850, 357]]],
  tenis: [[775, 330], [835, 322], [840, 388], [780, 394]],
  cemento: [[718, 350], [770, 345], [772, 392], [722, 396]],
  pabellones: [
    { p: [[556, 402], [628, 396], [640, 452], [566, 460]], h: 11, c: '#a9b0b5' },
    { p: [[588, 500], [640, 496], [644, 538], [592, 542]], h: 8, c: '#eef0f0' },
    { p: [[492, 448], [512, 446], [514, 478], [494, 480]], h: 6, c: '#b8bec2' },
    { p: [[540, 498], [580, 496], [582, 522], [542, 524]], h: 6, c: '#9fa7ad' },
    { p: [[644, 490], [670, 488], [672, 516], [646, 518]], h: 6, c: '#b8bec2' },
    { p: [[674, 486], [696, 484], [698, 512], [676, 514]], h: 6, c: '#b8bec2' },
    // los dos cuerpos de la casa club que bajan hacia la piscina, con el mismo techo oscuro
    { p: [[832, 293], [852, 296], [848, 313], [830, 311]], h: 7, c: '#e9e4da', r: '#3f5566' },
    { p: [[831, 322], [856, 325], [850, 347], [829, 345]], h: 7, c: '#e9e4da', r: '#3f5566' },
  ],
  arena: [536, 468, 24, 32], // la cancha ovalada de los pabellones: centro y semiejes en px
  corral: [626, 476, 8],
  muelle: [[922, 172], [972, 172]],
  parqueo: [[790, 205], [838, 200], [846, 292], [798, 296]],
  portada: [140, 598], // el redondel de la entrada, en el Ingreso a Guayaquil Country Club
};

// ---------- La Costa: la casa club junto a la piscina (foto aérea; las páginas del proyecto dan 1.700 m²) ----------
const COSTA_CLUB = { at: [-2.07522, -79.83092], L: 44, D: 26 };
// ---------- Santiago del Nuevo Samborondón ----------
// el hospital al oeste del bulevar (en el terreno donde trabajan las piloteadoras en la foto), la torre de consultorios
// al otro lado del bulevar con el puente, y la torre de oficinas al sur del hospital
const HOSP = { at: [-2.09059, -79.81350], L: 96, D: 44 };
const CONSULT = { at: [-2.09059, -79.81277], L: 40, D: 36 };
const OFIC = { at: [-2.09131, -79.81350], L: 34, D: 30 };
const RENACIDO = { roundabout: 1493399779, at: [-2.08975, -79.81385] };
const REDONDEL_SUR = { roundabout: 1493399784, at: [-2.09185, -79.81285] };
const BULEVAR = [1493399777, 1493399783];

const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), KZ = 110574;
const P0 = (lat, lon) => [(lon - ORIGIN.lon) * KX, (ORIGIN.lat - lat) * KZ];
const box = (b) => { const [x0, z0] = P0(b.north, b.west), [x1, z1] = P0(b.south, b.east); return { x0, z0, x1, z1 }; };
const inB = (B, x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
const ZB = box(NS_ZONE), CB = CASERIO.map(box);
const inRing = (x, z, R) => {
  let c = false;
  for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
    const [xi, zi] = R[i], [xj, zj] = R[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
// en la zona nueva no hay casas de relleno (arrozales, el club, Santiago), salvo en el caserío y dentro de La Costa
export function nuevosambNoFill({ ways, wayRing }) {
  const w = ways.get(1524506013), costa = w ? wayRing(w) : null;
  return (x, z) => inB(ZB, x, z) && !CB.some((B) => inB(B, x, z)) && !(costa && inRing(x, z, costa));
}

export function nuevosamb({ ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, chunks, r1 }) {
  const S = { notes: [], aprox: [], hide: [], spots: {}, parking: [] };
  const R2 = (v) => Math.round(v * 100) / 100;
  const PF = (px, py) => proj(...FOTO(px, py));
  const ringF = (pts) => pts.map(([a, b]) => PF(a, b));
  const ZB2 = (() => { const [x0, z0] = proj(NS_ZONE.north, NS_ZONE.west), [x1, z1] = proj(NS_ZONE.south, NS_ZONE.east); return { x0: x0 - 300, z0: z0 - 300, x1: x1 + 300, z1: z1 + 300 }; })();
  const inZ = (x, z) => inB(ZB2, x, z);
  const segDist = (x, z, s) => {
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
    return [Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t), s.a[0] + dx * t, s.a[1] + dz * t];
  };
  const near = roadSegs.filter((s) => s.drive && inZ((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2));
  const nearRoad = (cx, cz, maxD = 300, test = () => true) => {
    let best = null;
    for (const s of near) {
      if (s.bridge || !test(s)) continue;
      if (Math.abs(s.a[0] - cx) > maxD + 300 || Math.abs(s.a[1] - cz) > maxD + 300) continue;
      const [d, px, pz] = segDist(cx, cz, s);
      if (d <= maxD && (!best || d < best.d)) best = { d, px, pz, s };
    }
    return best;
  };
  const onRoad = (x, z, pad = 1.2) => near.some((s) => Math.abs(s.a[0] - x) < 200 && Math.abs(s.a[1] - z) < 200 && segDist(x, z, s)[0] < s.w / 2 + pad);
  // los edificios de los chunks: los de OSM no se tocan, los de relleno se tapan donde va algo hecho a mano
  const osmB = [], fillB = [];
  for (const c of chunks.values()) for (const b of c.buildings) {
    let x = 0, z = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    if (!inZ(x / n, z / n)) continue;
    const ring = []; for (let i = 0; i < b.p.length; i += 2) ring.push([b.p[i], b.p[i + 1]]);
    (b.g ? fillB : osmB).push({ x: x / n, z: z / n, r: ring });
  }
  const hidden = new Set();
  const hideIn = (r) => {
    for (const o of fillB) {
      if (!pointInRing(o.x, o.z, r) && !o.r.some(([x, z]) => pointInRing(x, z, r))) continue;
      const k = r1(o.x) + ',' + r1(o.z);
      if (hidden.has(k)) continue;
      hidden.add(k); S.hide.push([r1(o.x), r1(o.z)]);
    }
  };
  const inOsmB = (x, z, pad = 1.5) => osmB.some((o) => Math.abs(o.x - x) < 80 && Math.abs(o.z - z) < 80 && (pointInRing(x, z, o.r) || o.r.some(([a, b]) => Math.hypot(a - x, b - z) < pad)));
  const rect = (cx, cz, L, D, fx, fz) => {
    const tx = -fz, tz = fx;
    return [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]].map(([u, v]) => [cx + tx * u + fx * v, cz + tz * u + fz * v]);
  };
  const crossesRoad = (r, pad = 2) => {
    const [cx, cz] = centroid(r);
    const pts = [...r, [cx, cz], ...r.map((p, i) => { const q = r[(i + 1) % r.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; })];
    return near.some((s) => Math.abs(s.a[0] - cx) < 200 && Math.abs(s.a[1] - cz) < 200 && (pts.some(([x, z]) => segDist(x, z, s)[0] < s.w / 2 + pad) || pointInRing(s.a[0], s.a[1], r) || pointInRing(s.b[0], s.b[1], r)));
  };
  // un edificio que OSM no tiene: el rectángulo en el punto (o en el sitio libre más cercano), con la fachada hacia la calle
  const approx = (key, lat, lon, L, D, opts = {}) => {
    const [x0, z0] = proj(lat, lon);
    const b = opts.front ? null : nearRoad(x0, z0, 250);
    let fx = 0, fz = 1;
    if (opts.front) [fx, fz] = opts.front;
    else if (b) { const l = Math.hypot(b.px - x0, b.pz - z0) || 1; fx = (b.px - x0) / l; fz = (b.pz - z0) / l; }
    const cand = [];
    for (let dx = -120; dx <= 120; dx += 6) for (let dz = -120; dz <= 120; dz += 6) if (dx * dx + dz * dz <= 120 * 120) cand.push([dx, dz]);
    cand.sort((p, q) => p[0] * p[0] + p[1] * p[1] - q[0] * q[0] - q[1] * q[1]);
    for (const [dx, dz] of cand) {
      const r = rect(x0 + dx, z0 + dz, L, D, fx, fz);
      if (crossesRoad(r, 3) || r.some(([x, z]) => inOsmB(x, z, 2)) || (opts.avoid || []).some((o) => o && r.some(([x, z]) => pointInRing(x, z, o)) || (o && o.some(([x, z]) => pointInRing(x, z, r))))) continue;
      hideIn(r);
      S.aprox.push(key);
      const [cx, cz] = centroid(r);
      return { r, c: [cx, cz], f: [fx, fz] };
    }
    S.notes.push('sin sitio libre: ' + key);
    return null;
  };
  // filas de puestos dentro de un contorno: 2,6 m de ancho y 5,2 de fondo, con 6 m de pasillo cada dos filas
  const lot = (key, r) => {
    let best = 0, ux = 1, uz = 0;
    for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ux = (q[0] - p[0]) / L; uz = (q[1] - p[1]) / L; } }
    const vx = -uz, vz = ux, [cx, cz] = centroid(r);
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const [x, z] of r) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, v); w1 = Math.max(w1, v); }
    const slots = [];
    for (let v = w0 + 3, row = 0; v < w1 - 2.6; v += row % 2 ? 11.2 : 5.2, row++) {
      for (let u = u0 + 2; u < u1 - 1.3; u += 2.6) {
        const x = cx + ux * u + vx * v, z = cz + uz * u + vz * v;
        const corners = [[-1.1, -2.2], [1.1, -2.2], [1.1, 2.2], [-1.1, 2.2]].map(([du, dv]) => [x + ux * du + vx * dv, z + uz * du + vz * dv]);
        if (!corners.every(([a1, b1]) => pointInRing(a1, b1, r))) continue;
        if (inOsmB(x, z, 2) || onRoad(x, z, 1.5)) continue;
        slots.push([r1(x), r1(z)]);
      }
    }
    if (!slots.length) { S.notes.push('parqueo sin puestos: ' + key); return; }
    hideIn(r);
    S.parking.push({ id: key, a: R2(Math.atan2(vz, vx)), s: slots, p: flat(r) });
  };
  // los puntos de una vía (proyectados), para las que no son anillos cerrados
  const wayPts = (id) => {
    const w = ways.get(id);
    if (!w || !w.nodes) return null;
    const p = w.nodes.map((i) => nodes.get(i)).filter(Boolean).map((n) => proj(n.lat, n.lon));
    return p.length > 1 ? p : null;
  };
  const spotAt = (keys, x, z, maxD = 200) => {
    const b = nearRoad(x, z, maxD);
    for (const k of keys) S.spots[k] = b ? [r1(b.px), r1(b.pz)] : [r1(x), r1(z)];
  };

  // ---------- La Costa Samborondón: la casa club con su piscina y la cancha ----------
  const costa = ways.get(1524506013);
  const costaR = costa ? wayRing(costa) : null;
  if (costaR) {
    const [cx, cz] = centroid(costaR);
    S.lacosta = { c: [r1(cx), r1(cz)] };
    const q = approx('lacostaclub', ...COSTA_CLUB.at, COSTA_CLUB.L, COSTA_CLUB.D);
    if (q) {
      S.lacosta.club = { p: flat(q.r), f: [R2(q.f[0]), R2(q.f[1])] };
      // la piscina y la cancha detrás de la casa club, dentro del muro
      const [x, z] = q.c, [fx, fz] = q.f, tx = -fz, tz = fx;
      const pool = rect(x - fx * (COSTA_CLUB.D / 2 + 12), z - fz * (COSTA_CLUB.D / 2 + 12), 25, 12, fx, fz);
      const court = rect(x - fx * (COSTA_CLUB.D / 2 + 13) + tx * 34, z - fz * (COSTA_CLUB.D / 2 + 13) + tz * 34, 18, 36, fx, fz);
      for (const [k, r] of [['pool', pool], ['court', court]]) {
        if (r.every(([a, b]) => pointInRing(a, b, costaR)) && !crossesRoad(r, 1) && !r.some(([a, b]) => inOsmB(a, b, 1))) { S.lacosta[k] = flat(r); hideIn(r); }
      }
      spotAt(['casaclublacosta', 'clublacosta'], x + fx * (COSTA_CLUB.D / 2 + 6), z + fz * (COSTA_CLUB.D / 2 + 6), 60);
    }
    // la entrada principal: el bulevar de palmeras desde la Av. León Febres Cordero
    const b = nearRoad(...proj(-2.07317, -79.83168), 80);
    if (b) S.spots.lacostaentrada = [r1(b.px), r1(b.pz)];
  } else S.notes.push('La Costa: no está en OSM');

  // ---------- el Guayaquil Country Club ----------
  {
    const golf = ringF(GOLF);
    const [gx, gz] = centroid(golf);
    const lagos = LAGOS.map(ringF);
    const inLago = (x, z, pad = 0) => lagos.some((l) => pointInRing(x, z, l) || (pad && l.some(([a, b]) => Math.hypot(a - x, b - z) < pad)));
    const G = { p: flat(golf), c: [r1(gx), r1(gz)], lagos: lagos.map(flat) };
    // los edificios del club
    const casa = ringF(CLUB.casa), salon = ringF(CLUB.salon);
    const blds = [casa, salon, ...CLUB.pabellones.map((q) => ringF(q.p))];
    G.casa = flat(casa); G.salon = flat(salon);
    // las piscinas: las de OSM si están, si no las de la foto
    const poolsOsm = [1107132452, 1107132453].map((id) => { const w = ways.get(id); return w ? wayRing(w) : null; }).filter(Boolean);
    G.piscinas = (poolsOsm.length ? poolsOsm : CLUB.piscinas.map(ringF)).map(flat);
    if (!poolsOsm.length) S.notes.push('club: piscinas de la foto (OSM no las trae)');
    G.tenis = flat(ringF(CLUB.tenis)); G.cemento = flat(ringF(CLUB.cemento));
    G.pabellones = CLUB.pabellones.map((q) => ({ p: flat(ringF(q.p)), h: q.h, c: q.c, ...(q.r ? { r: q.r } : {}) }));
    {
      const [ax, az] = PF(CLUB.arena[0], CLUB.arena[1]);
      const [bx] = PF(CLUB.arena[0] + CLUB.arena[2], CLUB.arena[1]), [, bz] = PF(CLUB.arena[0], CLUB.arena[1] + CLUB.arena[3]);
      G.arena = [r1(ax), r1(az), r1(Math.abs(bx - ax)), r1(Math.abs(bz - az))];
      const [kx, kz] = PF(CLUB.corral[0], CLUB.corral[1]);
      G.corral = [r1(kx), r1(kz), r1(CLUB.corral[2] * 1.39)];
    }
    G.muelle = CLUB.muelle.map(([a, b]) => PF(a, b)).flat().map(r1);
    for (const r of blds) hideIn(r);
    hideIn(golf);
    // los greens: puntos del campo lejos de los lagos, de los edificios y de las calles, a 80 m o más uno de otro
    const greens = [];
    {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of golf) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const club = centroid(casa);
      const cand = [];
      for (let x = x0 + 10; x < x1; x += 14) for (let z = z0 + 10; z < z1; z += 14) {
        if (!pointInRing(x, z, golf) || inLago(x, z, 16) || onRoad(x, z, 12)) continue;
        if (golf.some(([a, b]) => Math.hypot(a - x, b - z) < 30)) continue;
        if (blds.some((r) => pointInRing(x, z, r) || r.some(([a, b]) => Math.hypot(a - x, b - z) < 45))) continue;
        if (Math.hypot(club[0] - x, club[1] - z) < 90) continue;
        cand.push([x, z]);
      }
      // repartidos por todo el campo: en un orden al azar (fijo), cada uno a 75 m o más de los otros
      let seed = 20261221;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
      for (const p of cand) { if (greens.length >= 18) break; if (greens.every((g) => Math.hypot(g[0] - p[0], g[1] - p[1]) >= 75)) greens.push(p); }
      // en el orden en que se recorre el campo, alrededor del centro
      const ang = (p) => Math.atan2(p[1] - gz, p[0] - gx);
      greens.sort((p, q) => ang(p) - ang(q));
    }
    G.greens = greens.map(([x, z]) => [r1(x), r1(z)]);
    // la portada: en el Ingreso a Guayaquil Country Club, junto al redondel de la entrada
    {
      const [px, pz] = PF(...CLUB.portada);
      const b = nearRoad(px, pz, 120, (s) => /Country/i.test(s.name || '')) || nearRoad(px, pz, 120);
      if (b) {
        const s = b.s, dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], l = Math.hypot(dx, dz) || 1;
        let ox = dx / l, oz = dz / l;
        // (ox, oz) apunta hacia afuera del club
        if ((b.px - gx) * ox + (b.pz - gz) * oz < 0) { ox = -ox; oz = -oz; }
        G.portada = { x: r1(b.px), z: r1(b.pz), ox: R2(ox), oz: R2(oz), w: r1(Math.max(8, Math.min(s.w, 14))) };
        S.spots.portadacountry = [r1(b.px + ox * 25), r1(b.pz + oz * 25)];
      } else S.notes.push('club: sin calle en la portada');
    }
    // el parqueo junto a la casa club
    lot('countryclub', ringF(CLUB.parqueo));
    // ?en=: frente a la casa club, en la calle de adentro
    // (en la calle de adentro, a unos 25 m al norte de la casa club, mirándola)
    S.spots.countryclub = PF(865, 225).map(r1);
    S.club = G;
    S.aprox.push('country club: el campo, los lagos, los greens y los edificios');
  }

  // ---------- Santiago del Nuevo Samborondón ----------
  {
    const T = {};
    // el bulevar: la línea entre las dos calzadas
    const A = wayPts(BULEVAR[0]), B = wayPts(BULEVAR[1]);
    if (A && B) {
      const mid = [];
      const n = 16;
      const at = (pts, t) => {
        let L = 0; const seg = [];
        for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
        let want = t * L;
        for (let i = 0; i < seg.length; i++) { if (want <= seg[i] || i === seg.length - 1) { const k = Math.min(1, want / (seg[i] || 1)); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } want -= seg[i]; }
        return pts[pts.length - 1];
      };
      // las dos calzadas van en sentidos contrarios: B se recorre al revés si su comienzo queda lejos del de A
      const Bp = Math.hypot(A[0][0] - B[0][0], A[0][1] - B[0][1]) > Math.hypot(A[0][0] - B[B.length - 1][0], A[0][1] - B[B.length - 1][1]) ? B.slice().reverse() : B;
      for (let k = 0; k <= n; k++) { const p = at(A, k / n), q = at(Bp, k / n); mid.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); }
      T.bulevar = mid.flat().map(r1);
    } else S.notes.push('Santiago: sin las calzadas del bulevar en OSM');
    // el redondel del Hombre Renacido y el del final del bulevar
    const ring = (D) => {
      const p = wayPts(D.roundabout);
      if (p) {
        let x = 0, z = 0; for (const q of p) { x += q[0] / p.length; z += q[1] / p.length; }
        let r = 0; for (const q of p) r += Math.hypot(q[0] - x, q[1] - z) / p.length;
        return { x: r1(x), z: r1(z), r: r1(r) };
      }
      S.notes.push('Santiago: el redondel ' + D.roundabout + ' no está en OSM, va en el punto de la foto');
      const [x, z] = proj(...D.at);
      return { x: r1(x), z: r1(z), r: 14 };
    };
    T.renacido = ring(RENACIDO);
    T.redondel = ring(REDONDEL_SUR);
    S.aprox.push('Hombre Renacido: el lugar en el redondel y la forma');
    // el hospital, la torre de consultorios y la torre de oficinas
    const avoidR = [T.renacido, T.redondel].map((q) => rect(q.x, q.z, q.r * 2 + 16, q.r * 2 + 16, 0, 1));
    const H = approx('hospital', ...HOSP.at, HOSP.L, HOSP.D, { avoid: avoidR });
    const C = H && approx('consultorios', ...CONSULT.at, CONSULT.L, CONSULT.D, { avoid: [...avoidR, H.r] });
    const O = H && approx('oficinas', ...OFIC.at, OFIC.L, OFIC.D, { avoid: [...avoidR, H.r, C && C.r] });
    if (H) T.hospital = { p: flat(H.r), f: [R2(H.f[0]), R2(H.f[1])] };
    if (C) T.consultorios = { p: flat(C.r), f: [R2(C.f[0]), R2(C.f[1])] };
    if (O) T.oficinas = { p: flat(O.r), f: [R2(O.f[0]), R2(O.f[1])] };
    // el puente: del lado del hospital más cercano a la torre, a la torre, sobre el bulevar
    if (H && C) {
      const closest = (r, x, z) => {
        let best = null;
        for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; const [d, px, pz] = segDist(x, z, { a: p, b: q }); if (!best || d < best.d) best = { d, px, pz }; }
        return best;
      };
      const a = closest(H.r, ...C.c), b2 = closest(C.r, a.px, a.pz);
      T.puente = [r1(a.px), r1(a.pz), r1(b2.px), r1(b2.pz)];
    }
    // el parqueo del hospital: entre el hospital y la torre de oficinas, del lado contrario al bulevar
    if (H) {
      const [x, z] = H.c, [fx, fz] = H.f;
      const r = rect(x - fx * (HOSP.D / 2 + 22), z - fz * (HOSP.D / 2 + 22), HOSP.L * 0.9, 34, fx, fz);
      if (!crossesRoad(r, 1) && !(O && O.r.some(([a, b]) => pointInRing(a, b, r)))) lot('hospital', r);
      else S.notes.push('hospital: el parqueo choca con una calle o la torre');
      // en la calzada del bulevar frente a la entrada (no en el parterre), para ver el edificio entero
      for (const k of ['hospitalsantiago', 'santiagodelnuevosamborondon', 'santiagonuevosamborondon', 'nuevosamborondon']) S.spots[k] = [r1(x + fx * (HOSP.D / 2 + 14)), r1(z + fz * (HOSP.D / 2 + 14))];
    }
    spotAt(['hombrerenacido', 'monumentohombrerenacido', 'renacido'], T.renacido.x + T.renacido.r + 10, T.renacido.z, 60);
    S.santiago = T;
  }
  // la Isla Herminia, la isla privada del proyecto frente al malecón
  {
    const w = ways.get(11863980);
    const r = w ? wayRing(w) : null;
    if (r) { const [x, z] = centroid(r); S.herminia = [r1(x), r1(z)]; }
  }
  return S;
}
