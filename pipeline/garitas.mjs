// Acomoda las portadas y garitas de las urbanizaciones para que ninguna pieza quede encima de un carril: lee
// public/data/regions/*.json (calles y casas) y public/data/places.json, y deja en cada entrada que lo necesita su
// `aj` (ver src/garitas.js). También abre el muro donde una calzada lo cruza y quedó un tramo atravesado.
// Se corre después de build-chunks (npm run data:build). Volver a correrlo da lo mismo.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { graph, addRoads, edgesNear } from '../src/graph.js';
import { ZONAS, ALA, colocada, piezas } from '../src/garitas.js';

const D = new URL('../public/data/', import.meta.url);
export const LIBRE = 2; // m del centro de un carril a la pieza sólida más cercana: medio camión (1,3 m) y un margen
const BIEN = 2.7, ADORNO = 1.2, ISLA = 1.0;
const r1 = (v) => Math.round(v * 10) / 10;

export function cargaCalles(dir = D) {
  const casas = new Map(), X = new Set(); // X: las casas de relleno que no se levantan (pipeline/franjas.mjs)
  const ff = new URL('franjas.json', dir);
  if (fs.existsSync(ff)) for (const c of Object.values(JSON.parse(fs.readFileSync(ff)).chunks)) for (let i = 0; i < (c.x || []).length; i += 2) X.add(r1(c.x[i]) + ',' + r1(c.x[i + 1]));
  for (const f of fs.readdirSync(new URL('regions/', dir))) for (const [k, c] of Object.entries(JSON.parse(fs.readFileSync(new URL('regions/' + f, dir))))) {
    if (c.roads) addRoads(k, c.roads);
    for (const b of c.buildings || []) {
      if (!b.p || b.p.length < 6) continue;
      const q = Math.floor(b.p[0] / 40) + '_' + Math.floor(b.p[1] / 40);
      if (!casas.has(q)) casas.set(q, []);
      const n = b.p.length / 2;
      let cx = 0, cz = 0;
      for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i] / n; cz += b.p[i + 1] / n; }
      b.p.quitada = X.has(r1(cx) + ',' + r1(cz));
      casas.get(q).push(b.p);
    }
  }
  return casas;
}

