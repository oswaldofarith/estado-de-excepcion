// Prueba rápida de las rejas de los parques Seminario, La Victoria, Chile y España (parquesreja.js; las tres últimas
// usan la reja del Malecón: malecon2000.js y reja.js; la del Seminario la dibuja seminario.js). Por cada parque: que el
// anillo cierre y salga sin NaN, que tenga cuatro entradas (una por lado, cerca del centro) y sea sólida en todo lo
// demás, que world.walkCut corte un paso que la atraviesa fuera de las entradas y deje pasar por ellas, que ninguna
// calle de carros la toque y quede lugar para la vereda, que las veredas de OSM que entran al parque pasen por las
// entradas, que ningún paso de los peatones de la calle la atraviese ni la roce, que no pise edificios, la estación de
// la Metrovía, pedestales ni piletas, que el personaje (0,45 m de radio) llegue caminando a todo el parque por cada
// entrada y nada quede encerrado, y que las rejas del Malecón y del Centenario sigan iguales.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');

const THREE = await import('three');
const T = await import('../src/terrain.js');
if (!(await T.loadTerrain('public/data/'))) console.log('sin relieve: se prueba en plano');
const { ParquesReja, PARQUES, walkCut } = await import('../src/parquesreja.js');
const M2 = await import('../src/malecon2000.js');
const CR = await import('../src/centenarioreja.js');
const SEMI = await import('../src/seminario.js');
const { tramos, cortaPaso, sumaCorte } = await import('../src/reja.js');

let bad = 0;
const fail = (...m) => { console.error('FALLA:', ...m); bad++; };
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const dSeg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const regions = {};
for (const f of fs.readdirSync('public/data/regions')) { const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8')); for (const [k, c] of Object.entries(d)) regions[k] = c; }
const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));
const { graph, addRoads } = await import('../src/graph.js');
for (const [k, c] of Object.entries(regions)) if (c.roads) addRoads(k, c.roads);

