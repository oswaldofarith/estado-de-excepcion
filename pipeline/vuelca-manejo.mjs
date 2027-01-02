// ¿Se vuelca un carro al manejarlo a lo loco? Curvas, volantazos, frenadas y freno de mano a todas las velocidades, en plano
// y en cuestas de lado, de subida y de bajada. Dice cuánto llegó a ladearse sobre el piso, y cuándo.
// Uso: node pipeline/vuelca-manejo.mjs m_suzuki_forsa_1 m_suzuki_swift
import { FisicaCarro } from '../src/rapierfisica.js';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
await R.init();
const { CAR_TYPES, handling } = await import('../src/actors.js'), { specDe } = await import('../src/rapierfisica.js'), { arma, claveDe, valoresDe } = await import('../src/fichas.js');
await import('../src/carmodels.js'); await import('../src/gusanito.js');
const DT = 1 / 60, SUELO = { plano: () => 0, 'de lado 12 %': (x, z) => z * 0.12, 'de lado -12 %': (x, z) => -z * 0.12, 'subida 15 %': (x) => x * 0.15, 'bajada 15 %': (x) => -x * 0.15, ondulado: (x, z) => 0.12 * Math.sin(x * 0.55) + 0.06 * Math.sin(z * 0.8) };
const MANEJA = { 'curva a fondo': () => [1, 1], 'curva soltando': () => [0, 1], 'curva frenando': () => [-1, 1], 'curva con freno de mano': () => [0.3, 1, true],
  'contravolante': (x) => [0.6, x < 0.8 ? 1 : -1], 'mano y contravolante': (x) => [1, x < 0.7 ? 1 : -1, x < 0.7] };
for (const w of [2, 3, 4, 5, 6, 8]) MANEJA[`volantazos cada ${(Math.PI / w).toFixed(1)} s`] = (x) => [0.7, Math.sin(x * w) > 0 ? 1 : -1];
let mal = 0;
for (const id of process.argv.slice(2)) {
  const t = { ...CAR_TYPES[id] }; // FICHA y MAN: para probar otros valores, como FICHA='{"cg":90}' o MAN='{"bajo":0.3}'
  if (process.env.MAN) t.man = { ...t.man, ...JSON.parse(process.env.MAN) };
  const s = specDe(t, handling(t), null, arma(id, t, { ...valoresDe(claveDe(id, t), t), ...JSON.parse(process.env.FICHA || '{}') }));
  t.max = s.ficha.max;
  let peor = [2], n = 0, v = 0; const por = {};
  for (const [sn, h] of Object.entries(SUELO)) for (const [mn, c] of Object.entries(MANEJA)) for (let k = 0.15; k <= 1.01; k += 0.17) {
    const q = new FisicaCarro(R, { heightAt: h, muros: () => {}, vias: () => [] }, s);
    q.poner(0, h(0, 0), 0, 0, t.max * k, 0);
    let up = 1;
    for (let x = 0; x < 6; x += DT) {
      const [gas, dir, freno = false] = c(x);
      q.paso(DT, { gas, dir, freno, max: t.max, acc: t.acc });
      if (x > 0.4) up = Math.min(up, q.up);
    }
    n++; if (up < 0.5) { v++; por[sn] = (por[sn] || 0) + 1; }
    if (up < peor[0]) peor = [up, `${mn}, ${sn}, a ${(t.max * k * 3.6).toFixed(0)} km/h`];
  }
  mal += v;
  console.log(`${id}: ${v} vuelcos en ${n} pruebas; lo más ladeado, ${(Math.acos(Math.max(-1, Math.min(1, peor[0]))) * 57.3).toFixed(0)}° (${peor[1]})${v ? ' · ' + Object.entries(por).map((p) => p.join(' ')).join(', ') : ''}`);
}
process.exit(mal ? 1 : 0);
