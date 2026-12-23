// Prueba rápida de la reja del Parque Centenario (centenarioreja.js, que usa la del Malecón: malecon2000.js y reja.js):
// que el anillo cierre y salga sin NaN, que tenga sus cuatro entradas (una por lado, cerca del centro) y sea sólida en
// todo lo demás, que world.walkCut corte un paso que la atraviesa fuera de las entradas y deje pasar por ellas, que
// ninguna calle de carros la toque, que las veredas de OSM que entran al parque pasen por las entradas (así entran y
// salen los peatones), que el personaje (0,45 m de radio) llegue caminando a todo el parque por cada entrada y nada
// quede encerrado, que no pise estatuas, fuente, faroles ni la gente del parque, y que la reja del Malecón siga igual.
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
const { Centenario, C, P, SITES, PATHS } = await import('../src/centenario.js');
const R = await import('../src/centenarioreja.js');
const { CentenarioReja, LINE, GATES, PIECES, walkCut, TOTAL, TRAMO, LADOS, ANILLO } = R;
const M2 = await import('../src/malecon2000.js');
const { tramos, cortaPaso, sumaCorte } = await import('../src/reja.js');

let bad = 0;
const fail = (...m) => { console.error('FALLA:', ...m); bad++; };
const E = [0.95675, 0.29092], N = [E[1], -E[0]];
const uv = (x, z) => { const dx = x - C[0], dz = z - C[1]; return [dx * E[0] + dz * E[1], dx * N[0] + dz * N[1]]; };
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
const dSeg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const RING = LINE.slice(0, -1).flatMap(([x, z]) => [x, z]); // el anillo completo (con las entradas), en el mundo
const dRing = (x, z) => { let d = Infinity; for (let i = 0; i < LINE.length - 1; i++) d = Math.min(d, dSeg(x, z, LINE[i][0], LINE[i][1], LINE[i + 1][0], LINE[i + 1][1])); return d; };
const dFence = (x, z) => { let d = Infinity; for (const p of PIECES) d = Math.min(d, dSeg(x, z, p[0], p[1], p[2], p[3])); return d; };
const at = (s) => { for (let i = 0; i < LINE.length - 1; i++) { const [ax, az, sa] = LINE[i], [bx, bz, sb] = LINE[i + 1]; if (s <= sb) { const t = (s - sa) / (sb - sa), l = Math.hypot(bx - ax, bz - az); return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, ox: (bz - az) / l, oz: -(bx - ax) / l }; } } };