if (PARQUES.length !== 4) fail('deben ser cuatro parques:', PARQUES.length);
for (const k of ['seminario', 'victoria', 'chile', 'espana']) if (!PARQUES.find((p) => p.key === k)) fail('falta el parque', k);
const LARGO = { seminario: [290, 315], victoria: [300, 340], chile: [140, 165], espana: [215, 245] };
// lo que hay armado dentro de cada parque y debe quedar libre de la reja: [x, z, radio, nombre]
const cosas = { seminario: [], victoria: [], chile: [], espana: [] };
const solidos = { seminario: [SEMI.SEM.pedestal, SEMI.SEM.pond], victoria: [], chile: [], espana: [] };
{ // la estación de la Metrovía junto a La Victoria y las demás que queden cerca de algún parque
  for (const s of places.metro || []) {
    const ux = Math.cos(s.a), uz = Math.sin(s.a), ring = [];
    for (const [u, v] of [[-s.l / 2, -s.w / 2], [s.l / 2, -s.w / 2], [s.l / 2, s.w / 2], [-s.l / 2, s.w / 2]]) ring.push(s.x + u * ux - v * uz, s.z + u * uz + v * ux);
    for (const p of PARQUES) if (Math.hypot(s.x - p.cx, s.z - p.cz) < p.r + 40) {
      solidos[p.key].push(ring); ring.metro = s.n;
      const P = (u, v) => [s.x + u * ux - v * uz, s.z + u * uz + v * ux], a = P(-s.l / 2 - 7, 0), b = P(s.l / 2 + 1.5, 0);
      for (const g of p.gates) for (const d of [-g.w / 2, 0, g.w / 2]) {
        const i = p.line.findIndex((q, k) => k < p.line.length - 1 && g.s + d <= p.line[k + 1][2]), A = p.line[i], B = p.line[i + 1], t = (g.s + d - A[2]) / (B[2] - A[2]);
        if (dSeg(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, a[0], a[1], b[0], b[1]) < s.w / 2 + 5) fail('la entrada', g.key, 'de', p.name, 'queda tapada por la estación', s.n);
      }
    }
  }
  if (!solidos.victoria.some((r) => /Victoria/.test(r.metro || ''))) fail('no se encontró la estación Iglesia de La Victoria junto al parque');
  // Chile y España (sur.js): el busto y la pileta son sólidos; árboles, bancas y faroles solo se dibujan
  try {
    const { frame } = await import('../src/sur.js');
    const S = places.south || {}, TAU = Math.PI * 2;
    for (const k of ['chile', 'espana']) {
      if (!S[k]) { fail('falta el contorno de', k, 'en places.json'); continue; }
      const f = frame(S[k], (S.front || {})[k]), d = k === 'chile' ? 2.6 : 9, r = d / 2;
      solidos[k].push([f.cx - r, f.cz - r, f.cx + r, f.cz - r, f.cx + r, f.cz + r, f.cx - r, f.cz + r]);
      if (k === 'chile') {
        for (let q = 0; q < 4; q++) { const a = (q / 4) * TAU + Math.PI / 4; cosas.chile.push([f.cx + Math.cos(a) * 8, f.cz + Math.sin(a) * 8, 1, 'banca'], [f.cx + Math.cos(a) * 10, f.cz + Math.sin(a) * 10, 0.4, 'farol']); }
        for (let q = 0; q < 8; q++) { const a = (q / 8) * TAU, rr = Math.min(f.L, f.D) * 0.4; cosas.chile.push([f.cx + Math.cos(a) * rr, f.cz + Math.sin(a) * rr, 0.5, 'árbol']); }
        for (const u of [-3, 3]) cosas.chile.push([...f.F(u, 3), 0.3, 'bandera']);
      } else {
        for (const s of [-1, 1]) for (let q = -3; q <= 3; q++) cosas.espana.push([...f.F(q * 3, s * f.D * 0.3), 0.3, 'pérgola']);
        for (const s of [-1, 1]) for (const u of [-10, 10]) cosas.espana.push([...f.F(u, s * f.D * 0.3), 1.5, 'pérgola']);
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cosas.espana.push([...f.F(u * f.L * 0.32, v * f.D * 0.15), 0.4, 'farol']);
        for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU, rr = Math.min(f.L, f.D) * 0.42; cosas.espana.push([f.cx + Math.cos(a) * rr, f.cz + Math.sin(a) * rr, 0.5, 'árbol']); }
        for (const u of [-4, 4]) cosas.espana.push([...f.F(u, f.D * 0.15), 0.3, 'bandera']);
      }
    }
  } catch (e) { console.log('(sur.js no se pudo cargar aquí: ' + String(e.message).slice(0, 90) + '; lo de adentro de Chile y España se revisa en Actions)'); }
  // el Seminario: la pileta, los jabalíes y el monumento, y las puntas de sus caminos (deben llegar a las puertas)
  const W = (u, v) => SEMI.wpt(SEMI.FP, u, v);
  cosas.seminario.push([...W(-19, -18), 6.8, 'pileta'], [...W(30.1, -21.7), 2, 'jabalíes'], [...W(2.5, 0.5), 11.5, 'plazoleta']);
}

