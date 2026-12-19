// Prueba rápida de hospitals.js y ambulance.js (corre en GitHub Actions, con three instalado): arma cada
// hospital (Luis Vernaza, Roberto Gilbert, Paulson, Lorenzo Ponce, Hospital Guayaquil, Teodoro Maldonado Carbo,
// Panamericana y San Francisco), revisa que no salgan NaN, que cada uno tenga su lugar en el mapa, su ?en= y
// sus puestos de ambulancia fuera de los edificios; luego sube al jugador a una ambulancia, prende la sirena,
// la maneja unos segundos y comprueba que un carro de adelante frena y que al alejarse no quedan ambulancias.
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

const THREE = await import('three');
const { Hospitals } = await import('../src/hospitals.js');
const { Ambulances, AMB_SPOTS } = await import('../src/ambulance.js');
const places = JSON.parse(fs.readFileSync('public/data/places.json', 'utf8'));

let bad = 0;
const fail = (...a) => { console.error(...a); bad++; };
const scene = new THREE.Scene();
const solids = [];
const world = { blocked: () => false, collide: () => false, waterSegs: new Map(), elev: null, exclusions: [], treeClear: [], addSeg() {} };
const worldProxy = new Proxy(world, { get: (t, k) => (k in t ? t[k] : () => false) });
const lm = { pos: {}, info: [] };
const signedArea = (p) => { let a = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };
const ccw = (p) => { if (signedArea(p) >= 0) return p; const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const north = {
  lm, world: worldProxy, places, sites: [],
  site(key, x, z, r, make) { this.sites.push({ key, x, z, r, make }); },
  solid(ring) { solids.push(ring); },
  mesh(b, m) { return new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })); },
};
const h = {
  sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
  put: (o, x, y, z, nx, nz) => { o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; },
  ccw,
};
const hosp = new Hospitals(north, h);
const KEYS = ['vernaza', 'gilbert', 'paulson', 'ponce', 'guayaquil', 'htmc', 'panamericana', 'sanfrancisco', 'icaza'];
const ALIAS = ['luisvernaza', 'robertogilbert', 'hospitaldeninos', 'hospitaldelamujer', 'lorenzoponce', 'hospitalguayaquil', 'teodoromaldonado', 'clinicapanamericana', 'clinicasanfrancisco', 'hospitaldelnino', 'icazabustamante'];
console.log('hospitales', north.sites.length, 'puestos de ambulancia', AMB_SPOTS.length, 'sólidos', solids.length);
for (const k of KEYS) {
  if (!lm.info.some((i) => i.key === k && i.kind === 'hosp')) fail('falta en el mapa:', k);
  if (!north.sites.some((s) => s.key === 'hosp-' + k)) fail('no se arma:', k);
}
for (const k of [...KEYS, ...ALIAS]) if (!lm.pos[k] || !lm.pos[k].every(Number.isFinite)) fail('falta ?en=' + k);
if (AMB_SPOTS.length < KEYS.length) fail('muy pocos puestos de ambulancia', AMB_SPOTS.length);

const pin = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
for (const s of AMB_SPOTS) {
  if (![s.x, s.z, s.h].every(Number.isFinite)) fail('puesto con NaN', s.name);
  // el carro (5.7 x 2.1) no se mete en ningún edificio de los hospitales
  const fx = Math.cos(s.h), fz = Math.sin(s.h);
  for (const a of [-2.6, 0, 2.6]) for (const b of [-0.9, 0.9]) {
    const x = s.x + fx * a - fz * b, z = s.z + fz * a + fx * b;
    const hit = solids.find((r) => pin(x, z, r));
    if (hit) { fail('ambulancia dentro de un edificio:', s.name, s.x, s.z); break; }
  }
}