// ---------- la línea ----------
if (LINE.some((p) => !p.every(Number.isFinite))) fail('la línea tiene NaN');
if (Math.hypot(LINE[0][0] - LINE[LINE.length - 1][0], LINE[0][1] - LINE[LINE.length - 1][1]) > 1e-6) fail('el anillo no cierra');
if (TOTAL < 600 || TOTAL > 720) fail('largo raro del anillo:', TOTAL);
if (!inside(C[0], C[1], RING)) fail('la columna queda fuera del anillo');
// la calle queda a la izquierda del sentido de la línea: (ox, oz) de cada tramo apunta hacia afuera
for (const p of PIECES) { const mx = (p[0] + p[2]) / 2, mz = (p[1] + p[3]) / 2; if (inside(mx + p[6] * 0.8, mz + p[7] * 0.8, RING)) { fail('la corona de la reja apunta hacia adentro en s', p[4]); break; } }
// ---------- las entradas ----------
if (GATES.length !== 4) fail('deben ser cuatro entradas:', GATES.length);
for (const k of LADOS) {
  const g = GATES.find((q) => q.key === k), [s0, s1] = TRAMO[k];
  if (!g) { fail('falta la entrada', k); continue; }
  if (g.s - g.w / 2 < s0 + 5 || g.s + g.w / 2 > s1 - 5) fail('la entrada', k, 'se sale de su lado');
  // cerca del centro del lado (en el eje del paseo, que pasa por la columna)
  const off = Math.abs(g.s - (s0 + s1) / 2) / (s1 - s0);
  if (off > 0.13) fail('la entrada', k, 'queda lejos del centro de su lado:', (off * 100).toFixed(0) + ' %');
  // abierta en todo su ancho y con reja a los dos lados
  for (const d of [-g.w / 2 + 0.3, 0, g.w / 2 - 0.3]) { const q = at(g.s + d); if (dFence(q.x, q.z) < 0.25) fail('la entrada', k, 'tiene reja en medio'); }
  for (const d of [-g.w / 2 - 1, g.w / 2 + 1]) { const q = at(g.s + d); if (dFence(q.x, q.z) > 0.01) fail('falta reja junto a la entrada', k); }
  // el paseo de centenario.js llega a la entrada: su eje cruza el anillo dentro de la abertura
  const pts = PATHS[k].pts, a = P(...pts[pts.length - 2]), b = P(...pts[pts.length - 1]), q = at(g.s);
  if (dSeg(q.x, q.z, a[0], a[1], b[0] + (b[0] - a[0]), b[1] + (b[1] - a[1])) > 1.2) fail('la entrada', k, 'no está en el eje de su paseo');
  console.log(`entrada ${k} (${g.name}): ${g.w} m de ancho, a ${(off * 100).toFixed(0)} % del centro de su lado`);
}
const largo = PIECES.reduce((a, p) => a + (p[5] - p[4]), 0), puertas = GATES.reduce((a, g) => a + g.w, 0);
if (Math.abs(largo + puertas - TOTAL) > 0.5) fail('la reja no cubre todo lo que no es entrada:', largo, puertas, TOTAL);

// ---------- el corte para los peatones ----------
for (const g of GATES) {
  const q = at(g.s);
  if (walkCut(q.x + q.ox * 3, q.z + q.oz * 3, q.x - q.ox * 3, q.z - q.oz * 3)) fail('walkCut corta el paso por la entrada', g.key);
  for (const d of [-g.w / 2 - 6, g.w / 2 + 6]) { const r = at(g.s + d); if (!walkCut(r.x + r.ox * 3, r.z + r.oz * 3, r.x - r.ox * 3, r.z - r.oz * 3)) fail('walkCut deja cruzar la reja junto a la entrada', g.key); }
}
if (walkCut(C[0], C[1], C[0] + 5, C[1] + 5)) fail('walkCut corta un paso dentro del parque');
{ // cada reja suma su corte a world.walkCut sin quitar los otros
  const w = {};
  sumaCorte(w, M2.walkCut); sumaCorte(w, walkCut);
  const q = at(GATES[0].s + 20), m = M2.PIECES[3], mx = (m[0] + m[2]) / 2, mz = (m[1] + m[3]) / 2;
  if (!w.walkCut(q.x + q.ox * 3, q.z + q.oz * 3, q.x - q.ox * 3, q.z - q.oz * 3)) fail('world.walkCut no corta en la reja del parque');
  if (!w.walkCut(mx + m[6] * 3, mz + m[7] * 3, mx - m[6] * 3, mz - m[7] * 3)) fail('world.walkCut dejó de cortar en la reja del Malecón');
}

