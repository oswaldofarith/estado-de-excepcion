// Por dónde pueden pasar los tráileres del tráfico: solo estas ocho vías (decisión de Oswaldo, 29 dic 2026):
//   Vía Perimetral · Av. 25 de Julio, desde la intersección con la Perimetral hasta el Puerto Marítimo ·
//   Av. León Febres Cordero Ribadeneyra, solo en La Aurora · Vía a Salitre · Vía Samborondón ·
//   Av. Francisco de Orellana, solo del puente Vicente Rocafuerte (incluido) al intercambiador de la Perimetral ·
//   Vía a la Costa, hasta el intercambiador de la Perimetral · Vía a Daule, del Pantanal (la punta del mapa) al
//   intercambiador de la Perimetral
// Lee las calles ya armadas (public/data/regions) y escribe public/data/trailers.json: los tramos de esas vías por donde
// un tráiler puede circular siempre sin salirse, y los enlaces indispensables entre ellas (rampas de los intercambiadores,
// retornos y la Pío Jaramillo Alvarado, que en el mapa une la Perimetral con la 25 de Julio). Es una sola red: por la
// Perimetral se llega al puerto desde La Aurora, desde Daule y desde la vía a la Costa.
//
// Formato: { nodes: [x, z, ...], edges: [i, j, vía, ...], goals: [...], f: [[...] por destino] }
//   edges: el tráiler puede ir del nodo i al j; vía = índice en `vias` (0 es un enlace)
//   f[g][i]: distancia al destino g desde el nodo i (-1: no se llega). El tráiler va siempre hacia donde baja.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../public/data/', import.meta.url));
export const VIAS = ['enlace', 'Vía Perimetral', 'Avenida 25 de Julio', 'Avenida León Febres Cordero Ribadeneyra', 'Vía a Salitre', 'Vía Samborondón', 'Avenida Francisco de Orellana', 'Vía a la Costa', 'Vía a Daule'];
const Z_25 = 5215; // la 25 de Julio, de la intersección con la Perimetral hacia el sur
const Z_ORE = -12860, X_COSTA = -7750, Z_DAULE = -11850; // hasta los intercambiadores de la Perimetral

// a cuál de las vías permitidas pertenece un tramo de calle (0: a ninguna)
export function viaOf(r, z, x) {
  const n = r.n || '', t = r.t;
  if (/^(V[ií]a Perimetral|Primer Puente Perimetral)$/i.test(n) && /^(trunk|primary)$/.test(t)) return 1;
  if (/^Avenida 25 de Julio$/.test(n) && t === 'primary' && z > Z_25) return 2;
  if (/^Redondel del Puerto Mar[ií]timo$/.test(n)) return 2;
  if (/^Avenida Le[oó]n Febres Cordero Ribadene[iy]ra$/.test(n) && t === 'trunk') return 3; // (en Ciudad Celeste es tertiary)
  if (/^V[ií]a a Salitre$/.test(n)) return 4;
  if (/^(V[ií]a Samborond[oó]n|Redondel Samborondon|V[ií]a Samborondon - Guayaquil)$/.test(n)) return 5;
  if (/^Puente Vicente Rocafuerte$/.test(n) || (/^Avenida Francisco de Orellana$/.test(n) && /^(trunk|primary)$/.test(t) && z < Z_ORE)) return 6;
  if (/^V[ií]a a la Costa$/.test(n) && /^(trunk|primary)$/.test(t) && x < X_COSTA) return 7;
  if (/^V[ií]a a Daule$/.test(n) && t === 'trunk' && z < Z_DAULE) return 8;
  return 0;
}
// cuánto cuesta usar un enlace, por metro (0: prohibido). Solo rampas y retornos sin nombre, la Pío
// Jaramillo Alvarado y los metros de la Narcisa de Jesús que cruzan por debajo la Francisco de Orellana hasta la oreja del trébol
const linkCost = (r, x, z) => {
  const n = r.n || '', t = r.t;
  if (/^P[ií]o Jaramillo Alvarado$/.test(n) && t === 'trunk') return 1;
  if (/^Autopista Narcisa de Jes[uú]s$/.test(n) && x < -3850 && z > -13125) return 1.5;
  if (n) return 0;
  if (/_link$/.test(t)) return 1.5;
  if (/^(trunk|primary|secondary)$/.test(t)) return 2;
  if (t !== 'service') return 0;
  let l = 0; for (let i = 0; i < r.p.length - 2; i += 2) l += Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]);
  return l < 60 ? 12 : 0; // (el retorno del parterre, no un patio ni una calle de servicio)
};
// los destinos: el último retorno de cada vía y las puntas del mapa (out: ahí el tráiler se va de la ciudad)
const GOALS = [
  { n: 'Puerto Marítimo', at: [-2525, 9290] },
  { n: 'La Aurora', at: [-3943.9, -15039.7] },
  { n: 'Salitre', at: [1647.8, -17581.7] },
  { n: 'Samborondón', at: [5726.8, -17082.1] },
  { n: 'Vía a la Costa', at: [-21121.4, 2101.5] },
  { n: 'Vía a Daule', at: [-9158.1, -20900.1] },
  { n: 'Salitre, al norte', at: [1857.4, -19298.5], out: 1 },
  { n: 'Samborondón, al este', at: [6832.5, -17302.2], out: 1 },
  { n: 'Vía a la Costa, al oeste', at: [-23689.8, 4059.9], out: 1 },
  { n: 'Vía a Daule, en el Pantanal', at: [-9336.1, -21219.9], out: 1 },
];

