// Los tráileres del tráfico (cabezal con contenedor o furgón) solo pasan por las vías que permitió Oswaldo: la Vía
// Perimetral, la Av. 25 de Julio (desde la intersección con la Perimetral hasta el Puerto Marítimo), la Av. León Febres
// Cordero Ribadeneyra (solo en La Aurora), la Vía a Salitre, la Vía Samborondón, la Av. Francisco de Orellana (solo del
// puente Vicente Rocafuerte al intercambiador de la Perimetral), la Vía a la Costa y la Vía a Daule (las dos solo hasta el
// intercambiador de la Perimetral). Los tramos, y las pocas rampas y retornos que hacen falta para circular por ellas sin
// salirse, vienen de trailers.json (pipeline/build-trailers.mjs).
// Cada tráiler lleva un destino de esa red (el puerto, el último retorno de cada vía o la punta del mapa) y en cada cruce
// toma el tramo permitido que lo acerca. Nunca sortea calle: si no tiene un tramo permitido adelante, no sigue.
// El camión con cajón, que no es tráiler, sigue con sus rutas de siempre (carga.js), y el tráiler que maneja el jugador
// va por donde quiera. Aquí tampoco entran los tráileres estacionados en los patios y en las filas de los puertos.
const TYPES = [['trailer40', 0.57], ['trailer20', 0.19], ['trailerVan', 0.24]];
// cuántos de los carros que aparecen en cada vía son tráileres (en el orden de `vias`; el primero, los enlaces)
const SHARE = [0.15, 0.28, 0.42, 0.28, 0.35, 0.28, 0.35, 0.3, 0.3];
const OUT = 0.6; // hacia la punta del mapa van menos

const key = (n) => n.x + ',' + n.z;
let net = null; // "x,z" -> { f: [distancia a cada destino, o -1], out: Map("x,z" -> vía) }
let goals = [];

export function setTrailerRoads(d) {
  net = null; goals = [];
  if (!d || !d.nodes || !d.edges || !d.f) return;
  net = new Map(); goals = d.goals;
  const ks = [];
  for (let i = 0; i < d.nodes.length; i += 2) {
    const k = d.nodes[i] + ',' + d.nodes[i + 1];
    ks.push(k); net.set(k, { f: d.f.map((g) => g[i / 2]), out: new Map() });
  }
  for (let i = 0; i < d.edges.length; i += 3) net.get(ks[d.edges[i]]).out.set(ks[d.edges[i + 1]], d.edges[i + 2]);
}

// la vía permitida por la que se va del nodo a al b (0: un enlace), o -1 si por ahí no puede pasar un tráiler
export function trailerVia(a, b) {
  const n = net && net.get(key(a)), v = n && n.out.get(key(b));
  return v === undefined || !n ? -1 : v;
}
const pick = (list, rnd) => {
  let t = 0; for (const [, w] of list) t += w;
  let r = rnd() * t;
  for (const [x, w] of list) if ((r -= w) < 0) return x;
  return list.length ? list[list.length - 1][0] : null;
};
const type = (rnd) => pick(TYPES, rnd);

// cuántos de los que aparecen en esta calle son tráileres (0 fuera de las vías permitidas)
export function trailerShare(e) {
  if (!net) return 0;
  const v = Math.max(trailerVia(e.a, e.b), e.oneway ? -1 : trailerVia(e.b, e.a));
  return v < 0 ? 0 : SHARE[v];
}
// el plan de un tráiler que aparece en la arista e: el destino y el sentido en que la recorre
export function trailerPlan(e, rnd = Math.random) {
  if (!net) return null;
  const opts = [];
  for (const [from, to] of e.oneway ? [[e.a, e.b]] : [[e.a, e.b], [e.b, e.a]]) {
    if (trailerVia(from, to) < 0) continue;
    const A = net.get(key(from)).f, B = net.get(key(to)).f;
    goals.forEach((g, k) => { if (B[k] >= 0 && A[k] > B[k]) opts.push([{ g: k, from, to }, g.out ? OUT : 1]); });
  }
  // en un tramo que solo lleva a la punta del mapa aparecen menos
  if (!opts.length || (opts.every(([o]) => goals[o.g].out) && rnd() > OUT)) return null;
  return { ...pick(opts, rnd), type: type(rnd) };
}
// el tramo que sigue: el permitido que más lo acerca a su destino. Si llegó, toma otro destino; si llegó a la punta del
// mapa, se va de la ciudad. null: no sigue (traffic.js lo deja parado mientras el jugador esté cerca)
export function trailerNext(v, ai, rnd = Math.random) {
  const c = v.cargo, n = ai.to, r = net && net.get(key(n));
  if (!r) return null;
  if (r.f[c.g] === 0) {
    if (goals[c.g].out) return null;
    const o = pick(goals.map((g, k) => [k, r.f[k] > 0 ? (g.out ? OUT : 1) : 0]).filter(([, w]) => w), rnd);
    if (o === null) return null;
    c.g = o;
  }
  let best = null, bf = r.f[c.g];
  for (const e of n.edges) {
    if (!e.drive || (e.oneway && e.a !== n)) continue;
    const o = e.a === n ? e.b : e.a;
    if (!r.out.has(key(o))) continue;
    const f = net.get(key(o)).f[c.g];
    if (f >= 0 && f < bf) { bf = f; best = e; }
  }
  return best;
}
