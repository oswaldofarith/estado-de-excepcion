// Prueba rápida de celeste.js (corre en GitHub Actions, con three instalado): arma los lugares de Ciudad Celeste, El Batán
// e Isla Celeste en modo computadora y celular. Revisa que no salgan NaN, que cada uno tenga su ?en= y su aviso, que el punto
// de partida no caiga dentro de un sólido ni de un edificio, que los edificios de OSM de cada lote queden tapados y que no
// queden casas de relleno metidas dentro de los modelos nuevos.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild() {}, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };
globalThis.fetch = async (u) => { if (!fs.existsSync(u)) return { ok: false }; const b = fs.readFileSync(u); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
globalThis.atob ||= (t) => Buffer.from(t, 'base64').toString('binary');
const T = await import('../src/terrain.js');
if (!(await T.loadTerrain('public/data/'))) console.log('sin relieve: se prueba en plano');
const THREE = await import('three');
const { Celeste } = await import('../src/celeste.js');

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };
const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };

const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));
const S = places.celeste;
if (!S) { console.error('FALLA places.json no tiene celeste: corre npm run data:build'); process.exit(1); }
console.log('celeste:', Object.keys(S).join(','), '| aprox', (S.aprox || []).join(','), '| notas', (S.notes || []).join(' · '));

// edificios de los chunks cerca de Ciudad Celeste (los genéricos que se dibujan si nadie los tapa)
const buildings = [];
for (const f of fs.readdirSync('public/data/regions')) {
  const d = JSON.parse(fs.readFileSync('public/data/regions/' + f));
  for (const ch of Object.values(d)) for (const b of ch.buildings || []) {
    let cx = 0, cz = 0; const n = b.p.length / 2;
    for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
    cx /= n; cz /= n;
    if (cx < 1500 || cx > 6500 || cz < -14500 || cz > -10500) continue;
    buildings.push({ cx, cz, p: b.p, n: b.n, g: b.g });
  }
}
console.log('edificios en la zona', buildings.length);

// los ?en= que tienen que existir (los de lugares que OSM no trae se avisan, no fallan)
const KEYS = { plazabatan: 'plazabatan', batantown: 'batantown', colmenor: 'colegiomenor', buijo: 'buijo', riocentro: 'riocentroplaza', santuario: 'santuario', schEntrada: 'entradaschoenstatt', bicentenario: 'bicentenario', magno: 'parquemagno',
  plazaceleste: 'plazaceleste', piazza: 'piazzaceleste', plazamia: 'plazamia', humboldt: 'humboldtsamborondon', kinderhumboldt: 'kinderhumboldt', canchahumboldt: 'canchahumboldt', porto: 'portoceleste', estribor: 'estribor',
  clubbabor: 'clubbabor', isla: 'islaceleste', estsocial: 'areasocialestribor', oasis: 'parqueoasis', casaoasis: 'casaoasis', areaverde: 'areaverdeestribor', viasamborondon: 'viasamborondon', ciudadceleste: 'ciudadceleste', elbatan: 'elbatan', tercerredondel: 'tercerredondel' };
const has = (k) => S[k] || (S.gates || []).some((g) => g.key === k) || (S.egates || []).some((g) => g.key === k) || (S.spots || {})[k];

// Estribor por dentro: los solares del plano con su casa, sin casas de relleno adentro
if (S.estribor && S.lots && S.lots.estribor) {
  const E = S.estribor, R = S.lots.estribor;
  const inE = buildings.filter((b) => inside(b.cx, b.cz, R));
  const fill = inE.filter((b) => b.g).length, houses = inE.length - fill;
  console.log('Estribor:', E.lots.length, 'solares,', houses, 'volúmenes de casa,', fill, 'de relleno,', (E.pools || []).length, 'piscinas');
  if (E.lots.length < 300) fail('Estribor tiene solo', E.lots.length, 'solares con casa');
  if (houses < E.lots.length) fail('Estribor: hay menos casas que solares', houses);
  if (fill) fail('Estribor: quedan', fill, 'casas de relleno adentro');
  if (!(E.pools || []).length) fail('Estribor: el Área Social no tiene piscinas');
  for (const L of E.lots) if (![9, 14].includes(L.length) || !L.every(Number.isFinite) || L[8] > 5) { fail('Estribor: solar mal formado', JSON.stringify(L)); break; }
  const conFach = E.lots.filter((L) => L[8] >= 0).length;
  console.log('Estribor:', conFach, 'casas con fachada de las fotos');
  if (conFach < E.lots.length * 0.8) fail('Estribor: pocas casas con fachada', conFach);
  const inS = buildings.filter((b) => inside(b.cx, b.cz, E.social) || inside(b.cx, b.cz, E.oasis) || (E.parque && inside(b.cx, b.cz, E.parque.p)) || (E.casa && inside(b.cx, b.cz, E.casa.p)));
  if (inS.length) fail('Estribor: hay', inS.length, 'edificios dentro del Área Social, el área verde, el Parque Oasis o la casa de al lado');
  if (!E.parque || !E.parque.palmas || E.parque.palmas.length < 20 || !E.parque.ficus.length || !E.parque.olivos.length || !E.parque.guay.length) fail('Estribor: el Parque Oasis no trae sus árboles');
  if (!E.casa || !E.casa.o || !E.casa.o.every(Number.isFinite)) fail('Estribor: falta la casa junto al Oasis');
  const F = S.fach || [];
  console.log('Ciudad Celeste:', F.length / 7, 'casas de relleno con fachada de las fotos');
  if (F.length % 7 || F.length / 7 < 400 || !F.every(Number.isFinite)) fail('Ciudad Celeste: las fachadas vienen mal o son muy pocas', F.length / 7);
  for (let i = 6; i < F.length; i += 7) if (F[i] < 0 || F[i] > 5) { fail('Ciudad Celeste: modelo de fachada fuera de rango', F[i]); break; }
} else if (S.lots && S.lots.estribor) fail('places.celeste no trae estribor (los solares del plano)');