// los puntos (cada medio metro) por donde pasa el centro de un carro cerca de la entrada, en su marco [u, v]
export function carriles(G, R = 34) {
  const tx = -G.oz, tz = G.ox, out = [];
  out.eje = []; // y el eje de cada calle, con su medio ancho: el asfalto que se ve
  for (const e of edgesNear(G.x, G.z, R)) {
    if (!e.drive || e.steps) continue;
    const ux = (e.b.x - e.a.x) / (e.len || 1), uz = (e.b.z - e.a.z) / (e.len || 1);
    // el carril va a la derecha del eje (src/traffic.js); en una vía de un sentido, por el eje
    for (const o of e.oneway ? [0] : [-1, 1].map((s) => s * Math.max(1.6, e.w * 0.25))) for (let t = 0; t <= e.len; t += 0.5) {
      const dx = e.a.x + ux * t - uz * o - G.x, dz = e.a.z + uz * t + ux * o - G.z;
      const u = dx * tx + dz * tz, v = dx * G.ox + dz * G.oz;
      if (Math.abs(u) < R && Math.abs(v) < R) out.push([u, v]);
    }
    for (let t = 0; t <= e.len; t += 0.5) {
      const dx = e.a.x + ux * t - G.x, dz = e.a.z + uz * t - G.z, u = dx * tx + dz * tz, v = dx * G.ox + dz * G.oz;
      if (Math.abs(u) < R && Math.abs(v) < R) out.eje.push([u, v, e.w / 2]);
    }
  }
  // y por dónde doblan en cada esquina: del carril por el que llegan al carril por el que siguen
  out.vueltas = [];
  const nudos = new Set();
  for (const e of edgesNear(G.x, G.z, R)) if (e.drive && !e.steps) for (const n of [e.a, e.b]) nudos.add(n);
  for (const n of nudos) for (const e of n.edges) for (const f of n.edges) {
    if (e === f || !e.drive || !f.drive || e.steps || f.steps || (e.oneway && e.a === n) || (f.oneway && f.b === n)) continue;
    const A = e.a === n ? e.b : e.a, B = f.a === n ? f.b : f.a, u1 = (n.x - A.x) / (e.len || 1), w1 = (n.z - A.z) / (e.len || 1), u2 = (B.x - n.x) / (f.len || 1), w2 = (B.z - n.z) / (f.len || 1), d = u1 * u2 + w1 * w2;
    if (d > 0.95 || d < -0.7) continue;
    const o1 = e.oneway ? 0 : Math.max(1.6, e.w * 0.25), o2 = f.oneway ? 0 : Math.max(1.6, f.w * 0.25), s1 = Math.min(6, e.len / 2), s2 = Math.min(6, f.len / 2);
    const P = [[n.x - u1 * s1 - w1 * o1, n.z - w1 * s1 + u1 * o1], [n.x - (w1 * o1 + w2 * o2) / (1 + d), n.z + (u1 * o1 + u2 * o2) / (1 + d)], [n.x + u2 * s2 - w2 * o2, n.z + w2 * s2 + u2 * o2]];
    for (let t = 0; t <= 1; t += 0.1) {
      const [x, z] = [0, 1].map((k) => (1 - t) * (1 - t) * P[0][k] + 2 * t * (1 - t) * P[1][k] + t * t * P[2][k]), dx = x - G.x, dz = z - G.z, u = dx * tx + dz * tz, v = dx * G.ox + dz * G.oz;
      if (Math.abs(u) < R && Math.abs(v) < R) out.vueltas.push([u, v]);
    }
  }
  return out;
}
// lo que hay libre entre una pieza y el carril más cercano
export function holgura(q, C) {
  let m = 99;
  const a = q.L / 2, b = q.W / 2;
  for (const [u, v] of C) {
    const du = Math.max(0, Math.abs(u - q.u) - a), dv = Math.max(0, Math.abs(v - q.v) - b), d = du * du + dv * dv;
    if (d < m * m) m = Math.sqrt(d);
  }
  return m;
}
// cuánto se mete una pieza en el asfalto (0 si no lo pisa)
function pisa(q, C) {
  let m = 0;
  const a = q.L / 2, b = q.W / 2;
  for (const [u, v, w] of C.eje) {
    const du = Math.max(0, Math.abs(u - q.u) - a), dv = Math.max(0, Math.abs(v - q.v) - b), d = du * du + dv * dv;
    if (d < w * w) m = Math.max(m, w - Math.sqrt(d));
  }
  return m;
}
const dentro = (x, z, p) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
};

// las que tienen la esquina tan cerca que la patrulla o la moto dobla abierto y daba con el pilar (medido en shots-garitas)
const AMPLIAS = { 'mocoli:mo-milanaltagracia:1': 4.2, 'villaclub:vc-villaclub:8': 4.2, 'mocoli:mo-ladelicia:3': 4.2, 'mocoli:mo-marinadorpark:3': 4.2, 'mocoli:mo-riogrande:2': 4.2 };
const castigo = (h) => (h < LIBRE - 1e-9 ? Infinity : h < BIEN ? (BIEN - h) * 5 : 0); // los camiones y las curvas piden más que lo justo

