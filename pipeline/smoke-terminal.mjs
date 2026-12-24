// Prueba rápida del Terminal Terrestre (corre en GitHub Actions, con three instalado): arma el modelo en la versión
// completa y en la modesta (sin NaN, con el alto esperado y sin pasarse de triángulos), revisa los puestos de taxis y
// buses, y hace andar los buses urbanos de los andenes ocho minutos, con el freno de verdad del tráfico: que entren,
// paren arrimados al andén, salgan, no se encimen y casi no haya de madrugada.
import fs from 'node:fs';
let bad = 0;
const fail = (...a) => { bad++; console.log('FALLA', ...a); };
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) }, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const el = () => ({ width: 0, height: 0, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, children: [], getContext: () => ctx, appendChild() {}, append() {}, addEventListener() {}, setAttribute() {}, querySelector: () => null });
globalThis.document ||= { createElement: el, getElementById: () => null, querySelector: () => null, addEventListener() {}, body: el(), head: el() };
globalThis.window ||= globalThis; globalThis.addEventListener ||= () => {}; globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.location ||= { search: '', href: '' }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} });
const THREE = await import('three');
const { terminalTerrestre, TERMINAL } = await import('../src/terminalterrestre.js');
const { terminalBuses, tickTerminalBuses, terminalBusList, URBANOS } = await import('../src/terminalbuses.js');
const { slotsAround } = await import('../src/parked.js');
const { Traffic } = await import('../src/traffic.js');
const { Vehicle, CAR_TYPES } = await import('../src/actors.js');
const { X, Z, CC } = TERMINAL;

const h = {
  sign: (text, w, ht) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), new THREE.MeshBasicMaterial()); m.userData.text = text; return m; },
  put: (o, x, y, z, nx, nz) => { o.position.set(x, y, z); o.rotation.y = Math.atan2(nx, nz); return o; }, ccw: (p) => p,
};
for (const low of [false, true]) {
  const lm = { info: [{ key: 'terminal' }], pos: {} }, solids = [];
  const north = { lm, world: { exclusions: [], treeClear: [] }, lowSpec: low, sites: [{ key: 'terminal', x: 0, z: 0, r: 90 }], solid: (r) => solids.push(r), mesh: (b, m) => new THREE.Mesh(b.build(), m || new THREE.MeshLambertMaterial({ vertexColors: true })) };
  terminalTerrestre(north, h);
  const s = north.sites[0], g = s.make(s), v = new THREE.Vector3();
  let tris = 0, nan = 0, top = 0; const txt = [];
  g.updateMatrixWorld(true);
  g.traverse((m) => {
    if (!m.geometry) return;
    if (m.userData.text) { txt.push(m.userData.text); return; }
    const a = m.geometry.attributes.position; tris += (m.geometry.index ? m.geometry.index.count : a.count) / 3;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (![v.x, v.y, v.z].every(Number.isFinite)) nan++; else top = Math.max(top, v.y); }
  });
  console.log(low ? 'modesta' : 'completa', Math.round(tris), 'triángulos ·', txt.length, 'letreros · alto', top.toFixed(1), '· sólidos', solids.length);
  if (nan) fail('NaN', nan);
  if (top < 24 || top > 29) fail('alto', top);
  if (tris > (low ? 22000 : 50000) || tris < 6000) fail('triángulos', tris);
  if (!txt.some((t) => t.includes('JAIME ROLDÓS'))) fail('falta el nombre');
  for (const k of ['terminal', 'terminalterrestre', 'jaimeroldos']) if (!lm.pos[k]) fail('falta ?en=' + k);
}
const sl = slotsAround(X(0, 60), Z(0, 60), 420), nt = sl.filter((q) => q.type === 'taxi_p').length, nb = sl.filter((q) => q.type === 'bus').length;
console.log('puestos: taxis', nt, '· buses', nb);
if (nt < 15) fail('pocos taxis'); if (nb < 50) fail('pocos buses atrás');
if (!Object.values(CAR_TYPES).some((t) => t.group === 'taxi_p')) fail('no hay clase de taxi parqueado');