const NO_WALK = new Set(['motorway', 'service', 'runway', 'taxiway', 'motorway_link']);
const resumen = [];
for (const p of PARQUES) {
  const { line: LINE, gates: GATES, pieces: PIECES, total: TOTAL, tramo: TRAMO } = p;
  const F = (...m) => fail(p.name + ':', ...m);
  const RING = LINE.slice(0, -1).flatMap(([x, z]) => [x, z]);
  const dRing = (x, z) => { let d = Infinity; for (let i = 0; i < LINE.length - 1; i++) d = Math.min(d, dSeg(x, z, LINE[i][0], LINE[i][1], LINE[i + 1][0], LINE[i + 1][1])); return d; };
  const dFence = (x, z) => { let d = Infinity; for (const q of PIECES) d = Math.min(d, dSeg(x, z, q[0], q[1], q[2], q[3])); return d; };
  const at = (s) => { for (let i = 0; i < LINE.length - 1; i++) { const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1]; if (s <= sb || i === LINE.length - 2) { const t = (s - sa) / (sb - sa), l = Math.hypot(bx - ax, bz - az); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, ox: (bz - az) / l, oz: -(bx - ax) / l }; } } return null; };
  const near = (x, z, r = 200) => Math.hypot(x - p.cx, z - p.cz) < p.r + r;

  // ---------- la línea ----------
  if (LINE.some((q) => !q.every(Number.isFinite))) F('la línea tiene NaN');
  if (Math.hypot(LINE[0][0] - LINE[LINE.length - 1][0], LINE[0][1] - LINE[LINE.length - 1][1]) > 1e-6) F('el anillo no cierra');
  if (LINE.length !== 5) F('el anillo debe tener cuatro lados:', LINE.length - 1);
  if (TOTAL < LARGO[p.key][0] || TOTAL > LARGO[p.key][1]) F('largo raro del anillo:', TOTAL);
  if (!inside(p.cx, p.cz, RING)) F('el centro queda fuera del anillo');
  for (const q of PIECES) { const mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2; if (inside(mx + q[6] * 0.8, mz + q[7] * 0.8, RING)) { F('la corona de la reja apunta hacia adentro en s', q[4]); break; } }
  // esquinas casi a escuadra (los parques son manzanas)
  for (let i = 0; i < 4; i++) { const a = LINE[i], b = LINE[i + 1], c = LINE[(i + 2) % 4 === 0 ? 4 : (i + 2) % 4]; const cc = i === 3 ? LINE[1] : c; const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [cc[0] - b[0], cc[1] - b[1]]; const cos = Math.abs(d1[0] * d2[0] + d1[1] * d2[1]) / (Math.hypot(...d1) * Math.hypot(...d2)); if (cos > 0.2) F('una esquina no queda a escuadra:', cos.toFixed(2)); }

  // ---------- las entradas ----------
  // una entrada al centro de cada lado; en La Victoria, el lado de la estación lleva dos, a la misma distancia del centro
  if (GATES.length !== (p.key === 'victoria' ? 5 : 4)) F('no salen las entradas que deben ser:', GATES.length);
  const lados = ['norte', 'sur', 'este', 'oeste'];
  for (const k of lados) {
    const gs = GATES.filter((q) => q.lado === k), [s0, s1] = TRAMO[k] || [0, 0];
    if (gs.length !== (p.key === 'victoria' && k === 'este' ? 2 : 1)) { F('entradas del lado', k + ':', gs.length); continue; }
    const off = Math.abs(gs.reduce((a, g) => a + g.s, 0) / gs.length - (s0 + s1) / 2) / (s1 - s0);
    if (off > 0.05) F('la entrada del lado', k, 'no queda centrada:', (off * 100).toFixed(0) + ' %');
  }
  for (const g of GATES) {
    const k = g.key, [s0, s1] = TRAMO[g.lado];
    if (g.s - g.w / 2 < s0 + 5 || g.s + g.w / 2 > s1 - 5) F('la entrada', k, 'se sale de su lado');
    if (g.w < 3.5) F('la entrada', k, 'es muy angosta:', g.w);
    for (const d of [-g.w / 2 + 0.3, 0, g.w / 2 - 0.3]) { const q = at(g.s + d); if (dFence(q.x, q.z) < 0.25) F('la entrada', k, 'tiene reja en medio'); }
    for (const d of [-g.w / 2 - 1, g.w / 2 + 1]) { const q = at(g.s + d); if (dFence(q.x, q.z) > 0.01) F('falta reja junto a la entrada', k); }
    // el lado de verdad mira hacia donde dice su nombre (x al este, z al sur)
    const q = at(g.s), want = { norte: [0, -1], sur: [0, 1], este: [1, 0], oeste: [-1, 0] }[g.lado];
    if (q.ox * want[0] + q.oz * want[1] < 0.9) F('la entrada', k, 'no mira hacia el', g.lado);
  }
  const largo = PIECES.reduce((a, q) => a + (q[5] - q[4]), 0), puertas = GATES.reduce((a, g) => a + g.w, 0);
  if (Math.abs(largo + puertas - TOTAL) > 0.5) F('la reja no cubre todo lo que no es entrada:', largo, puertas, TOTAL);

  // ---------- el corte para los peatones ----------
  for (const g of GATES) {
    const q = at(g.s);
    if (walkCut(q.x + q.ox * 3, q.z + q.oz * 3, q.x - q.ox * 3, q.z - q.oz * 3)) F('walkCut corta el paso por la entrada', g.key);
    for (const d of [-g.w / 2 - 6, g.w / 2 + 6]) { const r = at(g.s + d); if (!walkCut(r.x + r.ox * 3, r.z + r.oz * 3, r.x - r.ox * 3, r.z - r.oz * 3)) F('walkCut deja cruzar la reja junto a la entrada', g.key); }
  }
  if (walkCut(p.cx + 6, p.cz + 6, p.cx + 11, p.cz + 11)) F('walkCut corta un paso dentro del parque');

  // ---------- las calles y veredas de alrededor (datos del juego) ----------
  const cruza = cortaPaso(tramos(LINE, []));
  const porPuerta = Object.fromEntries(GATES.map((g) => [g.key, 0]));
  let minCalle = Infinity, minVereda = Infinity, calles = 0, cual = '';
  for (const c of Object.values(regions)) {
    for (const r of c.roads || []) {
      if (!r.p.some((v, i) => i % 2 === 0 && near(r.p[i], r.p[i + 1]))) continue;
      const drive = DRIVE.has(r.t);
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
        if (drive) {
          calles++;
          if (cruza(ax, az, bx, bz) || inside(ax, az, RING) || inside(bx, bz, RING)) F('una calle de carros toca la reja o entra al parque:', r.n || r.t);
          const l = Math.hypot(bx - ax, bz - az) || 1, hx = (-(bz - az) / l) * (r.w || 6) / 2, hz = ((bx - ax) / l) * (r.w || 6) / 2;
          const n = Math.max(1, Math.ceil(l / 2));
          for (let k = 0; k <= n; k++) {
            const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
            for (const q of [1, -1]) {
              if (inside(x + hx * q, z + hz * q, RING)) F('la calzada de', r.n || r.t, 'entra al parque');
              const d = dRing(x + hx * q, z + hz * q);
              if (d < minCalle) { minCalle = d; cual = r.n || r.t; }
            }
          }
        } else if (cruza(ax, az, bx, bz)) {
          if (walkCut(ax, az, bx, bz)) { F('una vereda de OSM cruza la reja fuera de las entradas:', r.t, [ax, az, bx, bz].map((q) => q.toFixed(0))); continue; }
          let best = null, bd = Infinity;
          for (const g of GATES) { const q = at(g.s), d = dSeg(q.x, q.z, ax, az, bx, bz); if (d < bd) { bd = d; best = g; } }
          if (bd > best.w / 2) F('una vereda cruza el anillo lejos de toda entrada'); else porPuerta[best.key]++;
        } else if (r.t === 'footway' || r.t === 'pedestrian' || r.t === 'cycleway' || r.t === 'path') {
          if (inside(ax, az, RING) || inside(bx, bz, RING)) continue;
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
          for (let k = 0; k <= n; k++) minVereda = Math.min(minVereda, dFence(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n));
        }
      }
    }
    // ningún edificio del mapa queda cortado por la reja ni pegado a ella
    for (const b of c.buildings || []) {
      if (!near(b.p[0], b.p[1], 20)) continue;
      for (let i = 0; i < b.p.length; i += 2) {
        const j = (i + 2) % b.p.length;
        if (cruza(b.p[i], b.p[i + 1], b.p[j], b.p[j + 1])) { F('la reja corta un edificio del mapa:', b.n || '(sin nombre)'); break; }
        if (dFence(b.p[i], b.p[i + 1]) < 1.2) { F('un edificio del mapa queda a menos de 1,2 m de la reja:', b.n || '(sin nombre)', dFence(b.p[i], b.p[i + 1]).toFixed(2)); break; }
      }
    }
  }
  if (calles < 20) F('no se leyeron las calles de alrededor:', calles);
  // la acera tiene 1,7 m: la reja queda detrás de ella
  if (minCalle < 2.4) F('la reja queda a', minCalle.toFixed(2), 'm del borde de la calzada de', cual, '(la acera mide 1,7 m)');
  if (minVereda < 1.2) F('la reja queda a', minVereda.toFixed(2), 'm del eje de una vereda que pasa por fuera');
  if (p.key === 'seminario') for (const k of ['oeste', 'este', 'sur']) if (!porPuerta[k]) F('ninguna vereda de OSM pasa por la puerta', k, '(los peatones de la calle no entrarían por ahí)');

  // ---------- los peatones de la calle (traffic.js): ningún paso atraviesa la reja ni la roza ----------
  const walkable = (e) => !NO_WALK.has(e.t) && (e.drive || !walkCut(e.a.x, e.a.z, e.b.x, e.b.z));
  const sides = (e, prev) => (e.drive ? (prev !== undefined && Math.abs(prev) >= 2 ? [prev] : [e.w / 2 + 1.5, -(e.w / 2 + 1.5)]) : [-0.5, 0, 0.5].map((q) => q * Math.min(2, e.w * 0.5)));
  const tgt = (from, to, sd) => { const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1; return [to.x - (dz / l) * sd, to.z + (dx / l) * sd]; };
  const dPaso = (ax, az, bx, bz) => {
    if (walkCut(ax, az, bx, bz)) return 0;
    let d = Infinity;
    for (const q of PIECES) d = Math.min(d, dSeg(ax, az, q[0], q[1], q[2], q[3]), dSeg(bx, bz, q[0], q[1], q[2], q[3]), dSeg(q[0], q[1], ax, az, bx, bz), dSeg(q[2], q[3], ax, az, bx, bz));
    return d;
  };
  let pasos = 0, vias = 0, minPaso = Infinity, malos = 0;
  const entra = Object.fromEntries(GATES.map((g) => [g.key, 0])), sale = Object.fromEntries(GATES.map((g) => [g.key, 0]));
  const anota = (a, b) => {
    const ia = inside(a[0], a[1], RING), ib = inside(b[0], b[1], RING);
    if (ia === ib) return;
    let best = null, bd = Infinity;
    for (const g of GATES) { const q = at(g.s), d = dSeg(q.x, q.z, a[0], a[1], b[0], b[1]); if (d < bd) { bd = d; best = g; } }
    (ib ? entra : sale)[best.key]++;
  };
  for (const node of graph.nodes.values()) {
    if (!near(node.x, node.z, 160)) continue;
    for (const ein of node.edges) {
      if (!walkable(ein)) continue;
      const M = ein.a === node ? ein.b : ein.a;
      for (const s1 of sides(ein)) {
        const T1 = tgt(M, node, s1), opts = node.edges.filter((e) => e !== ein && walkable(e));
        for (const eo of opts.length ? opts : [ein]) {
          const N2 = eo.a === node ? eo.b : eo.a;
          for (const s2 of sides(eo, s1)) {
            const T2 = tgt(node, N2, s2), via = walkCut(T1[0], T1[1], T2[0], T2[1]);
            const tramosPaso = via ? [[T1, [node.x, node.z]], [[node.x, node.z], T2]] : [[T1, T2]];
            pasos++; if (via) vias++;
            for (const [a, b] of tramosPaso) {
              const d = dPaso(a[0], a[1], b[0], b[1]);
              minPaso = Math.min(minPaso, d);
              if (d < 0.4 && malos++ < 6) F('un peatón', d ? 'roza' : 'atraviesa', 'la reja:', ein.name || ein.t, '→', eo.name || eo.t, a.map((q) => q.toFixed(1)), b.map((q) => q.toFixed(1)), d.toFixed(2));
              anota(a, b);
            }
          }
        }
      }
    }
  }
  if (pasos < 300) F('no se recorrieron los pasos de los peatones:', pasos);
  if (p.key === 'seminario') for (const k of ['oeste', 'este', 'sur']) { if (!entra[k]) F('ningún peatón de la calle entraría por la puerta', k); if (!sale[k]) F('ningún peatón de la calle saldría por la puerta', k); }

  // ---------- lo de adentro: sólidos y adornos lejos de la reja ----------
  for (const ring of solidos[p.key]) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      if (cruza(ring[i], ring[i + 1], ring[j], ring[j + 1])) F('la reja atraviesa', ring.metro ? 'la estación ' + ring.metro : 'un pedestal o pileta');
      const d = dFence(ring[i], ring[i + 1]);
      if (d < 1.2) F(ring.metro ? 'la estación ' + ring.metro : 'un pedestal o pileta', 'queda pegado a la reja:', d.toFixed(2), 'm');
    }
    if (ring.metro && inside(ring[0], ring[1], RING)) F('la estación', ring.metro, 'quedó encerrada dentro de la reja');
  }
  let afuera = 0;
  for (const [x, z, r, n] of cosas[p.key]) {
    if (dRing(x, z) < r + 0.5) F('queda sobre la reja:', n, '(a', dRing(x, z).toFixed(2), 'm)');
    if (!inside(x, z, RING)) { afuera++; if (n !== 'árbol') F('queda fuera de la reja:', n); }
  }

  // ---------- caminando: una grilla de 0,3 m, el personaje es un círculo de 0,45 m ----------
  const S = 0.3, RAD = 0.45;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of LINE) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 8; z0 -= 8; x1 += 8; z1 += 8;
  const W = Math.ceil((x1 - x0) / S), H = Math.ceil((z1 - z0) / S);
  const grid = (segs) => {
    const g = new Uint8Array(W * H);
    for (const [ax, az, bx, bz] of segs) {
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RAD - x0) / S)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + RAD - x0) / S));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - RAD - z0) / S)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz) + RAD - z0) / S));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (dSeg(x0 + i * S, z0 + j * S, ax, az, bx, bz) < RAD) g[j * W + i] = 1;
    }
    return g;
  };
  const solidSegs = [];
  for (const r of solidos[p.key]) for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; solidSegs.push([r[i], r[i + 1], r[j], r[j + 1]]); }
  const base = grid(solidSegs);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * S, z = z0 + j * S; if (!base[j * W + i] && solidos[p.key].some((r) => inside(x, z, r))) base[j * W + i] = 1; }
  const flood = (blocked, i, j) => {
    const seen = new Uint8Array(W * H), q = [j * W + i];
    seen[q[0]] = 1;
    while (q.length) {
      const c = q.pop(), ci = c % W, cj = (c - ci) / W;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const k = nj * W + ni;
        if (seen[k] || blocked[k]) continue;
        seen[k] = 1; q.push(k);
      }
    }
    return seen;
  };
  const withSegs = (pieces) => { const b = base.slice(), f = grid(pieces.map((q) => [q[0], q[1], q[2], q[3]])); for (let k = 0; k < b.length; k++) if (f[k]) b[k] = 1; return b; };
  const all = withSegs(PIECES), seen = flood(all, 0, 0);
  let adentro = 0, encerradas = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (all[k]) continue;
    if (inside(x0 + i * S, z0 + j * S, RING)) adentro++;
    if (!seen[k]) encerradas++;
  }
  if (encerradas) F('quedan', encerradas, 'celdas libres encerradas: alguien podría quedar atrapado');
  // un punto libre adentro, a 12 m del centro (el centro mismo puede ser un pedestal)
  const [pi, pj] = [Math.round((p.cx + 12 * (LINE[1][0] - LINE[0][0]) / (LINE[1][2] - LINE[0][2]) - x0) / S), Math.round((p.cz + 12 * (LINE[1][1] - LINE[0][1]) / (LINE[1][2] - LINE[0][2]) - z0) / S)];
  if (all[pj * W + pi]) F('el punto de prueba de adentro no quedó libre');
  for (const g of GATES) if (!flood(withSegs(tramos(LINE, [g])), 0, 0)[pj * W + pi]) F('por la entrada', g.key, 'sola no se llega caminando al centro del parque');
  if (flood(withSegs(tramos(LINE, [])), 0, 0)[pj * W + pi]) F('la reja tiene un hueco fuera de las entradas');

  resumen.push(`${p.name}: reja de ${TOTAL.toFixed(0)} m, entradas ${GATES.map((g) => `${g.key} (${g.name}) ${g.w} m`).join(', ')}; la calzada más cercana (${cual}) a ${minCalle.toFixed(1)} m; ${pasos} pasos de peatones de la calle, el más cercano a ${minPaso.toFixed(2)} m, ${vias} por la esquina; entran ${JSON.stringify(entra)}, salen ${JSON.stringify(sale)}; veredas de OSM por entrada ${JSON.stringify(porPuerta)}; ${(adentro * S * S).toFixed(0)} m² libres adentro, todos alcanzables por cada entrada${afuera ? `; ${afuera} árboles del diseño quedan en la vereda, fuera de la reja` : ''}`);
}
for (const l of resumen) console.log(l);

