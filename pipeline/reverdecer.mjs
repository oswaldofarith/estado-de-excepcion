// Reverdece las áreas verdes peladas: parques y bosques del mapa que quedaron sin un solo árbol o con muy pocos.
// El armado del mapa reparte un árbol cada 160 m² de parque (70 m² de bosque), así que los parques de menos de 160 m²
// (parterres, jardincitos de urbanización) se quedaban sin nada, y otros caen enteros sobre celdas que el armado daba
// por ocupadas. Aquí, con los cuadros ya armados:
//  - al área verde con menos de la mitad de los árboles que le tocan se le completan (lejos de casas, calles y agua);
//  - y lleva además matas (arbustos con flor), para que el parque chico donde no cabe un árbol tampoco quede pelado.
//  - los parques y bosques enormes (Parque Samanes, los parques lineales) traían el tope de 400 árboles del armado, uno
//    cada media hectárea: se completan hasta uno cada 600 m² (300 m² en bosque), sin contar lo que ya cubre el manglar
//    (c.mg) o el bosque de los cerros (data/bosque.json), y sin plantar en canchas, parqueos ni plazas.
// Los puntos nuevos van aparte de los árboles del mapa: c.verdes (árboles) y c.matas (arbustos), [x, z, ...], y los
// planta src/trees.js (fuera de los lugares hechos a mano). Se recalculan enteros cada vez.
// Lo llama pipeline/build-chunks.mjs antes de escribir las regiones. Suelto, corrige los datos ya escritos:
//   node pipeline/reverdecer.mjs            (public/data/regions)
//   node pipeline/reverdecer.mjs --ver      (solo cuenta, no escribe)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const VERDES = { park: 160, wood: 70 }; // m² por árbol (los mismos de build-chunks.mjs)
const TOPE = 400; // árboles por área que pone el armado, como mucho
const GRANDE = { park: 600, wood: 300 }; // m² por árbol en las áreas tan grandes que el tope las dejaba ralas
const SIN_ARBOL = new Set(['pitch', 'parking', 'plaza', 'apron', 'airfield', 'pier']); // dentro de un parque: ahí no se planta
const MG_CELL = 12.5, MG_N = 16; // la máscara de manglar de cada cuadro (c.mg), como en src/world.js
const bits = (b64, n) => { const bin = Buffer.from(b64, 'base64'), on = new Uint8Array(n); for (let k = 0; k < n; k++) on[k] = (bin[k >> 3] >> (k & 7)) & 1; return on; };
const C = 200, S = 25, key = (a, b) => a * 100003 + b;
const r1 = (v) => Math.round(v * 10) / 10;
const area = (p) => { let a = 0; for (let i = 0, n = p.length / 2; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } return Math.abs(a / 2); };
const pin = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; } return c; };
const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const edgeDist = (x, z, p) => { let d = Infinity; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) d = Math.min(d, segDist(x, z, p[j], p[j + 1], p[i], p[i + 1])); return d; };
const box = (p) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return { x0, z0, x1, z1 }; };
// índice por celdas de 25 m
function Grid() {
  const g = new Map();
  return {
    put(o, b, pad = 0) { for (let a = Math.floor((b.x0 - pad) / S); a <= Math.floor((b.x1 + pad) / S); a++) for (let c = Math.floor((b.z0 - pad) / S); c <= Math.floor((b.z1 + pad) / S); c++) { const k = key(a, c); let l = g.get(k); if (!l) g.set(k, (l = [])); l.push(o); } },
    at(x, z) { return g.get(key(Math.floor(x / S), Math.floor(z / S))) || []; },
    around(x, z) { const out = []; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const l = g.get(key(Math.floor(x / S) + a, Math.floor(z / S) + c)); if (l) out.push(...l); } return out; },
  };
}

// Los parques hechos a mano (places.json) traen su propia jardinería, su pileta y sus canchas: ahí no se planta.
export function jardinesHechos(places) {
  const flat = (p) => (p && Array.isArray(p[0]) ? p.flat() : p);
  const E = (places.celeste && places.celeste.estribor) || {}, B = (places.aurora && places.aurora.rioja && places.aurora.rioja.bolonia) || {};
  return [E.oasis, E.parque && E.parque.p, E.parque && E.parque.parterre, B.park].map(flat).filter((p) => p && p.length >= 6);
}

