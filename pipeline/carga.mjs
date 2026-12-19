// Los tráileres y camiones de carga: por dónde van y adónde llegan. Entran a Guayaquil por La Aurora y el puente
// Vicente Rocafuerte, o bajan por la vía a Daule, suben a la Perimetral y la recorren entera hasta los puertos del sur
// (Contecon en el Puerto Marítimo, Fertisa, TPG y Naportec), y de ahí vuelven a salir. Este módulo calcula, sobre las
// calles de los chunks, tres campos de distancia (metros con peso: la Perimetral y las troncales pesan poco, las calles
// de barrio mucho, para que los tráileres no se metan a las ciudadelas):
//   a — al Puerto Marítimo (Contecon), al final de la 25 de Julio,
//   b — a las otras terminales y patios del sur: TPG y Naportec en la Trinitaria, Fertisa, y las bodegas de
//       contenedores de la 25 de Julio (cada tráiler va a la más cercana),
//   x — a las salidas del norte (La Aurora por la León Febres Cordero, y la vía a Daule).
// Solo se guardan en las calles por donde de verdad pasan (el recorrido que baja por cada campo desde la Perimetral,
// la vía a Daule y las entradas): cada registro de calle lleva f = [a0, b0, x0, a1, b1, x1, …] por vértice, con -1
// donde no pasan. En el juego (src/carga.js) cada tráiler baja por su campo: en cada cruce toma la calle que más lo
// acerca, sin sorteos.
// También arma los patios de contenedores de las empresas que los guardan (los lotes de OpenStreetMap junto a la
// Perimetral y la 25 de Julio): bloques de contenedores apilados, el portón con la garita, las grúas apiladoras y
// los tráileres esperando; y la fila de tráileres en el borde de la calle antes de la entrada de cada puerto.
// Lo llama build-chunks.mjs después de los demás módulos y devuelve places.carga. Lo que OSM no trae no se inventa:
// queda en notes.

// lotes de las empresas de contenedores que la Perimetral norte (perimetral.mjs) no debe llenar de galpones
export const DEPOT_IDS = new Set([998763207, 998763208, 998786356, 998786355, 904274532, 904268324, 998786360, 998786359]);
export const isDepot = (id, t = {}) => DEPOT_IDS.has(id) || t.industrial === 'container_yard' || t.landuse === 'container_yard';

// los patios: [id de OSM, nombre corto, zona] (n: junto a la Perimetral norte, s: junto a la 25 de Julio)
const DEPOTS = [
  [998763208, 'Depconsa de la Loma', 'n'], [998763207, 'Aretina', 'n'], [998786356, 'Depconsa', 'n'], [998786355, 'Medlog Norte', 'n'],
  [904274532, 'Naportec R9', 'n'], [904268324, 'Tercon', 'n'], [998786360, 'RFS Multiconti', 'n'], [998786359, 'Patio María', 'n'],
  [632251054, 'Cargomar', 's'], [998786363, 'Medlog Sur', 's'], [998786364, 'Opacif Sur', 's'], [1006797673, 'RFS Citikold Sur', 's'],
];
// adonde van: los lotes de los puertos (de south3.mjs) y los patios del sur
const GOAL_A = [1054844869, 434058084];
const GOAL_B = [1006788251, 1006774974, 1006773727, 1006773728, 1006773726, 1006774975, 1006790315, 1006814725, 1013278464, 432689189, 998786363, 998786364, 1006797673, 632251054];
// la entrada de los tráileres a cada puerto, para la fila: [nombre, lat, lon] (el control vehicular de Contecon es de OSM)
const GATES = [['contecon', 461592229], ['fertisa', 1006814725], ['tpg', 1006788251], ['naportec', 1006774975]];
// por dónde van: las vías de la carga pesada
const CORR = /Perimetral|V[ií]a a Daule|Vicente Rocafuerte|25 de Julio|Puerto Mar[ií]timo|Le[oó]n Febres|Cacique Tomal|Portete|Francisco de Orellana/i;
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
// (las avenidas grandes que no son de la carga cuestan bastante más: así ni de ida ni de vuelta cortan por el centro,
// por la Quito y la 9 de Octubre, sino que dan la vuelta por la Perimetral)
const COST = {
  motorway: 1.8, trunk: 1.8, primary: 2, motorway_link: 2, trunk_link: 2, primary_link: 2.2, secondary: 2.6, secondary_link: 2.6,
  tertiary: 3, tertiary_link: 3, unclassified: 3.4, road: 3, service: 3.5, residential: 9, living_street: 12,
};