// ---------- las calles y veredas de alrededor (datos del juego) ----------
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const regions = {};
for (const f of fs.readdirSync('public/data/regions')) { const d = JSON.parse(fs.readFileSync('public/data/regions/' + f, 'utf8')); for (const [k, c] of Object.entries(d)) regions[k] = c; }
const near = (x, z, r = 260) => Math.hypot(x - C[0], z - C[1]) < r;
const cruza = cortaPaso(tramos(LINE, [])); // el anillo entero, sin entradas
const porPuerta = Object.fromEntries(GATES.map((g) => [g.key, 0]));
let minCalle = Infinity, minVereda = Infinity, calles = 0, cruces = 0;
let cual = '';
const areas = [];
for (const c of Object.values(regions)) {
  for (const a of c.areas || []) if (a.m && (a.k === 'park' || a.k === 'plaza') && near(a.p[0], a.p[1])) areas.push(a);
  for (const r of c.roads || []) {
    if (!r.p.some((v, i) => i % 2 === 0 && near(v, r.p[i + 1]))) continue;
    const drive = DRIVE.has(r.t);
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3];
      if (drive) {
        calles++;
        if (cruza(ax, az, bx, bz) || inside(ax, az, RING) || inside(bx, bz, RING)) fail('una calle de carros toca la reja o entra al parque:', r.n || r.t, uv(ax, az).map((q) => q.toFixed(0)));
        // de la reja al borde de la calzada
        // de la reja a los dos bordes de la calzada (así vale también para la 6 de Marzo, que muere de frente en la entrada sur)
        const l = Math.hypot(bx - ax, bz - az) || 1, hx = (-(bz - az) / l) * (r.w || 6) / 2, hz = ((bx - ax) / l) * (r.w || 6) / 2;
        const n = Math.max(1, Math.ceil(l / 2));
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
          for (const q of [1, -1]) {
            if (inside(x + hx * q, z + hz * q, RING)) fail('la calzada de', r.n || r.t, 'entra al parque');
            const d = dRing(x + hx * q, z + hz * q);
            if (d < minCalle) { minCalle = d; cual = r.n || r.t; }
          }
        }
      } else if (cruza(ax, az, bx, bz)) {
        cruces++;
        if (walkCut(ax, az, bx, bz)) { fail('una vereda de OSM cruza la reja fuera de las entradas:', r.t, uv(ax, az).map((q) => q.toFixed(0)), uv(bx, bz).map((q) => q.toFixed(0))); continue; }
        // por cuál entrada pasa
        let best = null, bd = Infinity;
        for (const g of GATES) { const q = at(g.s), d = dSeg(q.x, q.z, ax, az, bx, bz); if (d < bd) { bd = d; best = g; } }
        if (bd > best.w / 2) fail('una vereda cruza el anillo lejos de toda entrada'); else porPuerta[best.key]++;
      } else if (r.t === 'footway' || r.t === 'pedestrian' || r.t === 'cycleway') {
        // veredas que pasan por fuera, junto a la reja: que quede lugar para caminar
        if (inside(ax, az, RING) || inside(bx, bz, RING)) continue;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
        for (let k = 0; k <= n; k++) minVereda = Math.min(minVereda, dFence(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n));
      }
    }
  }
}
if (calles < 20) fail('no se leyeron las calles de alrededor:', calles);
if (minCalle < 1) fail('la reja queda a', minCalle.toFixed(2), 'm del borde de la calzada de', cual, '(menos de 1 m para pasar a pie)');
if (minVereda < 1.2) fail('la reja queda a', minVereda.toFixed(2), 'm del eje de una vereda que pasa por fuera');
for (const [k, n] of Object.entries(porPuerta)) if (!n) fail('ninguna vereda de OSM pasa por la entrada', k, '(los peatones no entrarían por ahí)');
console.log(`calles de carros: ninguna toca la reja; la más cercana (${cual}) queda a ${minCalle.toFixed(1)} m (borde de calzada); vereda exterior más cercana a ${minVereda.toFixed(1)} m; veredas que entran por cada entrada: ${JSON.stringify(porPuerta)}`);
// la gente del parque (citylife.js) aparece dentro de las áreas m:1: todas quedan enteras de un lado de la reja
let dentro = 0;
for (const a of areas) {
  let n = 0; for (let i = 0; i < a.p.length; i += 2) if (inside(a.p[i], a.p[i + 1], RING)) n++;
  if (n && n !== a.p.length / 2) fail('un área de gente del parque queda partida por la reja:', a.n || a.k);
  if (n) dentro++;
}
if (dentro < 4) fail('no se encontraron las áreas del parque dentro de la reja:', dentro);