export function reverdecer(chunks, water = [], { write = true, log = console.log, bosque = null, hechos = [] } = {}) {
  const hechosB = hechos.map((p) => ({ p, b: box(p) }));
  const entries = chunks instanceof Map ? [...chunks.entries()] : Object.entries(chunks);
  const byKey = new Map(entries);
  const gRoad = Grid(), gBld = Grid(), gWat = Grid(), gTree = Grid(), gNo = Grid();
  // lo que ya está cubierto de árboles por otra vía: el manglar del cuadro y el bosque de los cerros protegidos
  const mgCache = new Map(), bqCache = new Map();
  const cubierto = (x, z) => {
    for (const h of hechosB) if (x >= h.b.x0 - 1 && x <= h.b.x1 + 1 && z >= h.b.z0 - 1 && z <= h.b.z1 + 1 && (pin(x, z, h.p) || edgeDist(x, z, h.p) < 1)) return true;
    const i = Math.floor(x / C), j = Math.floor(z / C), k = i + '_' + j;
    const c = byKey.get(k);
    if (c && c.mg) {
      let on = mgCache.get(k); if (!on) mgCache.set(k, (on = bits(c.mg, MG_N * MG_N)));
      if (on[Math.min(MG_N - 1, Math.floor((z - j * C) / MG_CELL)) * MG_N + Math.min(MG_N - 1, Math.floor((x - i * C) / MG_CELL))]) return true;
    }
    if (bosque && bosque.chunks) {
      const n = bosque.n, B = bosque.cell * n, bi = Math.floor(x / B), bj = Math.floor(z / B), bk = bi + '_' + bj, e = bosque.chunks[bk];
      if (e) {
        let on = bqCache.get(bk); if (!on) bqCache.set(bk, (on = bits(e[1], n * n)));
        if (on[Math.min(n - 1, Math.floor((z - bj * B) / bosque.cell)) * n + Math.min(n - 1, Math.floor((x - bi * B) / bosque.cell))]) return true;
      }
    }
    return false;
  };
  const putTree = (x, z) => gTree.put([x, z], { x0: x, z0: z, x1: x, z1: z });
  const areas = [];
  for (const [, c] of entries) {
    if (write) { delete c.verdes; delete c.matas; }
    for (const r of c.roads || []) {
      if (r.u || r.e) continue;
      // lo que ocupa la calle con su vereda; un sendero, solo su ancho
      const hw = r.w / 2 + (DRIVE.has(r.t) ? 1.7 : 0);
      for (let i = 0; i + 3 < r.p.length; i += 2) { const s = { ax: r.p[i], az: r.p[i + 1], bx: r.p[i + 2], bz: r.p[i + 3], hw, calz: r.w / 2 }; gRoad.put(s, { x0: Math.min(s.ax, s.bx), z0: Math.min(s.az, s.bz), x1: Math.max(s.ax, s.bx), z1: Math.max(s.az, s.bz) }, hw + 3); }
    }
    for (const b of c.buildings || []) if (b.p && b.p.length >= 6) gBld.put(b.p, box(b.p), 3);
    for (const k of ['trees', 'palms']) { const t = c[k] || []; for (let i = 0; i < t.length; i += 2) putTree(t[i], t[i + 1]); }
    for (const a of c.areas || []) {
      if (!a.m || !a.p || a.p.length < 6) continue;
      if (VERDES[a.k]) areas.push(a);
      else if (SIN_ARBOL.has(a.k)) gNo.put({ p: a.p, A: area(a.p) }, box(a.p));
    }
  }
  for (const w of water) if (!w.x && w.p && w.p.length >= 6) gWat.put(w.p, box(w.p));
  // calz: basta con no pisar la calzada (el redondelito que queda entero dentro de la franja de la vereda)
  let enArea = 0; // tamaño del área verde que se está plantando
  const libre = (x, z, sep, calz) => {
    for (const s of gRoad.at(x, z)) if (segDist(x, z, s.ax, s.az, s.bx, s.bz) < (calz ? s.calz : s.hw) + sep) return false;
    for (const p of gBld.at(x, z)) if (pin(x, z, p) || edgeDist(x, z, p) < sep + 0.6) return false;
    for (const p of gWat.at(x, z)) if (pin(x, z, p)) return false;
    // la cancha, el parqueo o la plaza que está dentro del parque (no la plaza que tiene un jardín dentro)
    for (const o of gNo.at(x, z)) if (o.A < enArea && (pin(x, z, o.p) || edgeDist(x, z, o.p) < sep)) return false;
    return !cubierto(x, z);
  };
  const lejos = (x, z, d) => { for (const t of gTree.around(x, z)) if (Math.hypot(t[0] - x, t[1] - z) < d) return false; return true; };
  const st = { areas: areas.length, peladas: 0, ralas: 0, grandes: 0, arregladas: 0, sinSitio: 0, arboles: 0, matas: 0 };
  const lista = [];
  // las áreas de mayor a menor no; en el orden del mapa, que es estable
  for (const a of areas) {
    const A0 = area(a.p), b = box(a.p);
    enArea = A0;
    // azar con semilla del área: siempre los mismos puntos
    let seed = (Math.abs(Math.round(a.p[0] * 10) * 7919 + Math.round(a.p[1] * 10) * 104729 + a.p.length) % 2147483646) + 1;
    const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // la parte del área que no cubren ya el manglar ni el bosque de los cerros (por muestreo)
    let dentro = 0, tapados = 0;
    for (let n = 0; n < 400 && dentro < 150; n++) { const x = b.x0 + R() * (b.x1 - b.x0), z = b.z0 + R() * (b.z1 - b.z0); if (pin(x, z, a.p)) { dentro++; if (cubierto(x, z)) tapados++; } }
    const A = A0 * (dentro ? 1 - tapados / dentro : 1);
    if (dentro && tapados / dentro > 0.9) continue;
    const grande = A > TOPE * VERDES[a.k];
    const meta = A < VERDES[a.k] ? (A >= 25 ? 1 : 0) : grande ? Math.max(TOPE, Math.floor(A / GRANDE[a.k])) : Math.floor(A / VERDES[a.k]);
    let hay = 0;
    for (let u = Math.floor(b.x0 / S); u <= Math.floor(b.x1 / S); u++) for (let v = Math.floor(b.z0 / S); v <= Math.floor(b.z1 / S); v++) for (const t of gTree.at(u * S + 1, v * S + 1)) if (pin(t[0], t[1], a.p)) hay++;
    if (hay > 0 && hay >= meta * (grande ? 0.8 : 0.5)) continue;
    if (hay === 0) st.peladas++; else if (grande) st.grandes++; else st.ralas++;
    const pone = (n, borde, sep, entre, lista, calz) => {
      let puestos = 0;
      for (let tries = 0; puestos < n && tries < n * 60 + 60; tries++) {
        const x = r1(b.x0 + R() * (b.x1 - b.x0)), z = r1(b.z0 + R() * (b.z1 - b.z0));
        if (!pin(x, z, a.p) || edgeDist(x, z, a.p) < borde || !libre(x, z, sep, calz) || !lejos(x, z, entre)) continue;
        const c = byKey.get(Math.floor(x / C) + '_' + Math.floor(z / C));
        if (!c) continue;
        if (write) (c[lista] || (c[lista] = [])).push(x, z);
        putTree(x, z);
        puestos++;
      }
      return puestos;
    };
    // árboles: a 2 m del borde (1 m en un parque chico), a 1,5 m de calles y casas y a 5 m de otro árbol
    const nA = pone(Math.max(0, meta - hay), A < 400 ? 1 : 2, 1.5, 5, 'verdes');
    // matas solo en parques: una cada 60 m² (de 2 a 40), a medio metro del borde y a 2 m de otra planta
    let nM = a.k === 'park' && !grande ? pone(Math.max(2, Math.min(40, Math.round(A / 60))), 0.5, 0.4, 2, 'matas') : 0;
    if (a.k === 'park' && !nA && !nM && !hay) nM = pone(2, 0.4, 0.5, 2, 'matas', true);
    st.arboles += nA; st.matas += nM;
    if (nA + nM + hay > 0) st.arregladas++; else st.sinSitio++;
    lista.push([a.k, Math.round(A0), a.n || '', Math.round((b.x0 + b.x1) / 2), Math.round((b.z0 + b.z1) / 2), hay, nA, nM]);
  }
  log(`reverdecer: ${st.areas} parques y bosques · ${st.peladas} sin un solo árbol y ${st.ralas} con menos de la mitad de los que les tocan y ${st.grandes} enormes con un árbol cada media hectárea · ${st.arboles} árboles y ${st.matas} matas nuevos · ${st.sinSitio} sin sitio donde plantar (todo calle, casa o agua)`);
  st.lista = lista;
  return st;
}

