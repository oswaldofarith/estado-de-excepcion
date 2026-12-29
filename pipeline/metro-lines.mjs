// Las cuatro troncales de la Metrovía (T1, T2, T3 y T4) armadas parada por parada.
//
// Cada troncal es una lista ordenada de paradas por sentido. Las paradas que ya están en OpenStreetMap
// salen de places.json (places.metro, por su nombre o por su número en esa lista); las que no están (las
// 23 de la Troncal 4, inaugurada en junio de 2025, y las terminales) se ubican con las calles que da la
// lista oficial de la Municipalidad: «en la calle A, entre B y C» es el punto medio entre los dos cruces.
// Entre una parada y la siguiente, el bus va por el camino más corto en las calles del juego (las mismas
// de public/data/regions), respetando los sentidos únicos, prefiriendo las avenidas y las calles del
// corredor de cada troncal. Así los recorridos quedan continuos y pasan justo junto a cada andén.
//
// Fuentes de los recorridos y las paradas (consultadas en diciembre de 2026):
//  - Troncal 4: lista municipal de las 23 paradas (El Universo, 25 de mayo de 2025), recorrido y carril
//    exclusivo (Primicias y Expreso, junio de 2025), orden del servicio (Moovit).
//  - Troncal 3: perfil del proyecto de la ATM (2025), con las paradas en orden y sus calles.
//  - Troncales 1 y 2: Moovit y las relaciones route=bus de OpenStreetMap (qué andén usa cada sentido).
import { readFileSync, readdirSync } from 'node:fs';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------------------------
// Las troncales. Una parada es:
//   número           → places.metro[número] (los nombres de OSM se repiten: Guasmo Sur, Barrio del IESS…)
//   'Nombre'         → la estación de places.metro con ese nombre
//   { n, on, a, b }  → parada nueva en la calle `on`, entre los cruces con `a` y `b` (expresiones sobre
//                      el nombre de la calle, sin tildes); `at` en vez de a/b: un cruce y un corrimiento
//   { n, ref }       → una terminal: el centro del área de OSM con ese id (way)
// `base` es el nombre que se muestra en el menú de viaje (las dos paradas Este y Oeste de una estación son
// el mismo destino); por defecto, el nombre sin Este, Oeste, Norte ni Sur.
// ---------------------------------------------------------------------------------------------
const C29 = 'assad bucaram|calle 29';
const T4_IN = [
  { n: 'Terminal Batallón del Suburbio', ref: 1262025840, kind: 't' },
  { n: 'Padre Canals Este', on: C29, a: 'santa lucia', b: 'santa isabel' },
  { n: 'Colegio Otto Arosemena', on: C29, a: 'lomas de sargentillo', b: 'luis adriano dillon', t: 0.3 },
  { n: 'Hospital Guayaquil', on: C29, a: 'luis adriano dillon', b: 'bolivia', t: 0.25 },
  { n: 'Mercado Santa Teresita', on: 'calle 30|penaherrera', a: 'vacas galindo', b: 'bolivia' },
  { n: 'El Árbol', on: 'portete', a: C29, b: 'manuel medina' },
  { n: 'Iglesia de Fátima', on: 'portete', a: 'domingo norero', b: 'francisco piana' },
  { n: 'El Cisne Sur', on: 'yaguachi', a: 'portete', b: 'venezuela' },
  { n: 'Puerto Lisa Sur', on: 'venezuela', a: 'nicolas segovia', b: 'guerrero martinez' },
  { n: 'Colegio San Francisco de Asís Sur', on: 'venezuela', a: 'abel castillo', b: 'babahoyo' },
  { n: 'REDIMA', on: 'venezuela', a: 'tulcan', b: 'los rios' },
  'Bloques de IESS Este', 'Estadio George Capwell Este', 'Hospital del Niño', 'Parroquia Bolivar',
  { n: 'Ayacucho', on: 'rumichaca', a: 'franco davila', b: 'ayacucho' },
  { n: 'El Castillo', on: 'garcia aviles', a: 'sucre', b: 'colon' },
  'I.E.S.S.',
  { n: 'Bahía', on: 'villamil', xz: [214, 630] } /* a unos 20 m de la esquina: el bus dobla ahí y no debe cortar el andén */,
  'El Correo', 'Jardines Del Malecón', 'Las Peñas',
  { n: 'Mercado Artesanal', on: 'cordova', a: 'loja', b: 'juan montalvo' },
  { n: 'La Merced', on: 'urdaneta', xz: [235, -378] },
  { n: 'Los Próceres', on: 'garcia aviles', a: 'velez', b: 'luque' },
];
const T4_OUT = [
  'Los Próceres', 'El Castillo', { n: 'Parque Chile', on: 'febres cordero', a: 'garaycoa|garaicoa', b: 'seis de marzo' }, 'Parroquia Bolivar', 'Hospital del Niño', 'Estadio George Capwell Oeste',
  { n: 'Escuela Gabriel Pino Roca', on: 'gomez valverde', a: 'los rios', b: 'tulcan', base: 'REDIMA' },
  { n: 'Colegio San Francisco de Asís Norte', on: 'gomez valverde', a: 'abel castillo', b: 'guerrero valenzuela' },
  { n: 'Puerto Lisa Norte', on: 'gomez valverde', a: 'nicolas segovia', b: 'alfredo valenzuela' },
  { n: 'El Cisne Norte', on: 'portete', a: 'maulme', b: 'yaguachi' },
  { n: 'Iglesia de Fátima', on: 'portete', a: 'francisco piana', b: 'domingo norero' },
  { n: 'El Árbol', on: 'portete', a: 'manuel medina', b: C29 },
  { n: 'Mercado Santa Teresita', on: 'calle 30|penaherrera', a: 'bolivia', b: 'vacas galindo' },
  { n: 'Hospital Guayaquil', on: C29, a: 'bolivia', b: 'luis adriano dillon', t: 0.75 },
  { n: 'Colegio Otto Arosemena', on: C29, a: 'luis adriano dillon', b: 'lomas de sargentillo', t: 0.7 },
  { n: 'Padre Canals Oeste', on: C29, a: 'santa lucia', b: 'pueblo viejo' },
  'Terminal Batallón del Suburbio',
];

