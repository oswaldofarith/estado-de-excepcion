// Las franjas verdes de afuera de las urbanizaciones cerradas de Samborondón: entre la vereda de la calle pública
// y el muro de la urbanización va césped con árboles, que solo se corta en las salidas (de carros y peatonales) y
// en las garitas. Sin esto, esa franja quedaba del color del suelo base (un beige grisáceo), porque OpenStreetMap
// no la dibuja como área verde.
//
// Para cada tramo de muro (places.mocoli y places.celeste: el contorno de cada etapa, ya cortado en sus
// aberturas) se mira hacia afuera: si a pocos metros corre una calle pública, la franja va del muro al borde de
// su vereda. No se pone donde hay un edificio, un parqueo, una plaza, agua, el lote de un lugar hecho a mano u
// otra urbanización pegada, ni donde el espacio es tan ancho que ya no es una franja. Los árboles van en fila,
// lejos de las portadas para no tapar la garita ni el letrero.
//
// Lee public/data/places.json y public/data/regions/*.json y escribe public/data/franjas.json:
//   { v, n, chunks: { "i_j": { g: [[ix, iz, ox, oz, …], …], t: [x, z, …], x: [x, z, …] } } }
// g: cintas (pares punto del muro / punto de la vereda); t: árboles; x: casas de relleno (inventadas por el juego,
// no de OpenStreetMap) que caían entre el muro y la vereda de una avenida y tapaban la franja: no se levantan.
// Lo dibuja src/franjas.js.
// Uso: node pipeline/franjas.mjs   (va en «npm run data:build», después de build-chunks.mjs: si cambian los muros o
// las calles hay que volver a correrlo; pipeline/smoke-franjas.mjs avisa si el archivo quedó viejo)
import fs from 'node:fs';
import { ZONAS, colocada, piezas } from '../src/garitas.js';

const DATA = new URL('../public/data/', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, DATA), 'utf8'));

const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const SIDEWALK = 1.7; // la vereda que world.js dibuja a cada lado de la calzada
const STEP = 2.5; // largo de cada pedazo de muro que se mide
const MAX_W = 24; // más ancho que esto ya no es una franja (lote, parqueo, terreno)
const MIN_W = 0.9;
const REACH = 34; // hasta dónde se busca la calle desde el muro
const TREE_GAP = 9.5;
const AVENIDA = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;
const R1 = (v) => Math.round(v * 10) / 10;

// ---------- geometría ----------
const pip = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
const segDist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
// ¿se cruzan los segmentos p→q y a→b? devuelve t sobre p→q o -1
const cross = (px, pz, qx, qz, ax, az, bx, bz) => {
  const rx = qx - px, rz = qz - pz, sx = bx - ax, sz = bz - az, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return -1;
  const t = ((ax - px) * sz - (az - pz) * sx) / den, u = ((ax - px) * rz - (az - pz) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
};
const bbox = (p) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return [x0, z0, x1, z1];
};

// rejilla de 60 m para buscar segmentos y polígonos cercanos
class Grid {
  constructor(cs = 60) { this.cs = cs; this.m = new Map(); }
  put(x0, z0, x1, z1, v) {
    const c = this.cs;
    for (let i = Math.floor(Math.min(x0, x1) / c); i <= Math.floor(Math.max(x0, x1) / c); i++)
      for (let j = Math.floor(Math.min(z0, z1) / c); j <= Math.floor(Math.max(z0, z1) / c); j++) {
        const k = i + '_' + j; let a = this.m.get(k); if (!a) this.m.set(k, (a = [])); a.push(v);
      }
  }
  near(x0, z0, x1, z1, out = new Set()) {
    const c = this.cs;
    for (let i = Math.floor(Math.min(x0, x1) / c); i <= Math.floor(Math.max(x0, x1) / c); i++)
      for (let j = Math.floor(Math.min(z0, z1) / c); j <= Math.floor(Math.max(z0, z1) / c); j++) {
        const a = this.m.get(i + '_' + j); if (a) for (const v of a) out.add(v);
      }
    return out;
  }
}