// suelto: corrige public/data/regions/*.json
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ver = process.argv.includes('--ver');
  const dir = new URL('../public/data/', import.meta.url);
  const files = readdirSync(new URL('./regions/', dir));
  const regs = new Map(), all = {}, before = new Map();
  for (const f of files) {
    const txt = readFileSync(new URL('./regions/' + f, dir), 'utf8');
    const reg = JSON.parse(txt);
    regs.set(f, reg); before.set(f, txt);
    Object.assign(all, reg);
  }
  let bosque = null;
  try { bosque = JSON.parse(readFileSync(new URL('./bosque.json', dir), 'utf8')); } catch { /* sin máscara de bosque */ }
  let hechos = [];
  try { hechos = jardinesHechos(JSON.parse(readFileSync(new URL('./places.json', dir), 'utf8'))); } catch { /* sin lugares */ }
  const st = reverdecer(all, JSON.parse(readFileSync(new URL('./water.json', dir), 'utf8')), { write: !ver, bosque, hechos });
  if (process.env.LISTA) writeFileSync(process.env.LISTA, JSON.stringify(st.lista));
  if (!ver) {
    let changed = 0;
    for (const [f, reg] of regs) { const s = JSON.stringify(reg); if (s !== before.get(f)) { writeFileSync(new URL('./regions/' + f, dir), s); changed++; } }
    console.log(`regiones cambiadas: ${changed} de ${files.length}`);
  }
}
