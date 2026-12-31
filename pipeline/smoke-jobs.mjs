// Prueba rápida de los trabajos, el dinero y las gasolineras (corre en Node con three instalado):
// revisa fuel.json y jobspots.json, arma cada gasolinera sin NaN, gasta gasolina manejando, carga con los
// $5 del inicio, arregla y pinta un carro, y cumple un trabajo de bombero, uno de ambulancia y uno de taxi.
import fs from 'node:fs';

const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => {
  const e = { width: 0, height: 0, style: {}, dataset: {}, children: [], innerHTML: '', textContent: '', className: '', getContext: () => ctx, appendChild: (c) => e.children.push(c), addEventListener() {} };
  e.classList = { set: new Set(['hidden']), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, on) { (on ?? !this.set.has(c)) ? this.set.add(c) : this.set.delete(c); }, contains(c) { return this.set.has(c); } };
  return e;
};
const els = {};
for (const id of ['fuel', 'fuel-bar', 'fuel-txt', 'shop', 'btn-fuel', 'job', 'btn-job', 'money', 'money-delta', 'touch']) els[id] = el();
globalThis.document = { createElement: el, getElementById: (id) => els[id] || null, body: el() };
const keys = [];
globalThis.addEventListener = (type, fn) => { if (type === 'keydown') keys.push(fn); };
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/' + String(u).replace('./', ''), 'utf8')) });
const press = (code) => keys.forEach((f) => f({ code, repeat: false, preventDefault() {} }));

const THREE = await import('three');
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { carColors } = await import('../src/carmodels.js');
await import('../src/fire.js');
await import('../src/ambulance.js');
const { Damage } = await import('../src/damage.js');
const E = await import('../src/economy.js');
const { Fuel } = await import('../src/fuel.js');
const { Jobs } = await import('../src/jobs.js');

let bad = 0;
const fail = (...a) => { console.error('FALLA', ...a); bad++; };

// ---------- datos ----------
const fuelData = JSON.parse(fs.readFileSync('public/data/fuel.json', 'utf8'));
const jobData = JSON.parse(fs.readFileSync('public/data/jobspots.json', 'utf8'));
const gas = fuelData.stations.filter((s) => !s.ev), evs = fuelData.stations.filter((s) => s.ev);
console.log('gasolineras', gas.length, 'electrolineras', evs.length, 'puntos de trabajo', jobData.spots.length);
if (gas.length < 40) fail('muy pocas gasolineras');
if (!evs.length) fail('falta la electrolinera');
for (const s of fuelData.stations) if (![s.x, s.z, s.a].every(Number.isFinite) || !s.n) fail('gasolinera mal', s.src);
if (jobData.spots.length < 2000) fail('muy pocos puntos de trabajo');
const fac = jobData.spots.filter((s) => s.length > 5).length;
if (fac < 1000) fail('muy pocas fachadas para incendios', fac);
for (const s of jobData.spots) if (!s.slice(0, 3).every(Number.isFinite) || !(s[3] in jobData.names) && s[3] >= jobData.names.length) { fail('punto mal', s); break; }

// ---------- precios ----------
const scene = new THREE.Scene();
const segs = [];
const world = { blocked: () => false, collide: () => false, waterSegs: new Map(), elev: null, exclusions: [], treeClear: [], addSeg: (m, ...a) => segs.push(a) };
const W = new Proxy(world, { get: (t, k) => (k in t ? t[k] : () => false) });
const own = new Vehicle(W, 'propio', 0, 0, 0); own.own = true;
const spec = E.fuelSpec(own);
if (!spec.ev || spec.cap !== 56) fail('el carro propio debería ser eléctrico con 56 kWh', JSON.stringify(spec));
own.fuel = 0.35;
let q = E.fillQuote(own, 5);
console.log('cargar el Deepal desde 35% con $5:', E.money$(q.cost), 'de', E.money$(q.full), q.partial ? '(parcial)' : '');
if (!(q.cost <= 5 && q.cost > 4.9 && q.partial)) fail('con $5 debería cargar lo que alcanza');
const sedan = new Vehicle(W, 'm_kia_soluto', 0, 0, 0);
sedan.fuel = 0.1;
q = E.fillQuote(sedan, 100);
if (!(q.cost > 20 && q.cost < 40 && !q.partial)) fail('llenar un sedán', q.cost);
sedan.damage = 0.5;
const rq = E.repairQuote(sedan);
if (!rq.ok || rq.cost < 50 || rq.cost > 150) fail('arreglo', JSON.stringify(rq));
if (E.canPaint(new Vehicle(W, 'm_kia_soluto_tx', 0, 0, 0))) fail('un taxi no se debería pintar');
if (!E.canPaint(sedan)) fail('un sedán sí se pinta');
for (let i = 0; i < 50; i++) {
  const sp = E.pickSpot(jobData, -700, -8800, 300, 1400, true);
  const d = Math.hypot(sp.x - -700, sp.z - -8800);
  if (!sp || sp.fx === null || d < 250 || d > 1500) { fail('punto de incendio fuera de rango', d); break; }
}

