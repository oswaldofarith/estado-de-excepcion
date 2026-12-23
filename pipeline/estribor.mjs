// Estribor (Isla Celeste) por dentro, desde el plano de lotización de la urbanización (pipeline/estribor-plano.json):
// los solares con sus casas, el Área Social con su edificio y las piscinas, el área verde que baja hacia el río con
// los parqueaderos, y el Parque Oasis con la casa de al lado (pipeline/estribor-oasis.json, desde la foto aérea). Lo llama celeste.mjs con el contorno de Estribor que trae OpenStreetMap.
//
// OSM tiene las calles y las piscinas, pero ninguna casa: el relleno de build-chunks pone casas genéricas a lo largo
// de las calles. Aquí se quitan y en cada solar del plano va una casa de uno de cuatro tipos (diseño propio del juego,
// el plano no trae modelos de casa). Las casas son edificios de los chunks: el juego les pone fachada, ventanas y
// techo a cuatro aguas como al resto de Samborondón. El jardín del frente, el muro bajo, la entrada del carro y los
// árboles de cada solar los arma src/celeste.js al acercarse.
import { readFileSync } from 'node:fs';

// los tipos de casa (el número va en places.celeste.estribor.lots)
//  0 · A: dos plantas, compacta
//  1 · B: dos plantas con el garaje de una planta adelante
//  2 · C: una planta, ancha (solares de 12 m o más)
//  3 · D: villa de dos plantas con un ala de una planta (solares de 15 m o más)
export const TIPOS = ['A', 'B', 'C', 'D'];
const WALLS = ['#f4f1ea', '#efe9dd', '#e9e2d3', '#f2efe9', '#e4ddd0', '#ebe4d6', '#dcd6cb', '#f0e6d2', '#e6e8e6', '#ece3cf'];
const ROOF = '#9a8f80';
const FLOOR = 3.2;

const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

