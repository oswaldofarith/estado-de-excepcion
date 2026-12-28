// Prueba en Node de la camioneta de las unidades operativas de CNEL EP (src/cnelpoer.js): el modelo mide lo que dice, con cuatro
// ruedas que tocan el piso, puertas, luces, la escalera arriba y el balde abierto; es otro tipo aparte de la Great Wall Poer
// de la calle y de la militar, que no cambian; siempre es blanca; de cerca va completa y de lejos liviana; y el tráfico la
// saca rara vez, una sola a la vez. Uso: node pipeline/smoke-cnelpoer.mjs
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
const { updateCnel, ID } = await import('../src/cnelpoer.js');
const { randomModelType, repaintCar } = await import('../src/carmodels.js');

// ---------- el modelo ----------
const j = JSON.parse(fs.readFileSync(pub('carros3d/cnel_poer.json'), 'utf8')), d = decode(j), T = CAR_TYPES[ID], w = j.wheel.pos;
const caja = (p, ok = () => true) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); } return [a, b]; };
const B = d.parts.body.pos, [a, b] = caja(B), nt = (p) => p.idx.length / 3, r2 = (q) => JSON.stringify(q.map((v) => v.map(f2)));
const lata = caja(B, (x, y) => y < 1.2);
check('mide lo que dice su tipo (largo y ancho)', Math.abs(lata[1][0] - lata[0][0] - T.L) < 0.05 && Math.abs(lata[1][2] - lata[0][2] - T.W) < 0.06 && a[1] > -0.02, r2(lata));
const cabina = caja(B, (x, y, z) => x > -0.3 && x < 0.4 && Math.abs(z) > 0.5 && Math.abs(z) < 0.62 && y < 1.9);
check('el techo de la cabina está donde dice (para subirse)', Math.abs(cabina[1][1] - T.H) < 0.08, r2(cabina));
check('la escalera va arriba y sobresale hacia adelante', b[1] > T.H + 0.05 && b[1] < 2.4 && caja(B, (x, y) => y > T.H + 0.03)[1][0] > 0.5, r2(caja(B, (x, y) => y > T.H + 0.03)));
// dentro del balde, en el medio y detrás de la caja de herramientas, no hay tapa: lo más alto antes de los tubos es el piso
const piso = caja(B, (x, y, z) => x > -2.3 && x < -1.51 && Math.abs(z) < 0.45 && y < 1.25);
check('el balde está abierto', piso[1][1] < 0.95, r2(piso));
const cerca = nt(d.parts.body) + nt(d.parts.doorL) + nt(d.parts.doorR) + nt(d.parts.head) + nt(d.parts.tail) + 4 * nt(d.parts.wheel);
check('liviana', cerca < 36000 && nt(d.parts.far) < 2800, `${cerca} triángulos de cerca, ${nt(d.parts.far)} de lejos`);
check('cuatro ruedas, dos adelante y dos atrás, a los dos lados', w.length === 4 && w.every((p, i) => (p[0] > 0) === i < 2 && (p[2] > 0) === !(i & 1)));
check('las ruedas tocan el piso', Math.abs(caja(d.parts.wheel.pos)[0][1] + w[0][1]) < 0.02);
check('faros adelante y luces rojas atrás', caja(d.parts.head.pos)[0][0] > 1.9 && caja(d.parts.tail.pos)[1][0] < -2.2);
const lejos = caja(d.parts.far.pos);
check('la de lejos ocupa lo mismo y pisa la calle', [0, 1, 2].every((k) => Math.abs(lejos[1][k] - b[k]) < 0.12 && (k === 1 || Math.abs(lejos[0][k] - a[k]) < 0.12)) && Math.abs(lejos[0][1]) < 0.03, r2(lejos));
check('sin números raros', Object.values(d.parts).every((p) => p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite)));
for (const [f, kb] of [['cnel_poer.json', 520], ['cnel_poer.webp', 420], ['cnel_poer-m.webp', 90]]) { const s = fs.statSync(pub('carros3d/' + f)).size / 1024; check(`${f} está y pesa poco`, s > 5 && s < kb, Math.round(s) + ' KB'); }