// ---------- los peatones (traffic.js): por dónde caminan alrededor del parque ----------
// Van de esquina en esquina por su lado de la vereda (a w/2 + 1,5 m del eje en las calles, hasta 1 m del eje en las
// veredas de OSM); al cambiar de calle van derecho a su lado de la siguiente, o pasan primero por la esquina misma
// si ese paso derecho cortaría una reja (p.via). Aquí se recorren todos los pasos posibles a 220 m del parque:
// ninguno atraviesa la reja ni la roza, y por cada entrada hay pasos que entran y pasos que salen.
{
  const { graph, addRoads } = await import('../src/graph.js');
  for (const [k, c] of Object.entries(regions)) if (c.roads) addRoads(k, c.roads);
  const NO_WALK = new Set(['motorway', 'service', 'runway', 'taxiway', 'motorway_link']);
  const walkable = (e) => !NO_WALK.has(e.t) && (e.drive || !walkCut(e.a.x, e.a.z, e.b.x, e.b.z));
  const sides = (e, prev) => (e.drive ? (prev !== undefined && Math.abs(prev) >= 2 ? [prev] : [e.w / 2 + 1.5, -(e.w / 2 + 1.5)]) : [-0.5, 0, 0.5].map((q) => q * Math.min(2, e.w * 0.5)));
  const tgt = (from, to, sd) => { const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1; return [to.x - (dz / l) * sd, to.z + (dx / l) * sd]; };
  // distancia de un paso (segmento) a la reja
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
    if (!near(node.x, node.z, 220)) continue;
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
              if (d < 0.4 && malos++ < 6) fail('un peatón', d ? 'roza' : 'atraviesa', 'la reja:', ein.name || ein.t, '→', eo.name || eo.t, uv(...a).map((q) => q.toFixed(1)), uv(...b).map((q) => q.toFixed(1)), d.toFixed(2));
              anota(a, b);
            }
          }
        }
      }
    }
  }
  if (pasos < 1000) fail('no se recorrieron los pasos de los peatones:', pasos);
  for (const g of GATES) { if (!entra[g.key]) fail('ningún peatón entraría por la entrada', g.key); if (!sale[g.key]) fail('ningún peatón saldría por la entrada', g.key); }
  console.log(`peatones: ${pasos} pasos posibles alrededor del parque, ninguno atraviesa la reja (el más cercano pasa a ${minPaso.toFixed(2)} m); ${vias} pasan primero por la esquina; entran por ${JSON.stringify(entra)} y salen por ${JSON.stringify(sale)}`);
}

