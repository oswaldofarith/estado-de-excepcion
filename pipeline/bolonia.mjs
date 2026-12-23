// La Rioja por dentro: la Etapa Bolonia a detalle desde su croquis, y las casas de La Rioja en todas sus etapas.
// Bolonia: los solares del croquis que mandó Oswaldo (pipeline/bolonia-plano.json, ya encajado sobre el mapa), cada
// uno con su casa de dos pisos con retiro y jardín al frente; el parque triangular con la casa club, la piscina y la
// canchita; la franja verde diagonal. Las calles siguen siendo las de OSM, que coinciden con las del croquis.
// Las demás etapas de La Rioja: sus casas de relleno toman los colores de La Rioja y una de las fachadas de las fotos.
// Lo llama build-chunks.mjs al final del relleno y devuelve lo que va en places.aurora.rioja (src/riojafach.js):
// fach de ocho en ocho [frente A (x, z), frente B (x, z), fondo con signo, alto, modelo, color].
import { readFileSync } from 'node:fs';

const P = JSON.parse(readFileSync(new URL('./bolonia-plano.json', import.meta.url), 'utf8'));
const CHUNK = 200;
// los colores de las casas de las fotos: amarillo, crema, beige, durazno y arena; el techo de teja
export const RIOJA_WALLS = ['#e8c66a', '#efe3c4', '#e6d3ad', '#e7b98f', '#eadbb8', '#f0e6cc', '#dfc79a', '#ebcf8a'];
const ROOF = '#a4513a';
// la casa de la foto de Oswaldo (frente al club): verde salvia, con su propia fachada (modelo 4 de src/riojafach.js)
export const CASA_FOTO = [-5549.8, -15190.1], SALVIA = '#c8c49f';
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