// ---------- armado en computadora y en celular ----------
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const stats = (g) => {
  let tris = 0, nan = 0, meshes = 0;
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes++;
    const a = m.geometry.attributes.position.array;
    for (const v of a) if (!Number.isFinite(v)) nan++;
    tris += (m.geometry.index ? m.geometry.index.count : a.length / 3) / 3;
  });
  return { tris: Math.round(tris), nan, meshes };
};
for (const low of [false, true]) {
  const segs = [], sites = [];
  const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg: (m, x1, z1, x2, z2) => segs.push([x1, z1, x2, z2]) };
  const prev = (ax) => ax > 1e8; // un corte que ya estaba (otra reja)
  world.walkCut = prev;
  const north = {
    lm: { pos: {}, info: [] }, world, lowSpec: low,
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    mesh: (b, m = mat) => new THREE.Mesh(b.build(), m),
  };
  const R = new ParquesReja(north);
  const nPieces = PARQUES.reduce((a, p) => a + p.pieces.length, 0);
  if (segs.length !== nPieces) fail('las rejas no quedaron sólidas en todos sus tramos:', segs.length, nPieces);
  if (world.walkCut === prev || !world.walkCut(2e8, 0, 0, 0)) fail('world.walkCut perdió el corte que ya tenía');
  for (const p of PARQUES) { const q = p.pieces[0], mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2; if (!world.walkCut(mx + q[6] * 2, mz + q[7] * 2, mx - q[6] * 2, mz - q[7] * 2)) fail('world.walkCut no corta en la reja de', p.name); }
  if (world.treeClear.length < 300) fail('faltan los claros de árboles sobre las rejas');
  if (sites.length !== 3 || sites.some((s) => s.key === 'reja-seminario')) fail('deben dibujarse tres rejas (la del Seminario la dibuja seminario.js):', sites.map((s) => s.key));
  let tris = 0, largo = 0;
  for (const s of sites) {
    const p = PARQUES.find((q) => 'reja-' + q.key === s.key), g = s.make(s), st = stats(g);
    if (st.nan) fail('NaN en', s.key, st.nan);
    if (st.meshes < 3) fail('sale incompleta', s.key, st.meshes);
    tris += st.tris; largo += p.pieces.reduce((a, q) => a + (q[5] - q[4]), 0);
    for (const [x, z] of p.line) if (Math.hypot(x - s.x, z - s.z) > s.r - 5) fail('el sitio', s.key, 'no cubre toda su reja');
  }
  if (tris / largo > (low ? 22 : 34)) fail('las rejas pesan demasiado:', tris, 'triángulos,', (tris / largo).toFixed(1), 'por metro');
  console.log(`${low ? 'celular' : 'computadora'}: ${largo.toFixed(0)} m de reja dibujada en ${sites.length} parques, ${tris} triángulos`);
  // los puntos de ?en=: en la vereda, libres, fuera de la reja y a más de 1 m de ella
  for (const p of PARQUES) {
    const RING = p.line.slice(0, -1).flatMap(([x, z]) => [x, z]);
    for (const g of p.gates) {
      const e = north.lm.exact[p.key + g.key];
      if (!e || !north.lm.pos[p.key + g.key] || !north.lm.exact['entrada' + p.key + g.key]) { fail('falta ?en=' + p.key + g.key); continue; }
      let d = Infinity; for (const q of p.pieces) d = Math.min(d, dSeg(e.x, e.z, q[0], q[1], q[2], q[3]));
      if (d < 1 || inside(e.x, e.z, RING)) fail('?en=' + p.key + g.key, 'debe aparecer en la vereda, fuera de la reja');
      if (solidos[p.key].some((r) => inside(e.x, e.z, r) || r.some((v, i) => i % 2 === 0 && dSeg(e.x, e.z, r[i], r[i + 1], r[(i + 2) % r.length], r[(i + 3) % r.length]) < 0.6))) fail('?en=' + p.key + g.key, 'aparece dentro de la estación o pegado a ella');
      for (const c of Object.values(regions)) for (const r of c.roads || []) if (DRIVE.has(r.t)) for (let i = 0; i + 3 < r.p.length; i += 2) if (dSeg(e.x, e.z, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]) < r.w / 2 + 0.2) fail('?en=' + p.key + g.key, 'aparece sobre la calzada de', r.n || r.t);
    }
  }
  if (!north.lm.info.find((i) => i.key === 'parquevictoria') || !north.lm.exact.parquevictoria || !north.lm.exact.victoriaeste) fail('falta la ficha o el ?en= del Parque La Victoria');
  // las entradas por las que da la vuelta la gente del parque (citylife.js): todas, y el paso por cada una queda libre
  const nG = PARQUES.reduce((a, p) => a + p.gates.length, 0), RP = world.rejaPuertas || [];
  if (RP.length !== nG) fail('world.rejaPuertas no tiene todas las entradas:', RP.length, nG);
  for (const g of RP) for (const k of [-(g.w / 2 - 1.2), 0, g.w / 2 - 1.2]) { const x = g.x - g.oz * k, z = g.z + g.ox * k; if (world.walkCut(x + g.ox * 1.6, z + g.oz * 1.6, x - g.ox * 1.6, z - g.oz * 1.6)) fail('el paso por la entrada', g.parque, g.lado, 'queda cortado'); }
  void R;
}

