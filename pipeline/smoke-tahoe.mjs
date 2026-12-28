// Prueba en Node de la persecución de «Las Cafivas»: la Tahoe de verdad (cafivas.js) con los choques entre carros
// (traffic.js) y el daño (damage.js) de verdad. Muchas persecuciones, con carros que no se pueden quitar (patrulleros,
// parqueados, ambulancias, buses) donde aparece y en medio de la calle.
//   node pipeline/smoke-tahoe.mjs [cuántas]
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, appendChild() {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, querySelector: () => el(), querySelectorAll: () => [] });
globalThis.document = { createElement: el, getElementById: () => null };

const { Scene } = await import('three');
const { Vehicle } = await import('../src/actors.js');
const { Damage } = await import('../src/damage.js');
const { Traffic } = await import('../src/traffic.js');
const { Cafivas, M } = await import('../src/cafivas.js');
await import('../src/missions.js'); // registra la Tahoe

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.error('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
const N = +process.argv[2] || 60, DT = 1 / 30;
const world = new Proxy({ blocked: () => false }, { get: (t, k) => (k in t ? t[k] : k === 'elev' ? null : () => false) });
const paso = M.steps.findIndex((s) => s.type === 'huida');
const HUIDA = M.steps[paso];

// una persecución por calles en cuadra; «que» son los carros que estorban. Devuelve cómo le fue a la Tahoe
function persecucion(seed, que, seg = 60, vel = 17) {
  let r = seed * 7919 + 3; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const traffic = Object.assign(Object.create(Traffic.prototype), { vehicles: [], peds: [], scene: new Scene(), crowd: {}, spawnDriverOut() {} });
  traffic.addVehicle = (v) => { traffic.vehicles.push(v); return v; };
  traffic.removeVehicle = (v) => { traffic.vehicles.splice(traffic.vehicles.indexOf(v), 1); };
  const damage = new Damage(new Scene(), true);
  const veh = new Vehicle(world, 'sedan', 0, 0, 0); veh.driver = 'player'; veh.fis = true; veh.own = true; traffic.addVehicle(veh);
  const player = { pos: veh.pos, vehicle: veh };
  const a = { m: M, i: paso, veh, st: { t: 0 }, target: null };
  let gano = 0;
  const mis = { active: a, traffic, world, player, alive: (v) => !!v && traffic.vehicles.includes(v), nextStep: () => gano++, say() {}, hud: null, fixCar: () => veh };
  const caf = new Cafivas(mis);
  const pon = (tipo, x, z, h, driver) => { const v = new Vehicle(world, tipo, x, z, h); v.driver = driver; traffic.addVehicle(v); return v; };
  let s = 0, h = 0, dobla = 60 + rnd() * 120, tras = 25;
  const anda = (v) => { veh.vel.x = Math.cos(h) * v; veh.vel.z = Math.sin(h) * v; veh.pos.x += veh.vel.x * DT; veh.pos.z += veh.vel.z * DT; veh.heading = h; s += v * DT; if ((dobla -= v * DT) < 0) { dobla = 60 + rnd() * 160; h += rnd() < 0.5 ? Math.PI / 2 : -Math.PI / 2; } caf.marca(player); };
  while (s < 42) anda(9);
  // los que ya estaban donde sale la Tahoe
  if (que.sale) for (const [tipo, driver] of que.sale) { const q = caf.en(caf.punta() - 36 + (rnd() - 0.5) * 6); pon(tipo, q.x + (rnd() - 0.5) * 3, q.z + (rnd() - 0.5) * 3, rnd() * 6, driver); }
  caf.sacaTahoe();
  const res = { muerta: 0, fallo: null, sinPiloto: 0, lado: [1e9, -1e9], salto: 0, max: 0, encima: 0, espera: 0 };
  const choca = (o, T) => o.circles.some((k) => T.circles.some((l) => Math.hypot(o.pos.x + Math.cos(o.heading) * k - T.pos.x - Math.cos(T.heading) * l, o.pos.z + Math.sin(o.heading) * k - T.pos.z - Math.sin(T.heading) * l) < o.r + T.r));
  const revisa = (T) => { for (const o of traffic.vehicles) if (o !== T && choca(o, T)) res.encima++; }
  let px, pz, T0 = null;
  if (caf.tahoe) { T0 = caf.tahoe; px = T0.pos.x; pz = T0.pos.z; revisa(T0); }
  for (let t = 0; t < seg; t += DT) {
    // encerrado: se detiene del todo a los 20 s, espera y a los 22 le da reversa un segundo y medio
    if (que.reversa && t > 20) {
      const w = t < 22 ? 0 : t < 23.5 ? -3 : 0;
      veh.vel.x = Math.cos(h) * w; veh.vel.z = Math.sin(h) * w; veh.pos.x += veh.vel.x * DT; veh.pos.z += veh.vel.z * DT; caf.marca(player);
      if (caf.tahoe && t > 21) res.aire = Math.min(res.aire ?? 99, Math.hypot(caf.tahoe.pos.x - veh.pos.x, caf.tahoe.pos.z - veh.pos.z));
    } else anda(vel * (1 + 0.3 * Math.sin(t * 0.45)));
    a.st.t += DT;
    if (que.medio && s > tras) { tras = s + que.cada; const [tipo, driver] = que.medio[Math.floor(rnd() * que.medio.length)], q = caf.en(caf.punta() - 12), l = (rnd() - 0.5) * 7; pon(tipo, q.x - Math.sin(h) * l, q.z + Math.cos(h) * l, h + (rnd() < 0.3 ? 1.57 : 0), driver); }
    caf.huida(HUIDA, a.st, DT, player);
    if (caf.tahoe && caf.tahoe !== T0) { T0 = caf.tahoe; px = T0.pos.x; pz = T0.pos.z; revisa(T0); }
    if (!caf.tahoe) res.espera += DT;
    // lo mismo que hace traffic.update con los carros con conductor
    for (const v of [...traffic.vehicles]) { if (v.driver === 'ai' && v.dead) { v.driver = null; v.ai = null; } if (v.driver === 'ai' && v.pilot) v.pilot(v, DT); else if (v !== veh && v.absSpeed > 0.05) v.drive(DT, 0, 0, true); }
    traffic.resolveCarCollisions();
    damage.update(DT, traffic.vehicles, player);
    const T = caf.tahoe;
    if (!T) continue;
    if (T.dead) { res.muerta++; if (!res.fallo) res.fallo = +t.toFixed(2); }
    if (T.driver !== 'ai') res.sinPiloto += DT;
    res.max = Math.max(res.max, T.damage);
    res.salto = Math.max(res.salto, Math.hypot(T.pos.x - px, T.pos.z - pz) / DT);
    px = T.pos.x; pz = T.pos.z;
    res.lado = [Math.min(res.lado[0], T.lado), Math.max(res.lado[1], T.lado)];
  }
  res.gap = a.st.gap; res.gano = gano;
  return res;
}
const PATRULLA = ['sedan', 'police'], PARQ = ['pickup', null], BUS = ['bus_urbano', null], AMB = ['pickup', 'amb'];
const prueba = (nombre, que, seg) => {
  const L = []; for (let i = 1; i <= N; i++) L.push(persecucion(i, que, seg));
  const mal = L.filter((q) => q.fallo !== null), z = L.map((q) => q.lado[1] - q.lado[0]);
  console.log(`    ${nombre}: destrozada ${mal.length} de ${N}${mal.length ? ` (a los ${mal.slice(0, 6).map((q) => q.fallo).join(', ')} s)` : ''} · daño máximo ${Math.max(...L.map((q) => q.max)).toFixed(2)} · sale encima de otro ${L.filter((q) => q.encima).length} · lo más que tarda en salir ${Math.max(...L.map((q) => q.espera)).toFixed(1)} s · de lado a lado ${Math.max(...z).toFixed(1)} m`);
  return { mal: mal.length, L, z: Math.max(...z) };
};
console.log(`La Tahoe (${N} persecuciones de cada una)`);
const libre = prueba('calle libre', {});
const casos = [
  prueba('sale donde hay un patrullero', { sale: [PATRULLA] }, 20),
  prueba('sale donde hay un carro parqueado', { sale: [PARQ] }, 20),
  prueba('sale donde hay un bus y una ambulancia', { sale: [BUS, AMB] }, 20),
  prueba('la calle llena de carros parados', { medio: [PATRULLA, PARQ, AMB, BUS], cada: 45 }, 90),
];
const re = prueba('te detienes y das reversa', { reversa: true }, 24), aire = Math.min(...re.L.map((q) => q.aire));
ok(re.mal === 0 && aire > 5.2, `si le das reversa retrocede y te deja salir (nunca a menos de ${aire.toFixed(1)} m)`);
// si te alcanzan, no empieza todo de cero
{
  const s = { t: 0 }; let q = null;
  const caf = { rastro: [{ s: 0 }], marca() {}, a: { veh: { pos: { x: 0, z: 0 } } }, mis: { active: {} }, sacaTahoe(m, tt) { q = tt; this.tahoe = {}; } };
  caf.rastro = [0, 1, 2, 3].map((x) => ({ x: 0, z: 0, s: x * 40 })); s.tt = 100;
  Cafivas.prototype.otraVez.call(caf, s);
  ok(q > 60 && q < 100, `cuando te alcanzan sigue casi igual de cansada (${q} de 100 s)`);
}
ok(libre.mal === 0 && casos.every((c) => c.mal === 0), 'nunca queda destrozada por chocar con otros carros');
ok(casos.every((c) => c.L.every((q) => q.sinPiloto === 0)), 'nunca deja de perseguirte');
ok(casos.every((c) => c.L.every((q) => q.espera < 4)), 'y siempre sale en los primeros 4 segundos');
ok(casos.slice(0, 3).every((c) => c.L.every((q) => !q.encima)), 'no aparece encima de otro carro');
ok(libre.z < 0.3, `con la calle libre va derecha, sin zigzag (${libre.z.toFixed(2)} m)`);
if (fails) { console.error(`\n${fails} fallas`); process.exit(1); }
console.log('\nTodo bien');