// ---------- los buses urbanos ----------
const mk = (hour) => {
  const t = Object.create(Traffic.prototype);
  Object.assign(t, { vehicles: [], peds: [], daynight: { hour }, world: { closures: null, elev: null }, lastPlayer: { x: CC[0], z: CC[1] + 100 }, life: {} });
  t.addVehicle = (v) => t.vehicles.push(v); t.removeVehicle = (v) => { t.vehicles = t.vehicles.filter((o) => o !== v); };
  return t;
};
const player = { pos: { x: CC[0], z: CC[1] + 100 }, vehicle: null };
const corners = (v) => { const c = Math.cos(v.heading), s = Math.sin(v.heading), L = v.t.L / 2 - 0.2, W = v.t.W / 2 - 0.15; return [[L, W], [L, -W], [-L, -W], [-L, W], [0, W], [0, -W]].map(([a, b]) => [v.pos.x + a * c - b * s, v.pos.z + a * s + b * c]); };
const hit = (a, b) => { const c = Math.cos(b.heading), s = Math.sin(b.heading); return corners(a).some(([x, z]) => { const dx = x - b.pos.x, dz = z - b.pos.z; return Math.abs(dx * c + dz * s) < b.t.L / 2 - 0.2 && Math.abs(-dx * s + dz * c) < b.t.W / 2 - 0.15; }); };
{
  const tr = mk(12); terminalBuses(tr, Vehicle, {});
  const vistos = new Set(), stops = new Set(), dt = 1 / 20; let max = 0, crash = 0, fin = 0, gapMin = 9, gapMax = 0, off = 0, sum = 0, n = 0;
  for (let i = 0; i < 480 / dt; i++) {
    tickTerminalBuses(dt);
    for (const v of [...tr.vehicles]) {
      vistos.add(v);
      const A = v.anden, was = A.st, alive = v.pilot(v, dt, player, tr);
      if (was === 'entra' && A.st === 'para') { stops.add(A.l + ':' + A.k); const r = Math.hypot(v.pos.x - CC[0], v.pos.z - CC[1]), gap = (A.l ? 49.8 : 69.5) - r - v.t.W / 2; gapMin = Math.min(gapMin, gap); gapMax = Math.max(gapMax, gap); }
      if (!alive || v.ai.stuck > 8) { if (alive) off++; else fin++; tr.removeVehicle(v); }
    }
    for (let a = 0; a < tr.vehicles.length; a++) for (let c = a + 1; c < tr.vehicles.length; c++) if (Math.hypot(tr.vehicles[a].pos.x - tr.vehicles[c].pos.x, tr.vehicles[a].pos.z - tr.vehicles[c].pos.z) < 12 && (hit(tr.vehicles[a], tr.vehicles[c]) || hit(tr.vehicles[c], tr.vehicles[a]))) crash++;
    max = Math.max(max, tr.vehicles.length); sum += tr.vehicles.length; n++;
    if (process.env.VER && i % 200 === 0) console.log((i * dt).toFixed(0), tr.vehicles.map((v) => `${v.anden.l}${v.anden.k}${v.anden.e}${v.anden.st[0]}${v.anden.q.toFixed(0)}/${v.ai.speed.toFixed(1)}`).join(' '));
  }
  console.log(`de día: ${vistos.size} buses en 8 min · a la vez ${(sum / n).toFixed(1)} (máx ${max}) · paradas usadas ${stops.size} de 8 · terminaron el recorrido ${fin} · trabados ${off} · al bordillo ${gapMin.toFixed(2)} a ${gapMax.toFixed(2)} m · cuadros encimados ${crash}`);
  if (vistos.size < 12 || fin < 6) fail('circulan pocos buses');
  if (sum / n < 3.5) fail('hay pocos buses a la vez de día');
  if (stops.size < 5) fail('usan pocas paradas');
  if (off) fail('se traban', off);
  if (crash > 0) fail('buses encimados', crash);
  if (gapMin < -0.1 || gapMax > 2) fail('no se arriman bien al andén');
}
for (const [hr, lo, hi] of [[21.5, 1, 2], [3, 0, 0]]) {
  const tr = mk(hr); terminalBuses(tr, Vehicle, {}); let m = 0;
  for (let i = 0; i < 1200; i++) { tickTerminalBuses(0.05); for (const v of [...tr.vehicles]) if (!v.pilot || !v.pilot(v, 0.05, player, tr)) tr.removeVehicle(v); m = Math.max(m, tr.vehicles.length); }
  console.log('a las', hr, 'h: hasta', m, 'buses'); if (m < lo || m > hi) fail('buses a las', hr, m);
}
if (!URBANOS.ROUTES.flat().every((R) => R.stops.every((q, i) => !i || q > R.stops[i - 1]))) fail('paradas desordenadas');
void fs;
console.log(bad ? `${bad} fallas` : 'todo bien');
process.exit(bad ? 1 : 0);