const nanIn = (o) => {
  let nan = 0;
  o.traverse((m) => {
    if (![m.position.x, m.position.y, m.position.z, m.rotation.y].every(Number.isFinite)) nan++;
    if (m.geometry) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; } }
  });
  return nan;
};
for (const s of north.sites) {
  const g = s.make(s);
  let tris = 0; g.traverse((m) => { if (m.geometry) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
  const signs = []; g.traverse((m) => { if (m.userData.text) signs.push(m.userData.text); });
  console.log(s.key, Math.round(tris), 'triángulos ·', signs.join(' / '));
  if (nanIn(g)) fail('NaN en', s.key);
  if (tris < 200) fail('casi vacío:', s.key);
  if (tris > 120000) fail('demasiados triángulos para el teléfono:', s.key, tris);
  if (!signs.length) fail('sin letreros:', s.key);
}

// ---------- ambulancias ----------
const traffic = {
  vehicles: [], peds: [],
  addVehicle(v) { this.vehicles.push(v); scene.add(v.mesh); return v; },
  removeVehicle(v) { scene.remove(v.mesh); this.vehicles.splice(this.vehicles.indexOf(v), 1); },
};
const toasts = [], flashes = [];
const amb = new Ambulances(scene, worldProxy, traffic, lm);
amb.setHUD({ toast: (t) => toasts.push(t), flash: (t) => flashes.push(t) }, null);
if (!lm.pos.ambulancia || !lm.pos.ambulancia.every(Number.isFinite)) fail('falta ?en=ambulancia');
if (!touchEl.children.some((b) => b.id === 'btn-amb')) fail('no se creó el botón de la sirena');
const s0 = AMB_SPOTS.find((s) => /Vernaza/.test(s.name)) || AMB_SPOTS[0];
const player = { pos: { x: lm.pos.ambulancia[0], z: lm.pos.ambulancia[1] }, vehicle: null, speed: 0, heading: 0, mesh: { visible: true } };
const dt = 1 / 30;
for (let i = 0; i < 240; i++) amb.update(dt, player);
const near = AMB_SPOTS.filter((s) => Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 200);
const parked = near.filter((s) => s.van && traffic.vehicles.includes(s.van));
console.log('cerca del Vernaza:', near.length, 'puestos,', parked.length, 'ambulancias estacionadas');
if (!s0.van) fail('no apareció la ambulancia del', s0.name);
if (parked.length < Math.min(near.length, 2)) fail('faltan ambulancias estacionadas');
for (const v of traffic.vehicles) if (nanIn(v.mesh) || ![v.pos.x, v.pos.z, v.heading].every(Number.isFinite)) fail('ambulancia con NaN');
const van = s0.van;
if (Math.hypot(player.pos.x - van.pos.x, player.pos.z - van.pos.z) > 6) fail('?en=ambulancia no queda al lado de la ambulancia');
van.driver = 'player'; player.vehicle = van; player.pos = van.pos;
amb.update(dt, player);
if (!toasts.some((t) => /Ambulancia/.test(t))) fail('no avisó al subir a la ambulancia');
if (!amb.btn || amb.btn.classList.contains('hidden')) fail('el botón de la sirena no aparece');
keys.forEach((f) => f({ code: 'KeyL', repeat: false }));
if (!van.siren || !van.lights) fail('L no prendió la sirena');
const ahead = { driver: 'ai', ai: { speed: 12 }, pos: { x: van.pos.x + Math.cos(van.heading) * 25, z: van.pos.z + Math.sin(van.heading) * 25 }, t: { L: 4 } };
traffic.vehicles.push(ahead);
for (let i = 0; i < 90; i++) { van.drive(dt, 1, 0, false); amb.update(dt, player); }
console.log('ambulancia a', (van.absSpeed * 3.6).toFixed(0), 'km/h tras 3 s · el carro de adelante va a', ahead.ai.speed, '· luces', van.lampsOn ? 'sí' : 'no');
if (van.absSpeed < 6) fail('la ambulancia no avanza');
if (ahead.ai.speed > 3) fail('el carro de adelante no frenó con la sirena');
if (!van.lampsOn) fail('las luces no destellan');
if (![van.pos.x, van.pos.z, van.heading].every(Number.isFinite) || nanIn(van.mesh)) fail('ambulancia con NaN al manejar');
traffic.vehicles.splice(traffic.vehicles.indexOf(ahead), 1);
// se baja y se va lejos: las estacionadas se van; la que manejó queda para el tráfico
van.driver = null; player.vehicle = null; player.pos = { x: s0.x + 3000, z: s0.z + 3000 };
for (let i = 0; i < 60; i++) amb.update(dt, player);
if (van.siren) fail('la sirena siguió al bajarse');
if (!traffic.vehicles.includes(van)) fail('la ambulancia manejada desapareció');
if (traffic.vehicles.some((v) => v.amb && v.driver === 'amb')) fail('quedaron ambulancias estacionadas lejos');
if (bad) { console.error(bad, 'fallas'); process.exit(1); }
console.log('hospitales ok');