// ---------- armado: parque + reja, en computadora y en celular ----------
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const stats = (g) => {
  let tris = 0, nan = 0, meshes = 0;
  g.traverse((m) => {
    if (!m.isMesh) return;
    meshes++;
    const p = m.geometry.attributes.position.array;
    for (const v of p) if (!Number.isFinite(v)) nan++;
    tris += (m.geometry.index ? m.geometry.index.count : p.length / 3) / 3;
  });
  return { tris: Math.round(tris), nan, meshes };
};
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } if (a >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
let segsAll = null, solidsAll = null, exact = null;
for (const low of [false, true]) {
  const segs = [], solids = [], sites = [];
  const world = { exclusions: [], treeClear: [], noCampus: [], waterSegs: new Map(), addSeg: (m, x1, z1, x2, z2) => segs.push([x1, z1, x2, z2]) };
  const north = {
    lm: { pos: {}, info: [], pools: () => null }, world, places: {}, lowSpec: low,
    site: (key, x, z, r, make) => sites.push({ key, x, z, r, make }),
    solid: (ring) => { solids.push(ring); for (let i = 0; i < ring.length; i += 2) { const j = (i + 2) % ring.length; segs.push([ring[i], ring[i + 1], ring[j], ring[j + 1]]); } },
    mesh: (b, m = mat) => new THREE.Mesh(b.build(), m),
  };
  const h = { sign: (t, w, ht) => new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()), put: (o) => o, ccw };
  const park = new Centenario(north, h);
  const nTrees = world.treeClear.length;
  new CentenarioReja(north);
  if (!world.walkCut) fail('falta world.walkCut');
  if (segs.length - solids.reduce((a, r) => a + r.length / 2, 0) !== PIECES.length) fail('la reja no quedó sólida en todos sus tramos');
  if (world.treeClear.length - nTrees < 200) fail('faltan los claros de árboles sobre la reja');
  const mine = sites.filter((s) => s.key.startsWith('centenario-reja-'));
  if (mine.length !== 4) fail('deben ser cuatro sitios de reja:', mine.length);
  let tris = 0;
  for (const s of mine) {
    const g = s.make(s), st = stats(g);
    if (st.nan) fail('NaN en', s.key, st.nan);
    if (st.meshes < 2) fail('sale vacío', s.key);
    tris += st.tris;
    // cada sitio se arma antes de que se vea su lado: su círculo cubre todo el tramo
    const [s0, s1] = TRAMO[s.key.slice(16)];
    for (const q of [at(s0 + 0.01), at(s1 - 0.01)]) if (Math.hypot(q.x - s.x, q.z - s.z) > s.r) fail('el sitio', s.key, 'no cubre su lado');
  }
  // pesa lo mismo por metro que la del Malecón (misma función); tope amplio por si cambia el dibujo
  if (tris / largo > (low ? 20 : 32)) fail('la reja pesa demasiado:', tris, 'triángulos,', (tris / largo).toFixed(1), 'por metro');
  console.log(`${low ? 'celular' : 'computadora'}: reja de ${TOTAL.toFixed(0)} m en ${PIECES.length} tramos, ${tris} triángulos`);
  for (const k of ['rejacentenario', 'centenarioeste', 'centenariooeste', 'centenarionorte', 'centenariosur']) if (!north.lm.pos[k] || !north.lm.exact[k]) fail('falta ?en=' + k);
  // los faroles y bancas del parque (se arman con el parque): ninguno sobre la reja
  try {
    const main = sites.find((s) => s.key === 'centenario');
    main.make(main);
    for (const [x, z] of park.lamps) { if (!inside(x, z, RING)) fail('un farol del parque queda fuera de la reja', uv(x, z).map((q) => q.toFixed(0))); if (dRing(x, z) < 1.2) fail('un farol del parque queda pegado a la reja'); }
    if (!low) console.log(`faroles del parque dentro de la reja: ${park.lamps.length}`);
  } catch (e) { if (!low) console.log('(el parque completo no se pudo armar aquí: ' + String(e.message).slice(0, 80) + ')'); }
  if (!low) { segsAll = segs; solidsAll = solids; exact = north.lm.exact; }
}
// la reja no atraviesa pedestales, columna ni fuente, y no deja rendijas donde el personaje se trabe (menos de 0,95 m)
for (const ring of solidsAll) {
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length;
    if (cruza(ring[i], ring[i + 1], ring[j], ring[j + 1])) fail('la reja atraviesa un pedestal o la fuente');
    const d = dFence(ring[i], ring[i + 1]);
    if (d < 0.6) fail('un pedestal queda pegado a la reja:', d.toFixed(2), 'm');
  }
}
// los puntos de ?en= del parque: libres y a más de 1 m de la reja
for (const [k, e] of Object.entries(exact)) {
  if (dFence(e.x, e.z) < 1) fail('?en=' + k, 'aparece pegado a la reja');
  if (k.startsWith('centenario') && k !== 'centenario' && k !== 'centenarioreja' && inside(e.x, e.z, RING)) fail('?en=' + k, 'debe aparecer en la vereda, fuera de la reja');
}