// busca el arreglo más chico que deja todo libre
export function acomoda(est, G0, casas, vuelta = 2.6) {
  const G = { ...G0 }; delete G.aj;
  const C = carriles(G);
  const Q0 = colocada(G), tx = -G.oz, tz = G.ox;
  const memo = new Map();
  const H = (q, c, v) => {
    const k = `${r1(q.u + c)},${r1(q.v + v)},${q.L},${q.W}`;
    let h = memo.get(k);
    if (h == null) memo.set(k, (h = holgura({ ...q, u: q.u + c, v: q.v + v }, C)));
    return h;
  };
  const casa = (q, c, v, levantadas) => {
    for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const u = q.u + c + (a * q.L) / 2, w = q.v + v + (b * q.W) / 2, x = G.x + tx * u + G.ox * w, z = G.z + tz * u + G.oz * w;
      const i = Math.floor(x / 40), j = Math.floor(z / 40);
      for (let ii = i - 1; ii <= i + 1; ii++) for (let jj = j - 1; jj <= j + 1; jj++) for (const p of casas.get(ii + '_' + jj) || []) if (!(levantadas && p.quitada) && dentro(x, z, p)) return true;
    }
    return false;
  };
  const pisado = new Map();
  // lo que cuesta poner una pieza ahí: nunca sobre un carril, y mejor si tampoco pisa el asfalto
  const K = (q, c, v) => {
    const x = castigo(H(q, c, v));
    if (x === Infinity) return x;
    const k = `${r1(q.u + c)},${r1(q.v + v)},${q.L},${q.W}`;
    let p = pisado.get(k);
    // (y al doblar una esquina, el carro se abre o se cierra: ahí, un poco más de sitio)
    if (p == null) pisado.set(k, (p = pisa({ ...q, u: q.u + c, v: q.v + v }, C) * 2 + Math.max(0, vuelta - holgura({ ...q, u: q.u + c, v: q.v + v }, C.vueltas)) * 6));
    return x + p;
  };
  const antes = Math.min(99, ...piezas(est, Q0).filter((q) => q.s).map((q) => H(q, 0, 0)));
  const hw0 = G.w / 2, combos = [];
  for (let c = -13; c <= 13; c += 0.5) for (let hw = hw0; hw <= hw0 + 9; hw += 0.5) for (const v of [0, -2, 2, -4, 4, -6, 6, -8, 8, -10, 10, -12, 12]) {
    if (Math.abs(c) > hw - 1.6 && c) continue; // su calle pasa por dentro
    combos.push([Math.abs(c) * 0.5 + (hw - hw0) + Math.abs(v) * 0.6, c, hw, v]);
  }
  combos.sort((a, b) => a[0] - b[0]);
  const ala = est === 'madera' || est === 'torre';
  // si ya estaba libre, se queda como está (solo se miran los adornos)
  const dobla = Math.min(99, ...piezas(est, Q0).filter((q) => q.s).map((q) => holgura(q, C.vueltas)));
  let best = antes >= 2.2 && dobla >= vuelta - 0.7 ? { cost: 0, aj: { w: G.w } } : null;
  if (!best) for (const [base, c, hw, v] of combos) {
    if (best && base >= best.cost) break;
    const Q = { ...G, w: hw * 2 }, half = hw + 2;
    let cost = base;
    const aj = { c, v, w: hw * 2 };
    const suma = (x) => { cost += x; return best ? cost < best.cost : cost < Infinity; };
    const P = Object.fromEntries(piezas(est, Q).map((q) => [q.k, q]));
    // lo que no se mueve aparte: los pilares de la calle y, en Mocolí, sus alas
    let ok = true;
    for (const k of ['p-', 'p+', ...(ala ? [] : ['x-', 'x+']), ...(est === 'arcos' || est === 'rioja' ? ['g', 'col'] : [])]) {
      if (!P[k]) continue;
      if (!suma(k === 'col' ? castigo(H(P[k], c, v) + 0.3) : K(P[k], c, v))) { ok = false; break; }
    }
    if (!ok) continue;
    // cada ala de Ciudad Celeste se estira o se encoge hasta que su pilar de la punta quede libre
    if (ala) for (const [k, s] of [['al', -1], ['ar', 1]]) {
      const q = P[s < 0 ? 'x-' : 'x+'], d = ALA[est];
      let m = null;
      for (let a = 4.5; a <= 19; a += 0.5) { const x = K({ ...q, u: s * (hw + a) }, c, v) + Math.abs(a - d) * 0.25; if (x < Infinity && (!m || x < m[0])) m = [x, a]; }
      if (K(q, c, v) === 0) m = [0, d];
      if (!m || !suma(m[0])) { ok = false; break; }
      if (m[1] !== d) aj[k] = m[1];
    }
    if (!ok) continue;
    // la garita: en su sitio, bajo la otra ala, en la isla del medio o al otro lado
    if (P.g && est !== 'arcos' && est !== 'rioja' && !G.via) {
      const q = P.g, S = [[q.u, q.v, 0]], R = q.L / 2;
      if (ala) {
        const al = aj.al || ALA[est], ar = aj.ar || ALA[est];
        for (let u = hw + 2.6 + R; u <= hw + ar - 0.6 - R; u += 0.4) S.push([u, q.v, Math.abs(u - q.u) * 0.2], [u, q.v - 2.5, 0.8 + Math.abs(u - q.u) * 0.2]);
        for (let u = hw + 2.6 + R; u <= hw + al - 0.6 - R; u += 0.4) S.push([-u, q.v, 1 + Math.abs(u - q.u) * 0.2]);
        // detrás del pilar de la calle, en el espacio entre las dos calzadas
        for (const s of [1, -1]) S.push([s * (hw + 1.6), est === 'torre' ? -4.4 : -3.4, s > 0 ? 0.6 : 1]);
        // fuera del techo, junto a la punta de un ala
        S.push([hw + ar + 1.2 + R, q.v, 2.5], [-(hw + al + 1.2 + R), q.v, 3]);
      } else for (const s of [1, -1]) for (let du = 0; du <= 6; du += 0.5) for (const dv of [0, -2, -4, -6, -8, 3, 6]) {
        S.push([s * (q.u + du), q.v + dv, (s < 0 ? 1 : 0) + du * 0.3 + Math.abs(dv) * 0.25]);
      }
      if (!ala) for (const s of [1, -1]) S.push([s * half, -4, s > 0 ? 0.6 : 1]);
      for (let u = -hw + 1.5 + R; u <= hw - 1.5 - R; u += 0.5) S.push([u, ala ? -0.2 : -4, 0.4]);
      let m = null;
      // entera, o más angosta para que quepa entre dos calzadas
      for (const L of est === 'torre' ? [q.L] : [q.L, 2.2]) for (const [u, w, x0] of S) {
        const n = { ...q, u, v: w, L }, x = x0 + (L < q.L ? 0.4 : 0) + K(n, c, v) + (x0 || c || v || hw !== hw0 ? (casa(n, c, v) ? 4 : 0) : 0);
        if (x < Infinity && (!m || x < m[0])) m = [x, u, w, L];
      }
      if (!m || !suma(m[0])) continue;
      if (m[1] !== q.u || m[2] !== q.v || m[3] !== q.L) aj.g = [r1(m[1]), r1(m[2]), ...(m[3] !== q.L ? [m[3]] : [])];
    }
    // el letrero: a este lado o al otro, más adelante o más atrás; si no cabe en ninguno, no va
    if (P.s) {
      const q = P.s, S = [[q.u, q.v, 0]];
      for (const s of [-1, 1]) for (let du = 0; du <= 8; du += 1) for (const dv of [0, -2, 2, 4, 6, 8, -3.5]) S.push([s * (Math.abs(q.u) + du), q.v + dv, (s > 0 ? 0.6 : 0) + du * 0.15 + Math.abs(dv) * 0.15]);
      // con dos calzadas, también cabe en el medio
      for (let u = -hw; u <= hw; u += 1) for (const dv of [0, 3, 6]) S.push([u, q.v + dv, 0.7 + dv * 0.1]);
      let m = [3.5, 0, 0];
      for (const [u, w, x0] of S) {
        const n = { ...q, u, v: w }, x = x0 + K(n, c, v) + (x0 && casa(n, c, v) ? 3 : 0);
        if (x < m[0]) m = [x, u, w];
      }
      if (!suma(m[0])) continue;
      if (m[0] === 3.5) aj.s = 0; else if (m[1] !== q.u || m[2] !== q.v) aj.s = [r1(m[1]), r1(m[2])];
    }
    if (!best || cost < best.cost) best = { cost, aj };
  }
  if (!best) return { antes, despues: antes, aj: null, falla: true };
  // lo que quedó igual que siempre no se guarda
  const aj = best.aj;
  if (!aj.c) delete aj.c;
  if (!aj.v) delete aj.v;
  if (aj.w === G.w) delete aj.w; else aj.w = r1(aj.w);
  // la isla de las plumas y los adornos: fuera del carril o no van (y las palmeras y los faroles, ni sobre el asfalto ni dentro de una casa)
  const Q = colocada({ ...G, aj }), c = aj.c || 0, v = aj.v || 0;
  const isla = piezas(est, Q).find((q) => q.k === 'isla');
  if (isla && H(isla, c, v) < ISLA) {
    let m = null;
    const lim = Q.w / 2 + 0.55;
    if (est !== 'rioja') for (let u = -lim; u <= lim + 0.01; u += 0.45) { const h = H({ ...isla, u }, c, v); if (h >= ISLA + 0.2 && (!m || Math.abs(u) < Math.abs(m))) m = r1(u); }
    aj.i = m == null ? 0 : m || 0.1;
  }
  const n = piezas(est, colocada({ ...G, aj })).filter((q) => !q.s && q.k !== 'isla' && q.k !== 'col' && (H(q, c, v) < (q.k === 'conos' || q.k[0] === 'b' ? 1.0 : ADORNO) || (/^(palma|farol|asta|flores)/.test(q.k) && (pisa({ ...q, u: q.u + c, v: q.v + v }, C) > 0.5 || casa(q.k === 'flores' ? q : { ...q, L: q.L + 1, W: q.W + 1 }, c, v, true))))).map((q) => q.k);
  if (n.length) aj.n = n;
  const despues = Math.min(99, ...piezas(est, colocada({ ...G, aj })).filter((q) => q.s).map((q) => H(q, c, v)));
  return { antes, despues, aj: Object.keys(aj).length ? aj : null, cost: best.cost };
}

