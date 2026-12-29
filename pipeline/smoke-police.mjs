// Prueba rápida de police.js (corre en GitHub Actions, con three instalado): arma cada puesto policial
// con su retén, revisa que no salgan NaN, simula pasarse un retén a toda velocidad (sube la alerta),
// deja que te persigan por una cuadrícula de calles y comprueba que al perderte de vista la alerta baja.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => {
  const e = { width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild: (c) => e.children.push(c), textContent: '' };
  e.classList = { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, contains(c) { return this.set.has(c); } };
  e.querySelectorAll = () => [el(), el(), el(), el(), el()];
  e.querySelector = () => el();
  return e;
};
const hudEl = el();
globalThis.document = { createElement: el, getElementById: (id) => (id === 'hud' ? hudEl : null), body: el() };
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/' + String(u).replace('./', ''), 'utf8')) });

const THREE = await import('three');
const { addRoads } = await import('../src/graph.js');
const { Police } = await import('../src/police.js');

let bad = 0;
const scene = new THREE.Scene();
const world = { blocked: () => false, collide: () => false, waterSegs: [], elev: null, sectors: null };
// el mundo de verdad tiene más métodos: los que use Vehicle.drive se piden aquí sin fallar
const worldProxy = new Proxy(world, { get: (t, k) => (k in t ? t[k] : () => false) });
const traffic = {
  vehicles: [], peds: [],
  addVehicle(v) { this.vehicles.push(v); scene.add(v.mesh); return v; },
  removeVehicle(v) { scene.remove(v.mesh); this.vehicles.splice(this.vehicles.indexOf(v), 1); },
};
const lm = { pos: {}, info: [] };
const toasts = [];
const police = new Police(scene, worldProxy, traffic, lm, false);
await police.load();
police.setHUD({ toast: (h) => toasts.push(h) }, null, null);
console.log('puestos', police.posts.length, 'claves ?en=', Object.keys(lm.pos).join(' '));
if (police.posts.length < 50) { console.error('muy pocos puestos'); bad++; }
for (const k of ['reten', 'upc', 'eas']) if (!lm.pos[k] || !lm.pos[k].every(Number.isFinite)) { console.error('falta ?en=' + k); bad++; }
// el punto de partida del juego: la UPC de Sauces 9, sin retén para que empezar no cueste
{
  const h = police.posts.find((q) => q.k === 'upc' && q.n === 'Sauces 9');
  if (!h || !h.street || ![h.street.x, h.street.z, h.street.a, h.street.w, h.b.x, h.b.z].every(Number.isFinite)) { console.error('falta la UPC de Sauces 9 con su calle (punto de partida)'); bad++; }
  else if (h.r) { console.error('la UPC de Sauces 9 no debe tener retén (estorba al empezar)'); bad++; }
  else console.log('UPC Sauces 9 en', h.x, h.z, 'sin retén');
}

const nanIn = (o) => {
  let nan = 0;
  o.traverse((m) => {
    if (![m.position.x, m.position.y, m.position.z, m.rotation.y].every(Number.isFinite)) nan++;
    if (m.geometry) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; } }
  });
  return nan;
};
let withReten = 0, easMuni = 0, eas = 0;
for (const p of police.posts) {
  police.buildPost(p);
  if (p.k === 'eas') { eas++; if (p.muni) easMuni++; }
  for (const c of [p.car, p.muni]) if (c && nanIn(c.mesh)) { console.error('NaN en el carro de', p.n); bad++; }
  const n = nanIn(p.obj) + p.props.reduce((s, q) => s + nanIn(q.mesh), 0) + p.officers.reduce((s, q) => s + nanIn(q.mesh), 0);
  if (n) { console.error('NaN en', p.k, p.n, p.src); bad++; }
  if (p.r) { withReten++; if (p.props.length < 6) { console.error('retén sin piezas', p.n); bad++; } }
  police.unbuildPost(p);
}
console.log('EAS con camioneta municipal', easMuni, 'de', eas);
if (eas && !easMuni) { console.error('ninguna EAS tiene su camioneta municipal'); bad++; }
console.log('retenes armados', withReten, 'patrulleros que quedaron', police.cars.length, 'carros en tráfico', traffic.vehicles.length);
if (police.cars.length || traffic.vehicles.length) { console.error('quedaron patrulleros al desarmar'); bad++; }

// una cuadrícula de calles alrededor del retén de prueba, para que haya patrulleros que manejen
const p = police.posts.find((q) => q.r && !q.r.o) || police.posts.find((q) => q.r);
const roads = [];
const cx = Math.round(p.r.x / 60) * 60, cz = Math.round(p.r.z / 60) * 60;
for (let k = -6; k <= 6; k++) {
  roads.push({ t: 'residential', w: 9, p: Array.from({ length: 13 }, (_, i) => [cx + k * 60, cz + (i - 6) * 60]).flat() });
  roads.push({ t: 'residential', w: 9, p: Array.from({ length: 13 }, (_, i) => [cx + (i - 6) * 60, cz + k * 60]).flat() });
}
addRoads('prueba', roads);

