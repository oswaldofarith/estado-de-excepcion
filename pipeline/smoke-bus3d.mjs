// Prueba en Node del articulado de la Metrovía hecho con las láminas (src/bus3d.js, metrobus.js, citylife.js):
// 1) el archivo trae todas las piezas, con las medidas que usa el juego y sin pasarse de peso;
// 2) cerca usa el modelo entero con sus seis ruedas y lejos el liviano, y no se le escapa el fuelle al irse;
// 3) el fuelle llega siempre hasta los dos cuerpos, sin huecos ni pliegues al revés, recto y doblado a los dos lados;
// 4) la cola sigue a la cabina en una curva cerrada sin que se toquen las esquinas;
// 5) en las calles reales para solo donde el andén le queda a la izquierda, con puertas suyas frente a las del andén.
// node pipeline/smoke-bus3d.mjs
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};

let bad = 0;
const ok = (c, m, x = '') => { if (!c) bad++; console.log(`${c ? 'ok   ' : 'FALLA'} ${m} ${x}`); };
const THREE = await import('three');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
globalThis.fetch = () => Promise.reject(new Error('sin red')); // nada de bajar solo: el modelo se pone a mano
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { NUEVO, syncRear } = await import('../src/metrobus.js');
const B = await import('../src/bus3d.js');

// ---------- 1) el archivo ----------
const dir = new URL('../public/carros3d/', import.meta.url);
const j = JSON.parse(fs.readFileSync(new URL('metrovia.json', dir), 'utf8'));
for (const k of ['LF', 'LR', 'W', 'H', 'GAP']) ok(Math.abs(j[k] - NUEVO[k]) < 1e-3, `la medida ${k} es la misma en el archivo y en el juego`, `${j[k]} ${NUEVO[k]}`);
ok(JSON.stringify([...j.wheel.front, ...j.wheel.rear]) === JSON.stringify([...NUEVO.rf, ...NUEVO.rr]), 'y los ejes');
const kb = ['metrovia.json', 'metrovia.webp', 'metrovia-m.webp'].reduce((a, f) => a + fs.statSync(new URL(f, dir)).size, 0) / 1024;
ok(kb < 900, 'lo que se baja', `${kb.toFixed(0)} KB`);
const tri = (k) => j.parts[k].ni / 3;
ok(tri('front') + tri('rear') + 2 * tri('wheelF') + 4 * tri('wheelR') < 17000, 'triángulos de cerca', String(tri('front') + tri('rear') + 2 * tri('wheelF') + 4 * tri('wheelR')));
ok(tri('frontL') + tri('rearL') < 400, 'y de lejos', String(tri('frontL') + tri('rearL')));

// ---------- 2) distancias ----------
const plano = { blocked: () => false, collide: (p, r, out) => { if (out) out.hit = false; }, elev: null };
const matB = new THREE.MeshLambertMaterial();
const X = 30000, Z = 30000; // lejos de la ciudad, piso plano
{
  const v = new Vehicle(plano, 'metro', X, Z, 0.4);
  const cajas = v.mesh.userData.body.geometry;
  B.lodBus(v, X, Z);
  ok(v.mesh.userData.body.geometry === cajas, 'mientras no llega el modelo se ve el de cajas');
}
B.ponBus(j, matB);
const v = new Vehicle(plano, 'metro', X, Z, 0.4), U = v.mesh.userData, body = U.body, cola = U.rear.userData.body, D = B.busListo();
B.lodBus(v, X + 10, Z);
ok(body.geometry === D.g.front && cola.geometry === D.g.rear && body.userData.wheels.length === 4 && cola.userData.wheels.length === 2 && U.fuelle, 'cerca: modelo entero, seis ruedas y fuelle');
ok(body.children.some((c) => c.geometry === D.g.head) && cola.children.some((c) => c.geometry === D.g.tail), 'y sus luces');
const f1 = U.fuelle;
B.lodBus(v, X + 65, Z);
ok(body.geometry === D.g.front, 'a 65 m todavía no cambia (para que no titile)');
B.lodBus(v, X + 90, Z);
ok(body.geometry === D.g.frontL && !body.userData.wheels && !body.children.some((c) => c.userData.front !== undefined) && U.fuelle && U.fuelle !== f1, 'lejos: el liviano');
B.lodBus(v, X + 10, Z);
ok(U.fuelle === f1 && v.mesh.children.filter((c) => c === f1).length === 1, 'al volver usa otra vez el mismo fuelle');
CAR_TYPES.metro.suelta(v);
ok(!U.fuelle && !v.mesh.children.includes(f1), 'al irse el bus, el fuelle queda para otro');
const v2 = new Vehicle(plano, 'metro', X, Z, 0);
B.lodBus(v2, X, Z);
ok(v2.mesh.userData.fuelle === f1, 'y el siguiente bus lo usa');
body.userData.busLv = 0; B.lodBus(v, X, Z);
// un golpe que recibió de lejos no lo deja con pocas caras de cerca
{
  const u = v2.mesh.userData.body.userData;
  B.lodBus(v2, X + 100, Z);
  u.origGeo = v2.mesh.userData.body.geometry; u.dentGeo = u.origGeo.clone(); v2.mesh.userData.body.geometry = u.dentGeo;
  B.lodBus(v2, X + 100, Z); const queda = v2.mesh.userData.body.geometry === u.dentGeo;
  B.lodBus(v2, X, Z);
  ok(queda && v2.mesh.userData.body.geometry === D.g.front && !u.dentGeo, 'abollado de lejos: de cerca vuelve a tener su modelo');
}