// ---------- la verja del Seminario se dibuja donde es sólida (mismos números en seminario.js) ----------
{
  const p = PARQUES.find((q) => q.key === 'seminario'), K = SEMI.PARK, G = SEMI.GATE, W = (u, v) => SEMI.wpt(SEMI.FP, u, v);
  const pil = { oeste: W(K.u0 + 0.3, G.w), este: W(K.u1 - 0.3, G.e), sur: W(G.s, K.v0 + 0.3), norte: W(G.n, K.v1 - 0.3) };
  for (const g of p.gates) {
    const i = p.line.findIndex((q, k) => k < 4 && g.s >= q[2] && g.s <= p.line[k + 1][2]), a = p.line[i], b = p.line[i + 1], t = (g.s - a[2]) / (b[2] - a[2]);
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    if (Math.hypot(x - pil[g.key][0], z - pil[g.key][1]) > 0.05) fail('la puerta', g.key, 'del Seminario no coincide con la dibujada:', Math.hypot(x - pil[g.key][0], z - pil[g.key][1]).toFixed(2));
    if (Math.abs(g.w - (SEMI.GATE_HALF * 2 - 0.8)) > 0.01) fail('el ancho de la puerta del Seminario no es el libre entre pilares');
  }
  for (const [u, v] of [[K.u0 + 0.3, K.v0 + 0.3], [K.u0 + 0.3, K.v1 - 0.3], [K.u1 - 0.3, K.v1 - 0.3], [K.u1 - 0.3, K.v0 + 0.3]]) { const [x, z] = W(u, v); if (!p.line.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.05)) fail('una esquina de la verja del Seminario no coincide con la dibujada'); }
}

