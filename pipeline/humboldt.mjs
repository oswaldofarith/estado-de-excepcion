// El campus del Colegio Alemán Humboldt de Samborondón (Ciudad Celeste), por dentro y con su cerramiento.
// El contorno, la pista atlética, la cancha FIFA y la piscina vienen de OpenStreetMap; los edificios (Köln, Berlin,
// Hamburg, Bremen, Leipzig, Dortmund y el kínder con München y Frankfurt), el parqueadero, la Plaza Humboldt, las
// canchas y los patios salen de pipeline/humboldt-plano.json, que los tiene en píxeles de la imagen satelital que
// mandó Oswaldo; la imagen se ubica en el mundo con tres vías de OSM que se ven en ella (afín por tres puntos).
// El cerramiento sigue el contorno de OSM: reja de palos metálicos en el frente (los lados que miran a la
// Av. León Febres Cordero y al Cuarto Redondel) y pared en los costados y atrás, abierto en las entradas (las de OSM
// y donde una calle cruza el contorno). Lo llama pipeline/celeste.mjs y lo dibuja src/humboldt.js.
import { readFileSync } from 'node:fs';

const PLANO = JSON.parse(readFileSync(new URL('./humboldt-plano.json', import.meta.url), 'utf8'));

// sistema de 3x3 por eliminación
function solve3(M, v) {
  const m = M.map((r, i) => [...r, v[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = 0; k < 3; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let j = i; j < 4; j++) m[k][j] -= f * m[i][j]; }
  }
  return m.map((r, i) => r[3] / r[i]);
}