export const LINES = [
  {
    ref: 'T1', name: 'Troncal 1', long: 'Guasmo – Río Daule', color: '#f2c200', osm: true,
    prefer: 'domingo comin|eloy alfaro|pedro carbo|malecon|menendez gilbert|boyaca|chile|rosa borja|clemente huerta|cacique tomala|27 de febrero',
    dirs: [
      { to: 'Terminal Río Daule', stops: [
        { n: 'Terminal Guasmo', st: 78 }, 32, 'Guasmo Norte', 'Floresta 2', 'Floresta 1', 'Guasmo Central', 'Los Tulipanes', 'Pradera 2',
        'Pradera 1', 'Ciudadela 9 de Octubre', 'Caraguay', 'Barrio Cuba', 'Barrio del Centenario', 'Hospital León Becerra',
        'El Astillero', 'La Providencia', 'Plaza de La Integración', 'Biblioteca Municipal', 'El Correo', 'Banco Central',
        'Jardines Del Malecón', 'Las Peñas', 'Base Naval', 'Santa Leonor',
        { n: 'Terminal Río Daule', ref: 37450135, kind: 't' },
      ] },
      { to: 'Terminal Guasmo', stops: [
        'Terminal Río Daule', 'Santa Leonor', 'Base Naval', 77, 'Hospital Luis Vernaza', 'Boca 9', 'Catedral', 'I.E.S.S.',
        { n: 'La Providencia Oeste', st: 79 }, 'El Astillero', 'Hospital León Becerra', 'Barrio del Centenario', 'Barrio Cuba', 'Caraguay', 'Ciudadela 9 de Octubre', 'Pradera 1',
        'Pradera 2', 'Los Tulipanes', 'Guasmo Central', 'Floresta 1', 'Floresta 2', 'Guasmo Norte', 32, 'Terminal Guasmo',
      ] },
    ],
  },
  {
    ref: 'T2', name: 'Troncal 2', long: '25 de Julio – Río Daule', color: '#3aa655', osm: true,
    prefer: '25 de julio|quito|pedro moncayo|machala|americas|aviacion|pio jaramillo|tungurahua|jose mascote',
    dirs: [
      { to: 'Terminal Río Daule', stops: [
        { n: 'Terminal 25 de Julio', ref: 244947990, kind: 't', model: 0 }, 'U. Agraria', 'Hospital del I.E.S.S.', 'Mall del Sur',
        'Sagrada Familia Este', 84, 'Plaza de Artes Este', 'Bloques de IESS Este', 'Estadio George Capwell Este', 'Hospital del Niño',
        'Parroquia Bolivar', 'Mercado Cuatro Manzanas', 'Maternidad Enrique Sotomayor', 'Iglesia de La Victoria', 'Plaza del Centenario',
        'Colegio San Augustin', 'Coliseo Cerrado V.P.', 'Colegio Aguirre Abad', 'Aviación Civil Este', 'Aviación Naval Este',
        'Centro de Convenciones Oeste', 'Cdla. Simón Bolívar', 'Aeropuerto', 'Terminal Río Daule',
      ] },
      { to: 'Terminal 25 de Julio', stops: [
        'Terminal Río Daule', 'Aeropuerto', 'Cdla. Simón Bolívar', 'Centro de Convenciones Este', 'Aviación Naval Oeste',
        'Aviación Civil Oeste', 'Colegio Aguirre Abad', 'Coliseo Cerrado V.P.', 'Colegio San Augustin', 'Plaza del Centenario',
        'Iglesia de La Victoria', 'Maternidad Enrique Sotomayor', 'Mercado Cuatro Manzanas', 'Parroquia Bolivar', 'Hospital del Niño',
        'Estadio George Capwell Oeste', 'Bloques de IESS Oeste', 'Plaza de Artes Oeste', 83, 'Sagrada Familia Oeste', 'Viejo Cangrejal',
        'Mall del Sur', 'Hospital del I.E.S.S.', 'Cdla. La Sopeña', 'U. Agraria', 'Terminal 25 de Julio',
      ] },
    ],
  },
  {
    ref: 'T3', name: 'Troncal 3', long: 'Bastión Popular – Centro', color: '#2f7fd1', osm: true,
    prefer: 'marcel laniado|camilo ponce|martha bucaram|carlos julio arosemena|1 de mayo|primero de mayo|tulcan|sucre|10 de agosto|clemente ballen|pedro carbo',
    dirs: [
      { to: 'I.E.S.S.', stops: [
        { n: 'Terminal Bastión Popular', ref: 172977396, kind: 't' }, 'Parque California', 'Inmaconsa', 'Luz del Guayas', 'Fuerte Huancavilca',
        'Florida', 'Gallegos Lara', 'Av. Juan Tanca Marengo', 'Prosperina', 'Colegio Dolores Sucre', 'Cerros de Mapasingue', 'Mapasingue',
        'Centro de Arte', 'Federación Deportivo del Guayas', 'Colegio 28 de Mayo', 'Las Monjas', 'Bellavista', 'Universidad Católica',
        'Ciudadela Ferroviaria', 'Universidad de Guayaquil', 'Colegio Vicente Rocafuerte', 'I.E.S.S.',
      ] },
      { to: 'Terminal Bastión Popular', stops: [
        'I.E.S.S.', 'Biblioteca Municipal', 'García Avilés', 'Mercado Central', 'Plaza La Victoria', 'Calle Esmeraldas',
        'Colegio Vicente Rocafuerte', 'Universidad de Guayaquil', 'Ciudadela Ferroviaria', 'Universidad Católica', 'Bellavista', 'Las Monjas',
        'Colegio 28 de Mayo', 'Federación Deportivo del Guayas', 'Centro de Arte', 'Mapasingue', 'Cerros de Mapasingue', 'Colegio Dolores Sucre',
        'Prosperina', 'Av. Juan Tanca Marengo', 'Gallegos Lara', 'Florida', 'Fuerte Huancavilca', 'Luz del Guayas', 'Inmaconsa',
        'Parque California', 'Terminal Bastión Popular',
      ] },
    ],
  },
  {
    ref: 'T4', name: 'Troncal 4', long: 'Suburbio – Centro', color: '#8e44ad',
    prefer: 'assad bucaram|calle 29|calle 30|penaherrera|portete|yaguachi|venezuela|gomez valverde|febres cordero|rumichaca|garcia aviles|villamil|cordova|urdaneta|riobamba|quito|pedro moncayo|machala',
    dirs: [
      { to: 'el Centro', stops: T4_IN },
      { to: 'el Suburbio', stops: T4_OUT },
    ],
  },
  {
    // la variante Expreso Playita de la Troncal 2: sus paradas del Guasmo Sur (por Abdón Calderón, Clemente Huerta y la
    // 25 de Julio) ya están en OSM; hacia el norte solo para en algunas estaciones de la Troncal 2 y da la vuelta en el
    // Colegio Aguirre Abad (Moovit, diciembre de 2026). Los buses van por la relación «Express - Playita» de OSM (EX).
    ref: 'EX', tag: 'T2 Exp', name: 'Troncal 2 Expreso Playita', long: 'La Playita – Aguirre Abad', color: '#e0662a', osm: true,
    prefer: 'abdon calderon|clemente huerta|25 de julio|quito|pedro moncayo|machala',
    dirs: [
      { to: 'Colegio Aguirre Abad', stops: [
        'La Playita', 'La Placita', 'Abdón Calderón', 'Unión de Bananeros', 'Martín Avilés', 'Iglesia La Dolorosa', 'Las Canchas',
        'Virgen de Monserrate', 'Mercado Las Esclusas', 'Roberto Serrano', 'Valdivia', 'U. Agraria', 'Hospital del I.E.S.S.', 'Mall del Sur',
        'Parroquia Bolivar', 'Iglesia de La Victoria', 'Plaza del Centenario', 'Colegio San Augustin', 'Colegio Aguirre Abad',
      ] },
      { to: 'La Playita', stops: [
        'Colegio Aguirre Abad', 'Colegio San Augustin', 'Plaza del Centenario', 'Iglesia de La Victoria', 'Parroquia Bolivar', 'Mall del Sur',
        'Hospital del I.E.S.S.', 'U. Agraria', 'Valdivia', 'Roberto Serrano', 'Juan Pendola', 'Mercado Las Esclusas', 'Virgen de Monserrate',
        'Las Canchas', 'Iglesia La Dolorosa', 'Martín Avilés', 'Unión de Bananeros', 'Abdón Calderón', 'La Placita', 'La Playita',
      ] },
    ],
  },
];