export function buildTrailers(roads) {
  const N = new Map(), E = [];
  const node = (x, z) => { const k = x + ',' + z; let n = N.get(k); if (!n) N.set(k, (n = { x, z, out: [], in: [], f: [] })); return n; };
  for (const r of roads) for (let i = 0; i < r.p.length - 2; i += 2) {
    const x = (r.p[i] + r.p[i + 2]) / 2, z = (r.p[i + 1] + r.p[i + 3]) / 2, via = viaOf(r, z, x), k = via ? 1 : linkCost(r, x, z);
    if (!k) continue;
    const a = node(r.p[i], r.p[i + 1]), b = node(r.p[i + 2], r.p[i + 3]);
    if (a === b) continue;
    const c = Math.hypot(b.x - a.x, b.z - a.z) * k;
    for (const [p, q] of r.o ? [[a, b]] : [[a, b], [b, a]]) { const e = { a: p, b: q, c, via, r }; E.push(e); p.out.push(e); q.in.push(e); }
  }
  const goals = GOALS.map((g) => {
    let best = null, bd = Infinity;
    for (const n of N.values()) if (n.in.some((e) => e.via)) { const d = Math.hypot(n.x - g.at[0], n.z - g.at[1]); if (d < bd) { bd = d; best = n; } }
    if (bd > 60) throw new Error('sin destino: ' + g.n + ' (a ' + Math.round(bd) + ' m)');
    return { ...g, node: best };
  });
  // Dijkstra hacia atrás desde cada destino, respetando las calles de una vía
  goals.forEach((g, k) => {
    for (const n of N.values()) n.f[k] = Infinity;
    g.node.f[k] = 0;
    const q = new Set([g.node]);
    while (q.size) {
      let u = null; for (const n of q) if (!u || n.f[k] < u.f[k]) u = n;
      q.delete(u);
      for (const e of u.in) if (u.f[k] + e.c < e.a.f[k]) { e.a.f[k] = u.f[k] + e.c; q.add(e.a); }
    }
  });
  // los tramos que de verdad se usan: los que bajan hacia algún destino desde cualquier punto de las vías. Un
  // tramo solo entra si desde ahí se sigue pudiendo llegar a un destino con retorno
  const home = (n) => goals.some((g, k) => !g.out && n.f[k] < Infinity);
  const next = (n, k) => { let b = null; for (const e of n.out) if (e.b.f[k] < n.f[k] && (!b || e.b.f[k] + e.c < b.b.f[k] + b.c)) b = e; return b; };
  const used = new Set();
  for (const s of N.values()) {
    if (!s.out.some((e) => e.via) || !home(s)) continue;
    goals.forEach((g, k) => { for (let n = s; n.f[k] > 0 && n.f[k] < Infinity;) { const e = next(n, k); if (!e || used.has(e.b.x + ',' + e.b.z + ',' + k)) { if (e) used.add(e); break; } used.add(e); used.add(e.b.x + ',' + e.b.z + ',' + k); n = e.b; } });
  }
  const edges = E.filter((e) => used.has(e));
  const list = [...new Set(edges.flatMap((e) => [e.a, e.b]))], id = new Map(list.map((n, i) => [n, i]));
  // a decímetros enteros, pero siempre bajando
  const f = goals.map((g, k) => {
    const F = new Map(), adj = new Map();
    for (const e of edges) (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e);
    for (const n of [...list].sort((p, q) => p.f[k] - q.f[k])) {
      if (n.f[k] === Infinity) { F.set(n, -1); continue; }
      let b = null; for (const e of adj.get(n) || []) if (e.b.f[k] < n.f[k] && (!b || e.b.f[k] + e.c < b.b.f[k] + b.c)) b = e;
      F.set(n, n.f[k] === 0 ? 0 : b && F.get(b.b) >= 0 ? Math.max(Math.round(n.f[k]), F.get(b.b) + 1) : -1);
    }
    return list.map((n) => F.get(n));
  });
  const data = { vias: VIAS, nodes: list.flatMap((n) => [n.x, n.z]), edges: edges.flatMap((e) => [id.get(e.a), id.get(e.b), e.via]), goals: goals.map((g) => ({ n: g.n, i: id.get(g.node), ...(g.out ? { out: 1 } : {}) })), f };
  return { data, edges };
}

export function readRoads(dir = DATA + 'regions/') {
  const out = [];
  for (const f of fs.readdirSync(dir)) for (const ch of Object.values(JSON.parse(fs.readFileSync(dir + f)))) for (const r of ch.roads || []) if (!/foot|steps|cycle|path|pedestrian/.test(r.t)) out.push(r);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { data, edges } = buildTrailers(readRoads());
  fs.writeFileSync(DATA + 'trailers.json', JSON.stringify(data));
  const km = {}, tipos = {};
  for (const e of edges) { const l = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z); km[VIAS[e.via]] = (km[VIAS[e.via]] || 0) + l; if (!e.via) { const k = e.r.t + ' ' + (e.r.n || 'sin nombre'); tipos[k] = (tipos[k] || 0) + l; } }
  const km1 = (o) => Object.entries(o).map(([k, v]) => k + ' ' + Math.round(v) + ' m').join(', ');
  console.log('trailers.json:', data.nodes.length / 2, 'nodos,', edges.length, 'tramos,', fs.statSync(DATA + 'trailers.json').size, 'bytes');
  console.log(' ', km1(km)); console.log('  enlaces:', km1(tipos));
}
