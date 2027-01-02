// Choques según el peso: con el juego de verdad (manejo.js con Rapier, traffic.js, damage.js y vuelo.js) y sin dibujar.
// Cada uno siente el golpe según lo que pesa; la moto que choca con algo mucho más pesado sale volando o queda aplastada, y
// su gente también sale despedida. Uso: node pipeline/smoke-masas.mjs
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, addEventListener() {} }), body: { classList: { contains: () => false, add() {}, remove() {} }, appendChild() {} }, getElementById: () => null, documentElement: { dataset: {} }, addEventListener() {}, querySelector: () => null };
globalThis.addEventListener ||= () => {};
globalThis.location = { search: '', href: 'http://x/' };
let semilla = 7;
Math.random = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const { Object3D } = await import('three');
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
await R.init();
const { CAR_TYPES, Vehicle } = await import('../src/actors.js');
await import('../src/carmodels.js');
const { Traffic } = await import('../src/traffic.js'), { Manejo } = await import('../src/manejo.js'), { Damage } = await import('../src/damage.js');
for (const f of ['motocivil', 'motoxy150', 'motopolicia', 'mototaxi', 'propcars']) await import(`../src/${f}.js`);
const { cuadro: vuelos, vuelaPeaton, porElAire, levanta, fantasma } = await import('../src/vuelo.js');
const { adminPrefs } = await import('../src/adminprefs.js');
let bad = 0;
const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FALLA'} ${n} ${typeof x === 'string' ? x : JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v))}`); };
const DT = 1 / 60, nada = () => {};
const elevated = { paths: [], surface: () => 0, slope: () => null, constrain: () => false, near: () => false, samples: () => [], pathsNear: () => [] };
const world = { C: 100, chunks: new Map(), carSegs: new Map(), waterSegs: new Map(), casaSegs: null, bounds: { x0: -1e4, x1: 1e4, z0: -1e4, z1: 1e4 }, blocked: () => false, collide: (p, r, o) => { o.hit = false; o.x = o.z = 0; }, elev: null };
const cuerpo = () => { const g = new Object3D(), b = new Object3D(); g.userData = { body: b, beam: new Object3D() }; g.add(b); return g; };