// ---------------------------------------------------------------------------------------------
// el grafo de calles del juego (las mismas reglas que src/graph.js)
// ---------------------------------------------------------------------------------------------
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const COST = { motorway: 1.3, trunk: 1, primary: 1, secondary: 1, tertiary: 1.1, motorway_link: 1.3, trunk_link: 1.15, primary_link: 1.1, secondary_link: 1.1, tertiary_link: 1.15, unclassified: 1.5, residential: 1.7, living_street: 3, road: 1.6, service: 4 };

export function loadGraph(regionsDir) {
  const nodes = new Map(), edges = [], buildings = [];
  const node = (x, z) => { const k = x + ',' + z; let n = nodes.get(k); if (!n) nodes.set(k, (n = { x, z, out: [], nb: new Set(), id: nodes.size })); return n; };
  for (const f of readdirSync(regionsDir)) {
    if (!f.endsWith('.json')) continue;
    const reg = JSON.parse(readFileSync(new URL(f, regionsDir), 'utf8'));
    for (const ch of Object.values(reg)) {
      for (const r of ch.roads || []) {
        if (!DRIVE.has(r.t)) continue;
        for (let i = 0; i < r.p.length - 2; i += 2) {
          const a = node(r.p[i], r.p[i + 1]), b = node(r.p[i + 2], r.p[i + 3]);
          if (a === b) continue;
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          const mk = (u, v) => { const e = { a: u, b: v, len, w: r.w, t: r.t, name: r.n || '', nn: norm(r.n), one: !!r.o, bridge: !!r.b, id: edges.length }; edges.push(e); u.out.push(e); return e; };
          const f1 = mk(a, b);
          if (!r.o) { const f2 = mk(b, a); f1.rev = f2; f2.rev = f1; }
          a.nb.add(b); b.nb.add(a);
        }
      }
      for (const b of ch.buildings || []) if (b.p && b.p.length >= 6) buildings.push(b.p);
    }
  }
  // índice espacial de aristas (celdas de 40 m)
  const CELL = 40, cells = new Map();
  for (const e of edges) {
    const i0 = Math.floor(Math.min(e.a.x, e.b.x) / CELL), i1 = Math.floor(Math.max(e.a.x, e.b.x) / CELL);
    const j0 = Math.floor(Math.min(e.a.z, e.b.z) / CELL), j1 = Math.floor(Math.max(e.a.z, e.b.z) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 100003 + j; let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(e); }
  }
  const near = (x, z, R) => {
    const out = new Set();
    for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) {
      const l = cells.get(i * 100003 + j); if (l) for (const e of l) out.add(e);
    }
    return out;
  };
  // edificios en una grilla gruesa, para no poner una parada dentro de una casa
  const BC = 60, bcells = new Map();
  for (const p of buildings) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    for (let i = Math.floor(x0 / BC); i <= Math.floor(x1 / BC); i++) for (let j = Math.floor(z0 / BC); j <= Math.floor(z1 / BC); j++) { const k = i * 100003 + j; let l = bcells.get(k); if (!l) bcells.set(k, (l = [])); l.push(p); }
  }
  const inBuilding = (x, z) => {
    for (const p of bcells.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)) || []) {
      let c = false;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) c = !c;
      }
      if (c) return true;
    }
    return false;
  };
  return { nodes, edges, near, inBuilding };
}