// ---------- caminando: una grilla de 0,3 m, el personaje es un círculo de 0,45 m ----------
// libre = a más de 0,45 m de la reja y de los sólidos del parque y fuera de ellos
{
  const S = 0.3, RAD = 0.45;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of LINE) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 8; z0 -= 8; x1 += 8; z1 += 8;
  const W = Math.ceil((x1 - x0) / S), H = Math.ceil((z1 - z0) / S);
  const park = solidsAll, fenceSegs = segsAll.slice(-PIECES.length), solidSegs = segsAll.slice(0, -PIECES.length);
  const grid = (segs) => {
    const g = new Uint8Array(W * H);
    for (const [ax, az, bx, bz] of segs) {
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RAD - x0) / S)), i1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx) + RAD - x0) / S));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - RAD - z0) / S)), j1 = Math.min(H - 1, Math.ceil((Math.max(az, bz) + RAD - z0) / S));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (dSeg(x0 + i * S, z0 + j * S, ax, az, bx, bz) < RAD) g[j * W + i] = 1;
    }
    return g;
  };
  const base = grid(solidSegs);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * S, z = z0 + j * S; if (!base[j * W + i] && park.some((r) => inside(x, z, r))) base[j * W + i] = 1; }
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
  const cell = (x, z) => [Math.round((x - x0) / S), Math.round((z - z0) / S)];
  // con todas las entradas: desde la esquina de afuera se llega a todo lo libre (nada queda encerrado)
  const all = base.slice(), f = grid(fenceSegs);
  for (let k = 0; k < all.length; k++) if (f[k]) all[k] = 1;
  const seen = flood(all, 0, 0);
  let libres = 0, encerradas = 0, adentro = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (all[k]) continue;
    libres++;
    if (inside(x0 + i * S, z0 + j * S, RING)) adentro++;
    if (!seen[k]) encerradas++;
  }
  if (encerradas) fail('quedan', encerradas, 'celdas libres encerradas (' + (encerradas * S * S).toFixed(1) + ' m²): alguien podría quedar atrapado');
  if (adentro * S * S < 15000) fail('el parque libre adentro es muy chico:', adentro * S * S);
  // con una sola entrada abierta: por cada una se llega a la plaza de la columna
  const [pi, pj] = cell(...P(20, 0));
  for (const g of GATES) {
    const others = tramos(LINE, [g]).map((p) => [p[0], p[1], p[2], p[3]]), b = base.slice(), fg = grid(others);
    for (let k = 0; k < b.length; k++) if (fg[k]) b[k] = 1;
    const s = flood(b, 0, 0);
    if (!s[pj * W + pi]) fail('por la entrada', g.key, 'sola no se llega caminando a la plaza');
  }
  // y con las cuatro cerradas no se entra: la reja no tiene huecos
  { const b = base.slice(), fg = grid(tramos(LINE, []).map((p) => [p[0], p[1], p[2], p[3]])); for (let k = 0; k < b.length; k++) if (fg[k]) b[k] = 1; if (flood(b, 0, 0)[pj * W + pi]) fail('la reja tiene un hueco fuera de las entradas'); }
  console.log(`caminando: ${(adentro * S * S).toFixed(0)} m² libres dentro del parque, todos alcanzables; cada entrada sola lleva a la plaza; sin huecos fuera de las entradas`);
}

// ---------- la reja del Malecón sigue igual (misma función de dibujo) ----------
{
  const D = await import('../src/malecon2000-data.js');
  if (M2.PIECES.length < 60) fail('la reja del Malecón perdió tramos:', M2.PIECES.length);
  const total = D.LINE[D.LINE.length - 1][2], l = M2.PIECES.reduce((a, p) => a + (p[5] - p[4]), 0);
  let open = 0; for (const g of D.GATES) open += Math.min(total, g.s + g.w / 2) - Math.max(0, g.s - g.w / 2);
  if (Math.abs(l + open - total) > 1.5) fail('la reja del Malecón cambió de largo:', l, open, total);
  const north = { lowSpec: false, mesh: (b, m = mat) => new THREE.Mesh(b.build(), m) };
  const st = stats(M2.rejaTramo(north, M2.PIECES, D.GATES, 900, 1060));
  if (st.nan || st.meshes < 2 || st.tris < 300) fail('la reja del Malecón no se arma como antes:', JSON.stringify(st));
}

console.log(bad ? `${bad} fallas` : 'todo ok');
process.exit(bad ? 1 : 0);