// el Colegio Alemán Humboldt por dentro: edificios del croquis, reja al frente, paredes a los lados y atrás, entradas
if (S.lots && S.lots.humboldt) {
  const H = S.humb;
  if (!H) fail('places.celeste no trae humb (el campus del Colegio Alemán Humboldt)');
  else {
    const len = (L) => { let s = 0; for (let i = 0; i + 3 < L.length; i += 4) s += Math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]); return s; };
    console.log('Humboldt:', H.blds.length, 'edificios, reja', Math.round(len(H.reja)), 'm, pared', Math.round(len(H.pared)), 'm,', H.gates.length, 'entradas,', H.arb.length / 2, 'árboles');
    if (H.blds.length < 9) fail('Humboldt: faltan edificios', H.blds.length);
    if (len(H.reja) < 100) fail('Humboldt: casi sin reja al frente');
    if (len(H.pared) < 300) fail('Humboldt: casi sin paredes a los lados y atrás');
    if (!H.gates.some((g) => g.main && g.front)) fail('Humboldt: sin entrada principal en el frente');
    for (const o of H.blds) if (!inside(o.x, o.z, S.lots.humboldt)) fail('Humboldt:', o.k, 'queda fuera del campus');
    const inH = buildings.filter((b) => inside(b.cx, b.cz, S.lots.humboldt));
    const hidden = new Set((S.hide || []).map(([x, z]) => x + ',' + z));
    const left = inH.filter((b) => !hidden.has(Math.round(b.cx * 10) / 10 + ',' + Math.round(b.cz * 10) / 10));
    if (left.length) fail('Humboldt: quedan', left.length, 'edificios genéricos sin tapar dentro del campus');
  }
}