const proj = (e, x, z) => {
  const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - e.a.x) * dx + (z - e.a.z) * dz) / L2));
  const px = e.a.x + dx * t, pz = e.a.z + dz * t;
  return { t, px, pz, d: Math.hypot(x - px, z - pz) };
};
const dirOf = (e) => [(e.b.x - e.a.x) / (e.len || 1), (e.b.z - e.a.z) / (e.len || 1)];

// ---------------------------------------------------------------------------------------------
// ubicar una parada nueva con los nombres de las calles
// ---------------------------------------------------------------------------------------------
function streetPoint(G, spec) {
  const on = new RegExp(spec.on), A = new RegExp(spec.a), B = new RegExp(spec.b);
  const onEdges = G.edges.filter((e) => on.test(e.nn));
  // el cruce de la calle `on` con `re`: el nodo compartido, o el punto de `on` más cerca de `re` (< 25 m)
  const cross = (re) => {
    const pts = [];
    const onNodes = new Set(); for (const e of onEdges) { onNodes.add(e.a); onNodes.add(e.b); }
    for (const n of onNodes) if (n.out.some((e) => re.test(e.nn)) || [...n.nb].some((m) => m.out.some((e) => (e.b === n) && re.test(e.nn)))) pts.push([n.x, n.z]);
    if (pts.length) return pts;
    let best = null;
    for (const e of G.edges) {
      if (!re.test(e.nn)) continue;
      for (const q of [e.a, e.b]) for (const o of onEdges) { const p = proj(o, q.x, q.z); if (p.d < 25 && (!best || p.d < best.d)) best = { d: p.d, x: p.px, z: p.pz }; }
    }
    return best ? [[best.x, best.z]] : [];
  };
  const ca = cross(A), cb = cross(B);
  if (!ca.length || !cb.length) return null;
  // el par de cruces más cercano entre sí (las calles largas cruzan varias veces)
  let best = null;
  for (const a of ca) for (const b of cb) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 3 && d < 1200 && (!best || d < best.d)) best = { a, b, d }; }
  if (!best) return null;
  const t = spec.t ?? 0.5;
  return { x: best.a[0] + (best.b[0] - best.a[0]) * t, z: best.a[1] + (best.b[1] - best.a[1]) * t, ax: best.a, bx: best.b, d: best.d, on };
}