{ // varios a la vez: enteros solo los más cercanos, y el que se maneja siempre
  const w = [5, 10, 15, 20, 25, 30].map((x) => new Vehicle(plano, 'metro', X + x, Z, 0)), pasa = () => { for (let i = 0; i < 2; i++) for (const q of w) B.lodBus(q, X, Z); return w.map((q) => q.mesh.userData.body.userData.busLv).join(''); };
  CAR_TYPES.metro.suelta(v); CAR_TYPES.metro.suelta(v2);
  const a = pasa(); w[5].driver = 'player'; const b = pasa(); w[5].driver = null; CAR_TYPES.metro.suelta(w[0]); w.shift(); const c = pasa();
  ok(a === '111122' && b[5] === '1' && c === '11112', 'con seis juntos, cuatro enteros', `${a} ${b} ${c}`);
  for (const q of w) CAR_TYPES.metro.suelta(q);
}

// ---------- 3) el fuelle ----------
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
function revisa(v) {
  v.mesh.updateMatrixWorld(true);
  const m = v.mesh.userData.fuelle, P = m.geometry.attributes.position, np = m.userData.lv === 1 ? 12 : 4, nr = P.count / np;
  const inv1 = v.mesh.userData.body.matrixWorld.clone().invert(), inv2 = v.mesh.userData.rear.userData.body.matrixWorld.clone().invert();
  let d1 = 0, d2 = 0, reves = 0, raro = 0, ancho = 9, lados = [];
  for (let k = 0; k < np; k++) {
    _p.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld).applyMatrix4(inv1); d1 = Math.max(d1, Math.abs(_p.x + j.LF / 2 - 0.01));
    _p.fromBufferAttribute(P, (nr - 1) * np + k).applyMatrix4(m.matrixWorld).applyMatrix4(inv2); d2 = Math.max(d2, Math.abs(_p.x - j.LR / 2 + 0.01));
  }
  for (let i = 0; i < P.count; i++) if (![P.getX(i), P.getY(i), P.getZ(i)].every(Number.isFinite)) raro++;
  // cada anillo va detrás del anterior en todo su contorno, y ninguno queda más angosto que la cabina
  for (let i = 0; i < nr; i++) {
    let z0 = 9, z1 = -9;
    for (let k = 0; k < np; k++) {
      const q = i * np + k;
      if (i) { _a.fromBufferAttribute(P, q - np); _b.fromBufferAttribute(P, q); if (_b.x > _a.x + 0.075) reves++; }
      z0 = Math.min(z0, P.getZ(q)); z1 = Math.max(z1, P.getZ(q));
    }
    ancho = Math.min(ancho, z1 - z0);
  }
  // las caras miran hacia afuera, como dicen sus normales (al revés se veía el hueco por dentro)
  const I = m.geometry.index, Q = m.geometry.attributes.normal; let dentro = 0;
  for (let i = 0; i < I.count; i += 3) {
    const [q0, q1, q2] = [0, 1, 2].map((e) => I.getX(i + e));
    _a.fromBufferAttribute(P, q0); _b.fromBufferAttribute(P, q1).sub(_a); _c.fromBufferAttribute(P, q2).sub(_a); _n.crossVectors(_b, _c);
    _p.fromBufferAttribute(Q, q0).add(_a.fromBufferAttribute(Q, q1)).add(_a.fromBufferAttribute(Q, q2));
    if (_n.dot(_p) < 0) dentro++;
  }
  dentro /= I.count / 3;
  return { d1, d2, reves, raro, ancho, dentro };
}
for (const lejos of [0, 100]) for (const rel of [0, 0.25, -0.25, 0.5, -0.5, 0.68, -0.68]) {
  const w = new Vehicle(plano, 'metro', X, Z, 0);
  B.lodBus(w, X + lejos, Z);
  const T = NUEVO.LR / 2 + NUEVO.GAP, hx = X - (NUEVO.LF / 2 + NUEVO.GAP);
  w.rear = { x: hx - Math.cos(rel) * T, z: Z - Math.sin(rel) * T, h: rel };
  w.mesh.userData.body.rotation.x = 0.04 * Math.sign(rel); // con la cabina ladeada
  syncRear(w);
  const r = revisa(w);
  ok(r.d1 < 0.07 && r.d2 < 0.07 && !r.reves && !r.raro && r.ancho > 1.9 && r.dentro < 0.1, `fuelle ${lejos ? 'de lejos' : 'de cerca'} doblado ${(rel * 57.3).toFixed(0)}°`, JSON.stringify(r, (k, q) => (typeof q === 'number' ? +q.toFixed(3) : q)));
  CAR_TYPES.metro.suelta(w);
}