function mesa() {
  const vs = [], player = { vehicle: null, pos: { x: 0, z: 0 }, mesh: { visible: false }, standUp: nada, cojera: { choca: nada, baja: nada } };
  const T = Object.create(Traffic.prototype);
  Object.assign(T, { vehicles: vs, peds: [], world, scene: { add: nada, remove: nada }, agente: cuerpo, poses: { corta: nada }, tumbado: 0, fight: { tumba: () => T.tumbado++ },
    crowd: { remove: nada, pose: nada, k: 1, n: 0, max: 99, add: (look) => ({ look, i: 0, up: 0 }), dress: nada, paint: nada } });
  T.adoptPed = (o) => { T.peds.push({ ...o, down: 0, alto: 0 }); return true; };
  T.spawnDriverOut = nada;
  const M = new Manejo({ world, elevated, traffic: T, player }); M.R = R;
  const D = new Damage({ add: nada, remove: nada }); D.lowSpec = true; D.dent = () => false;
  return { vs, player, T, M, D };
}
function pon(m, tipo, x, z, h, vel, quien) {
  const t = CAR_TYPES[tipo] || CAR_TYPES['m_' + tipo], id = CAR_TYPES[tipo] ? tipo : 'm_' + tipo;
  if (!t) throw new Error('no hay ' + tipo);
  t.make = cuerpo; if (!t.art) t.onSync = null;
  const v = new Vehicle(world, id, x, z, h);
  v.vel.x = Math.cos(h) * vel; v.vel.z = Math.sin(h) * vel; v.driver = quien; v.willBurn = false;
  if (quien !== 'player') v.ai = { speed: vel, stuck: 0 }; else m.player.vehicle = v;
  m.vs.push(v);
  return v;
}
function cuadro(m, gas) {
  const P = m.player;
  m.M.antes();
  for (const v of m.vs) { v.impact = 0; v.choque = 0; }
  const p = P.vehicle;
  if (p) { p.drive(DT, gas, 0, false); P.pos.x = p.pos.x; P.pos.z = p.pos.z; } else if (P.lanza) { P.alto = Math.max(P.alto || 0, P.lanza.h); if (!porElAire(P.lanza, P.pos, world, DT)) P.lanza = null; }
  for (const v of m.vs) {
    if (v === p || v.vuelo) continue;
    if (v.driver === null) { if (v.absSpeed > 0.05) v.drive(DT, 0, 0, true); }
    else if (!Object.hasOwn(v, 'drive')) { v.pos.x += v.vel.x * DT; v.pos.z += v.vel.z * DT; v.sync(); }
  }
  m.T.resolveCarCollisions();
  vuelos(m.T, DT, P);
  for (const q of m.T.peds) if (q.down > 0) { q.down -= DT; if (q.lanza) { vuelaPeaton(m.T, q, DT); q.alto = Math.max(q.alto, q.h.up); } }
  m.D.update(DT, m.vs, P);
}
// a va hacia b. Devuelve lo que sintió, lo que se dañó y hasta dónde voló cada uno
function choque(a, b, { va = 12, vb = 8, h = Math.PI, lat = 0.2, quien = 'player', otro = 'ai', gas = 0, seg = 5, antes = null } = {}) {
  const m = mesa(), A0 = CAR_TYPES[a] || CAR_TYPES['m_' + a], B0 = CAR_TYPES[b] || CAR_TYPES['m_' + b];
  const A = pon(m, a, 0, 0, 0, va, quien), B = pon(m, b, A0.L / 2 + B0.L / 2 + 0.6 * (va - Math.cos(h) * vb) + 0.5, lat - Math.sin(h) * vb * 0.6, h, vb, otro);
  if (antes) antes(A, B, m);
  const r = { m, A, B, a: { imp: 0, sube: 0, pico: 0 }, b: { imp: 0, sube: 0, pico: 0 }, malo: false };
  for (let i = 0; i < seg * 60; i++) {
    cuadro(m, gas);
    for (const [v, q] of [[A, r.a], [B, r.b]]) {
      q.imp = Math.max(q.imp, v.impact || 0); q.pico = Math.max(q.pico, v.absSpeed);
      if (v.vuelo) q.sube = Math.max(q.sube, v.vuelo.y); else if (v.brinca) q.sube = Math.max(q.sube, v.brinca.y);
      if (![v.pos.x, v.pos.z, v.vel.x, v.vel.z, v.heading].every(Number.isFinite) || (v.vuelo && (!Number.isFinite(v.vuelo.y) || v.vuelo.y > 4 || v.vuelo.y < 0))) r.malo = true;
    }
  }
  r.a.dano = A.damage || 0; r.b.dano = B.damage || 0;
  return r;
}
const res = (r) => ({ siente: [r.a.imp, r.b.imp], dano: [r.a.dano, r.b.dano], sube: [r.a.sube, r.b.sube] });
const CHIVA = 'chiva_fiestera', MOTO = 'moto_civil', SPARK = 'chevrolet_spark', SUV = 'toyota_fortuner', BUS = 'bus_urbano';