// ---------------------------------------------------------------------------------------------
// el camino más corto entre dos aristas dirigidas (A*, sin dar la vuelta en U en la misma calle)
// ---------------------------------------------------------------------------------------------
function route(G, e0, e1, prefer, maxLen) {
  if (e0 === e1) return [e0];
  const pref = prefer ? new RegExp(prefer) : null;
  const tx = e1.a.x, tz = e1.a.z;
  const cost = (e) => e.len * (COST[e.t] || 2) * (pref && pref.test(e.nn) ? 0.6 : 1);
  const h = (n) => Math.hypot(n.x - tx, n.z - tz) * 0.6;
  const g = new Map([[e0.id, 0]]), from = new Map();
  const open = [{ e: e0, f: h(e0.b) }];
  const push = (it) => { open.push(it); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p].f <= open[i].f) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
  const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < open.length && open[l].f < open[m].f) m = l; if (r < open.length && open[r].f < open[m].f) m = r; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
  let n = 0;
  while (open.length) {
    const { e } = pop();
    if (e === e1) break;
    const ge = g.get(e.id);
    if (ge > maxLen || ++n > 400000) return null;
    const [dx, dz] = dirOf(e);
    for (const o of e.b.out) {
      if (o === e.rev && e.b.out.length > 1) continue;
      const [ox, oz] = dirOf(o);
      const turn = dx * ox + dz * oz; // 1 derecho, −1 vuelta en U
      const pen = turn < -0.7 ? 120 : turn < 0.2 ? 18 : turn < 0.8 ? 4 : 0;
      const ng = ge + cost(o) + pen;
      if (ng < (g.get(o.id) ?? Infinity)) { g.set(o.id, ng); from.set(o.id, e); push({ e: o, f: ng + h(o.b) }); }
    }
  }
  if (!from.has(e1.id)) return null;
  const path = [e1];
  for (let e = e1; e !== e0;) { e = from.get(e.id); path.push(e); }
  return path.reverse();
}

