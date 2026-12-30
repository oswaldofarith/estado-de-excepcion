// Prueba en Node de la Kia Pregio (carmodels.js) y del expreso escolar (src/expreso.js): miden lo que dicen, con cuatro ruedas que
// tocan el piso y dos puertas; el expreso es la misma malla con otro dibujo y siempre es amarillo; los puestos de cada escuela del
// mapa quedan junto a la vereda, sin taparle la puerta ni meterse en un muro, en una esquina o en el paso de los carros; y el
// tráfico saca la Pregio por toda la ciudad y el expreso solo cerca de las escuelas. Uso: node pipeline/smoke-pregio.mjs
import fs from 'node:fs';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const pub = (f) => new URL('../public/' + f, import.meta.url), f2 = (n) => +n.toFixed(2);

const THREE = await import('three');
// los archivos se leen del disco en vez de la red, y los dibujos no hacen falta
globalThis.fetch = async (u) => { const t = fs.readFileSync(pub(String(u).replace(/^\.\//, '')), 'utf8'); return { ok: true, json: async () => JSON.parse(t) }; };
THREE.TextureLoader.prototype.loadAsync = async () => { const t = new THREE.Texture(); t.image = { width: 2048, height: 2048 }; return t; };
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const { decode, setDetailTex } = await import('../src/car3d.js');
if (setDetailTex) setDetailTex(4096); // sin achicar los dibujos, que aquí no hay lienzo
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
const { Traffic } = await import('../src/traffic.js');
const { Builder } = await import('../src/geom.js');
const { ID, buscaPuestos, puestosDeExpreso, esEscuela, enPuesto, escuelasCerca } = await import('../src/expreso.js');
const { randomModelType, updateCarLods, repaintCar, carColors } = await import('../src/carmodels.js');
const { slotsAround } = await import('../src/parked.js');
const { addRoads, edgesNear, distToEdge } = await import('../src/graph.js');

// ---------- el modelo ----------
const PRE = 'm_kia_pregio', j = JSON.parse(fs.readFileSync(pub('carros3d/m_kia_pregio.json'), 'utf8')), d = decode(j), T = CAR_TYPES[PRE], X = CAR_TYPES[ID], w = j.wheel.pos;
const caja = (p, ok = () => true) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); } return [a, b]; };
const [a, b] = caja(d.parts.body.pos), nt = (p) => p.idx.length / 3, r2 = (q) => JSON.stringify(q.map((v) => v.map(f2)));
check('mide lo que dice su tipo', Math.abs(b[0] - a[0] - T.L) < 0.06 && Math.abs(b[1] - T.H) < 0.06 && a[1] > -0.02 && b[2] - a[2] < 2.2, r2([a, b]));
const cerca = nt(d.parts.body) + nt(d.parts.doorL) + nt(d.parts.doorR) + nt(d.parts.head) + nt(d.parts.tail) + 4 * nt(d.parts.wheel);
check('liviana', cerca < 22000 && nt(d.parts.far) < 4800, `${cerca} triángulos de cerca, ${nt(d.parts.far)} de lejos`);
check('cuatro ruedas, dos adelante y dos atrás, a los dos lados', w.length === 4 && w.every((p, i) => (p[0] > 0) === i < 2 && (p[2] > 0) === !(i & 1)));
check('las ruedas tocan el piso', Math.abs(caja(d.parts.wheel.pos)[0][1] + w[0][1]) < 0.02);
check('faros adelante y luces atrás', caja(d.parts.head.pos)[0][0] > 1.8 && caja(d.parts.tail.pos)[1][0] < -2);
check('sin números raros', Object.values(d.parts).every((p) => p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite)));
for (const [f, kb] of [['.json', 860], ['.webp', 420], ['-m.webp', 230], ['-expreso.webp', 600]]) { const s = fs.statSync(pub('carros3d/m_kia_pregio' + f)).size / 1024; check(`m_kia_pregio${f} está y pesa poco`, s > 5 && s < kb, Math.round(s) + ' KB'); }

// ---------- la normal en el tráfico, el expreso aparte y siempre amarillo ----------
check('el expreso es la misma Pregio, con sus colores', X.L === T.L && X.W === T.W && X.fijo && !T.fijo && X.tag && !T.tag);
{ let n = 0, m = 0; for (let i = 0; i < 40000; i++) { const t = randomModelType(0.3, Math.random, -1070, -5060); if (t === PRE) n++; if (t === ID) m++; } check('la normal sale en el tráfico como una más y el expreso no entra al sorteo', n > 120 && n < 4000 && m === 0, `${n} de 40000`); }
check('sus colores no se repiten', new Set(carColors(PRE)).size === carColors(PRE).length && carColors(PRE).length >= 3, carColors(PRE).join(' '));
const mundo = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null };
const V = [new Vehicle(mundo, PRE, 0, 0, 0), new Vehicle(mundo, ID, 8, 0, 0)], U = V.map((v) => v.mesh.userData.body), listo = () => U.every((u) => u.userData.wheels && u.material.map);
for (let i = 0; i < 300 && !listo(); i++) { updateCarLods(V, 3, 0, 40); await new Promise((r) => setTimeout(r, 20)); }
check('de cerca, cada una con su dibujo, cuatro ruedas y puertas', listo() && U.every((u) => u.userData.wheels.length === 4 && u.userData.doors && u.userData.doors[1] && u.userData.doors[-1]) && U[0].material.map !== U[1].material.map);
{ const g = U[1].geometry, m = U[1].material; let r; try { r = repaintCar(V[1], '#ff0000'); } catch (e) { r = String(e); } for (let i = 0; i < 5; i++) updateCarLods(V, 3, 0, 40); check('aunque se pida otra pintura, el expreso sigue amarillo', U[1].geometry === g && U[1].material === m, String(r)); }
for (let i = 0; i < 10; i++) updateCarLods(V, 160, 0, 40);
check('de lejos, la liviana con el mismo dibujo', U.every((u) => u.geometry.index.count / 3 < 5500 && u.material.map), U.map((u) => u.geometry.index.count / 3).join(' '));
{ const pg = X.parkGeo(); check('la de los parqueos es la liviana con su dibujo', pg && pg[0].index.count / 3 === nt(d.parts.far) && !!pg[1].map); }