export function acomodarTodas(places, casas, log = false) {
  const tot = { entradas: 0, mal: 0, falla: [], muros: 0 }, res = [];
  for (const [z, { g, est }] of Object.entries(ZONAS)) {
    const S = places[z]; if (!S || !S[g]) continue;
    const E = new Map((S.etapas || []).map((e) => [e.key, e]));
    let n = 0, mal = 0, aj = 0;
    const van = {};
    for (const G of S[g]) {
      van[G.key] = (van[G.key] || 0) + 1;
      const m = est(E.get(G.key) || {}, G), r = acomoda(m, G, casas, AMPLIAS[`${z}:${G.key}:${van[G.key]}`]);
      n++; if (r.antes < 1.15) mal++;
      delete G.aj;
      if (r.aj) { G.aj = r.aj; aj++; }
      if (r.falla) tot.falla.push(z + ':' + G.key);
      res.push({ z, G, est: m, ...r });
    }
    tot.entradas += n; tot.mal += mal;
    if (log) console.log(`${z}: ${n} entradas, ${mal} con una pieza sobre un carril, ${aj} acomodadas`);
  }
  // el muro: un tramo atravesado en una calzada, o dentro del paso de la portada ya acomodada, se abre
  for (const z of Object.keys(ZONAS)) for (const e of (places[z] && places[z].etapas) || []) {
    const L = res.filter((r) => Math.hypot(r.G.x - e.c[0], r.G.z - e.c[1]) < e.r + 90);
    for (let q = e.w.length - 4; q >= 0; q -= 4) {
      const [x1, z1, x2, z2] = e.w.slice(q, q + 4), mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      const r = L.find((o) => Math.hypot(o.G.x - mx, o.G.z - mz) < 30);
      if (!r) continue;
      const len = Math.hypot(x2 - x1, z2 - z1) || 1;
      let quita = false;
      for (const o of L) {
        if (!o.aj || quita || Object.keys(o.aj).join() === 'n') continue; // (si solo perdió adornos, su muro no cambia)
        const Q = colocada(o.G), tx = -Q.oz, tz = Q.ox;
        for (const t of [0.15, 0.5, 0.85]) { const dx = x1 + (x2 - x1) * t - Q.x, dz = z1 + (z2 - z1) * t - Q.z; if (Math.abs(dx * tx + dz * tz) < Q.w / 2 + 1.5 && Math.abs(dx * Q.ox + dz * Q.oz) < 9) quita = true; }
      }
      if (!quita) {
        // si se mete a la calzada, se recorta hasta que quede libre; lo que sobra de menos de un metro, no va
        const M = { x: mx, z: mz, ox: -(z2 - z1) / len, oz: (x2 - x1) / len }, C = carriles(M, len / 2 + 5);
        const h = holgura({ u: 0, v: 0, L: len, W: 0.25 }, C);
        const mete = (t) => pisa({ u: (0.5 - t) * len, v: 0, L: 0.1, W: 0.1 }, C); // cuánto pisa el asfalto en ese punto
        if (h < 2.3 || mete(0) > 0.5 || mete(1) > 0.5) {
          const n = Math.ceil(len / 0.25), L = []; let a = null;
          for (let i = 0; i <= n; i++) { const t = i / n, ok = holgura({ u: (0.5 - t) * len, v: 0, L: 0.1, W: 0.25 }, C) >= 2.4 && mete(t) <= 0.4; if (ok && a == null) a = t; if (a != null && (!ok || i === n)) { const b = ok ? t : (i - 1) / n; if ((b - a) * len > 1) L.push([a, b]); a = null; } }
          if (h >= 1.9 && L.reduce((s, [a, b]) => s + b - a, 0) < 0.5) continue; // va a lo largo de la calle, por la orilla
          e.w.splice(q, 4, ...L.flatMap(([a, b]) => [a, b].flatMap((t) => [r1(x1 + (x2 - x1) * t), r1(z1 + (z2 - z1) * t)]))); tot.muros++;
        }
      }
      if (quita) { e.w.splice(q, 4); tot.muros++; }
    }
  }
  return { tot, res };
}

