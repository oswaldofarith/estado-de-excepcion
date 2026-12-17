// Prueba rápida de fire.js (corre en GitHub Actions, con three instalado): arma cada estación de bomberos
// con sus camiones cisterna, revisa que no salgan NaN ni queden camiones al desarmarla, sube al jugador
// a un camión, prende la sirena, lo maneja unos segundos y comprueba que un carro de adelante frena.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => {
  const e = { width: 0, height: 0, style: {}, children: [], getContext: () => ctx, appendChild: (c) => e.children.push(c), addEventListener() {}, textContent: '' };
  e.classList = { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, contains(c) { return this.set.has(c); } };
  return e;
};
const touchEl = el();
globalThis.document = { createElement: el, getElementById: (id) => (id === 'touch' ? touchEl : null), body: el() };
const keys = [];
globalThis.addEventListener = (type, fn) => { if (type === 'keydown') keys.push(fn); };
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/' + String(u).replace('./', ''), 'utf8')) });

const THREE = await import('three');
const { Fire } = await import('../src/fire.js');

let bad = 0;
const scene = new THREE.Scene();
const segs = [];
const world = { blocked: () => false, collide: () => false, waterSegs: new Map(), elev: null, exclusions: [], treeClear: [], addSeg: (m, ...a) => segs.push(a) };
const worldProxy = new Proxy(world, { get: (t, k) => (k in t ? t[k] : () => false) });
const traffic = {
  vehicles: [], peds: [],
  addVehicle(v) { this.vehicles.push(v); scene.add(v.mesh); return v; },
  removeVehicle(v) { scene.remove(v.mesh); this.vehicles.splice(this.vehicles.indexOf(v), 1); },
};
const lm = { pos: {}, info: [] };
const toasts = [], flashes = [];
const fire = new Fire(scene, worldProxy, traffic, lm, false);
await fire.load();
fire.setHUD({ toast: (h) => toasts.push(h), flash: (t) => flashes.push(t) }, null);
console.log('estaciones', fire.stations.length, 'claves ?en=', Object.keys(lm.pos).join(' '));
if (fire.stations.length < 15) { console.error('muy pocas estaciones'); bad++; }
if (!lm.pos.bomberos || !lm.pos.bomberos.every(Number.isFinite)) { console.error('falta ?en=bomberos'); bad++; }
if (lm.info.filter((i) => i.kind === 'fire').length !== fire.stations.length) { console.error('faltan lugares en el mapa'); bad++; }
if (segs.length !== fire.stations.length * 4) { console.error('paredes sólidas', segs.length); bad++; }
if (!touchEl.children.length) { console.error('no se creó el botón de la sirena'); bad++; }

const nanIn = (o) => {
  let nan = 0;
  o.traverse((m) => {
    if (![m.position.x, m.position.y, m.position.z, m.rotation.y].every(Number.isFinite)) nan++;
    if (m.geometry) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; } }
  });
  return nan;
};
for (const s of fire.stations) {
  fire.buildStation(s);
  const trucks = s.slots.filter(Boolean);
  const n = nanIn(s.obj) + trucks.reduce((a, t) => a + nanIn(t.mesh), 0);
  if (n) { console.error('NaN en', s.k, s.num, s.src); bad++; }
  if (trucks.length !== 2) { console.error('camiones en', s.k, s.num, trucks.length); bad++; }
  // los camiones quedan en el patio, frente a la estación, mirando a la calle
  for (const t of trucks) {
    const d = Math.hypot(t.pos.x - s.c.x, t.pos.z - s.c.z);
    if (d < 7 || d > 16) { console.error('camión lejos del patio', s.num, d.toFixed(1)); bad++; }
  }
  fire.unbuildStation(s);
}
console.log('camiones que quedaron', fire.trucks.length, 'vehículos en tráfico', traffic.vehicles.length);
if (fire.trucks.length || traffic.vehicles.length) { console.error('quedaron camiones al desarmar'); bad++; }

// el jugador llega a la estación del centro, se sube a un camión, prende la sirena y sale
const s = fire.stations.find((q) => q.num === 2 && q.k === 'cia') || fire.stations[0];
const player = { pos: { x: s.ap.x + 3, z: s.ap.z }, vehicle: null, speed: 0, heading: 0, mesh: { visible: true }, sync() {} };
const dt = 1 / 30;
for (let i = 0; i < 30; i++) fire.update(dt, player);
if (!s.obj) { console.error('la estación no se armó al acercarse'); bad++; }
const truck = s.slots[0];
truck.driver = 'player'; player.vehicle = truck; player.pos = truck.pos;
fire.update(dt, player);
if (!toasts.some((t) => /cisterna/.test(t))) { console.error('no avisó al subir al camión'); bad++; }
if (!fire.btn || fire.btn.classList.contains('hidden')) { console.error('el botón de la sirena no aparece'); bad++; }
keys.forEach((f) => f({ code: 'KeyL', repeat: false }));
if (!truck.siren || !truck.lights) { console.error('L no prendió la sirena'); bad++; }
// un carro de la IA adelante, en el mismo carril
const ahead = { driver: 'ai', ai: { speed: 12 }, pos: { x: truck.pos.x + Math.cos(truck.heading) * 25, z: truck.pos.z + Math.sin(truck.heading) * 25 }, t: { L: 4 } };
traffic.vehicles.push(ahead);
for (let i = 0; i < 90; i++) { truck.drive(dt, 1, 0, false); fire.update(dt, player); }
console.log('camión a', (truck.absSpeed * 3.6).toFixed(0), 'km/h tras 3 s · el carro de adelante va a', ahead.ai.speed, '· luces', truck.lampsOn ? 'sí' : 'no');
if (truck.absSpeed < 4) { console.error('el camión no avanza'); bad++; }
if (truck.absSpeed > 20) { console.error('el camión acelera demasiado'); bad++; }
if (ahead.ai.speed > 3) { console.error('el carro de adelante no frenó con la sirena'); bad++; }
if (![truck.pos.x, truck.pos.z, truck.heading].every(Number.isFinite) || nanIn(truck.mesh)) { console.error('camión con NaN'); bad++; }
traffic.vehicles.splice(traffic.vehicles.indexOf(ahead), 1);
// se baja y se va lejos: la estación se desarma; el camión que manejó queda para el tráfico
truck.driver = null; player.vehicle = null; player.pos = { x: s.c.x + 2000, z: s.c.z + 2000 };
for (let i = 0; i < 30; i++) fire.update(dt, player);
if (truck.siren) { console.error('la sirena siguió al bajarse'); bad++; }
if (s.obj) { console.error('la estación no se desarmó al alejarse'); bad++; }
if (!traffic.vehicles.includes(truck)) { console.error('el camión manejado desapareció'); bad++; }
if (traffic.vehicles.some((v) => v.fire && v.driver === 'fire')) { console.error('quedó un camión estacionado sin estación'); bad++; }
if (bad) process.exit(1);
console.log('fire ok');