export function rioja({ rings, chunks, roadSegs, pointInRing, r1, flat, water = [] }) {
  const out = { fach: [], bolonia: null, notes: [], quitados: 0 };
  const getChunk = (x, z) => {
    const k = `${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`;
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { roads: [], buildings: [], areas: [], trees: [] }));
    return c;
  };
  const near = (x0, z0, x1, z1) => roadSegs.filter((r) => !r.bridge && Math.max(r.a[0], r.b[0]) > x0 - 40 && Math.min(r.a[0], r.b[0]) < x1 + 40 &&
    Math.max(r.a[1], r.b[1]) > z0 - 40 && Math.min(r.a[1], r.b[1]) < z1 + 40);
  const roadDist = (segs) => (x, z) => {
    let m = Infinity;
    for (const r of segs) {
      const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / L2));
      m = Math.min(m, Math.hypot(x - r.a[0] - dx * t, z - r.a[1] - dz * t) - (r.w || 6) / 2);
    }
    return m;
  };
  const bbox = (ring) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
    return [x0, z0, x1, z1];
  };

  // ---------- Bolonia ----------
  const B = rings.find((E) => E.key === 'bolonia');
  if (B) {
    const ring = B.ring, inB = (x, z) => pointInRing(x, z, ring);
    const [x0, z0, x1, z1] = bbox(ring);
    const roadD = roadDist(near(x0, z0, x1, z1).filter((r) => r.drive));
    const park = P.park, strip = P.strip, club = P.club, court = P.court;
    // el lago (el agua de OSM cerca de Bolonia, en pares)
    const lagos = water.map((w) => { const r = []; for (let i = 0; i + 1 < w.p.length; i += 2) r.push([w.p[i], w.p[i + 1]]); return r; })
      .filter((r) => r.length > 2 && r.some(([x, z]) => x > x0 - 50 && x < x1 + 50 && z > z0 - 50 && z < z1 + 50));
    const inWater = (x, z) => lagos.some((w) => pointInRing(x, z, w));
    // fuera las casas de relleno de Bolonia
    for (const c of chunks.values()) {
      const keep = c.buildings.filter((b) => {
        if (!b.g) return true;
        let x = 0, z = 0; const n = b.p.length / 2;
        for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
        return !inB(x / n, z / n);
      });
      out.quitados += c.buildings.length - keep.length;
      c.buildings = keep;
    }
    // los solares: [A, B, C, D] con A→B el frente
    const lots = [], houses = [];
    const segD = ([x, z], a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
    let foto = -1, fotoD = 4;
    P.lots.forEach((q, i) => { const d = segD(CASA_FOTO, [q[0], q[1]], [q[2], q[3]]); if (d < fotoD) { fotoD = d; foto = i; } });
    P.lots.forEach((q, i) => {
      const Q = [[q[0], q[1]], [q[2], q[3]], [q[4], q[5]], [q[6], q[7]]];
      const cx = (Q[0][0] + Q[2][0]) / 2, cz = (Q[0][1] + Q[2][1]) / 2;
      if (!inB(cx, cz) || inWater(cx, cz) || pointInRing(cx, cz, park) || pointInRing(cx, cz, strip)) return;
      const [A, Bq] = Q, W = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
      const ux = (Bq[0] - A[0]) / W, uz = (Bq[1] - A[1]) / W;
      let nx = -uz, nz = ux, sg = 1;
      if ((cx - A[0]) * nx + (cz - A[1]) * nz < 0) { nx = -nx; nz = -nz; sg = -1; }
      let D = 0;
      for (const [x, z] of Q) D = Math.max(D, (x - A[0]) * nx + (z - A[1]) * nz);
      if (W < 4.5 || D < 9) return;
      const F = (u, v) => [A[0] + ux * u + nx * v, A[1] + uz * u + nz * v];
      const sf = Math.min(3.2, D * 0.22), dd = Math.min(D - sf - 1.5, 10.5);
      const u0 = 0.35, u1 = W - 0.35;
      const rect = [F(u0, sf), F(u1, sf), F(u1, sf + dd), F(u0, sf + dd)];
      if (!rect.every(([x, z]) => inB(x, z) && roadD(x, z) > 0.4 && !inWater(x, z))) return;
      const h = 6.6, isF = i === foto, fm = isF ? 4 : Math.floor(hash(i, 1) * 4), ci = Math.floor(hash(i, 2) * RIOJA_WALLS.length), col = isF ? SALVIA : RIOJA_WALLS[ci];
      houses.push([rect, h, col]);
      const fa = F(u0, sf), fb = F(u1, sf);
      out.fach.push(r1(fa[0]), r1(fa[1]), r1(fb[0]), r1(fb[1]), r1(dd * sg), h, fm, ci);
      // [frente A, frente B, fondo con signo, retiro]: el jardín y el murito del frente
      // (la casa de la foto trae su propio frente: el retiro va negativo y riojaJardines lo salta)
      lots.push(r1(A[0]), r1(A[1]), r1(Bq[0]), r1(Bq[1]), r1(D * sg), r1(isF ? -sf : sf));
    });
    const trees = new Set();
    for (const [r, h, col] of houses) {
      const c = getChunk(r[0][0], r[0][1]);
      c.buildings.push({ h, c: col, rc: ROOF, p: flat(r) });
      trees.add(c);
    }
    // las áreas verdes del croquis
    for (const [poly, name] of [[park, 'Parque de Bolonia'], [strip, 'Área verde de Bolonia']]) {
      const [px, pz] = poly.reduce((a, [x, z]) => [a[0] + x / poly.length, a[1] + z / poly.length], [0, 0]);
      getChunk(px, pz).areas.push({ k: 'park', p: flat(poly), n: name, o: 2, m: 1 });
      trees.add(getChunk(px, pz));
    }
    // árboles del relleno que caerían en una casa, en la casa club o en la cancha
    for (const c of trees) {
      if (!c.trees || !c.trees.length) continue;
      const keep = [];
      for (let i = 0; i < c.trees.length; i += 2) {
        const x = c.trees[i], z = c.trees[i + 1];
        if (!houses.some(([r]) => pointInRing(x, z, r)) && !pointInRing(x, z, P.reja) && !pointInRing(x, z, P.parquecito)) keep.push(x, z);
      }
      c.trees = keep;
    }
    const R = (p) => p.map(([x, z]) => [r1(x), r1(z)]);
    // el club social (de la foto satelital): la reja, la casa club, las piscinas, las canchas, y el parquecito de abajo
    out.bolonia = { lots, park: R(park), strip: R(strip), club: R(club), pool: R(P.pool), pool2: R(P.pool2), court: R(court), garita: P.garita };
    for (const k of ['reja', 'pool3', 'futbol', 'arboles', 'sombrillas', 'parquecito']) out.bolonia[k] = R(P[k]);
    if (houses.length < P.lots.length * 0.85) out.notes.push(`Bolonia: solo ${houses.length} de ${P.lots.length} solares con casa`);
    out.casas = houses.length;
    if (foto < 0) out.notes.push('Bolonia: no encontré el solar de la casa de la foto');
  } else out.notes.push('sin contorno: Bolonia');

  // ---------- las demás etapas de La Rioja: colores y fachadas en las casas de relleno ----------
  let relleno = 0;
  for (const E of rings) {
    if (E.urb !== 'lr' || E.key === 'bolonia') continue;
    const [x0, z0, x1, z1] = bbox(E.ring), roadD = roadDist(near(x0, z0, x1, z1));
    for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) for (let cz = Math.floor(z0 / CHUNK); cz <= Math.floor(z1 / CHUNK); cz++) {
      const c = chunks.get(`${cx}_${cz}`);
      if (!c) continue;
      for (const b of c.buildings) {
        if (b.g !== 1 || b.h > 7.6 || b.p.length !== 8 || b.s) continue;
        const Q = [[b.p[0], b.p[1]], [b.p[2], b.p[3]], [b.p[4], b.p[5]], [b.p[6], b.p[7]]];
        const mx = (Q[0][0] + Q[2][0]) / 2, mz = (Q[0][1] + Q[2][1]) / 2;
        if (!pointInRing(mx, mz, E.ring) || (B && pointInRing(mx, mz, B.ring))) continue;
        let fi = 0, fd = Infinity;
        for (let k = 0; k < 4; k++) { const d = roadD((Q[k][0] + Q[(k + 1) % 4][0]) / 2, (Q[k][1] + Q[(k + 1) % 4][1]) / 2); if (d < fd) { fd = d; fi = k; } }
        if (fd > 14) continue;
        const A = Q[fi], Bq = Q[(fi + 1) % 4], W = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
        if (W < 5.5) continue;
        let nx = -(Bq[1] - A[1]) / W, nz = (Bq[0] - A[0]) / W, sg = 1;
        if ((mx - A[0]) * nx + (mz - A[1]) * nz < 0) { nx = -nx; nz = -nz; sg = -1; }
        let D = 0;
        for (const [x, z] of Q) D = Math.max(D, (x - A[0]) * nx + (z - A[1]) * nz);
        const hs = Math.sin(mx * 12.9898 + mz * 78.233) * 43758.5453, t = hs - Math.floor(hs);
        const ci = Math.floor(t * 997) % RIOJA_WALLS.length;
        b.c = RIOJA_WALLS[ci]; b.rc = ROOF;
        out.fach.push(A[0], A[1], Bq[0], Bq[1], r1(D * sg), b.h, Math.floor(t * 4), ci);
        relleno++;
      }
    }
  }
  out.relleno = relleno;
  return out;
}