// ---------- la chiva y la moto ----------
for (const [n, quien, otro] of [['manejando la chiva', 'player', 'ai'], ['los dos del tráfico', 'ai', 'ai']]) {
  const r = choque(CHIVA, MOTO, { quien, otro });
  check(`chiva contra moto, de frente, ${n}: la chiva casi no la siente`, r.a.imp < 2.5 && r.a.dano < 0.005, res(r));
  check(`… y la moto queda destrozada y sale volando o aplastada`, r.b.dano > 0.95 && (r.b.sube > 1.2 || r.B.vuelo.f === 1) && r.B.driver === null, { sube: r.b.sube, aplastada: r.B.vuelo?.f });
  check('… su gente sale despedida', r.m.T.peds.length === 1 && r.m.T.peds[0].alto > 0.6 && Math.hypot(r.m.T.peds[0].pos.x, r.m.T.peds[0].pos.z) < 60, { alto: r.m.T.peds[0]?.alto });
}
{
  // la moto sale rodando al azar: unas veces queda debajo y otras sale a un lado. En doce tandas, alguna le toca pasarle por encima
  let r;
  for (let i = 0; i < 12 && r?.B.vuelo?.f !== 1; i++) r = choque(CHIVA, MOTO, { h: Math.PI / 2, vb: 0, va: 13, gas: 1, seg: 7 });
  check('atravesada y sin soltar el acelerador: la chiva le pasa por encima', r.B.vuelo?.f === 1 && r.A.pos.x > r.B.pos.x + 8, { chiva: r.A.pos.x, moto: r.B.pos.x });
  check('… y sigue sin frenarse', r.A.absSpeed > 9 && r.a.dano < 0.02, { va: r.A.absSpeed, dano: r.a.dano });
  check('… la moto aplastada ya no estorba, y arreglada vuelve a quedar de pie', fantasma(r.B) && (levanta(r.B), !r.B.vuelo && !fantasma(r.B) && r.B.mesh.userData.body.scale.z === 1));
}
{
  const r = choque(MOTO, CHIVA, { va: 14, seg: 4 });
  check('manejando la moto contra la chiva: tú sales despedido', r.m.player.vehicle === null && r.m.T.tumbado === 1 && r.m.player.alto > 0.6 && r.A.vuelo, { alto: r.m.player.alto, ...res(r) });
  const q = choque(MOTO, CHIVA, { antes: (A, B, m) => { m.M.R = null; } });
  check('… igual mientras Rapier no ha cargado, y sin un doble tuyo por el aire', q.m.player.vehicle === null && q.m.T.tumbado === 1 && !q.m.T.peds.length && q.A.vuelo, { peatones: q.m.T.peds.length, ...res(q) });
  check('… y terminas cerca y quieto', !r.m.player.lanza && Math.hypot(r.m.player.pos.x - r.A.pos.x, r.m.player.pos.z - r.A.pos.z) < 30, r.m.player.pos);
}
{
  const r = choque(MOTO, SPARK, { va: 4, vb: 0, h: Math.PI / 2, seg: 3, gas: 0.15 });
  check('un toque despacio no te bota de la moto', r.a.imp > 0.5 && r.m.player.vehicle === r.A && !r.A.vuelo && r.a.dano < 0.03, res(r));
}
// ---------- cada quien siente según su peso ----------
{
  const L = [[SPARK, SPARK], [SPARK, SUV], [SPARK, CHIVA], [SPARK, BUS], ['trailer40', SUV]].map(([a, b]) => [a, b, choque(a, b, { seg: 2 }), choque(a, b, { seg: 2, quien: 'ai' })]);
  for (const [a, b, p, t] of L) {
    const pa = a === 'trailer40', d = (r) => [r.a.imp, r.b.imp];
    const ok = (r) => { const [x, y] = d(r); return a === b ? Math.abs(x - y) < 0.12 * x : pa ? x < y * 0.3 : y < x; };
    check(`${a} contra ${b}: ${a === b ? 'los dos igual' : 'el liviano siente más'}`, ok(p) && ok(t), { jugador: d(p), trafico: d(t), dano: [p.a.dano, p.b.dano] });
  }
  const [, igual, suv, chiva, bus] = [0, ...L.map((x) => x[2])];
  check('mientras más pesa el otro, más siente el Spark', igual.a.imp < suv.a.imp && suv.a.imp < chiva.a.imp && chiva.a.imp <= bus.a.imp + 0.01, [igual, suv, chiva, bus].map((r) => r.a.imp));
  check('un carro chico contra un bus apenas se levanta', bus.a.sube < 0.7, bus.a.sube);
}
// ---------- las otras de dos y tres ruedas ----------
for (const [n, id, quien, k] of [['la mototaxi', 'mototaxi', 'ai', 1], ['la moto de la Policía', 'moto_policia', 'police', 0]]) {
  const r = choque(BUS, id, { otro: quien });
  check(`bus contra ${n}: vuela o queda aplastada, sin su conductor`, r.B.vuelo && r.b.dano > 0.95 && r.B.driver === null && (r.b.sube > 1 || r.B.vuelo.f === 1), res(r));
  check('… y el que iba sale despedido', k ? r.m.T.peds.length === 1 : (r.m.T.despedidos || []).length === 1);
}
{
  const r = choque(CHIVA, 'moto_policia', { otro: 'police', antes: (A, B) => { B.par = true; } });
  check('si iban dos policías, salen los dos', (r.m.T.despedidos || []).length === 2);
}
{
  const r = choque(MOTO, MOTO, { va: 6, vb: 5, quien: 'ai' });
  check('dos motos despacio: ninguna vuela', r.a.sube < 0.7 && r.b.sube < 0.7 && r.A.absSpeed < 15, res(r));
}
// ---------- lo que no se debe romper ----------
{
  const r = choque(CHIVA, MOTO, { antes: (A, B) => { B.keep = true; } });
  check('una moto de una misión se queda en pie', !r.B.vuelo, res(r));
  const s = choque(SPARK, SUV, { seg: 2, quien: 'ai', va: 18, vb: 12, antes: (A) => { A.tope = 0.1; } });
  check('un carro con tope de daño no lo pasa', s.a.dano <= 0.1001, s.a.dano);
}
{
  adminPrefs.set ? adminPrefs.set('juego:dano', false) : null;
  const off = adminPrefs.isOff('juego:dano');
  if (off) { const r = choque(CHIVA, MOTO, { gas: 1, seg: 6 }); check('con el daño apagado en Admin nadie se daña ni queda aplastado', r.a.dano === 0 && r.b.dano === 0 && !(r.B.vuelo && r.B.vuelo.f), { ...res(r), f: r.B.vuelo?.f }); }
  else check('no se pudo apagar el daño para probarlo', false);
  adminPrefs.set && adminPrefs.set('juego:dano', true);
}
// ---------- nada sale disparado ni se traba ----------
{
  let n = 0, malos = [], pico = 0, lejos = 0;
  const V = [MOTO, 'mototaxi', 'moto_policia', SPARK, SUV, CHIVA, BUS, 'trailer40', 'metro'], real = V.filter((k) => CAR_TYPES[k] || CAR_TYPES['m_' + k]);
  for (const a of real) for (const b of real) for (const h of [Math.PI, 0, Math.PI / 2, -2.4]) for (const quien of ['player', 'ai']) {
    const r = choque(a, b, { va: 20, vb: h === 0 ? 4 : 14, h, quien, seg: 2.4, lat: 0.5 }), p = Math.max(r.a.pico, r.b.pico);
    n++; pico = Math.max(pico, p); lejos = Math.max(lejos, ...r.m.T.peds.map((q) => Math.hypot(q.pos.x - r.B.pos.x, q.pos.z - r.B.pos.z)));
    if (r.malo || p > 36) malos.push(`${a}→${b} ${(h * 57.3).toFixed(0)}° ${quien} ${p.toFixed(0)} m/s`);
  }
  check(`${n} choques a 72 km/h, todos con todos: ninguno sale disparado`, !malos.length, malos.length ? malos.slice(0, 12).join(' · ') : `lo más rápido, ${(pico * 3.6).toFixed(0)} km/h`);
}
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