export function humboldt({ ring, ways, nodes, proj, wayRing, flat, centroid, pointInRing, roadSegs, r1 }) {
  const notes = [];
  const R2 = (v) => Math.round(v * 100) / 100;
  // ---------- la imagen en el mundo ----------
  const anc = [];
  for (const [id, px, py] of PLANO.anclas) {
    const w = ways.get(id);
    if (!w) continue;
    const r = wayRing(w);
    if (r.length < 3) continue;
    anc.push([px, py, ...centroid(r)]);
  }
  if (anc.length < 3) { notes.push('humboldt: faltan anclas en OSM, se usa el colegio genérico'); return { H: null, notes }; }
  const A = anc.map(([px, py]) => [px, py, 1]);
  const cx = solve3(A, anc.map((a) => a[2])), cz = solve3(A, anc.map((a) => a[3]));
  const W = (px, py) => [cx[0] * px + cx[1] * py + cx[2], cz[0] * px + cz[1] * py + cz[2]];
  const mpp = Math.hypot(cx[0], cz[0]); // metros por píxel
  const rectPx = (c, l, w, a) => {
    const t = (a * Math.PI) / 180, ux = Math.cos(t), uy = Math.sin(t), vx = -uy, vy = ux;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => W(c[0] + (ux * su * l) / 2 + (vx * sv * w) / 2, c[1] + (uy * su * l) / 2 + (vy * sv * w) / 2));
  };
  const ccwFlat = (r) => {
    let a = 0;
    for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return flat(a < 0 ? r.slice().reverse() : r);
  };
  // un rectángulo del plano en el mundo: centro, ejes (u a lo largo, v hacia la fachada de atrás), largo y fondo en metros
  const frameOf = (o) => {
    const t = (o.a * Math.PI) / 180;
    const [x0, z0] = W(o.c[0], o.c[1]), [x1, z1] = W(o.c[0] + Math.cos(t), o.c[1] + Math.sin(t)), [x2, z2] = W(o.c[0] - Math.sin(t), o.c[1] + Math.cos(t));
    const lu = Math.hypot(x1 - x0, z1 - z0), lv = Math.hypot(x2 - x0, z2 - z0);
    return { x: r1(x0), z: r1(z0), ux: R2((x1 - x0) / lu), uz: R2((z1 - z0) / lu), L: r1(o.l * lu), D: r1(o.w * lv) };
  };

  const H = { blds: [], notes };
  const inCampus = (x, z) => pointInRing(x, z, ring);
  // ---------- edificios ----------
  const solids = [];
  for (const o of PLANO.edificios) {
    const f = frameOf(o);
    const p = rectPx(o.c, o.l, o.w, o.a);
    if (!p.every(([x, z]) => inCampus(x, z))) notes.push('humboldt: ' + o.k + ' se sale del contorno');
    H.blds.push({ k: o.k, n: o.n, ...f, h: o.h, fv: o.fv, t: o.tipo });
    solids.push(p);
  }
  // la franja curva del kínder: tramos rectos a lo largo de la línea del medio
  {
    const K = PLANO.kinder_arco, pts = K.p.map(([x, y]) => W(x, y)), wd = K.w * mpp;
    H.kinder = { p: flat(pts), w: r1(wd), h: K.h };
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
      solids.push([[ax - uz * wd / 2, az + ux * wd / 2], [bx - uz * wd / 2, bz + ux * wd / 2], [bx + uz * wd / 2, bz - ux * wd / 2], [ax + uz * wd / 2, az - ux * wd / 2]]);
    }
  }
  H.terr = PLANO.terrazas.map(frameOf);
  for (const o of PLANO.terrazas) solids.push(rectPx(o.c, o.l, o.w, o.a));
  H.solid = solids.map(ccwFlat);

  // ---------- suelos, canchas y piscina ----------
  H.parq = flat(PLANO.parqueadero.map(([x, y]) => W(x, y)));
  H.tierra = PLANO.tierra.map((p) => flat(p.map(([x, y]) => W(x, y))));
  { const [x, z] = W(...PLANO.plaza.c); H.plaza = { x: r1(x), z: r1(z), r: r1(PLANO.plaza.r * mpp) }; }
  H.cubierta = frameOf(PLANO.cancha_cubierta);
  H.abierta = frameOf(PLANO.cancha_abierta);
  H.padel = frameOf(PLANO.padel);
  H.grad = PLANO.graderias.map(frameOf);
  {
    const Pz = PLANO.piscina, w = ways.get(Pz.id);
    const r = w ? wayRing(w) : null;
    H.pool = r && r.length > 3 ? flat(r) : flat(rectPx(Pz.c, Pz.l, Pz.w, Pz.a));
    const [a, b, c, d] = Pz.deck;
    H.deck = flat([W(a, b), W(c, b), W(c, d), W(a, d)]);
  }
  {
    const t = ways.get(PLANO.pista.id), c = ways.get(PLANO.pista.cancha);
    if (t) H.pista = flat(wayRing(t)); else notes.push('humboldt: sin pista en OSM');
    if (c) H.cancha = flat(wayRing(c)); else notes.push('humboldt: sin cancha en OSM');
  }
  H.juegos = PLANO.juegos.map(([x, y]) => W(x, y).map(r1));
  H.vela = PLANO.vela.map(([x, y]) => W(x, y).map(r1));
  H.sendero = flat(PLANO.sendero.map(([x, y]) => W(x, y)));
  // los árboles: solo dentro del campus y lejos de los edificios, las canchas, la piscina y el parqueadero
  {
    const busy = [...solids, ...[H.cubierta, H.abierta, H.padel].map((f) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => [f.x + f.ux * su * f.L / 2 - f.uz * sv * f.D / 2, f.z + f.uz * su * f.L / 2 + f.ux * sv * f.D / 2]))];
    const unflat = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
    const deck = unflat(H.deck), pista = H.pista ? unflat(H.pista) : null;
    const near = (x, z, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => busy.some((p) => pointInRing(x + a, z + b, p)) || pointInRing(x + a, z + b, deck) || (pista && pointInRing(x + a, z + b, pista)));
    H.arb = [];
    for (const [px, py] of PLANO.arboles) {
      const [x, z] = W(px, py);
      if (!inCampus(x, z) || near(x, z, 3.5)) continue;
      H.arb.push(r1(x), r1(z));
    }
  }

  // ---------- el cerramiento ----------
  // el frente: los lados cuya normal de afuera mira al norte (la avenida) y los que dan al Cuarto Redondel
  let area = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; }
  const sgn = area > 0 ? 1 : -1; // con z hacia el sur, área positiva = sentido horario visto desde arriba
  // las entradas: nodos de OSM con puerta o entrada sobre el contorno, y calles de carros que lo cruzan
  const segD = (x, z, a, b) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), a[0] + dx * t, a[1] + dz * t];
  };
  const onRing = (x, z) => {
    let best = null;
    for (let i = 0; i < ring.length; i++) {
      const [d, px, pz] = segD(x, z, ring[i], ring[(i + 1) % ring.length]);
      if (!best || d < best.d) best = { d, x: px, z: pz };
    }
    return best;
  };
  const raw = [];
  for (const n of nodes.values()) {
    const t = n.tags;
    if (!t || !/^(gate|entrance|lift_gate|sliding_gate|swing_gate)$/.test(t.barrier || '')) continue;
    const [x, z] = proj(n.lat, n.lon);
    const q = onRing(x, z);
    if (q && q.d < 6) raw.push({ x: q.x, z: q.z, w: 3.4, car: t.barrier !== 'entrance' || !!t.motor_vehicle });
  }
  for (const s of roadSegs) {
    if (!s.drive || s.bridge) continue;
    const ia = inCampus(s.a[0], s.a[1]), ib = inCampus(s.b[0], s.b[1]);
    if (ia === ib) continue;
    // el cruce con el contorno
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const d1x = s.b[0] - s.a[0], d1z = s.b[1] - s.a[1], d2x = q[0] - p[0], d2z = q[1] - p[1];
      const den = d1x * d2z - d1z * d2x;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((p[0] - s.a[0]) * d2z - (p[1] - s.a[1]) * d2x) / den, u = ((p[0] - s.a[0]) * d1z - (p[1] - s.a[1]) * d1x) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      raw.push({ x: s.a[0] + d1x * t, z: s.a[1] + d1z * t, w: Math.max(5, s.w + 1.5), car: true });
    }
  }
  // las entradas que quedan a menos de 14 m se juntan en una sola
  const gates = [];
  for (const g of raw) {
    const o = gates.find((q) => Math.hypot(q.x - g.x, q.z - g.z) < 14);
    if (!o) { gates.push({ ...g, n: 1, x0: g.x, z0: g.z, x1: g.x, z1: g.z }); continue; }
    o.x0 = Math.min(o.x0, g.x); o.x1 = Math.max(o.x1, g.x); o.z0 = Math.min(o.z0, g.z); o.z1 = Math.max(o.z1, g.z);
    o.x = (o.x0 + o.x1) / 2; o.z = (o.z0 + o.z1) / 2; o.car = o.car || g.car; o.w = Math.max(o.w, g.w); o.n++;
  }
  for (const g of gates) { const sp = Math.hypot(g.x1 - g.x0, g.z1 - g.z0); g.w = Math.min(18, Math.max(g.w, sp + (g.car ? 7 : 3))); if (g.car) g.w = Math.max(g.w, 7); }
  // los tramos del cerramiento: [x1, z1, x2, z2] en reja (frente) o pared (lo demás), sin las entradas
  H.reja = []; H.pared = []; H.gates = [];
  // (solo la franja norte: el contorno hace un quiebre en el costado oeste que también mira al noroeste)
  const zTop = Math.min(...ring.map((p) => p[1]));
  const isFront = (mx, mz, nx, nz) => nz < -0.3 && mz < zTop + 50;
  let lenR = 0, lenP = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.3) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    // normal hacia afuera
    let nx = -uz * sgn, nz = ux * sgn;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    if (inCampus(mx + nx * 0.8, mz + nz * 0.8)) { nx = -nx; nz = -nz; }
    const front = isFront(mx, mz, nx, nz);
    // los cortes de las entradas sobre este lado
    const cuts = [];
    for (const g of gates) {
      const [d] = segD(g.x, g.z, a, b);
      if (d > 3) continue;
      const s = (g.x - a[0]) * ux + (g.z - a[1]) * uz;
      cuts.push([s - g.w / 2, s + g.w / 2]);
    }
    cuts.sort((p, q) => p[0] - q[0]);
    let s0 = 0;
    const push = (s1) => {
      if (s1 - s0 < 0.4) return;
      const seg = [r1(a[0] + ux * s0), r1(a[1] + uz * s0), r1(a[0] + ux * s1), r1(a[1] + uz * s1)];
      if (front) { H.reja.push(...seg); lenR += s1 - s0; } else { H.pared.push(...seg); lenP += s1 - s0; }
    };
    for (const [c0, c1] of cuts) { push(Math.min(L, c0)); s0 = Math.max(s0, c1); }
    push(L);
  }
  // las entradas, mirando hacia afuera
  for (const g of gates) {
    const q = onRing(g.x, g.z);
    // la normal de afuera: el promedio de los lados a menos de 6 m, cada uno por su largo y orientado hacia afuera
    let ox = 0, oz = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], [d, px, pz] = segD(q.x, q.z, a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d > 6 || L < 0.1) continue;
      let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      if (inCampus(px + nx * 0.8, pz + nz * 0.8)) { nx = -nx; nz = -nz; }
      ox += nx * Math.min(L, 12); oz += nz * Math.min(L, 12);
    }
    { const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l; }
    H.gates.push({ x: r1(q.x), z: r1(q.z), ox: R2(ox), oz: R2(oz), w: r1(g.w), car: g.car, front: isFront(q.x, q.z, ox, oz) });
  }
  // la entrada principal: la más ancha del frente
  const main = H.gates.filter((g) => g.front).sort((p, q) => q.w - p.w)[0] || H.gates[0];
  if (main) main.main = true;
  else notes.push('humboldt: sin entradas en el contorno');
  notes.push(`humboldt: ${H.blds.length} edificios, reja ${Math.round(lenR)} m, pared ${Math.round(lenP)} m, ${H.gates.length} entradas, ${H.arb.length / 2} árboles`);

  // ---------- puntos para ?en= ----------
  // en la calle de carros más cercana a un punto, fuera del campus
  const nearRoad = (x, z, max = 160) => {
    let best = null;
    for (const s of roadSegs) {
      if (!s.drive || s.bridge || /service/.test(s.type)) continue;
      if (Math.abs(s.a[0] - x) > max || Math.abs(s.a[1] - z) > max) continue;
      const [d, px, pz] = segD(x, z, s.a, s.b);
      if (inCampus(px, pz)) continue;
      if (!best || d < best.d) best = { d, x: px, z: pz };
    }
    return best;
  };
  H.spots = {};
  const spot = (keys, x, z) => { const q = nearRoad(x, z); if (q) for (const k of keys) H.spots[k] = { x: r1(q.x), z: r1(q.z) }; else notes.push('humboldt: sin calle para ' + keys[0]); };
  if (main) spot(['humboldtsamborondon', 'colegioalemansamborondon', 'humboldtceleste', 'colegiohumboldtsamborondon'], main.x + main.ox * 10, main.z + main.oz * 10);
  { const [x, z] = W(116, 300); spot(['kinderhumboldt', 'kindergartenhumboldt'], x, z); }
  { const [x, z] = W(1095, 441); spot(['canchahumboldt', 'canchafifahumboldt', 'pistahumboldt'], x, z); }
  return { H, notes };
}
