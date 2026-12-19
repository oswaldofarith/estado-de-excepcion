// Prueba rápida de la partida guardada (corre en Node con three instalado): guarda y vuelve a leer con un
// localStorage de mentira, revisa datos rotos y el navegador que no deja guardar, y que el Deepal vuelva
// con las mismas abolladuras, luces rotas, color y batería, o calcinado.
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {} });
globalThis.document = { createElement: el, getElementById: () => null, body: el() };
globalThis.addEventListener = () => {};
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const THREE = await import('three');
const { Vehicle } = await import('../src/actors.js');
const { repaintCar } = await import('../src/carmodels.js');
const { Damage } = await import('../src/damage.js');
const { SaveGame, validate } = await import('../src/save.js');

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };

const scene = new THREE.Scene();
const world = { blocked: () => false, collide: () => false, waterSegs: new Map(), elev: null, exclusions: [], treeClear: [] };
const W = new Proxy(world, { get: (t, k) => (k in t ? t[k] : () => false) });
const damage = new Damage(scene, false);

// ---------- el Deepal golpeado y pintado ----------
const own = new Vehicle(W, 'propio', 120, -340, 0.7); own.own = true;
if (!repaintCar(own, '#b3261e')) fail('no se pudo pintar el Deepal');
own.fuel = 0.62;
const hit = (dx, dz, imp) => {
  const ch = Math.cos(own.heading), sh = Math.sin(own.heading);
  const x = own.pos.x + dx * ch - dz * sh, z = own.pos.z + dx * sh + dz * ch;
  const l = Math.hypot(dx, dz);
  damage.apply(own, { x, z, nx: (-dx / l) * ch + (dz / l) * sh, nz: (-dx / l) * sh - (dz / l) * ch, imp }, true);
};
hit(2.3, 0.4, 16); hit(-2.2, -0.5, 14); hit(0.3, 1.0, 12);
const snap = damage.snapshot(own);
console.log('daño', snap.damage, 'abolladuras', snap.dents.length, 'faros rotos', JSON.stringify(own.mesh.userData.body.userData.broken));
if (snap.dents.length !== 3) fail('debería recordar 3 abolladuras', snap.dents.length);
if (!(snap.damage > 0)) fail('sin daño');
const posA = Float32Array.from(own.mesh.userData.body.geometry.attributes.position.array);

// ---------- guardar y leer ----------
let sg = new SaveGame();
if (!sg.ok || sg.has) fail('debería poder guardar y empezar sin partida');
let misiones = null;
sg.register('misiones', { save: () => ({ actual: 'entrega-1', hechas: ['intro'] }) });
sg.collect = () => ({
  money: 42.5, hour: 19.5, player: { x: 118, z: -337, heading: 1.2, inOwn: false },
  car: { x: own.pos.x, z: own.pos.z, heading: own.heading, paint: own.paint, fuel: own.fuel, ...snap },
  progress: { jobs: 3, earned: 37.5, since: 1 },
});
if (!sg.write()) fail('no se escribió');
sg = new SaveGame();
sg.register('misiones', { load: (d) => (misiones = d) });
const d = sg.data;
if (!d || d.money !== 42.5 || d.hour !== 19.5 || d.progress.jobs !== 3) fail('lo leído no coincide', JSON.stringify(d && { money: d.money, hour: d.hour }));
if (!misiones || misiones.actual !== 'entrega-1') fail('la sección de misiones no volvió', JSON.stringify(misiones));

// ---------- el Deepal vuelve igual ----------
const back = new Vehicle(W, 'propio', d.car.x, d.car.z, d.car.heading); back.own = true;
repaintCar(back, d.car.paint);
back.fuel = d.car.fuel;
damage.restore(back, d.car);
const posB = back.mesh.userData.body.geometry.attributes.position.array;
let maxErr = 0;
for (let i = 0; i < posA.length; i++) maxErr = Math.max(maxErr, Math.abs(posA[i] - posB[i]));
console.log('carrocería vuelta a armar: diferencia máxima', maxErr.toFixed(4), 'm; color', back.paint, 'batería', back.fuel);
if (posA.length !== posB.length || maxErr > 0.02) fail('las abolladuras no quedaron iguales', maxErr);
if (back.paint !== '#b3261e' || back.fuel !== 0.62 || back.damage !== snap.damage) fail('color, batería o daño distintos');
if (JSON.stringify(back.mesh.userData.body.userData.broken) !== JSON.stringify(own.mesh.userData.body.userData.broken)) fail('las luces rotas no coinciden');
if (damage.snapshot(back).dents.length !== 3) fail('al volver debería seguir recordando sus golpes');
// arreglado en la gasolinera: olvida los golpes
damage.repair(back);
if (damage.snapshot(back).dents.length || back.damage) fail('arreglado debería quedar sin golpes');

// ---------- calcinado ----------
const burnt = new Vehicle(W, 'propio', 0, 0, 0); burnt.own = true;
damage.restore(burnt, { damage: 1, dead: true, burnt: true, pull: 0, dents: [] });
if (!burnt.burnt || !burnt.dead || !burnt.lightsOut) fail('debería volver calcinado');
if (damage.repair(burnt)) fail('un carro calcinado no se arregla');

// ---------- datos rotos y navegador sin almacenamiento ----------
mem.set('estado-de-excepcion.partida', '{"v":1,"money":"mucho"');
if (new SaveGame().has) fail('datos rotos deberían ignorarse');
if (validate({ v: 99, money: 3 })) fail('una versión futura no se lee');
if (new SaveGame({ off: true }).ok) fail('con ?en= no se guarda');
globalThis.localStorage = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); }, removeItem() {} };
const blocked = new SaveGame();
blocked.collect = () => ({ money: 1 });
if (blocked.ok || blocked.has || blocked.write()) fail('sin almacenamiento no debería guardar ni fallar');

if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('partida guardada: todo bien');