// ---------- gasolineras ----------
const lm = { pos: {}, info: [] };
const damage = new Damage(scene, false);
const wallet = new E.Wallet();
wallet.bind();
if (wallet.money !== 5) fail('debería empezar con $5');
const toasts = [], flashes = [];
const hud = { toast: (h) => toasts.push(h), flash: (t) => flashes.push(t), dest: null, setDest(d) { this.dest = d; }, sectors: { at: () => 'Sauces' } };
const fuel = new Fuel(scene, W, lm, wallet, damage);
await fuel.load();
fuel.setHUD(hud);
console.log('gasolineras cargadas', fuel.stations.length, '?en=', Object.keys(lm.pos).join(' '));
if (fuel.stations.length !== fuelData.stations.length) fail('no se cargaron todas');
if (segs.length !== fuel.stations.length * 4) fail('islas sólidas', segs.length);
if (!lm.pos.gasolinera || !lm.pos.electrolinera) fail('faltan ?en=gasolinera y ?en=electrolinera');
if (lm.info.filter((i) => i.kind === 'fuel' || i.kind === 'ev').length !== fuel.stations.length) fail('faltan en el mapa');
const nanIn = (o) => {
  let nan = 0;
  o.traverse((m) => {
    if (![m.position.x, m.position.y, m.position.z].every(Number.isFinite)) nan++;
    if (m.geometry) { const a = m.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { nan++; break; } }
  });
  return nan;
};
for (const s of fuel.stations) {
  fuel.build(s);
  if (nanIn(s.obj)) fail('NaN en', s.n);
  fuel.unbuild(s);
}
if (scene.children.some((c) => c.isGroup && !c.isPoints && c.children.length && c.children[0].geometry && c.children[0].geometry.attributes.position.count > 2000)) fail('quedaron gasolineras armadas');

// manejar gasta gasolina
const st = fuel.stations.find((s) => !s.ev);
const car = new Vehicle(W, 'm_kia_soluto', st.x + 200, st.z, 0);
car.driver = 'player';
const player = { pos: car.pos, vehicle: car, heading: 0 };
const dt = 1 / 30;
fuel.update(dt, player);
car.fuel = 0.5;
for (let i = 0; i < 300; i++) { car.pos.x += 0.5; car.vel.x = 15; car.wantThrottle = 1; fuel.update(dt, player); }
console.log('después de 150 m: tanque al', (car.fuel * 100).toFixed(1) + '%');
if (!(car.fuel < 0.5 && car.fuel > 0.4)) fail('consumo raro', car.fuel);
if (!els.fuel.classList.contains('hidden') && !/⛽/.test(els['fuel-txt'].textContent)) fail('indicador de gasolina');
// sin gasolina no acelera
car.fuel = 0; car.vel.x = 0; car.vel.z = 0;
for (let i = 0; i < 30; i++) car.drive(dt, 1, 0, false);
if (car.absSpeed > 0.2) fail('sin gasolina debería quedarse quieto', car.absSpeed);
// en la gasolinera: G abre el menú y 1 carga con lo que alcanza
car.pos.x = st.x + 3; car.pos.z = st.z; car.vel.x = 0;
for (let i = 0; i < 10; i++) fuel.update(dt, player);
if (fuel.at !== st) fail('no detectó la gasolinera');
press('KeyG');
if (!fuel.open || !/GASOLINERA|Gasolinera/i.test(els.shop.innerHTML)) fail('no abrió el menú');
press('Digit1');
console.log('cargó', E.money$(5 - wallet.money), '→ tanque al', (car.fuel * 100).toFixed(0) + '%');
if (wallet.money > 0.01 || car.fuel <= 0) fail('no cargó con los $5', wallet.money, car.fuel);
// arreglar y pintar con plata de un trabajo
wallet.add(200);
car.damage = 0.6; car.lightsOut = true;
damage.dent(car, { x: car.pos.x + 2, z: car.pos.z, nx: -1, nz: 0, imp: 14 }, 0.6, true);
if (!car.mesh.userData.body.userData.dentGeo) fail('no se abolló para la prueba');
fuel.paintShop();
press('Digit2');
if (car.damage !== 0 || car.lightsOut) fail('no se arregló', car.damage);
if (car.mesh.userData.body.userData.dentGeo) fail('quedó abollado');
const before = wallet.money;
// nace de un color de fábrica al azar: se pinta del primero o, si ya salió de ese, del segundo
const otro = car.mesh.userData.body.userData.key.endsWith(carColors('m_kia_soluto')[0]) ? 1 : 0;
press('Digit' + (3 + otro));
if (car.paint !== carColors('m_kia_soluto')[otro] || wallet.money !== E.round2(before - E.PRICE.paint)) fail('no se pintó', car.paint, wallet.money);
press('Escape');
if (fuel.open) fail('Esc no cerró el menú');
// lejos de una gasolinera, G marca la más cercana
car.pos.x = st.x + 900;
for (let i = 0; i < 10; i++) fuel.update(dt, player);
press('KeyG');
if (!hud.dest || !/Gasolinera|Electrolinera/.test(hud.dest.name)) fail('G no marcó la gasolinera más cercana');