// ---------- los puestos, en todas las escuelas del mapa ----------
const planteles = new Map(), celda = new Map(), kk = (x, z) => Math.floor(x / 60) + ',' + Math.floor(z / 60);
const mete = (p) => { const s = new Set(); for (let i = 0; i < p.length; i += 2) s.add(kk(p[i], p[i + 1])); for (const k of s) { if (!celda.has(k)) celda.set(k, []); celda.get(k).push(p); } };
for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(JSON.parse(fs.readFileSync(pub('data/regions/' + f), 'utf8')))) {
  addRoads(k, ch.roads || []);
  for (const q of ch.buildings || []) if (q.p) mete(q.p);
  for (const q of ch.areas || []) if (q.k === 'campus') { mete(q.p); if (q.e === 'sc' && q.gt && !q.i) planteles.set(q.gt[0] + ',' + q.gt[1], q); }
}
const muros = (x, z) => { const s = new Set(); for (let i = -1; i < 2; i++) for (let q = -1; q < 2; q++) for (const p of celda.get(kk(x + i * 60, z + q * 60)) || []) s.add(p); return [...s]; };
const si = [...planteles.values()].filter(esEscuela);
check('se saltan los que no son escuelas', planteles.size - si.length > 10 && !si.some((q) => /Arquitectos|Salesiana$|Copei|Difare/i.test(q.n)) && si.some((q) => /Vicente Rocafuerte/i.test(q.n)), `${si.length} de ${planteles.size}`);
let con = 0, mal = [];
for (const q of si) {
  const [gx, gz] = q.gt, l = buscaPuestos(gx, gz, muros(gx, gz)); if (l.length) con++;
  for (const [x, z, r] of l) {
    const D = Math.hypot(x - gx, z - gz), E = [...edgesNear(x, z, 30)].filter((e) => e.drive && !e.steps); let e = null, m = 1e9; for (const o of E) { const v = distToEdge(o, x, z).d - o.w / 2; if (v < m) { m = v; e = o; } }
    const dir = Math.abs(Math.cos(r - Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x))), eje = distToEdge(e, x, z).d;
    if (D < 8 || D > 40 || dir < 0.97 || m > 0.35 || eje - (e.oneway ? 0 : Math.max(1.6, e.w * 0.25)) < 1.88) mal.push([q.n, f2(D), f2(dir), f2(m), f2(eje), e.w]);
  }
}
check('en la mayoría de las escuelas cabe uno', con / si.length > 0.68, `${con} de ${si.length}`);
check('junto a la vereda, a lo largo de la calle, a un lado de la puerta y sin tapar el carril', mal.length <= 6, `${mal.length}: ${JSON.stringify(mal.slice(0, 4))}`);

// ---------- en las calles: el expreso solo cerca de las escuelas ----------
const corre = (cx, cz, min) => {
  const tr = new Traffic(new THREE.Scene(), mundo, { cars: 40, peds: 0, park: 0, lowSpec: true, daynight: { hour: 10 } }), pl = { pos: { x: cx, z: cz }, vehicle: null }, vis = new Set(), pre = new Set(), todos = new Set(), ult = new Map(); let mas = 0, dist = 0, lejos = 0;
  for (let k = 0; k < 30 * 60 * min; k++) {
    pl.pos.x = cx + Math.cos(k / 1500) * 60; pl.pos.z = cz + Math.sin(k / 1500) * 60; tr.update(1 / 30, pl); let n = 0;
    for (const q of tr.vehicles) { if (q.driver !== 'ai') continue; if (!todos.has(q)) { todos.add(q); if (q.type === PRE) pre.add(q); if (q.type === ID) { vis.add(q); if (!escuelasCerca(q.pos.x, q.pos.z, 120).length) lejos++; } } if (q.type === ID) { n++; const u = ult.get(q); if (u) dist += Math.hypot(q.pos.x - u[0], q.pos.z - u[1]); ult.set(q, [q.pos.x, q.pos.z]); } }
    mas = Math.max(mas, n);
  }
  return { vis: vis.size, pre: pre.size, todos: todos.size, mas, dist: Math.round(dist), lejos };
};
const [ex, ez] = si.find((q) => /^Colegio Vicente Rocafuerte/i.test(q.n)).gt, sin = corre(ex, ez, 5);
check('sin escuelas anotadas no sale ningún expreso', sin.vis === 0, JSON.stringify(sin));
let puestos = 0;
for (const q of si) if (Math.hypot(q.gt[0] - ex, q.gt[1] - ez) < 500) { const B = new Builder(); B.addGeometry(new THREE.BoxGeometry(1, 1, 1), new THREE.Matrix4(), '#fff'); puestos += puestosDeExpreso(B, q, muros); B.build(); }
const S = slotsAround(ex, ez, 500).filter((s) => s.type === ID);
check('junto a las escuelas esperan expresos', puestos > 0 && S.length > 0 && S.every((s) => s.live > 0 && enPuesto(s.x, s.z)), `${S.length} en 500 m`);
const conE = corre(ex, ez, 10);
check('y pasan por las calles de alrededor, pocos y andando', conE.vis > 0 && conE.mas <= 2 && conE.lejos === 0 && conE.dist > 100 && conE.vis / conE.todos < 0.15, JSON.stringify(conE));
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
