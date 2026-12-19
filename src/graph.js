// Grafo de calles construido a medida que llegan los chunks. Sirve para el tráfico,
// los peatones, el minimapa y el nombre de la calle actual.
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);

export const graph = {
  nodes: new Map(), // key -> {x,z,edges:[]}
  count: 0, // aristas vivas {a,b,len,w,t,name,oneway,drive,major}
  cells: new Map(), // índice espacial de aristas (celdas de 30 m)
  cargo: false, // los datos traen las rutas de los tráileres (carga.js)
};
const CELL = 30;
const ck = (i, j) => i * 100003 + j;
function nodeFor(x, z) {
  const k = x + ',' + z;
  let n = graph.nodes.get(k);
  if (!n) graph.nodes.set(k, (n = { x, z, edges: [] }));
  return n;
}
const seen = new Map(); // chunk -> sus aristas (para poder quitarlas al descargar el chunk)
export function addRoads(chunkKey, roads) {
  if (seen.has(chunkKey)) return;
  const mine = [];
  seen.set(chunkKey, mine);
  for (const r of roads) {
    const drive = DRIVE.has(r.t);
    // por donde pasan los tráileres: la distancia a los puertos y a las salidas en cada vértice (carga.js)
    if (r.f) graph.cargo = true;
    // (cuatro valores por vértice: a los dos grupos de puertos y a las salidas de la vía a Daule y de La Aurora)
    if (r.f) for (let i = 0, s = r.f.length / (r.p.length / 2), k = 0; i < r.p.length; i += 2, k += s) {
      const f = r.f.slice(k, k + s);
      if (f.every((x) => x < 0)) continue;
      nodeFor(r.p[i], r.p[i + 1]).f = f;
    }
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const a = nodeFor(r.p[i], r.p[i + 1]);
      const b = nodeFor(r.p[i + 2], r.p[i + 3]);
      if (a === b) continue;
      const e = {
        a, b, len: Math.hypot(b.x - a.x, b.z - a.z), w: r.w, t: r.t, name: r.n || '', oneway: !!r.o,
        drive, major: MAJOR.has(r.t), steps: r.t === 'steps',
      };
      graph.count++;
      mine.push(e);
      a.edges.push(e); b.edges.push(e);
      const x0 = Math.floor(Math.min(a.x, b.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x) / CELL);
      const z0 = Math.floor(Math.min(a.z, b.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z) / CELL);
      for (let ci = x0; ci <= x1; ci++) for (let cj = z0; cj <= z1; cj++) {
        const k = ck(ci, cj);
        let l = graph.cells.get(k);
        if (!l) graph.cells.set(k, (l = []));
        l.push(e);
      }
    }
  }
}
export function edgesNear(x, z, r) {
  const out = new Set();
  const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
  const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const l = graph.cells.get(ck(i, j));
    if (l) for (const e of l) out.add(e);
  }
  return out;
}
export function distToEdge(e, x, z) {
  const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z;
  const t = Math.max(0, Math.min(1, ((x - e.a.x) * dx + (z - e.a.z) * dz) / (e.len * e.len || 1)));
  const px = e.a.x + dx * t, pz = e.a.z + dz * t;
  return { d: Math.hypot(x - px, z - pz), t, px, pz };
}
export function nearestEdge(x, z, r = 30, filter) {
  let best = null, bd = Infinity;
  for (const e of edgesNear(x, z, r)) {
    if (filter && !filter(e)) continue;
    const { d } = distToEdge(e, x, z);
    const score = d - (e.name ? 3 : 0) - e.w * 0.3;
    if (score < bd) { bd = score; best = e; }
  }
  return best;
}
export function randomEdgeAround(x, z, rmin, rmax, filter, rnd = Math.random) {
  const list = [];
  for (const e of edgesNear(x, z, rmax)) {
    if (filter && !filter(e)) continue;
    const mx = (e.a.x + e.b.x) / 2, mz = (e.a.z + e.b.z) / 2;
    const d = Math.hypot(mx - x, mz - z);
    if (d >= rmin && d <= rmax && e.len > 8) list.push(e);
  }
  return list.length ? list[Math.floor(rnd() * list.length)] : null;
}

// quita las calles de un chunk que se descargó: el grafo solo guarda lo que está cerca del jugador
export function removeRoads(chunkKey) {
  const mine = seen.get(chunkKey);
  if (!mine) return;
  seen.delete(chunkKey);
  const dead = new Set(mine);
  for (const e of mine) {
    for (const n of [e.a, e.b]) {
      n.edges = n.edges.filter((x) => !dead.has(x));
      if (!n.edges.length) graph.nodes.delete(n.x + ',' + n.z);
    }
    const x0 = Math.floor(Math.min(e.a.x, e.b.x) / CELL), x1 = Math.floor(Math.max(e.a.x, e.b.x) / CELL);
    const z0 = Math.floor(Math.min(e.a.z, e.b.z) / CELL), z1 = Math.floor(Math.max(e.a.z, e.b.z) / CELL);
    for (let ci = x0; ci <= x1; ci++) for (let cj = z0; cj <= z1; cj++) {
      const k = ck(ci, cj);
      const l = graph.cells.get(k);
      if (!l) continue;
      const f = l.filter((x) => !dead.has(x));
      if (f.length) graph.cells.set(k, f); else graph.cells.delete(k);
    }
  }
  graph.count -= mine.length;
}