// ---------------------------------------------------------------------------------------------
// armar las troncales
// ---------------------------------------------------------------------------------------------
export function buildLines(places, regionsDir, osm, relRoutes = []) {
  const G = loadGraph(regionsDir);
  const base = places.metro;
  const stations = base.map((s) => ({ ...s }));
  const extra = new Map(); // nombre de una parada nueva -> índice en stations
  const notes = [];
  const byName = (name) => {
    const k = norm(name);
    const i = stations.findIndex((s) => norm(s.n) === k);
    return i >= 0 ? i : -1;
  };
  // el centro de un área de OSM (para las terminales)
  const areaCenter = (ref) => {
    const w = osm.ways.get(ref); if (!w) return null;
    const pts = w.nodes.map((id) => osm.nodes.get(id)).filter(Boolean).map((n) => osm.proj(n.lat, n.lon));
    if (!pts.length) return null;
    return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  };
  // una parada nueva: { n, x, z, kind } por ahora; se orienta con la calle al rutear
  const keyOf = (spec) => [spec.n, spec.on, spec.a, spec.b, spec.xz, spec.ref, spec.stop, spec.st].join('|');
  const newStop = (spec) => {
    if (extra.has(keyOf(spec))) return extra.get(keyOf(spec));
    let x, z, approx = false;
    if (spec.st != null) { const s = stations[spec.st]; s.n = spec.n; if (spec.base) s.b = spec.base; extra.set(keyOf(spec), spec.st); return spec.st; }
    if (spec.ref) { const c = areaCenter(spec.ref); if (!c) { notes.push(`${spec.n}: no está el área ${spec.ref} en OSM`); return -1; } [x, z] = c; }
    else if (spec.stop) { [x, z] = spec.stop; }
    else if (spec.xz) { [x, z] = spec.xz; approx = true; }
    else {
      const p = streetPoint(G, spec);
      if (!p) { notes.push(`${spec.n}: no encontré la calle o los cruces (${spec.on} entre ${spec.a} y ${spec.b})`); return -1; }
      x = p.x; z = p.z; approx = spec.t != null;
      var hd = [p.bx[0] - p.ax[0], p.bx[1] - p.ax[1]];
    }
    const s = { n: spec.n, x, z, a: 0, l: spec.kind === 't' ? 30 : 12, w: spec.kind === 't' ? 6 : 2.2, d: 2, k: spec.kind || (spec.stop ? 'm' : 'p'), nw: 1 };
    if (spec.base) s.b = spec.base;
    if (spec.model === 0) s.nm = 1; // la terminal ya tiene su modelo (sur2.js)
    if (approx) s.ap = 1;
    if (hd) { const l = Math.hypot(hd[0], hd[1]) || 1; s.hd = [hd[0] / l, hd[1] / l]; }
    stations.push(s);
    const i = stations.length - 1;
    extra.set(keyOf(spec), i);
    return i;
  };
  const resolve = (stop) => {
    if (typeof stop === 'number') return stop;
    if (typeof stop === 'string') {
      const i = byName(stop);
      if (i < 0) notes.push(`no encontré la estación «${stop}»`);
      return i;
    }
    const i = byName(stop.n);
    if (i >= 0 && stop.on == null && stop.ref == null && stop.stop == null && stop.st == null) return i;
    if (stop.st != null) return newStop(stop);
    // misma parada nueva ya creada (la terminal al otro extremo)
    if (stop.ref != null) { const j = stations.findIndex((s) => s.nw && s.n === stop.n); if (j >= 0) return j; }
    return newStop(stop);
  };

  // la arista donde para el bus, en el sentido de la marcha (h: hacia dónde va)
  const snap = (s, h, pref, fresh, wide) => {
    const R = s.k === 't' ? 90 : wide ? 70 : fresh ? 30 : 34;
    let best = null;
    for (const e of G.near(s.x, s.z, R)) {
      if (e.bridge) continue;
      const p = proj(e, s.x, s.z);
      if (p.d > R) continue;
      const [dx, dz] = dirOf(e);
      const c = dx * h[0] + dz * h[1];
      if (s.k !== 't' && c < 0.3) continue;
      let score = p.d + (1 - c) * 25 + (COST[e.t] || 2) * 4;
      if (pref && pref.test(e.nn)) score -= 6;
      if (e.t === 'service' && !/metrov|troncal/.test(e.nn)) score += 8;
      if (fresh && s.on && !s.on.test(e.nn)) score += 30;
      // un andén de OSM: el bus tiene que quedar del lado de sus puertas
      if (!s.nw || s.k === 'm') {
        const ux = Math.cos(s.a), uz = Math.sin(s.a);
        const lat = (p.px - s.x) * -uz + (p.pz - s.z) * ux;
        const sd = Math.sign(lat);
        if (!((sd > 0 && s.d & 1) || (sd < 0 && s.d & 2))) score += 15;
      }
      if (!best || score < best.score) best = { e, p, score };
    }
    return best;
  };

  const out = [], lines = [], far = [];
  for (const L of LINES) {
    const pref = new RegExp(L.prefer);
    const lineDirs = [];
    for (const D of L.dirs) {
      const ids = D.stops.map(resolve).filter((i) => i >= 0);
      // orientación de cada parada: hacia la siguiente
      const snaps = [];
      for (let k = 0; k < ids.length; k++) {
        const s = stations[ids[k]];
        const P = stations[ids[Math.max(0, k - 1)]], N = stations[ids[Math.min(ids.length - 1, k + 1)]];
        let hx = N.x - P.x, hz = N.z - P.z;
        const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
        if (!s.nw || s.k === 'm') { const ux = Math.cos(s.a), uz = Math.sin(s.a), c = ux * hx + uz * hz; if (Math.abs(c) > 0.3) { hx = ux * Math.sign(c); hz = uz * Math.sign(c); } }
        if (s.hd && s.k !== 't') { hx = s.hd[0]; hz = s.hd[1]; }
        const ss = { ...s, on: s.nw && D.stops[k] && D.stops[k].on ? new RegExp(D.stops[k].on) : null };
        let sn = snap(ss, [hx, hz], pref, !!s.nw);
        if (!sn && !s.nw) { sn = snap(ss, [hx, hz], pref, false, true); if (sn) far.push(`${L.ref}: «${s.n}» a ${Math.round(sn.p.d)} m de la calle`); }
        if (!sn) { notes.push(`${L.ref} → ${D.to}: «${s.n}» lejos de una calle para buses`); snaps.push(null); continue; }
        snaps.push(sn);
      }
      // T1 a T3: el recorrido es el de las relaciones de OSM (por el carril exclusivo del parterre);
      // aquí solo se ubican las terminales y se mide la distancia entre paradas
      if (L.osm) {
        const st = [], sa = [];
        let d = 0;
        for (let k = 0; k < ids.length; k++) {
          const s = stations[ids[k]];
          if (s.nw && !s.placed && snaps[k]) placeStop(G, s, snaps[k], notes);
          if (k) { const q = stations[ids[k - 1]]; d += Math.hypot(s.x - q.x, s.z - q.z) * 1.25; }
          st.push(ids[k]); sa.push(Math.round(d));
        }
        lineDirs.push({ to: D.to, st, sa, len: Math.round(d), osm: true });
        continue;
      }
      // los recorridos entre paradas
      const pts = [], st = [], sa = [];
      let len = 0, prev = null;
      const add = (x, z) => {
        const l = pts.length;
        if (l) { const d = Math.hypot(x - pts[l - 2], z - pts[l - 1]); if (d < 0.3) return; len += d; }
        pts.push(x, z);
      };
      for (let k = 0; k < ids.length; k++) {
        const sn = snaps[k]; if (!sn) continue;
        if (prev) {
          const gap = Math.hypot(sn.p.px - prev.p.px, sn.p.pz - prev.p.pz);
          const path = route(G, prev.e, sn.e, L.prefer, Math.max(6000, gap * 12));
          if (!path) { notes.push(`${L.ref} → ${D.to}: no hay camino de «${stations[ids[k - 1]].n}» a «${stations[ids[k]].n}»`); prev = sn; add(sn.p.px, sn.p.pz); st.push(ids[k]); sa.push(Math.round(len)); continue; }
          if (path.length === 1) add(sn.p.px, sn.p.pz);
          else {
            add(prev.e.b.x, prev.e.b.z);
            for (let i = 1; i < path.length - 1; i++) add(path[i].b.x, path[i].b.z);
            add(sn.p.px, sn.p.pz);
          }
          const pl = path.reduce((a, e) => a + e.len, 0);
          if (pl > gap * 2.6 + 250) notes.push(`${L.ref} → ${D.to}: rodeo de ${Math.round(pl)} m entre «${stations[ids[k - 1]].n}» y «${stations[ids[k]].n}» (${Math.round(gap)} m en línea recta)`);
        } else add(sn.p.px, sn.p.pz);
        st.push(ids[k]); sa.push(Math.round(len));
        prev = sn;
        // la parada nueva se orienta con su calle y se pone en la vereda de la derecha (o en el andén de la terminal)
        const s = stations[ids[k]];
        if (s.nw && !s.placed) placeStop(G, s, sn, notes);
      }
      // un poco de calle antes de la primera parada y después de la última, para que el bus llegue y se vaya
      const sn0 = snaps.find(Boolean), snN = [...snaps].reverse().find(Boolean);
      const head = [], tail = [];
      if (sn0) { let e = sn0.e; head.push(e.a.x, e.a.z); }
      if (snN) { tail.push(snN.e.b.x, snN.e.b.z); }
      const full = [...head, ...pts];
      len += head.length ? Math.hypot(pts[0] - head[0], pts[1] - head[1]) : 0;
      const off = head.length ? Math.hypot(pts[0] - head[0], pts[1] - head[1]) : 0;
      if (tail.length) { const l = full.length; const d = Math.hypot(tail[0] - full[l - 2], tail[1] - full[l - 1]); if (d > 0.3) { full.push(...tail); len += d; } }
      const dir = { ref: L.ref, name: `${stations[ids[0]].n.replace(/^Terminal /, '')} → ${D.to.replace(/^Terminal /, '')}`, to: D.to, color: L.color, len: Math.round(len), st, sa: sa.map((v) => Math.round(v + off)), p: full.map((v) => Math.round(v * 2) / 2) };
      out.push(dir);
      lineDirs.push(dir);
      console.log(`${L.ref} → ${D.to}: ${(len / 1000).toFixed(1)} km, ${st.length} paradas`);
    }
    lines.push({ ref: L.ref, tag: L.tag, name: L.name, long: L.long, color: L.color, dirs: lineDirs.map((d) => ({ to: d.to, st: d.st, sa: d.sa, len: d.len })) });
  }
  // los recorridos de OSM de T1 a T3: solo paran en las estaciones de su troncal (y en sus terminales)
  for (const L of lines) {
    const def = LINES.find((x) => x.ref === L.ref);
    if (!def.osm) continue;
    const mine = new Set(L.dirs.flatMap((d) => d.st));
    for (const r of relRoutes) if (r.ref === L.ref) {
      r.st = r.st.filter((i) => mine.has(i));
      for (const i of mine) if (stations[i].k === 't' && !r.st.includes(i)) {
        const s = stations[i];
        for (let k = 0; k < r.p.length - 2; k += 2) if (Math.hypot(r.p[k] - s.x, r.p[k + 1] - s.z) < 60) { r.st.push(i); break; }
      }
      out.push(r);
    }
  }
  // nombre de cada destino en el menú (las dos paradas Este y Oeste son el mismo destino)
  for (const s of stations) if (!s.b && !/\b(del?|la)\s+\S+$/i.test(s.n || '')) { const b = String(s.n || '').replace(/\s+(Este|Oeste|Norte|Sur)$/i, ''); if (b !== s.n) s.b = b; }
  // qué troncales paran en cada estación
  for (const r of out) for (const i of r.st) { const s = stations[i]; s.ln = [...new Set([...(s.ln || []), r.ref])].sort(); }
  for (const L of lines) for (const d of L.dirs) for (const i of d.st) { const s = stations[i]; s.ln = [...new Set([...(s.ln || []), L.ref])].sort(); }
  for (const s of stations) { delete s.placed; delete s.on; delete s.hd; }
  return { routes: out, lines, stations, notes, far, graph: G };
}