// ---------- 4) una curva cerrada ----------
{
  const w = new Vehicle(plano, 'metro', X, Z, 0);
  B.lodBus(w, X, Z);
  let peor = 0, choca = 0;
  for (let k = 0; k < 400; k++) {
    const h = w.heading += k < 200 ? 0.012 : -0.016; // da la vuelta para un lado y para el otro
    w.pos.x += Math.cos(h) * 0.14; w.pos.z += Math.sin(h) * 0.14;
    w.vel.x = Math.cos(h) * 5; w.vel.z = Math.sin(h) * 5;
    w.sync();
    const rel = Math.atan2(Math.sin(w.rear.h - h), Math.cos(w.rear.h - h));
    peor = Math.max(peor, Math.abs(rel));
    // las esquinas de la punta de la cola, en el marco de la cabina, no pasan del borde de atrás de la cabina
    for (const s of [-1, 1]) {
      const ex = w.rear.x + Math.cos(w.rear.h) * (NUEVO.LR / 2) - Math.sin(w.rear.h) * s * NUEVO.W / 2 - w.pos.x, ez = w.rear.z + Math.sin(w.rear.h) * (NUEVO.LR / 2) + Math.cos(w.rear.h) * s * NUEVO.W / 2 - w.pos.z;
      if (ex * Math.cos(h) + ez * Math.sin(h) > -NUEVO.LF / 2 + 0.03) choca++;
    }
    const r = revisa(w);
    if (r.d1 > 0.07 || r.d2 > 0.07 || r.raro) choca++;
  }
  ok(peor > 0.3 && peor < 0.69 && !choca, 'en la curva la cola sigue a la cabina y los dos cuerpos no se tocan', `dobla hasta ${(peor * 57.3).toFixed(0)}°, toques ${choca}`);
}
{ const p = CAR_TYPES.metro; ok(!Object.keys(CAR_TYPES).some((k) => k.startsWith('metro_p')) && Math.abs(p.pl - 14.57) < 0.05 && Math.abs(p.po + 3.1) < 0.05 && typeof p.parkGeo === 'function', 'los detenidos en la Terminal 25 de Julio son el mismo articulado, con su largo entero'); }