// ---------- trabajos ----------
lm.info.push({ key: 'h1', name: 'Hospital de prueba', x: -500, z: -8600, r: 80, kind: 'hosp' });
const traffic = { vehicles: [] };
const jobs = new Jobs(scene, W, traffic, lm, wallet, damage);
await jobs.load();
jobs.setHUD(hud);
const run = (veh, label, steps) => {
  player.vehicle = veh; veh.driver = 'player'; player.pos = veh.pos;
  veh.pos.x = -700; veh.pos.z = -8800; veh.vel.x = veh.vel.z = 0;
  jobs.update(dt, player);
  const m0 = wallet.money;
  press('KeyJ');
  if (!jobs.shift || !jobs.job) return fail(label, 'no empezó el turno');
  const looks = [];
  for (let k = 0; k < steps && jobs.job; k++) {
    const j = jobs.job;
    looks.push((jobs.marks.kind || '-') + '/' + ((hud.dest && hud.dest.look) || '-'));
    veh.pos.x = j.tx + 2; veh.pos.z = j.tz; // llega y se detiene
    for (let i = 0; i < 30 * 10 && jobs.job === j && j.stage !== 'deliver' && j.stage !== 'ride' || (jobs.job === j && i < 3); i++) jobs.update(dt, player);
  }
  // la flecha amarilla sobre la persona y luego la luz verde en el destino; el incendio no lleva marca
  const want = label === 'bombero' ? ['-/-'] : ['pick/pick', 'drop/drop'];
  if (looks.join() !== want.join()) fail(label, 'marcas', looks.join(), 'esperaba', want.join());
  if (jobs.marks.kind || jobs.marks.group.visible) fail(label, 'la marca quedó después de cobrar');
  if (label === 'taxi' && !jobs.people.length && !looks.length) fail('taxi sin pasajero');
  const got = E.round2(wallet.money - m0);
  console.log(label, 'cobró', E.money$(got), '·', toasts[toasts.length - 1].replace(/<[^>]+>/g, ' ').slice(0, 90));
  if (!(got > 0)) fail(label, 'no pagó');
  press('KeyJ');
  if (jobs.shift) fail(label, 'J no dejó el turno');
};
const truck = new Vehicle(W, 'cisterna', 0, 0, 0); truck.fire = true;
run(truck, 'bombero', 1);
if (damage.water.alive === 0) fail('no salió el chorro de agua');
const amb = new Vehicle(W, 'ambulancia', 0, 0, 0); amb.amb = true;
run(amb, 'ambulancia', 2);
const taxi = new Vehicle(W, 'm_kia_soluto_tx', 0, 0, 0);
run(taxi, 'taxi', 2);
if (jobs.people.length) fail('quedaron personas en la vereda', jobs.people.length);
// en un carro común, J explica dónde trabajar
player.vehicle = sedan; sedan.driver = 'player';
const n0 = toasts.length;
press('KeyJ');
if (jobs.shift || toasts.length === n0) fail('J en un carro común');

console.log(bad ? `${bad} problemas` : 'todo bien');
process.exit(bad ? 1 : 0);