export function franjas({ log = () => {}, write = true } = {}) {
  const places = read('places.json'), manifest = read('manifest.json');
  const C = manifest.chunk || 200, RG = manifest.region || 4;

  // ---------- las urbanizaciones: contorno, muro y portadas ----------
  const urbs = [];
  const take = (S, gates) => {
    if (!S || !S.etapas) return;
    const by = new Map();
    for (const G of gates || []) { if (!by.has(G.key)) by.set(G.key, []); by.get(G.key).push(G); }
    for (const e of S.etapas) if (e.p && e.w && e.w.length >= 4) urbs.push({ key: e.key, p: e.p, w: e.w, gates: by.get(e.key) || [], bb: bbox(e.p) });
  };
  take(places.mocoli, places.mocoli && places.mocoli.gates);
  take(places.celeste, places.celeste && places.celeste.egates);
  // las portadas de todas: la salida de la urbanización de al lado también corta la franja
  const gateGrid = new Grid();
  for (const G of [...((places.mocoli && places.mocoli.gates) || []), ...((places.celeste && places.celeste.egates) || [])]) gateGrid.put(G.x - 30, G.z - 30, G.x + 30, G.z + 30, G);
  const gatesNear = (x, z) => gateGrid.near(x, z, x, z);
  // las piezas de cada portada, ya acomodada (src/garitas.js): el letrero o la garita pueden quedar en la franja
  const piezaGrid = new Grid();
  for (const z of ['mocoli', 'celeste']) {
    const S = places[z], { g, est } = ZONAS[z], E = new Map(((S && S.etapas) || []).map((e) => [e.key, e]));
    for (const G of (S && S[g]) || []) {
      const Q = colocada(G);
      for (const q of piezas(est(E.get(G.key) || {}, G), Q)) {
        if (q.k === 'isla') continue;
        const x = Q.x - Q.oz * q.u + Q.ox * q.v, y = Q.z + Q.ox * q.u + Q.oz * q.v, r = q.L / 2 + q.W / 2 + 2;
        piezaGrid.put(x - r, y - r, x + r, y + r, { Q, q });
      }
    }
  }
  const tapaPieza = (x, z) => [...piezaGrid.near(x, z, x, z)].some(({ Q, q }) => {
    const dx = x - Q.x, dz = z - Q.z, u = -dx * Q.oz + dz * Q.ox, v = dx * Q.ox + dz * Q.oz;
    return Math.hypot(Math.max(0, Math.abs(u - q.u) - q.L / 2), Math.max(0, Math.abs(v - q.v) - q.W / 2)) < 1.8;
  });
  // todos los contornos cerrados de la ciudad estorban el paso (dos urbanizaciones pegadas no llevan franja entre ellas)
  const ringGrid = new Grid();
  const rings = [];
  for (const k of Object.keys(places)) {
    const S = places[k];
    if (!S || !Array.isArray(S.etapas)) continue;
    for (const e of S.etapas) if (e.p && e.p.length >= 6) { const r = { p: e.p, key: e.key }; rings.push(r); const b = bbox(e.p); ringGrid.put(b[0], b[1], b[2], b[3], r); }
  }
  // los lotes de los lugares hechos a mano (centros comerciales, colegios): su piso es suyo
  const lots = [];
  for (const k of ['sambo', 'celeste', 'sambonorte', 'nuevosamb']) {
    const L = places[k] && places[k].lots;
    if (L && typeof L === 'object') for (const p of Object.values(L)) if (Array.isArray(p) && typeof p[0] === 'number' && p.length >= 6) lots.push({ p, bb: bbox(p) });
  }

  // ---------- calles, edificios y áreas de las regiones que tocan a las urbanizaciones ----------
  let X0 = Infinity, Z0 = Infinity, X1 = -Infinity, Z1 = -Infinity;
  for (const u of urbs) { X0 = Math.min(X0, u.bb[0]); Z0 = Math.min(Z0, u.bb[1]); X1 = Math.max(X1, u.bb[2]); Z1 = Math.max(Z1, u.bb[3]); }
  const M = REACH + 30;
  const roadGrid = new Grid(), bldGrid = new Grid(), areaGrid = new Grid();
  const seen = new Set();
  const RS = C * RG;
  for (let ri = Math.floor((X0 - M) / RS); ri <= Math.floor((X1 + M) / RS); ri++) for (let rj = Math.floor((Z0 - M) / RS); rj <= Math.floor((Z1 + M) / RS); rj++) {
    const f = new URL(`regions/${ri}_${rj}.json`, DATA);
    if (!fs.existsSync(f)) continue;
    const reg = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const [key, ch] of Object.entries(reg)) {
      for (const r of ch.roads || []) {
        if (!DRIVE.has(r.t) || r.u || r.e || r.b) continue;
        for (let i = 0; i + 3 < r.p.length; i += 2) {
          const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
          const k = ax + ',' + az + ',' + bx + ',' + bz;
          if (seen.has(k)) continue; seen.add(k);
          const s = { ax, az, bx, bz, h: r.w / 2 + SIDEWALK, av: AVENIDA.test(r.t) };
          roadGrid.put(ax - s.h, az - s.h, bx + s.h, bz + s.h, s); roadGrid.put(ax + s.h, az + s.h, bx - s.h, bz - s.h, s);
        }
      }
      for (const b of ch.buildings || []) {
        const bb = bbox(b.p), n = b.p.length / 2;
        let cx = 0, cz = 0;
        for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i] / n; cz += b.p[i + 1] / n; }
        const inside = [...ringGrid.near(cx, cz, cx, cz)].some((r) => pip(r.p, cx, cz));
        bldGrid.put(bb[0], bb[1], bb[2], bb[3], { p: b.p, bb, cx, cz, key, fill: !!b.g && !b.n && !b.k && !inside });
      }
      for (const a of ch.areas || []) { const bb = bbox(a.p); areaGrid.put(bb[0], bb[1], bb[2], bb[3], { p: a.p, bb, k: a.k }); }
    }
  }
  const water = read('water.json').map((w) => ({ p: w.p, bb: bbox(w.p) })).filter((w) => w.bb[2] > X0 - M && w.bb[0] < X1 + M && w.bb[3] > Z0 - M && w.bb[1] < Z1 + M);
  const inAny = (list, x, z) => { for (const a of list) if (x >= a.bb[0] && x <= a.bb[2] && z >= a.bb[1] && z <= a.bb[3] && pip(a.p, x, z)) return a; return null; };

  // desde (x, z) hacia afuera (nx, nz): distancia al borde de la vereda de la primera calle, o 0 si no hay franja
  let lastAv = false; // la última calle que encontró reach() es una avenida
  const reach = (x, z, nx, nz, max = MAX_W) => {
    const ex = x + nx * REACH, ez = z + nz * REACH;
    let best = Infinity, cs = 1, hw = 0;
    lastAv = false;
    for (const s of roadGrid.near(x, z, ex, ez)) {
      const t = cross(x, z, ex, ez, s.ax, s.az, s.bx, s.bz);
      if (t < 0 || t * REACH >= best) continue;
      const L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
      best = t * REACH; cs = Math.abs((nx * -(s.bz - s.az) + nz * (s.bx - s.ax)) / L); hw = s.h; lastAv = s.av;
    }
    if (best === Infinity || cs < 0.35) return 0;
    const w = best - hw / cs;
    if (w < MIN_W || w > max) return 0;
    // nada cerrado en medio: otro muro u otra vuelta del mismo contorno
    const qx = x + nx * (w + 0.2), qz = z + nz * (w + 0.2), sx = x + nx * 0.35, sz = z + nz * 0.35;
    for (const r of ringGrid.near(sx, sz, qx, qz)) {
      const p = r.p;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (cross(sx, sz, qx, qz, p[j], p[j + 1], p[i], p[i + 1]) >= 0) return 0;
    }
    // ni la franja dentro de otra urbanización (contornos que se montan o comparten el lindero)
    for (const f of [0.12, 0.5, 0.9]) {
      const mx = x + nx * w * f, mz = z + nz * w * f;
      for (const r of ringGrid.near(mx, mz, mx, mz)) if (pip(r.p, mx, mz)) return 0;
    }
    return w;
  };
  // ¿algo ocupa el pedazo (a, b) → (a + n·wa, b + n·wb)?
  const hidden = new Set();
  const busy = (ax, az, bx, bz, nx, nz, wa, wb, av) => {
    const pts = [];
    for (const u of [0.15, 0.5, 0.85]) for (const v of [0.25, 0.6, 0.95]) {
      const w = (wa + (wb - wa) * u) * v;
      pts.push(ax + (bx - ax) * u + nx * w, az + (bz - az) * u + nz * w);
    }
    const x0 = Math.min(ax, bx, ax + nx * wa, bx + nx * wb), x1 = Math.max(ax, bx, ax + nx * wa, bx + nx * wb);
    const z0 = Math.min(az, bz, az + nz * wa, bz + nz * wb), z1 = Math.max(az, bz, az + nz * wa, bz + nz * wb);
    const bl = [...bldGrid.near(x0, z0, x1, z1)], ar = [...areaGrid.near(x0, z0, x1, z1)].filter((a) => a.k !== 'campus');
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i], z = pts[i + 1];
      if (inAny(ar, x, z) || inAny(water, x, z) || inAny(lots, x, z)) return true;
    }
    // la esquina de un edificio metida en el pedazo
    const quad = [ax, az, bx, bz, bx + nx * wb, bz + nz * wb, ax + nx * wa, az + nz * wa];
    const hit = bl.filter((b) => {
      for (let i = 0; i < pts.length; i += 2) if (pip(b.p, pts[i], pts[i + 1])) return true;
      for (let i = 0; i < b.p.length; i += 2) if (pip(quad, b.p[i], b.p[i + 1])) return true;
      return false;
    });
    if (hit.some((b) => !av || !b.fill)) return true;
    for (const b of hit) hidden.add(b); // casa de relleno en plena franja de una avenida
    return false;
  };

  const chunks = {};
  const chunkOf = (x, z) => { const k = Math.floor(x / C) + '_' + Math.floor(z / C); return (chunks[k] ||= { g: [], t: [] }); };
  const stats = { urbs: 0, m: 0, m2: 0, trees: 0, runs: 0, fans: 0 };
  const allTrees = [];

  for (const U of urbs) {
    let got = 0;
    // tramos seguidos del muro (se cortan en las aberturas y en las esquinas)
    const W = U.w, runs = [];
    let cur = null;
    for (let i = 0; i + 3 < W.length; i += 4) {
      const ax = W[i], az = W[i + 1], bx = W[i + 2], bz = W[i + 3], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      let ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux;
      // hacia afuera: del lado que no cae dentro del contorno
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const inA = pip(U.p, mx + nx * 0.8, mz + nz * 0.8), inB = pip(U.p, mx - nx * 0.8, mz - nz * 0.8);
      if (inA === inB) { cur = null; continue; }
      if (inA) { nx = -nx; nz = -nz; }
      const join = cur && Math.hypot(cur.ex - ax, cur.ez - az) < 0.2 && cur.nx * nx + cur.nz * nz > 0.9995;
      if (!join) runs.push((cur = { nx, nz, pts: [[ax, az]] }));
      cur.pts.push([bx, bz]); cur.ex = bx; cur.ez = bz;
    }
    for (const run of runs) {
      const { nx, nz } = run;
      // puntos de medida cada STEP m a lo largo del tramo
      const V = [];
      for (let i = 0; i + 1 < run.pts.length; i++) {
        const [ax, az] = run.pts[i], [bx, bz] = run.pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / STEP));
        for (let k = i ? 1 : 0; k <= n; k++) V.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      const gateD = (x, z) => { let d = Infinity; for (const G of gatesNear(x, z)) d = Math.min(d, Math.hypot(x - G.x, z - G.z) - G.w / 2); return d; };
      const av = [];
      const wv = V.map(([x, z], i) => { const w = gateD(x, z) < 2.5 ? 0 : reach(x, z, nx, nz); av[i] = w > 0 && lastAv; return w; });
      // pedazos válidos seguidos → una cinta
      let strip = null;
      // un pedacito suelto (el muro casi pegado a la vereda, que entra y sale del mínimo) no es una franja
      const flush = () => {
        if (strip && strip.length >= 2) {
          let len = 0, area = 0;
          for (let i = 0; i + 1 < strip.length; i++) { const l = Math.hypot(strip[i + 1][0] - strip[i][0], strip[i + 1][1] - strip[i][1]); len += l; area += (l * (strip[i][2] + strip[i + 1][2])) / 2; }
          if (len >= 6 && area / len >= 1.3) emit(strip, nx, nz);
        }
        strip = null;
      };
      const emit = (S, nx, nz) => {
        // quita los puntos intermedios que no cambian la forma
        const keep = [S[0]];
        for (let i = 1; i + 1 < S.length; i++) {
          const a = keep[keep.length - 1], b = S[i + 1], p = S[i];
          const off = segDist(p[0] + nx * p[2], p[1] + nz * p[2], a[0] + nx * a[2], a[1] + nz * a[2], b[0] + nx * b[2], b[1] + nz * b[2]);
          const far = Math.hypot(b[0] - a[0], b[1] - a[1]) > 40;
          if (off > 0.25 || far || segDist(p[0], p[1], a[0], a[1], b[0], b[1]) > 0.05) keep.push(p);
        }
        keep.push(S[S.length - 1]);
        // se reparte por chunk: cada pedazo va al chunk donde cae su centro, para que aparezca con su cuadra
        let curC = null, flat = null;
        const put = ([x, z, w]) => flat.push(R1(x + nx * 0.14), R1(z + nz * 0.14), R1(x + nx * w), R1(z + nz * w));
        for (let i = 0; i + 1 < keep.length; i++) {
          const a = keep[i], b = keep[i + 1];
          const c = chunkOf((a[0] + b[0]) / 2 + (nx * (a[2] + b[2])) / 4, (a[1] + b[1]) / 2 + (nz * (a[2] + b[2])) / 4);
          if (c !== curC) { curC = c; c.g.push((flat = [])); put(a); }
          put(b);
        }
        stats.runs++; got++;
        let len = 0;
        for (let i = 0; i + 1 < S.length; i++) {
          const l = Math.hypot(S[i + 1][0] - S[i][0], S[i + 1][1] - S[i][1]);
          len += l; stats.m2 += (l * (S[i][2] + S[i + 1][2])) / 2;
        }
        stats.m += len;
        // árboles en fila, a media franja, donde hay sitio
        let acc = TREE_GAP * (0.3 + 0.5 * hash(S[0][0], S[0][1]));
        for (let i = 0; i + 1 < S.length; i++) {
          const a = S[i], b = S[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          while (acc < l) {
            const u = acc / l, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, w = a[2] + (b[2] - a[2]) * u;
            acc += TREE_GAP * (0.8 + 0.45 * hash(x, z));
            if (w < 2.4) continue;
            const d = Math.max(1.3, Math.min(w - 1.1, w * (0.42 + 0.2 * hash(z, x))));
            const tx = x + nx * d, tz = z + nz * d;
            if ([...gatesNear(tx, tz)].some((G) => Math.hypot(tx - G.x, tz - G.z) < G.w / 2 + (G.via ? 5 : 13))) continue;
            if (tapaPieza(tx, tz)) continue;
            let ok = true;
            for (const s of roadGrid.near(tx - 1, tz - 1, tx + 1, tz + 1)) if (segDist(tx, tz, s.ax, s.az, s.bx, s.bz) < s.h + 0.7) { ok = false; break; }
            if (!ok || allTrees.some((t) => Math.abs(t[0] - tx) < 5 && Math.abs(t[1] - tz) < 5 && Math.hypot(t[0] - tx, t[1] - tz) < 5)) continue;
            allTrees.push([tx, tz]);
            chunkOf(R1(tx), R1(tz)).t.push(R1(tx), R1(tz));
            stats.trees++;
          }
          acc -= l;
        }
      };
      for (let i = 0; i + 1 < V.length; i++) {
        const a = V[i], b = V[i + 1], wa = wv[i], wb = wv[i + 1];
        if (!wa || !wb || busy(a[0], a[1], b[0], b[1], nx, nz, wa, wb, av[i] && av[i + 1])) { flush(); continue; }
        if (!strip) strip = [[a[0], a[1], wa]];
        strip.push([b[0], b[1], wb]);
      }
      flush();
      run.wv = wv; run.av = av;
    }
    // las esquinas hacia afuera: entre el final de un tramo y el comienzo del siguiente queda una cuña sin césped
    for (let i = 0; i < runs.length; i++) {
      const A = runs[i], B = runs[(i + 1) % runs.length];
      const [cx, cz] = A.pts[A.pts.length - 1], [dx, dz] = B.pts[0];
      if (A === B || Math.hypot(cx - dx, cz - dz) > 0.3) continue;
      const wa = A.wv[A.wv.length - 1], wb = B.wv[0], a0 = Math.atan2(A.nz, A.nx);
      let da = Math.atan2(B.nz, B.nx) - a0;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      // en una esquina hacia adentro los dos tramos ya se montan
      const mid = a0 + da / 2;
      if (!wa || !wb || Math.abs(da) < 0.03 || pip(U.p, cx + Math.cos(mid) * 0.6, cz + Math.sin(mid) * 0.6)) continue;
      const [ex, ez] = A.pts[A.pts.length - 2];
      if ((cx - ex) * B.nx + (cz - ez) * B.nz < 0) continue;
      const k = Math.max(1, Math.ceil(Math.abs(da) / 0.2)), fan = [];
      for (let q = 0; q <= k; q++) {
        const t = a0 + (da * q) / k, ux = Math.cos(t), uz = Math.sin(t);
        const w = q === 0 ? wa : q === k ? wb : reach(cx, cz, ux, uz, MAX_W * 1.35);
        fan.push(w ? [cx + ux * 0.14, cz + uz * 0.14, cx + ux * w, cz + uz * w] : null);
      }
      let g = null;
      for (let q = 0; q < k; q++) {
        const a = fan[q], b = fan[q + 1];
        const mx = a && b && (a[2] + b[2]) / 2, mz = a && b && (a[3] + b[3]) / 2;
        const bad = !a || !b || [0.2, 0.35, 0.5, 0.65, 0.8, 0.95].some((f) => {
          const x = cx + (mx - cx) * f, z = cz + (mz - cz) * f;
          const h = [...bldGrid.near(x, z, x, z)].some((h) => !hidden.has(h) && pip(h.p, x, z));
          return h || inAny([...areaGrid.near(x, z, x, z)].filter((r) => r.k !== 'campus'), x, z) || inAny(water, x, z) || inAny(lots, x, z)
            || [...ringGrid.near(x, z, x, z)].some((r) => pip(r.p, x, z)) || [...gatesNear(x, z)].some((G) => Math.hypot(x - G.x, z - G.z) < G.w / 2 + 1);
        });
        if (bad) { g = null; continue; }
        const c = chunkOf((a[0] + a[2] + b[0] + b[2]) / 4, (a[1] + a[3] + b[1] + b[3]) / 4);
        if (!g || g.c !== c) { g = { c, f: a.map(R1) }; c.g.push(g.f); stats.fans++; }
        g.f.push(...b.map(R1));
      }
    }
    if (got) stats.urbs++;
  }
  for (const b of hidden) ((chunks[b.key] ||= { g: [], t: [] }).x ||= []).push(R1(b.cx), R1(b.cz));
  const out = { v: 1, n: { casas: hidden.size, urbs: stats.urbs, de: urbs.length, m: Math.round(stats.m), m2: Math.round(stats.m2), arboles: stats.trees, cintas: stats.runs }, chunks };
  if (write) fs.writeFileSync(new URL('franjas.json', DATA), JSON.stringify(out));
  log(`franjas: ${stats.urbs} de ${urbs.length} urbanizaciones, ${Math.round(stats.m)} m de franja, ${Math.round(stats.m2)} m², ${stats.trees} árboles, ${stats.runs} cintas, ${stats.fans} esquinas, ${hidden.size} casas de relleno quitadas, ${Object.keys(chunks).length} chunks`);
  return out;
}

function hash(x, z) { return Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; }

if (import.meta.url === `file://${process.argv[1]}`) franjas({ log: console.log });
