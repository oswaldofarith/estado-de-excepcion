// Cómo se siente un carro al manejarlo, en números y sin navegador: arranque, máxima, frenada, vuelta en U, curva, cuánto se
// ladea, cuánto se cruza y si se vuelca. Para escoger el manejo propio de un modelo (`man`, en carmodels.js).
// Uso: node pipeline/mide-manejo.mjs m_suzuki_swift m_ford_f_150
import { pathToFileURL } from 'node:url';
import { FisicaCarro } from '../src/rapierfisica.js';
const DT = 1 / 60, plano = { heightAt: () => 0, muros: () => {}, vias: () => [] };
const kmh = (f) => Math.hypot(f.vel.x, f.vel.z) * 3.6, grados = (u) => Math.acos(Math.min(1, u)) * 57.3;
// t: el tipo (max, acc); s: lo que da specDe (con su ficha, la máxima es la de la ficha)
export function mide(R, t, s) {
  if (s.ficha) t = { ...t, max: s.ficha.max };
  const f = (v = 0) => { const q = new FisicaCarro(R, plano, s); q.poner(0, 0, 0, 0, v, 0); return q; };
  const k = (gas = 0, dir = 0, freno = false) => ({ gas, dir, freno, max: t.max, acc: t.acc });
  const corre = (q, T, c, cada) => { for (let x = 0; x < T; x += DT) { q.paso(DT, typeof c === 'function' ? c(x) : c); if (cada && cada(x) === false) return x; } return T; };
  const a = f(), a60 = corre(a, 20, k(1), () => kmh(a) < 60); corre(a, 25, k(1));
  const b = f(14); corre(b, 9, k(-1), () => b.vel.x > 0.3);
  const u = f(4); let uz = 0; corre(u, 9, () => k(kmh(u) < 14 ? 0.5 : 0, 1), () => { uz = Math.max(uz, Math.abs(u.pos.z)); });
  const e = f(18); let g = 0, lad = 0, cru = 0, up = 1; // curva sostenida a 65 km/h
  corre(e, 4, () => k(kmh(e) < 65 ? 0.6 : 0, 1), (x) => { up = Math.min(up, e.up); if (x > 1.5) { const v = kmh(e) / 3.6; g = Math.max(g, (Math.abs(e.yawRate) * v) / 9.81); lad = Math.max(lad, grados(e.up)); cru = Math.max(cru, Math.atan2(e.slip, Math.max(1, v)) * 57.3); } });
  const c = f(14); let entra = 9; corre(c, 1.5, k(0.2, 1), (x) => { if (entra > 8 && Math.abs(c.yawRate) > 0.5) entra = x; });
  const z = f(t.max * 0.85); corre(z, 5, (x) => k(0.6, Math.sin(x * 4) > 0 ? 1 : -1), () => { up = Math.min(up, z.up); }); // volantazos a casi la máxima
  const m = f(16); let mano = 0; corre(m, 1.2, k(0, 1, true), () => { mano = Math.max(mano, m.slip); });
  const q = f(); corre(q, 2, k(0, 0, true));
  return { a60, max: kmh(a), frena: b.pos.x, uz, g, lad, cru, entra, up, mano, quieto: Math.abs(q.pos.y) < 0.03 && q.up > 0.9995 && kmh(q) < 0.1 };
}
const lleva = (q, T, c) => { for (let x = 0; x < T; x += DT) c(q, x); };
// ¿se vuelca a esa velocidad? todo el volante a un lado tres segundos o, con eses, a volantazos
export function vuelca(R, s, v, eses = false) {
  const q = new FisicaCarro(R, plano, s); let up = 1;
  q.poner(0, 0, 0, 0, v / 3.6, 0);
  lleva(q, 3.3, (_, x) => { q.paso(DT, { gas: kmh(q) < v ? 0.7 : 0, dir: eses ? (Math.sin(x * 4) > 0 ? 1 : -1) : 1, freno: false, max: s.ficha.max }); up = Math.min(up, q.up); });
  q.destruir();
  return up < 0.5;
}
// parado en una cuesta de esa pendiente (0.3 = 30 %) y a fondo: metros que avanza en 5 s (negativo: se regresa; -99: ni llega)
export function sube(R, s, p) {
  const alto = (x) => (x < 0 ? 0 : x < 15 ? ((x * x) / 30) * p : (x - 7.5) * p), q = new FisicaCarro(R, { ...plano, heightAt: alto }, s), c = { dir: 0, max: s.ficha.max };
  q.poner(-s.L / 2 - 1, 0, 0, 0, 9, 0);
  for (let i = 0; i < 900 && q.pos.x < 24; i++) q.paso(DT, { ...c, gas: q.vel.x < 9 ? 1 : 0, freno: false });
  let d = -99;
  if (q.pos.x >= 20) { lleva(q, 1.5, () => q.paso(DT, { ...c, gas: 0, freno: true })); const x0 = q.pos.x; lleva(q, 5, () => q.paso(DT, { ...c, gas: 1, freno: false })); d = q.pos.x - x0; }
  q.destruir();
  return d;
}
export const dilo = (m) => `0 a 60 en ${m.a60.toFixed(1)} s, máxima ${m.max.toFixed(0)}, frena de 50 en ${m.frena.toFixed(1)} m, vuelta en U de ${m.uz.toFixed(1)} m, curva ${m.g.toFixed(2)} g, se ladea ${m.lad.toFixed(1)}°, cruzado ${m.cru.toFixed(1)}°, entra en ${m.entra.toFixed(2)} s, de mano ${m.mano.toFixed(1)} m/s, a volantazos ${grados(m.up).toFixed(0)}°${m.up < 0.5 ? ' (SE VUELCA)' : ''}`;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
    { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
  globalThis.addEventListener ||= () => {};
  const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
  await R.init();
  const { CAR_TYPES, handling } = await import('../src/actors.js'), { specDe } = await import('../src/rapierfisica.js'), { fichaDe } = await import('../src/fichas.js');
  await import('../src/carmodels.js');
  for (const id of process.argv.slice(2)) { const t = CAR_TYPES[id]; console.log(id + ': ' + (t ? dilo(mide(R, t, specDe(t, handling(t), null, fichaDe(id, t)))) : 'no existe')); }
}