// velocidades: los patrulleros, militares y municipales no pasan a un carro común ni al carro propio
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
for (const t of ['pol_sportage', 'pol_cerato', 'pol_tasman', 'pol_z9', 'mil_poer', 'muni_dmax']) {
  const T = CAR_TYPES[t];
  if (!T || !T.model) { console.error('falta el tipo', t); bad++; continue; }
  console.log(t, T.model.name, 'máx', T.max, 'acel', T.acc);
  if (T.max > 35 || T.acc > 13.5 || T.max >= CAR_TYPES.propio.max) { console.error('demasiado rápido', t); bad++; }
}
// una patrulla militar con sus soldados y una municipal de ronda junto a su EAS
for (const [kind, home] of [['mil', null], ['muni', { x: cx + 60, z: cz + 60 }]]) {
  let c = null;
  for (let k = 0; k < 40 && !c; k++) c = police.spawnPatrol(cx + 400, cz + 400, 'cruise', kind, home);
  if (!c) { console.error('no salió la patrulla', kind); bad++; continue; }
  if (nanIn(c.mesh)) { console.error('NaN en la patrulla', kind); bad++; }
  if (kind === 'mil' && !c.squad) { console.error('la patrulla militar no lleva soldados'); bad++; }
  console.log('patrulla', kind, c.t.model.name, c.type);
  police.dropCar(c);
}

// el jugador va en un carro y cruza la línea del retén a 25 m/s
const ux = Math.cos(p.r.a), uz = Math.sin(p.r.a);
const car = new Vehicle(worldProxy, 'sedan', p.r.x - ux * 60, p.r.z - uz * 60, p.r.a);
car.driver = 'player';
traffic.vehicles.push(car);
const player = { pos: car.pos, vehicle: car, speed: 0, heading: p.r.a, mesh: { visible: false }, sync() {} };
const dt = 1 / 30;
for (let i = 0; i < 120; i++) {
  car.vel.x = ux * 25; car.vel.z = uz * 25;
  car.pos.x += car.vel.x * dt; car.pos.z += car.vel.z * dt;
  police.update(dt, player);
}
console.log('alerta después del retén', police.level, '·', toasts.map((t) => t.replace(/<[^>]+>/g, ' ').trim()).join(' | '));
if (police.level < 1) { console.error('pasarse el retén no subió la alerta'); bad++; }
if (police.level > 2) { console.error('un solo retén subió demasiado la alerta'); bad++; }
// sigue un rato: deben salir patrulleros a perseguir y moverse sin NaN
let maxChase = 0, closest = Infinity, busted = false;
for (let i = 0; i < 600 && !busted; i++) {
  car.vel.x = car.vel.z = 0;
  police.update(dt, player);
  const ch = police.cars.filter((c) => c.mode === 'chase');
  maxChase = Math.max(maxChase, ch.length);
  for (const c of police.cars) if (c.absSpeed > c.t.max + 1.5) { console.error('patrullero más rápido que su motor', c.type, c.absSpeed.toFixed(1)); bad++; break; }
  for (const c of ch) closest = Math.min(closest, Math.hypot(c.pos.x - car.pos.x, c.pos.z - car.pos.z));
  if (police.bustedEl.classList.contains('show')) busted = true;
}
console.log('patrulleros persiguiendo (máx)', maxChase, 'el más cerca llegó a', closest.toFixed(0), 'm', busted ? '· te detuvieron' : '');
if (!maxChase) { console.error('nadie persigue'); bad++; }
if (!busted) { console.error('quieto junto a los patrulleros y no te detuvieron'); bad++; }
if (busted && player.vehicle) { console.error('detenido pero sigue en el carro'); bad++; }
if (busted) { player.vehicle = car; car.driver = 'player'; }
police.level = 2; police.paintAlert();
for (const c of police.cars) if (![c.pos.x, c.pos.z, c.heading].every(Number.isFinite)) { console.error('patrullero con NaN'); bad++; }
// el jugador se va lejos (se teletransporta) y se esconde: la alerta debe volver a 0
for (const q of police.posts) if (q.obj) police.unbuildPost(q);
const far = police.posts.reduce((a, q) => (Math.hypot(q.b.x - p.b.x, q.b.z - p.b.z) > Math.hypot(a.b.x - p.b.x, a.b.z - p.b.z) ? q : a));
car.pos.x = far.b.x + 900; car.pos.z = far.b.z + 900;
for (let i = 0; i < 30 * 40 && police.level > 0; i++) police.update(dt, player);
console.log('alerta después de esconderse', police.level, 'detenido', police.bustedEl.classList.contains('show'));
if (police.level !== 0) { console.error('la alerta no bajó al perderte'); bad++; }
if (bad) process.exit(1);
console.log('police ok');