export function estribor({ ring, babor, chunks, roadSegs, pointInRing, r1, flat, water = [] }) {
  const P = JSON.parse(readFileSync(new URL('./estribor-plano.json', import.meta.url), 'utf8'));
  const [ar, ai] = P.xf.a, [br, bi] = P.xf.b;
  const W = ([x, y]) => [ar * x - ai * y + br, ai * x + ar * y + bi];
  const out = { lots: [], notes: [], casas: 0, quitados: 0 };
  const CHUNK = 200;
  const getChunk = (x, z) => {
    const k = `${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`;
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { roads: [], buildings: [], areas: [], trees: [] }));
    return c;
  };
  const inRing = (x, z) => pointInRing(x, z, ring);

  // calles de carros cerca de Estribor
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const segs = roadSegs.filter((s) => s.drive && Math.max(s.a[0], s.b[0]) > x0 - 60 && Math.min(s.a[0], s.b[0]) < x1 + 60 &&
    Math.max(s.a[1], s.b[1]) > z0 - 60 && Math.min(s.a[1], s.b[1]) < z1 + 60);
  const roadD = (x, z) => {
    let m = Infinity;
    for (const s of segs) {
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / L2));
      m = Math.min(m, Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) - (s.w || 7) / 2);
    }
    return m;
  };

  // ---------- las zonas comunes ----------
  const shrink = (r, m) => {
    let cx = 0, cz = 0; for (const [x, z] of r) { cx += x / r.length; cz += z / r.length; }
    return r.map(([x, z]) => { const d = Math.hypot(x - cx, z - cz) || 1; return [x - ((x - cx) / d) * m, z - ((z - cz) / d) * m]; });
  };
  const social = shrink(P.social.map(W), 3);
  const oasis = P.oasis.map(W);
  const m11 = P.manzana11Contorno.map(W);
  out.social = flat(social);
  out.oasis = flat(oasis);
  out.m11 = flat(m11);
  out.parq = P.parqueos.map((s) => flat(s.map(W)));
  out.camino = flat(P.caminoOasis.map(W));
  out.laguna = W(P.lagunaOasis).map(r1);
  out.kiosko = W(P.kioskoOasis).map(r1);
  // el frente del Área Social: hacia abajo en el plano (hacia el redondel del centro de Estribor)
  { const l = Math.hypot(ar, ai); out.sfront = [r1(-ai / l * 100) / 100, r1(ar / l * 100) / 100]; }
  // las piscinas de OSM que caen en el Área Social
  out.pools = water.filter((w) => { let x = 0, z = 0; const n = w.p.length / 2; for (let i = 0; i < w.p.length; i += 2) { x += w.p[i] / n; z += w.p[i + 1] / n; } return n < 200 && pointInRing(x, z, social); }).map((w) => w.p);
  // cada zona verde va pintada de parque en el mapa y en el suelo
  const parkArea = (poly, name) => {
    let cx = 0, cz = 0; for (const [x, z] of poly) { cx += x / poly.length; cz += z / poly.length; }
    const fp = flat(poly), main = `${Math.floor(cx / CHUNK)}_${Math.floor(cz / CHUNK)}`;
    let ox0 = Infinity, oz0 = Infinity, ox1 = -Infinity, oz1 = -Infinity;
    for (const [x, z] of poly) { ox0 = Math.min(ox0, x); ox1 = Math.max(ox1, x); oz0 = Math.min(oz0, z); oz1 = Math.max(oz1, z); }
    for (let i = Math.floor(ox0 / CHUNK); i <= Math.floor(ox1 / CHUNK); i++) for (let j = Math.floor(oz0 / CHUNK); j <= Math.floor(oz1 / CHUNK); j++) {
      const k = `${i}_${j}`;
      if (!chunks.has(k)) chunks.set(k, { roads: [], buildings: [], areas: [], trees: [] });
      chunks.get(k).areas.push({ k: 'park', p: fp, n: name, o: 2, m: k === main ? 1 : undefined });
    }
  };
  // la mancha verde del norte del plano: antes se tomó por el Oasis; queda como área verde junto al río
  parkArea(oasis, 'Área verde de Estribor');

  // ---------- el Parque Oasis, desde la foto aérea (pipeline/estribor-oasis.json) ----------
  // entre el parterre de los ficus y el malecón, al sur de Estribor; y la casa de los dos solares de al lado
  const OA = JSON.parse(readFileSync(new URL('./estribor-oasis.json', import.meta.url), 'utf8'));
  const Wp = ([px, py]) => [OA.xf.x0 + OA.xf.k * px, OA.xf.z0 + OA.xf.k * py];
  const pts = (a) => flat(a.map((q) => Wp(q).map(r1)));
  const parque = OA.parque.map(Wp);
  parkArea(parque, 'Parque Oasis');
  // el parterre de los ficus: la isla entre las dos calles del frente, recortada hasta el bordillo (media calle + filo),
  // y los ficus en dos filas alternadas sobre el césped, con el tronco siempre dentro del verde
  const inset = (P, d) => {
    let A = 0; for (let i = 0; i < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length]; A += ax * bz - bx * az; }
    const s = A > 0 ? 1 : -1;
    const L = P.map(([ax, az], i) => { const [bx, bz] = P[(i + 1) % P.length], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); return [ax - (dz / l) * s * d, az + (dx / l) * s * d, dx, dz]; });
    return L.map((q, i) => {
      const [px, pz, dx, dz] = L[(i + L.length - 1) % L.length], [qx, qz, ex, ez] = q;
      const t = ((qx - px) * -ez - (qz - pz) * -ex) / (dx * -ez - dz * -ex);
      return [px + dx * t, pz + dz * t];
    });
  };
  const PT = OA.parterre, parterre = inset(PT.ejes, PT.mediaCalle);
  parkArea(parterre, 'Parterre de los ficus');
  const ficusP = [];
  {
    // el lomo de la isla: del medio del lado oeste al medio del lado este
    const [a, b, c, d] = parterre, w0 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], w1 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const dx = w1[0] - w0[0], dz = w1[1] - w0[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const inner = inset(parterre, 1.3), n = Math.max(2, Math.round((L - 5) / 4.4));
    for (let k = 0; k <= n; k++) {
      const t = 2.5 + ((L - 5) * k) / n, off = k % 2 ? 1.9 : -1.9;
      let x = w0[0] + ux * t - uz * off, z = w0[1] + uz * t + ux * off;
      if (!pointInRing(x, z, inner)) { x = w0[0] + ux * t; z = w0[1] + uz * t; }
      if (pointInRing(x, z, inner)) ficusP.push([x, z]);
    }
  }
  const G = OA.glorieta;
  out.parque = {
    p: flat(parque.map((q) => q.map(r1))), sen: OA.senderos.map(pts), jard: pts(OA.jardineras), juegos: Wp(OA.juegos).map(r1),
    glo: [...Wp(G.c).map(r1), G.a, G.L, G.D], palmas: pts(OA.palmas), olivos: pts(OA.olivos), ficus: flat(ficusP.map((q) => q.map(r1))), parterre: flat(parterre.map((q) => q.map(r1))), parq: pts(OA.parqueos),
    guay: OA.guayacanes.flatMap(([px, py, f]) => [...Wp([px, py]).map(r1), f]),
  };
  // la casa: o es el filo del frente del techo, u va a lo largo del frente (hacia el garaje, al este), v hacia el fondo
  const [hox, hoz] = Wp(OA.casa.o), [hux, huz] = OA.casa.u, hvx = -huz, hvz = hux;
  const HF = (u, v) => [hox + hux * u + hvx * v, hoz + huz * u + hvz * v];
  const casa = [HF(-8.6, -2), HF(6.8, -2), HF(6.8, 35.2), HF(-8.6, 35.2)];
  out.casa = { o: [r1(hox), r1(hoz)], u: [hux, huz], p: flat(casa.map((q) => q.map(r1))) };
  const nearFicus = (x, z) => ficusP.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 7);

  // la franja entre el muro de Estribor y la orilla de la isla es el malecón: ahí tampoco van casas
  const edgeD = (x, z, r) => {
    let m = Infinity;
    for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return m;
  };
  // (OSM no trae el contorno de la isla: se toma la franja de 45 m por fuera del muro, menos la calle del lado este, que va
  // del Redondel de Estribor al puente y sí tiene casas del lado de Babor)
  const shore = (x, z) => !(babor && pointInRing(x, z, babor)) && !(x > 4985 && z > -12730) && edgeD(x, z, ring) < 45;

  // ---------- fuera las casas de relleno de Estribor y del parque ----------
  for (const c of chunks.values()) {
    const keep = c.buildings.filter((b) => {
      if (!b.g) return true;
      let x = 0, z = 0; const n = b.p.length / 2;
      for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
      x /= n; z /= n;
      return !(inRing(x, z) || pointInRing(x, z, oasis) || pointInRing(x, z, parque) || pointInRing(x, z, casa) || shore(x, z));
    });
    out.quitados += c.buildings.length - keep.length;
    c.buildings = keep;
  }

  // ---------- los solares y sus casas ----------
  const pieces = []; // [anillo, alto, color]
  P.solares.forEach((q, i) => {
    const Q = q.map(W);
    let cx = 0, cz = 0; for (const [x, z] of Q) { cx += x / 4; cz += z / 4; }
    if (!inRing(cx, cz)) return;
    // el frente: el lado más cercano a una calle
    let fi = 0, fd = Infinity;
    for (let k = 0; k < 4; k++) {
      const [ax, az] = Q[k], [bx, bz] = Q[(k + 1) % 4];
      const d = roadD((ax + bx) / 2, (az + bz) / 2);
      if (d < fd) { fd = d; fi = k; }
    }
    const A = Q[fi], B = Q[(fi + 1) % 4];
    const Wd = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const ux = (B[0] - A[0]) / Wd, uz = (B[1] - A[1]) / Wd;
    // hacia adentro del solar
    let nx = -uz, nz = ux, sg = 1;
    if ((cx - A[0]) * nx + (cz - A[1]) * nz < 0) { nx = -nx; nz = -nz; sg = -1; }
    let D = 0;
    for (const [x, z] of Q) D = Math.max(D, (x - A[0]) * nx + (z - A[1]) * nz);
    if (Wd < 6 || D < 12) return;
    // del solar al mundo: u a lo largo del frente, v hacia el fondo
    const F = (u, v) => [A[0] + ux * u + nx * v, A[1] + uz * u + nz * v];
    const rect = (u0, u1, v0, v1) => [F(u0, v0), F(u1, v0), F(u1, v1), F(u0, v1)];
    const sf = Math.min(5, D * 0.22), back = Math.min(D - sf - 2.5, 15);
    const wide = Wd >= 12, villa = Wd >= 15 && D >= 24;
    const h = hash(i, 1);
    const t = villa ? (h < 0.6 ? 3 : 2) : wide ? (h < 0.55 ? 2 : 0) : (h < 0.5 ? 0 : 1);
    const col = WALLS[Math.floor(hash(i, 2) * WALLS.length)];
    const two = 2 * FLOOR + 1, one = FLOOR + 1;
    const sm = Wd > 11 ? 1.6 : 1; // margen a los lados
    // la entrada del carro: del lado del garaje (B), del ala (D) o al azar; dl = 1 si va del lado de u pequeño
    let dl = hash(i, 4) < 0.5 ? 1 : 0;
    let parts;
    let mv;
    if (t === 0) parts = [[rect(...(mv = [sm, Wd - sm, sf, sf + back])), two]];
    else if (t === 1) {
      // el garaje adelante a un lado (losa plana) y la casa detrás, más alta
      const gw = Math.min(3.6, (Wd - 2 * sm) * 0.48), s = hash(i, 3) < 0.5;
      const gu0 = s ? sm : Wd - sm - gw;
      dl = s ? 1 : 0;
      parts = [[rect(gu0, gu0 + gw, sf - 1, sf + 5), one], [rect(...(mv = [sm, Wd - sm, sf + 5, sf + Math.max(back, 11)])), two]];
    } else if (t === 2) parts = [[rect(...(mv = [sm, Wd - sm, sf, sf + Math.min(back, 13)])), one + 0.4]];
    else {
      const s = hash(i, 3) < 0.5, cut = Wd * 0.6;
      const main = s ? [sm + 0.5, cut] : [Wd - cut, Wd - sm - 0.5];
      const wing = s ? [cut, Wd - sm - 0.5] : [sm + 0.5, Wd - cut];
      dl = s ? 0 : 1;
      parts = [[rect(...(mv = [main[0], main[1], sf + 1, sf + Math.min(back, 15)])), two], [rect(wing[0], wing[1], sf + 3, sf + Math.min(back, 11)), one]];
    }
    // cada pieza tiene que quedar dentro de Estribor y fuera de la calle
    const ok = (r) => r.every(([x, z]) => inRing(x, z) && roadD(x, z) > 0.8 && !pointInRing(x, z, parque) && !pointInRing(x, z, casa));
    if (!ok(parts[0][0])) return;
    if ([...casa, HF(-1, 16)].some(([x, z]) => pointInRing(x, z, parts[0][0]))) return;
    const n0 = parts.length;
    parts = parts.filter((p) => ok(p[0]));
    // la fachada (uno de los seis modelos de Ciudad Celeste) va en el volumen principal: [modelo, u0, u1, v0, v1, alto]
    const mh = t === 2 ? one + 0.4 : two, fach = parts.length === n0 ? [Math.floor(hash(i, 6) * 6), ...mv.map(r1), r1(mh)] : [-1];
    for (const [r, hh] of parts) pieces.push([r, hh, col]);
    // [frente A (x, z), frente B (x, z), fondo con signo (+: el fondo va a la izquierda de A→B), tipo, retiro, entrada]
    out.lots.push([r1(A[0]), r1(A[1]), r1(B[0]), r1(B[1]), r1(D * sg), t, r1(sf), dl, ...fach]);
  });

  // árboles del relleno que caerían dentro de una casa
  const tree = new Set();
  for (const [r, hh, col] of pieces) {
    let x = 0, z = 0; for (const [a, b] of r) { x += a / 4; z += b / 4; }
    const c = getChunk(x, z);
    c.buildings.push({ h: r1(hh), c: col, rc: ROOF, p: flat(r) });
    tree.add(c);
    out.casas++;
  }
  // (y los del Parque Oasis, la casa y el parterre, que llevan sus propios árboles)
  for (const [x, z] of [...parque, ...casa, ...ficusP]) tree.add(getChunk(x, z));
  for (const c of tree) {
    if (!c.trees || !c.trees.length) continue;
    const keep = [];
    for (let i = 0; i < c.trees.length; i += 2) {
      const x = c.trees[i], z = c.trees[i + 1];
      if (!pieces.some(([r]) => pointInRing(x, z, r)) && !pointInRing(x, z, parque) && !pointInRing(x, z, casa) && !nearFicus(x, z) && !pointInRing(x, z, parterre)) keep.push(x, z);
    }
    c.trees = keep;
  }
  const n = out.lots.length;
  if (n < P.solares.length * 0.85) out.notes.push(`solo ${n} de ${P.solares.length} solares con casa`);
  return out;
}