// las portadas de Durán son un arco sobre la calle: si quedaron en la esquina, con un pilar en la calle que cruza,
// se corren por su misma calle hasta que los dos pilares queden libres
export function acomodarArcos(places) {
  const S = places.duran || {}, out = [];
  for (const [n, G] of [...(S.ferro || []).map((f) => [f.k, f.gate]), ['primavera', S.primavera && S.primavera.gate], ['abel', S.abel && S.abel.gate]]) {
    if (!G) continue;
    const C = carriles(G, 40), half = G.w / 2 + 1.4, libre = (u, v) => Math.min(...[-1, 1].map((s) => holgura({ u: u + s * half, v: v + 1, L: 1.2, W: 1.2 }, C)));
    const antes = libre(0, 0);
    let m = null;
    if (antes < LIBRE) for (let v = -20; v <= 20; v += 1) for (let u = -4; u <= 4; u += 0.5) { const h = libre(u, v), x = Math.abs(v) + Math.abs(u) + (v > 0 ? 3 : 0); if (h >= LIBRE && C.some((c) => Math.abs(c[0] - u) < 2.6 && Math.abs(c[1] - v) < 1) && (!m || x < m[0])) m = [x, u, v, h]; }
    if (m) { G.x = r1(G.x - G.oz * m[1] + G.ox * m[2]); G.z = r1(G.z + G.ox * m[1] + G.oz * m[2]); }
    out.push({ n, antes, despues: m ? m[3] : antes, movida: m && [m[1], m[2]] });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const casas = cargaCalles(), pf = new URL('places.json', D);
  const places = JSON.parse(fs.readFileSync(pf, 'utf8'));
  const { tot, res } = acomodarTodas(places, casas, true);
  console.log(`Garitas: ${tot.entradas} entradas, ${tot.mal} tenían una pieza sobre un carril; ${tot.falla.length} sin arreglo${tot.falla.length ? ' (' + tot.falla.join(', ') + ')' : ''}; ${tot.muros} tramos de muro abiertos`);
  console.log('la que menos libre queda:', Math.min(...res.map((r) => r.despues)).toFixed(2), 'm');
  for (const o of acomodarArcos(places)) console.log(`Durán ${o.n}: ${o.antes.toFixed(2)} m libres` + (o.movida ? `, ahora ${o.despues.toFixed(2)} m` : ''));
  fs.writeFileSync(process.argv[2] || pf, JSON.stringify(places));
}