// ---------- 5) las paradas ----------
const { addRoads } = await import('../src/graph.js');
const { Traffic } = await import('../src/traffic.js');
const { andenDoors } = await import('../src/metrovia.js');
const M = JSON.parse(fs.readFileSync(new URL('../public/data/metroroutes.json', import.meta.url), 'utf8')), S = M.stations;
const regions = new URL('../public/data/regions/', import.meta.url), regs = fs.readdirSync(regions).map((f) => JSON.parse(fs.readFileSync(new URL(f, regions), 'utf8')));
// el paseo del jugador: estaciones seguidas de las troncales 1, 2 y 3
const paseo = ['T1', 'T2', 'T3'].flatMap((ref) => { const d = M.lines.find((l) => l.ref === ref).dirs[0].st, m = Math.floor(d.length / 2); return d.slice(m - 2, m + 3); });
const keys = new Set();
for (const i of paseo) for (let cx = Math.floor((S[i].x - 500) / 200); cx <= Math.floor((S[i].x + 500) / 200); cx++) for (let cz = Math.floor((S[i].z - 500) / 200); cz <= Math.floor((S[i].z + 500) / 200); cz++) keys.add(cx + '_' + cz);
for (const reg of regs) for (const [k, ch] of Object.entries(reg)) if (keys.has(k)) addRoads(k, ch.roads || []);
const world = { chunks: new Map(), ...plano };
const traffic = new Traffic(new THREE.Scene(), world, { cars: 4, peds: 4, park: 0, metroBuses: 8, lowSpec: true, daynight: { hour: 10 }, metro: S, metroRoutes: M.routes, metroHeadway: 40 });
const player = { pos: { x: 0, z: 0 }, vehicle: null };
const visto = new Set();
let para = 0, rigidos = 0, malLado = 0, sinPuerta = 0, peorLat = 0, dobla = 0, abierto = 0;
for (let k = 0; k < paseo.length * 2200; k++) {
  const s = S[paseo[Math.floor(k / 2200)]];
  player.pos.x = s.x + 25; player.pos.z = s.z + 25;
  traffic.update(1 / 30, player);
  for (const b of traffic.life.buses) {
    if (b.rear && b.type === 'metro') dobla = Math.max(dobla, Math.abs(Math.atan2(Math.sin(b.rear.h - b.heading), Math.cos(b.rear.h - b.heading))));
    const q = b.dock;
    if (!q || q.st !== 'dwell' || visto.has(b.id + ':' + q.s.i)) continue;
    visto.add(b.id + ':' + q.s.i);
    if (b.type !== 'metro') { rigidos++; continue; }
    const t = q.s, ox = b.pos.x - t.x, oz = b.pos.z - t.z, a = ox * t.ux + oz * t.uz, lat = ox * -t.uz + oz * t.ux;
    para++;
    peorLat = Math.max(peorLat, Math.abs(lat - q.sd * (t.w / 2 + 1.5)));
    // el andén, visto desde el bus: a la izquierda (z negativo)
    if (-ox * -Math.sin(b.heading) + -oz * Math.cos(b.heading) > 0) malLado++;
    if (t.k === 'p' || t.k === 't') { abierto++; continue; }
    const frente = b.t.puertas.map((x) => a + x * q.dir).filter((u) => andenDoors(t.l).some((y) => Math.abs(y - u) < 1.7)).length;
    if (!frente) { sinPuerta++; console.log('   sin puerta en', t.n, t.l, a.toFixed(1), q.dir); }
  }
}
ok(para >= 6, 'el articulado para en sus estaciones', `${para} veces (${abierto} en paradas abiertas); los nuevos ${rigidos}`);
ok(!malLado, 'siempre con el andén a su izquierda');
ok(!sinPuerta, 'y con puertas suyas frente a las del andén');
ok(peorLat < 1.5, 'arrimado al andén', `${peorLat.toFixed(2)} m`);
ok(dobla > 0.05, 'y se dobla en el recorrido', `${(dobla * 57.3).toFixed(0)}°`);
ok(traffic.vehicles.every((v) => Number.isFinite(v.pos.x + v.pos.z + v.heading)), 'sin números raros');
console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