for (const low of [false, true]) {
  const tag = low ? 'celular' : 'computadora';
  const solids = [];
  const world = { exclusions: [], treeClear: [], waterSegs: new Map(), addSeg(m, ...s) { if (s.some((v) => !Number.isFinite(v))) fail('segmento con NaN'); }, inWater: () => false };
  world.isExcluded = (x, z) => world.exclusions.some((e) => Math.hypot(x - e.x, z - e.z) < e.r && (!e.p || inside(x, z, e.p)));
  const lm = { anim: [], info: [], pos: {}, lowSpec: low,
    mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })), glow: (b) => new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial()) };
  const north = {
    lm, world, lowSpec: low, sites: [], places,
    site(key, x, z, r, make) { if (![x, z, r].every(Number.isFinite)) fail('sitio con NaN', key); this.sites.push({ key, x, z, r, make }); },
    solid(ring) { if (ring.length % 2 || ring.some((v) => !Number.isFinite(v))) fail('sólido con NaN'); solids.push(ring); },
    mesh: lm.mesh,
  };
  const h = {
    sign: (text, w, ht) => { if (!(w > 0 && ht > 0)) fail('letrero sin tamaño', text); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
    put: (o, x, y, z, nx, nz) => { for (const v of [x, y, z, nx, nz]) if (!Number.isFinite(v)) fail('letrero con NaN'); o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
    ccw: (p) => p,
  };
  new Celeste(north, h);
  for (const i of lm.info) if (![i.x, i.z, i.r].every(Number.isFinite)) fail(tag, 'aviso con NaN', i.key);
  // los ?en=
  for (const [what, k] of Object.entries(KEYS)) {
    const p = lm.pos[k];
    if (!p) { if (has(what)) fail(tag, 'falta ?en=' + k); else console.log(' ', tag, 'sin ?en=' + k, '(OSM no trae', what + ')'); continue; }
    if (!p.every(Number.isFinite)) { fail(tag, '?en=' + k, 'con NaN'); continue; }
    const sx = p[0] + 25, sz = p[1] + 25;
    const near = lm.info.filter((i) => Math.hypot(sx - i.x, sz - i.z) <= i.r).map((i) => i.key);
    if (!(S.spots || {})[what] && !near.length) fail(tag, k, 'al llegar con ?en= no sale el aviso de ningún lugar');
    if (solids.some((r) => inside(sx, sz, r))) fail(tag, k, 'el punto de partida cae dentro de un sólido');
    const hit = buildings.find((b) => !world.isExcluded(b.cx, b.cz) && inside(sx, sz, b.p));
    if (hit) fail(tag, k, 'el punto de partida cae dentro de un edificio', hit.n || '(sin nombre)');
    console.log(' ', tag, '?en=' + k, Math.round(sx), Math.round(sz), 'aviso:', near.join(',') || '-', 'suelo', T.heightAt(sx, sz).toFixed(1));
  }
  // cada etapa de Ciudad Celeste con su muro, su entrada y su ?en=
  for (const e of S.etapas || []) {
    if (!(S.egates || []).some((g) => g.key === e.key)) fail(tag, e.n, 'sin entrada');
    if (!e.w || e.w.length < 40) fail(tag, e.n, 'casi sin muro');
    if (!lm.pos[e.key + 'celeste'] && !['magno', 'estribor', 'babor'].includes(e.key)) fail(tag, 'falta ?en=' + e.key + 'celeste');
  }
  if (S.etapas && S.etapas.length < 15) fail(tag, 'faltan etapas de Ciudad Celeste:', S.etapas.length);
  // edificios que quedan montados sobre un modelo nuevo
  const overlaps = (a, b) => { for (let i = 0; i < a.length; i += 2) if (inside(a[i], a[i + 1], b)) return true; for (let i = 0; i < b.length; i += 2) if (inside(b[i], b[i + 1], a)) return true; return false; };
  let stuck = 0;
  for (const b of buildings) {
    if (world.isExcluded(b.cx, b.cz)) continue;
    const sp = b.p.map((v, i) => (i % 2 ? b.cz + (v - b.cz) * 0.95 : b.cx + (v - b.cx) * 0.95)); // un poco hacia adentro: tocar un borde no cuenta
    if (solids.some((r) => r.length > 8 && overlaps(sp, r))) { stuck++; console.log(' ', tag, 'edificio montado sobre un modelo:', b.n || '(sin nombre)', b.g ? 'genérico' : 'de OSM', b.cx.toFixed(1), b.cz.toFixed(1)); }
  }
  if (stuck) fail(tag, stuck, 'edificios quedan montados sobre los modelos nuevos');
  // arma cada lugar, lo anima y cuenta
  const count = (g) => { let verts = 0, meshes = 0, nan = 0; g.updateMatrixWorld(true); g.traverse((m) => { if (!m.isMesh || m.userData.text) return; const pa = m.geometry.getAttribute('position'); verts += pa.count * (m.count || 1); meshes++; for (const v of pa.array) if (!Number.isFinite(v)) { nan++; break; } }); return { verts, meshes, nan }; };
  let total = 0;
  for (const s of north.sites) {
    const site = { ...s }; let g;
    try { g = s.make(site); } catch (e) { fail(tag, 'no se arma', s.key, e.stack); continue; }
    if (site.anim) for (const t of [0, 3.7, 40]) site.anim(0.016, t);
    const c = count(g);
    total += c.verts;
    if (c.nan) fail(tag, s.key, 'tiene vértices con NaN');
    console.log(' ', tag, s.key, 'vértices', c.verts, 'mallas', c.meshes, 'suelo', T.heightAt(s.x, s.z).toFixed(1));
    if (c.verts > (low ? 60000 : 120000)) fail(tag, s.key, 'demasiados vértices:', c.verts);
    if (c.meshes > 60) fail(tag, s.key, 'demasiadas mallas:', c.meshes);
  }
  console.log(' ', tag, 'vértices de todos los lugares juntos', total, '| avisos', lm.info.length, '| sólidos', solids.length);
  for (const f of lm.anim) f(0.016, 1);
}
console.log(bad ? `${bad} fallas` : 'celeste: todo bien');
process.exit(bad ? 1 : 0);