// ---------- aparte de las otras Poer, y siempre blanca ----------
const calle = CAR_TYPES.m_great_wall_poer, mil = CAR_TYPES.mil_poer;
check('la Poer de la calle y la militar siguen como estaban', !calle.fijo && !calle.livery && calle.model.id === 'm_great_wall_poer' && !calle.model.detail && mil && mil.model.id === 'm_mil_poer' && mil.livery === 'militar' && !mil.model.detail && !mil.lod && !calle.lod && T.model !== calle.model && T.model !== mil.model);
{ let sale = 0; for (let i = 0; i < 6000; i++) if (randomModelType(0.3, Math.random, -1070, -5060) === ID) sale++; check('no entra al sorteo de los demás carros', sale === 0); }
const world = { chunks: new Map(), blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null };
const v = new Vehicle(world, ID, 0, 0, 0), ud = v.mesh.userData.body.userData, body = v.mesh.userData.body;
check('mientras se baja, la camioneta sencilla', !!body.geometry && ud.nivel === undefined);
for (let i = 0; i < 200 && ud.nivel === undefined; i++) { updateCnel([v], 3, 0, 40, 5); await new Promise((r) => setTimeout(r, 20)); }
check('de cerca: su dibujo, cuatro ruedas y las dos puertas', ud.nivel === 0 && !!body.material.map && ud.wheels.length === 4 && ud.doors && ud.doors[1] && ud.doors[-1]);
const g0 = body.geometry, m0 = body.material;
let r; try { r = repaintCar(v, '#ff0000'); } catch (e) { r = String(e); }
check('aunque se pida otra pintura, sigue blanca', body.geometry === g0 && body.material === m0, String(r));
updateCnel([v], 90, 0, 40, 5);
check('de lejos: la liviana, con las ruedas en la misma malla', ud.nivel === 1 && !ud.wheels && !ud.doors && body.geometry !== g0 && body.material === m0);
updateCnel([v], 42, 0, 40, 5); const h1 = ud.nivel; updateCnel([v], 38, 0, 40, 5); const h2 = ud.nivel; updateCnel([v], 44, 0, 40, 5);
check('no parpadea entre una y otra en el límite', h1 === 1 && h2 === 0 && ud.nivel === 0);
v.driver = 'player'; updateCnel([v], 500, 0, 40, 0 + 1); check('la que manejas siempre va completa', ud.nivel === 0); v.driver = null;
{ const l = [0, 5, 10, 15].map((x) => new Vehicle(world, ID, x, 0, 0)); updateCnel(l, 0, 0, 40, 2); check('en el teléfono, dos completas a la vez como mucho', l.filter((q) => q.mesh.userData.body.userData.nivel === 0).length === 2 && l[0].mesh.userData.body.userData.nivel === 0); }
const pg = T.parkGeo(); check('la de los parqueos es la liviana con su dibujo', pg && pg[0].index.count / 3 === nt(d.parts.far) && !!pg[1].map);

// ---------- en las calles ----------
const { addRoads } = await import('../src/graph.js');
const [cx, cz] = [-1070, -5060], R = 700, CH = 200, keys = new Set();
for (let x = Math.floor((cx - R) / CH); x <= (cx + R) / CH; x++) for (let z = Math.floor((cz - R) / CH); z <= (cz + R) / CH; z++) keys.add(x + '_' + z);
for (const f of fs.readdirSync(pub('data/regions/'))) for (const [k, ch] of Object.entries(JSON.parse(fs.readFileSync(pub('data/regions/' + f), 'utf8')))) if (keys.has(k)) addRoads(k, ch.roads || []);
const tr = new Traffic(new THREE.Scene(), world, { cars: 40, peds: 0, park: 0, lowSpec: true, daynight: { hour: 10 } }), player = { pos: { x: cx, z: cz }, vehicle: null }, vistas = new Set(), todos = new Set();
let mas = 0, dist = 0, con = 0; const ult = new Map(), N = 30 * 600;
for (let k = 0; k < N; k++) {
  player.pos.x = cx + Math.cos(k / 1500) * 150; player.pos.z = cz + Math.sin(k / 1500) * 150;
  tr.update(1 / 30, player);
  let n = 0;
  for (const q of tr.vehicles) { if (q.driver !== 'ai') continue; todos.add(q); if (q.type !== ID) continue; n++; vistas.add(q); const u = ult.get(q); if (u) dist += Math.hypot(q.pos.x - u[0], q.pos.z - u[1]); ult.set(q, [q.pos.x, q.pos.z]); }
  mas = Math.max(mas, n); if (n) con++;
}
check('circula de vez en cuando, una sola a la vez', vistas.size > 0 && mas === 1 && vistas.size / todos.size < 0.06, `${vistas.size} de ${todos.size} carros en 10 minutos; hay una cerca el ${Math.round(con / N * 100)} % del tiempo`);
check('y anda como los demás', dist > 60, `${Math.round(dist)} m`);
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