// parada nueva junto a su arista: andén en la vereda de la derecha, de cara a la calle. Prueba a correrlo a lo largo
// (y, en las terminales, a hacerlo más angosto) hasta que no pise una casa ni la calzada de ninguna calle: ni la
// bocacalle de una transversal ni la otra calzada de la misma avenida.
function placeStop(G, s, sn, notes) {
  s.placed = true;
  const e = sn.e, [dx, dz] = dirOf(e);
  // a la derecha del sentido de marcha (x − dz·d, z + dx·d)
  const rx = -dz, rz = dx;
  const px = sn.p.px, pz = sn.p.pz;
  const L = s.l, half = s.k === 't' ? 0.4 : 0.35;
  const roads = [...G.near(px, pz, L / 2 + 60)].filter((r) => !r.bridge);
  // cuánto pisa un andén de ancho W corrido du a lo largo y oo de lado: [metros de calzada, puntos dentro de una casa]
  const hits = (du, oo, W) => {
    let road = 0, house = 0;
    const n = Math.max(4, Math.round(L / 2));
    for (let k = 0; k <= n; k++) for (const v of [-W / 2, 0, W / 2]) {
      const u = du - L / 2 + (L * k) / n, x = px + dx * u + rx * (oo + v), z = pz + dz * u + rz * (oo + v);
      if (G.inBuilding(x, z)) house++;
      for (const r of roads) { const p = proj(r, x, z); if (r.w / 2 - p.d > road) road = r.w / 2 - p.d; }
    }
    return [road, house];
  };
  let best = null;
  const widths = s.k === 't' && !s.nm ? [s.w, 5, 4, 3.4] : [s.w], far = s.nm ? 0 : 16; // (nm: la 25 de Julio ya tiene su patio hecho en sur2.js)
  for (const W of widths) for (let q = 0; q <= far; q++) for (const sd of q ? [1, -1] : [1]) for (const gap of s.nm ? [half] : [half, 0.15, 0.8]) {
    const du = q * 2 * sd, oo = e.w / 2 + W / 2 + gap;
    const [road, house] = hits(du, oo, W);
    const cost = Math.max(0, road - 0.05) * 20 + house * 3 + Math.abs(du) * 0.1 + (s.w - W) * 1.5 + Math.abs(gap - half);
    if (!best || cost < best.cost - 1e-9) best = { cost, du, oo, W, road, house };
  }
  if (best.house) notes.push(`«${s.n}»: la parada roza una casa`);
  if (best.road > 0.3) notes.push(`«${s.n}»: la parada pisa ${best.road.toFixed(1)} m de calzada`);
  s.x = Math.round((px + dx * best.du + rx * best.oo) * 10) / 10; s.z = Math.round((pz + dz * best.du + rz * best.oo) * 10) / 10;
  s.a = Math.round(Math.atan2(dz, dx) * 1000) / 1000;
  // el bus queda a la izquierda del andén (lado 2 en metrovia.js: v < 0)
  s.d = 2;
  // la terminal que cabe entre dos calzadas (Río Daule) atiende por los dos lados
  if (s.k === 't' && !s.nm) { const q = [px + dx * best.du + rx * (best.oo + best.W / 2 + 1.2), pz + dz * best.du + rz * (best.oo + best.W / 2 + 1.2)]; if (roads.some((r) => proj(r, q[0], q[1]).d < r.w / 2)) s.d = 3; }
  s.l = Math.round(L * 10) / 10; s.w = Math.round(best.W * 10) / 10;
}