const AVOID = /Narcisa de Jes[uú]s|Guayaquil - Daule|La Joya/i;
// la última cuadra de la calle Hamburgo, de la Av. 29 SO a la puerta de TPG (a menos de 60 m del lote): en OSM es
// calle de barrio, pero es la entrada del terminal; cuesta como una avenida. El resto de la Hamburgo sigue de barrio
const PORT_ACCESS = /^Hamburgo$/;
export function carga({ ways, proj, wayRing, flat, centroid, pointInRing, chunks, r1 }) {
  const C = { depots: [], queues: [], hide: [], goals: {}, notes: [], stats: {} };
  const R2 = (v) => Math.round(v * 100) / 100;
  const ringOf = (id) => { const w = ways.get(id); if (!w || !w.nodes) return null; const r = wayRing(w); return r.length > 2 ? r : null; };
  const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a) / 2; };
  const bbox = (r) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, z0, x1, z1 }; };
  const distSeg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const edgeDist = (x, z, r) => { let d = Infinity; for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length]; d = Math.min(d, distSeg(x, z, ax, az, bx, bz)); } return d; };

  // ---------- el grafo de las calles, como lo arma el juego (graph.js): vértices por coordenada redondeada ----------
  const N = new Map(); // "x,z" -> {x, z, out: [{n, c, rec, i}], in: [...]}
  const node = (x, z) => { const k = x + ',' + z; let n = N.get(k); if (!n) N.set(k, (n = { x, z, out: [], in: [], recs: [], f: [Infinity, Infinity, Infinity, Infinity], m: 0 })); return n; };
  const recs = [];
  const tpgR = ringOf(1006788251);
  const portAccess = (r) => PORT_ACCESS.test(r.n || '') && !!tpgR && (() => { for (let i = 0; i < r.p.length; i += 2) if (!pointInRing(r.p[i], r.p[i + 1], tpgR) && edgeDist(r.p[i], r.p[i + 1], tpgR) > 60) return false; return true; })();
  for (const ch of chunks.values()) for (const r of ch.roads) {
    if (!DRIVE.has(r.t)) continue;
    recs.push(r);
    const corr = CORR.test(r.n || '') && !/residential|living_street|service/.test(r.t);
    // los que vienen de La Aurora cruzan por el puente Vicente Rocafuerte, no por el puente a Daule de la Narcisa de Jesús
    if (portAccess(r)) r.pa = 1;
    const k = corr ? 0.3 : r.pa ? COST.tertiary : (COST[r.t] || 3) * (AVOID.test(r.n || '') ? 4 : 1);
    for (let i = 0; i < r.p.length - 2; i += 2) {
      const a = node(r.p[i], r.p[i + 1]), b = node(r.p[i + 2], r.p[i + 3]);
      if (a === b) continue;
      const c = Math.hypot(b.x - a.x, b.z - a.z) * k;
      a.out.push({ n: b, c, corr }); b.in.push({ n: a, c, corr });
      if (!r.o) { b.out.push({ n: a, c, corr }); a.in.push({ n: b, c, corr }); }
    }
  }
  for (const r of recs) for (let i = 0; i < r.p.length; i += 2) N.get(r.p[i] + ',' + r.p[i + 1]).recs.push([r, i / 2]);
  C.stats.vertices = N.size;

  // ---------- los destinos: los vértices de dentro de cada puerto, a más de 25 m del borde del lote ----------
  const lotsOf = (ids) => ids.map((id) => { const r = ringOf(id); return r ? { id, r, bb: bbox(r) } : (C.notes.push('sin lote en OSM: ' + id), null); }).filter(Boolean);
  const inLots = (lots, x, z, deep = 0) => lots.some((l) => x > l.bb.x0 && x < l.bb.x1 && z > l.bb.z0 && z < l.bb.z1 && pointInRing(x, z, l.r) && (!deep || edgeDist(x, z, l.r) > deep));
  const named = (re) => [...N.values()].filter((n) => n.recs.some(([r]) => re.test(r.n || '') && /trunk|primary|motorway/.test(r.t)));
  const LA = lotsOf(GOAL_A), LB = lotsOf(GOAL_B);
  // el lote de Contecon llega hasta el Redondel del Puerto Marítimo: los tráileres van más allá del control vehicular
  const cvR = ringOf(461592229), rd = named(/Redondel del Puerto/);
  let deepA = () => true;
  if (cvR && rd.length) {
    const [gx, gz] = centroid(cvR), rx = rd.reduce((a, n) => a + n.x, 0) / rd.length, rz = rd.reduce((a, n) => a + n.z, 0) / rd.length;
    const dg = Math.hypot(gx - rx, gz - rz);
    deepA = (n) => !inLots([LA[0]], n.x, n.z) || Math.hypot(n.x - rx, n.z - rz) > dg + 60;
  } else C.notes.push('sin el control vehicular o el redondel de Contecon');
  const sources = (lots, ok = () => true) => {
    let s = [...N.values()].filter((n) => n.out.length && inLots(lots, n.x, n.z, 25) && ok(n));
    if (!s.length) s = [...N.values()].filter((n) => n.out.length && inLots(lots, n.x, n.z));
    return s;
  };
  const SA = sources(LA, deepA), SB = sources(LB);
  // las salidas del norte: el final de la vía a Daule y el de la León Febres Cordero (el más lejano del puente)
  const bridge = named(/Vicente Rocafuerte/);
  // (SX: la de la vía a Daule; SL: la de La Aurora. Se eligen después de calcular los campos de los puertos)
  const SX = [], SL = [];
  // (hasta dónde se llega desde la ciudad: hacia adelante desde la Perimetral, respetando las calles de una vía)
  const fwd = new Set();
  const reach = () => {
    const st = [...N.values()].filter((n) => Number.isFinite(n.f[0]) && n.recs.some(([r]) => /Perimetral/.test(r.n || '') && !/residential|living_street|service/.test(r.t))).slice(0, 1);
    for (const n of st) fwd.add(n);
    while (st.length) { const u = st.pop(); for (const { n } of u.out) if (!fwd.has(n)) { fwd.add(n); st.push(n); } }
  };
  // la salida: la punta de la vía, el vértice más lejano al que se llega desde la ciudad (donde termina el mapa), y
  // los vértices a menos de 60 m de ella; ahí el tráiler se va de la ciudad (traffic.js lo deja parado al final del
  // mapa mientras el jugador esté cerca, para que no desaparezca a la vista)
  const ends = (list, far) => {
    const ok = list.filter((n) => fwd.has(n));
    if (!ok.length) return [];
    const e = ok.sort((p, q) => far(q) - far(p))[0];
    return ok.filter((n) => Math.hypot(n.x - e.x, n.z - e.z) < 60);
  };
  const pickExits = () => {
    reach();
    const daule = ends(named(/V[ií]a a Daule/), (n) => -n.z);
    if (daule.length) SX.push(...daule); else C.notes.push('sin la vía a Daule');
    if (bridge.length) {
      const [bx, bz] = [bridge.reduce((s, n) => s + n.x, 0) / bridge.length, bridge.reduce((s, n) => s + n.z, 0) / bridge.length];
      const leon = ends(named(/Le[oó]n Febres/), (n) => Math.hypot(n.x - bx, n.z - bz));
      if (leon.length) SL.push(...leon); else C.notes.push('sin la León Febres Cordero');
    } else C.notes.push('sin el puente Vicente Rocafuerte');
    C.goals.salidas = SX.concat(SL).map((n) => [r1(n.x), r1(n.z)]).slice(0, 8);
    C.stats.sources = { a: SA.length, b: SB.length, x: SX.length, l: SL.length };
  };

  // ---------- Dijkstra hacia atrás desde los destinos (respeta las calles de una vía) ----------
  function field(k, src) {
    const heap = [];
    const push = (n, d) => { heap.push([d, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (const n of src) { n.f[k] = 0; push(n, 0); }
    while (heap.length) {
      const [d, u] = pop();
      if (d > u.f[k]) continue;
      for (const { n, c } of u.in) { const nd = d + c; if (nd < n.f[k]) { n.f[k] = nd; push(n, nd); } }
    }
  }
  field(0, SA); field(1, SB); pickExits(); field(2, SX); field(3, SL);
  // a metros enteros, pero siempre bajando: cada vértice queda al menos 1 por encima del vecino al que baja (los
  // tramos de menos de un metro empatarían al redondear y el tráiler se quedaría sin saber a dónde ir)
  {
    const all = [...N.values()];
    for (let k = 0; k < 4; k++) {
      const list = all.filter((n) => Number.isFinite(n.f[k])).sort((p, q) => p.f[k] - q.f[k]);
      for (const n of list) {
        let best = null;
        for (const { n: o } of n.out) if (o.f[k] < n.f[k] && (!best || o.f[k] < best.f[k])) best = o;
        n.F = n.F || [Infinity, Infinity, Infinity, Infinity];
        n.F[k] = n.f[k] === 0 || !best ? Math.round(n.f[k]) : Math.max(Math.round(n.f[k]), best.F[k] + 1);
      }
    }
    for (const n of all) n.f = n.F || [Infinity, Infinity, Infinity, Infinity];
  }
  // un destino al que solo se llega por calles de barrio (más de 60 m, lejos de los puertos y los patios) no se toma
  // desde ese vértice: así un tráiler que va hacia el final de la vía a Daule no da la vuelta por el barrio de al lado,
  // sigue hasta la salida. (Cerca de los lotes sí: a TPG se entra por la Hamburgo y se sale por una calle sin nombre,
  // porque en OSM la Av. 29 SO frente al puerto es de una sola vía, hacia el norte)
  {
    const lots = [...LA, ...LB, ...DEPOTS.map(([id]) => { const r = ringOf(id); return r ? { r, bb: bbox(r) } : null; }).filter(Boolean)];
    const nearLot = (x, z) => lots.some((l) => x > l.bb.x0 - 250 && x < l.bb.x1 + 250 && z > l.bb.z0 - 250 && z < l.bb.z1 + 250 && (pointInRing(x, z, l.r) || edgeDist(x, z, l.r) < 250));
    const all = [...N.values()];
    const big = (n) => n.recs.some(([r]) => /trunk|primary|secondary|tertiary|motorway/.test(r.t));
    let cut = 0;
    for (let k = 0; k < 4; k++) {
      const list = all.filter((n) => Number.isFinite(n.f[k])).sort((p, q) => p.f[k] - q.f[k]);
        // rb: metros de barrio hasta la próxima vía grande; un vértice de vía grande cuya bajada se mete más de 60 m
      // en el barrio antes de volver a una vía grande es un rodeo, y lo que baja por él también se corta
      for (const n of list) { n.rb = 0; n.cut = false; }
      for (const n of list) {
        if (n.f[k] === 0) continue;
        let o = null; for (const { n: q } of n.out) if (q.f[k] < n.f[k] && (!o || q.f[k] < o.f[k])) o = q;
        if (!o) continue;
        const via = n.recs.find(([r]) => o.recs.some(([r2]) => r2 === r));
        const res = via && /residential|living_street/.test(via[0].t) && !via[0].pa && !nearLot((n.x + o.x) / 2, (n.z + o.z) / 2);
        const e = res ? Math.hypot(o.x - n.x, o.z - n.z) : 0;
        n.rb = (big(o) ? 0 : o.rb) + e;
        n.cut = o.cut || (big(n) && n.rb > 60);
      }
      for (const n of list) if (n.cut) { n.f[k] = Infinity; cut++; }
      for (const n of list) { delete n.rb; delete n.cut; }
    }
    C.stats.sinBarrio = cut;
  }

  // ---------- por dónde pasan: bajando por cada campo desde la Perimetral, la vía a Daule y las entradas ----------
  // la misma regla que el juego: en cada vértice, la calle (que se pueda tomar) hacia el vecino de menor valor
  const nextOf = (n, k) => { let best = null; for (const { n: o } of n.out) if (o.f[k] < n.f[k] && (!best || o.f[k] < best.f[k])) best = o; return best; };
  const seeds = [...N.values()].filter((n) => n.recs.some(([r]) => CORR.test(r.n || '') && !/residential|living_street|service/.test(r.t)));
  // y las calles de servicio de los patios y puertos (para que entren y salgan de ellos)
  const depotLots = DEPOTS.map(([id, nm, zn]) => { const r = ringOf(id); return r ? { id, nm, zn, r, bb: bbox(r), a: area(r) } : (C.notes.push('patio sin lote: ' + nm), null); }).filter(Boolean);
  for (const n of N.values()) if (inLots(depotLots, n.x, n.z) || inLots(LA, n.x, n.z) || inLots(LB, n.x, n.z)) seeds.push(n);
  let marked = 0;
  for (let k = 0; k < 4; k++) for (const s of seeds) {
    let n = s, guard = 0;
    if (!Number.isFinite(n.f[k])) continue;
    while (n && guard++ < 20000) {
      const bit = 1 << k;
      if (n.m & bit) break; // de aquí en adelante ya está marcado
      n.m |= bit; marked++;
      n = nextOf(n, k);
    }
  }
  // un vértice marcado en un campo lleva los tres valores (para que el tráiler pueda dar la vuelta ahí), así que
  // también se marca el camino que baja desde él por los otros dos campos: desde cualquier vértice de la ruta se
  // llega a los tres destinos sin salirse de ella
  {
    const stack = [...N.values()].filter((n) => n.m);
    for (const n of stack) n.mm = 1;
    while (stack.length) {
      const n = stack.pop();
      for (let k = 0; k < 4; k++) {
        if (!Number.isFinite(n.f[k])) continue;
        const o = nextOf(n, k);
        if (o && !o.mm) { o.mm = 1; o.m |= 1 << k; marked++; stack.push(o); }
      }
    }
  }
  let withF = 0;
  for (const r of recs) {
    let any = false;
    const f = [];
    for (let i = 0; i < r.p.length; i += 2) {
      const n = N.get(r.p[i] + ',' + r.p[i + 1]);
      const on = n.m !== 0;
      if (on) any = true;
      for (let k = 0; k < 4; k++) f.push(on && Number.isFinite(n.f[k]) ? n.f[k] : -1);
    }
    if (any) { r.f = f; withF++; }
  }
  C.stats.marked = [...N.values()].filter((n) => n.m).length;
  C.stats.records = withF;
  // los nombres de las calles por donde bajan, para revisar (y para notes)
  const route = (start, k) => {
    const out = []; let n = start, g = 0, len = 0;
    while (n && g++ < 20000) {
      const o = nextOf(n, k);
      if (!o) { out.push(`(${Math.round(n.x)},${Math.round(n.z)}) f=${n.f[k]} ${Math.round(len)} m`); break; }
      const rec = n.recs.find(([r]) => o.recs.some(([r2]) => r2 === r));
      const nm = ((rec && rec[0].n) || '-') + (rec && /residential|living|service/.test(rec[0].t) ? ' [' + rec[0].t + ']' : '');
      if (out[out.length - 1] !== nm) out.push(nm);
      len += Math.hypot(o.x - n.x, o.z - n.z); n = o;
    }
    return out.filter((s, i, a) => s !== '-' || (a[i - 1] !== a[i + 1]));
  };
  if (bridge.length) { C.stats.rutaPuenteA = route(bridge[0], 0); C.stats.rutaPuenteB = route(bridge[0], 1); }
  { const d = named(/V[ií]a a Daule/).filter((n) => Number.isFinite(n.f[0])).sort((p, q) => p.z - q.z)[0]; if (d) C.stats.rutaDauleA = route(d, 0); }
  { const l = SL.find((n) => Number.isFinite(n.f[0]) && n.recs.some(([r]) => /Le[oó]n Febres/.test(r.n || ''))); if (l) C.stats.rutaAuroraA = route(l, 0); }
  { const a = SA.find((n) => Number.isFinite(n.f[2])); if (a) C.stats.rutaVuelta = route(a, 2); }
  { const a = SA.find((n) => Number.isFinite(n.f[3])); if (a) C.stats.rutaVueltaAurora = route(a, 3); }

  // ---------- los patios de contenedores ----------
  // los bloques: c contenedores a lo largo y f filas, apilados de 1 a 5; el bloque no pisa calles ni sale del lote
  const roadSegsNear = (bb, m = 30) => {
    const out = [];
    for (const r of recs) for (let i = 0; i < r.p.length - 2; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      if (Math.max(ax, bx) < bb.x0 - m || Math.min(ax, bx) > bb.x1 + m || Math.max(az, bz) < bb.z0 - m || Math.min(az, bz) > bb.z1 + m) continue;
      out.push([ax, az, bx, bz, r.w || 6, r]);
    }
    return out;
  };
  const takenLots = [];
  for (const d of depotLots.sort((p, q) => q.a - p.a)) {
    const [cx, cz] = centroid(d.r);
    if (takenLots.some((o) => pointInRing(cx, cz, o.r))) { C.notes.push('patio dentro de otro: ' + d.nm); continue; }
    // ni encima de los patios del puerto que ya arma south3 (Container Sudamérica, Investmega, Fertisa)
    if (inLots([...LA, ...LB].filter((l) => !DEPOTS.some(([id]) => id === l.id)), cx, cz)) { C.notes.push('patio ya en el puerto: ' + d.nm); continue; }
    takenLots.push(d);
    const r = d.r, segs = roadSegsNear(d.bb);
    // eje: el lado más largo del lote
    let a = 0, bl = 0;
    for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az); if (L > bl) { bl = L; a = Math.atan2(bz - az, bx - ax); } }
    const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of r) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    // el portón: el punto del borde del lote más cerca de una calle de afuera (de las grandes primero)
    let gate = null, gd = Infinity;
    for (let i = 0; i < r.length; i++) {
      const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], L = Math.hypot(bx - ax, bz - az);
      for (let t = 0.5 / Math.max(1, Math.round(L / 8)); t < 1; t += 1 / Math.max(1, Math.round(L / 8))) {
        const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        for (const [sx, sz, ex, ez, w, rec] of segs) {
          if (pointInRing((sx + ex) / 2, (sz + ez) / 2, r)) continue;
          const big = CORR.test(rec.n || '') ? 0.4 : /trunk|primary|secondary/.test(rec.t) ? 0.7 : /tertiary|unclassified/.test(rec.t) ? 1 : /service/.test(rec.t) ? 1.6 : 3;
          const dd = (distSeg(px, pz, sx, sz, ex, ez) - w / 2) * big;
          if (dd < gd) { gd = dd; gate = { x: px, z: pz, ux: (bx - ax) / L, uz: (bz - az) / L }; }
        }
      }
    }
    if (!gate) { C.notes.push('patio sin calle cerca: ' + d.nm); continue; }
    // normal del portón hacia afuera del lote
    let nx = -gate.uz, nz = gate.ux;
    if (pointInRing(gate.x + nx * 3, gate.z + nz * 3, r)) { nx = -nx; nz = -nz; }
    // los edificios de OSM dentro del lote se ocultan (el patio va en su lugar), menos los chicos de oficina
    const offices = [];
    for (const ch of chunks.values()) for (const b of ch.buildings) {
      let x = 0, z = 0; const n = b.p.length / 2;
      for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
      x /= n; z /= n;
      if (x < d.bb.x0 || x > d.bb.x1 || z < d.bb.z0 || z > d.bb.z1 || !pointInRing(x, z, r)) continue;
      const br = []; for (let i = 0; i < b.p.length; i += 2) br.push([b.p[i], b.p[i + 1]]);
      if (area(br) < 600) offices.push(br);
      else C.hide.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
    }
    const margin = 7, sizeOf = (c, f) => [c * 12.2 + (c - 1) * 0.4, f * 2.5 + (f - 1) * 0.3];
    const clear = (x, z, rad) => segs.every(([sx, sz, ex, ez, w]) => distSeg(x, z, sx, sz, ex, ez) > w / 2 + rad);
    const blocks = [];
    const gx = gate.x - nx * 18, gz = gate.z - nz * 18; // la explanada detrás del portón queda libre
    // primero los bloques grandes (4 contenedores de 40 a lo largo, 5 filas) y en los huecos que quedan entre las calles
    // de adentro, más chicos; siempre con pasillos de 9 y 11 m para las grúas
    for (const [cols, rows] of [[4, 5], [3, 5], [2, 5], [4, 3], [2, 3]]) {
      const [BL, BW] = sizeOf(cols, rows);
      for (let u = u0 + margin + BL / 2; u <= u1 - margin - BL / 2 + 1e-6; u += (BL + 9) / 2) {
        for (let v = v0 + margin + BW / 2; v <= v1 - margin - BW / 2 + 1e-6; v += (BW + 11) / 2) {
          const x = cx + u * ux + v * vx, z = cz + u * uz + v * vz;
          // sin pisar otro bloque (con su pasillo)
          if (blocks.some(([bx, bz, c2, f2]) => { const [L2, W2] = sizeOf(c2, f2), du = Math.abs((x - bx) * ux + (z - bz) * uz), dv = Math.abs((x - bx) * vx + (z - bz) * vz); return du < (BL + L2) / 2 + 9 && dv < (BW + W2) / 2 + 11; })) continue;
          let ok = true;
          for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) {
            const px = x + ux * su * (BL / 2 + 2) + vx * sv * (BW / 2 + 2), pz = z + uz * su * (BL / 2 + 2) + vz * sv * (BW / 2 + 2);
            if (!pointInRing(px, pz, r) || !clear(px, pz, 2)) { ok = false; break; }
            if (offices.some((o) => pointInRing(px, pz, o))) { ok = false; break; }
          }
          if (!ok || Math.hypot(x - gx, z - gz) < BL / 2 + 16) continue;
          blocks.push([r1(x), r1(z), cols, rows]);
        }
      }
    }
    // las grúas apiladoras y los tráileres estacionados en los pasillos, junto a algún bloque
    const seed = ((d.id * 2654435761) >>> 0) || 1;
    let s = seed;
    const R = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const rs = [], pk = [];
    for (const [x, z, c0, f0] of blocks) {
      const [BL, BW] = sizeOf(c0, f0);
      const side = R() < 0.5 ? -1 : 1;
      const px = x + vx * side * (BW / 2 + 5.5), pz = z + vz * side * (BW / 2 + 5.5);
      if (!pointInRing(px, pz, r) || !clear(px, pz, 3)) continue;
      if (rs.length < Math.max(1, Math.round(blocks.length / 6)) && R() < 0.35) rs.push([r1(px + ux * (R() - 0.5) * BL * 0.5), r1(pz + uz * (R() - 0.5) * BL * 0.5), R2(a + (side > 0 ? Math.PI / 2 : -Math.PI / 2))]);
      else if (R() < 0.4) pk.push([r1(px), r1(pz), R2(a + (R() < 0.5 ? 0 : Math.PI)), R() < 0.75 ? 1 : 0]);
    }
    // y dos o tres esperando en la explanada del portón, mirando hacia adentro
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * 4.2, px = gate.x - nx * (20 + (k % 2) * 3) + gate.ux * off, pz = gate.z - nz * (20 + (k % 2) * 3) + gate.uz * off;
      if (pointInRing(px, pz, r) && clear(px, pz, 2) && R() < 0.8) pk.push([r1(px), r1(pz), R2(Math.atan2(-nz, -nx)), R() < 0.6 ? 1 : 0]);
    }
    C.depots.push({ k: d.id, n: d.nm, z: d.zn, lot: flat(r), a: R2(a), blocks, gate: [r1(gate.x), r1(gate.z), R2(nx), R2(nz)], rs, pk, area: Math.round(d.a) });
    if (!blocks.length) C.notes.push('patio sin espacio para bloques: ' + d.nm);
  }

  // ---------- la fila de tráileres antes de la entrada de cada puerto ----------
  // se sigue hacia atrás el camino que baja al puerto: desde el vértice de la entrada, el vecino de afuera que más
  // tráileres trae (el que más arriba está en el campo y lleva marca), unos 260 m, en el borde derecho de la calle
  for (const [key, id] of GATES) {
    const k = key === 'contecon' ? 0 : 1;
    const lot = ringOf(id) && lotsOf([id])[0];
    let start = null;
    // a Contecon y a TPG: donde entra al lote el camino que baja desde el puente Vicente Rocafuerte
    const via = key === 'contecon' ? [LA[0]] : key === 'tpg' ? LB.filter((l) => l.id !== 1006774975 && l.id < 1006800000) : null;
    if (via && bridge.length) {
      let n = bridge[0], g = 0;
      while (n && g++ < 20000 && !inLots(via, n.x, n.z)) n = nextOf(n, k);
      if (n && inLots(via, n.x, n.z)) start = n;
    }
    if (start) {
      // listo
    } else if (key === 'contecon') {
      // el control vehicular: el vértice marcado más cercano a él, ya dentro del puerto
      const r = ringOf(id); if (!r) { C.notes.push('sin el control vehicular de Contecon'); continue; }
      const [gx, gz] = centroid(r);
      let bd = Infinity;
      for (const n of N.values()) if (n.m && n.f[k] >= 0) { const dd = Math.hypot(n.x - gx, n.z - gz); if (dd < bd) { bd = dd; start = n; } }
      if (bd > 120) start = null;
    } else if (lot) {
      // el vértice marcado de afuera del lote, a menos de 15 m del borde, por donde baja el campo
      let bd = Infinity;
      for (const n of N.values()) {
        if (!n.m || !(n.f[k] >= 0) || inLots([lot], n.x, n.z)) continue;
        const nx = nextOf(n, k);
        if (!nx || !inLots([lot], nx.x, nx.z)) continue;
        if (n.f[k] < bd) { bd = n.f[k]; start = n; }
      }
    }
    if (!start) { C.notes.push('sin entrada para la fila: ' + key); continue; }
    // hacia atrás: el vecino que llega a este vértice bajando por el campo, por la calle de afuera
    // (de los que llegan, el que sigue más derecho por la calle más grande: la fila no dobla a una calle lateral; las
    // avenidas suman y las calles de servicio y de barrio restan)
    const cands = (n, path, loose) => {
      const out = [];
      const back = path.length > 1 ? Math.atan2(n.z - path[path.length - 2].z, n.x - path[path.length - 2].x) : null;
      for (const { n: o, corr } of n.in) {
        if ((!o.m && !loose) || nextOf(o, k) !== n || path.includes(o)) continue;
        const via = o.recs.find(([rr]) => n.recs.some(([r2]) => r2 === rr));
        const t = via ? via[0].t : '';
        const big = /trunk|primary|secondary|tertiary|motorway/.test(t) ? 2 : /service|residential|living_street/.test(t) && !(via && via[0].pa) ? -2 : 0;
        const a = Math.atan2(o.z - n.z, o.x - n.x);
        const turn = back === null ? 0 : Math.abs(Math.atan2(Math.sin(a - back), Math.cos(a - back)));
        out.push({ o, big, sc: (corr ? 3 : 0) + big - turn * 2 });
      }
      out.sort((p, q) => q.sc - p.sc);
      // (en la segunda pasada, la calle de servicio o de barrio solo si no hay otra)
      return loose && out.some((c) => c.big >= 0) ? out.filter((c) => c.big >= 0) : out;
    };
    const walk = (start, loose, look = true) => {
      const path = [start];
      let n = start, len = 0, g = 0;
      while (len < 300 && g++ < 200) {
        let cs = cands(n, path, loose);
        // (en la segunda pasada mira adelante: prefiere la calle por la que la fila sigue más de 60 m, como la
        // Av. 29 SO en Naportec, a la vuelta corta del retorno que hay frente a la puerta)
        if (loose && look && cs.length > 1) {
          const far = cs.filter(({ o }) => walk(o, true, false).len + Math.hypot(o.x - n.x, o.z - n.z) > 60);
          if (far.length) cs = far;
        }
        if (!cs.length) break;
        const prev = cs[0].o;
        len += Math.hypot(prev.x - n.x, prev.z - n.z);
        path.push(prev); n = prev;
      }
      return { path, len };
    };
    let { path, len } = walk(start, false);
    if (len < 40) ({ path, len } = walk(start, true));
    if (len < 40) { C.notes.push('fila muy corta: ' + key); continue; }
    // puestos cada 19 m a lo largo del camino (del más cercano a la entrada al último), al borde derecho
    const slots = [];
    let acc = 25; // deja libre el cruce de la entrada
    for (let i = 0; i < path.length - 1 && slots.length < 12; i++) {
      const p = path[i], q = path[i + 1], L = Math.hypot(q.x - p.x, q.z - p.z);
      if (L < 0.5) continue;
      const rec = p.recs.find(([rr]) => q.recs.some(([r2]) => r2 === rr));
      const w = rec ? rec[0].w || 8 : 8;
      // el tráiler mira hacia la entrada (de q a p); su derecha
      const hx = (p.x - q.x) / L, hz = (p.z - q.z) / L, rx = -hz, rz = hx;
      for (let t = acc; t < L; t += 19) {
        const x = p.x - hx * t, z = p.z - hz * t;
        // lejos de los cruces (vértices con más de dos calles)
        if ([p, q].some((o) => o.out.length + o.in.length > 4 && Math.hypot(o.x - x, o.z - z) < 22)) continue;
        // la plataforma sale 8.6 m hacia atrás del centro del cabezal
        slots.push([r1(x + rx * (w / 2 + 1.4)), r1(z + rz * (w / 2 + 1.4)), R2(Math.atan2(hz, hx))]);
        acc = t + 19;
        if (slots.length >= 12) break;
      }
      acc = Math.max(0, acc - L);
    }
    if (slots.length) C.queues.push({ k: key, s: slots });
    C.goals[key] = [r1(start.x), r1(start.z)];
  }
  for (const r of recs) delete r.pa;
  return C;
}