// ---------- las rejas del Malecón y del Centenario siguen iguales ----------
{
  const D = await import('../src/malecon2000-data.js');
  if (M2.PIECES.length < 60) fail('la reja del Malecón perdió tramos:', M2.PIECES.length);
  const total = D.LINE[D.LINE.length - 1][2], l = M2.PIECES.reduce((a, q) => a + (q[5] - q[4]), 0);
  let open = 0; for (const g of D.GATES) open += Math.min(total, g.s + g.w / 2) - Math.max(0, g.s - g.w / 2);
  if (Math.abs(l + open - total) > 1.5) fail('la reja del Malecón cambió de largo:', l, open, total);
  if (CR.GATES.length !== 4 || CR.TOTAL < 600 || CR.TOTAL > 720) fail('la reja del Centenario cambió');
  // cada reja suma su corte sin quitar los otros
  const w = {};
  sumaCorte(w, M2.walkCut); sumaCorte(w, CR.walkCut); sumaCorte(w, walkCut);
  const m = M2.PIECES[3], mx = (m[0] + m[2]) / 2, mz = (m[1] + m[3]) / 2, c = CR.PIECES[2], cx = (c[0] + c[2]) / 2, cz = (c[1] + c[3]) / 2;
  if (!w.walkCut(mx + m[6] * 3, mz + m[7] * 3, mx - m[6] * 3, mz - m[7] * 3)) fail('world.walkCut dejó de cortar en la reja del Malecón');
  if (!w.walkCut(cx + c[6] * 3, cz + c[7] * 3, cx - c[6] * 3, cz - c[7] * 3)) fail('world.walkCut dejó de cortar en la reja del Centenario');
}

console.log(bad ? `${bad} fallas` : 'todo ok');
process.exit(bad ? 1 : 0);
