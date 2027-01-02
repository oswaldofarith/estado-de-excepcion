// ¿Se vuelca un carro al rozar o golpear una baranda, un muro o un carro parado? Todas las velocidades y ángulos, soltando,
// acelerando y doblando contra el golpe. Dice cuántas veces quedó de lado y cuánto llegó a ladearse.
// Uso: node pipeline/golpes-manejo.mjs m_chevrolet_vitara_4x4 m_suzuki_swift     (FICHA='{"cg":90}' o MAN='{"subida":0.2}' para probar otros valores)
import { FisicaCarro, specDe } from '../src/rapierfisica.js';
const img = (w = 256, h = 256) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({ createImageData: img, getImageData: (x, y, w, h) => img(w, h), measureText: () => ({ width: 10 }) },
  { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }), body: { classList: { contains: () => false } }, getElementById: () => null };
globalThis.addEventListener ||= () => {};
const mod = await import('@dimforge/rapier3d-compat'), R = mod.default || mod;
await R.init();
const { CAR_TYPES, handling } = await import('../src/actors.js'), { arma, claveDe, valoresDe } = await import('../src/fichas.js');
await import('../src/carmodels.js'); await import('../src/gusanito.js');
const DT = 1 / 60, S = [];
for (let x = -200; x <= 600; x += 3) S.push({ x, y: 6.5, z: 0, tx: 1, tz: 0, alto: 6.5, col: false });
const via = { id: 1, tunel: false, w: 9.8, hw: 5.7, S };
const nada = { muros: () => {}, vias: () => [], heightAt: () => 0 };
const CASOS = {
  baranda: { env: { ...nada, vias: () => [via], enVia: () => 1, capa: () => 'alto' }, y: 6.5 },
  muro: { env: { ...nada, muros: (x, z, r, f) => { for (const a of [-60, 0, 60, 120, 180, 240]) f(a, 5.6, a + 60, 5.6); } }, y: 0 },
  carro: { env: nada, y: 0, otros: () => [{ id: 7, x: 14, y: 0, z: 2.2, h: 0.1, vx: 0, vz: 0, L: 4.4, W: 1.8, H: 1.5, masa: 1 }] },
  bus: { env: nada, y: 0, otros: () => [{ id: 7, x: 14, y: 0, z: 2.6, h: 0.1, vx: 0, vz: 0, L: 12, W: 2.6, H: 3.4, masa: 4.5 }] },
  // los del tráfico, que vienen: de frente, que cruza y le pega de costado, y por atrás
  'de frente': { env: nada, y: 0, h: [0, 0.12, 0.3], otros: () => [{ id: 7, x: 40, y: 0, z: 0.9, h: Math.PI, vx: -12, vz: 0, L: 4.4, W: 1.8, H: 1.5, masa: 1 }] },
  'cruza': { env: nada, y: 0, h: [0, 0.12, 0.3], otros: (sp) => [{ id: 7, x: sp * 1.5 + 0.8, y: 0, z: -18, h: Math.PI / 2, vx: 0, vz: 12, L: 4.4, W: 1.8, H: 1.5, masa: 1 }] },
  'cruza un bus': { env: nada, y: 0, h: [0, 0.12, 0.3], otros: (sp) => [{ id: 7, x: sp * 1.5 + 0.8, y: 0, z: -22, h: Math.PI / 2, vx: 0, vz: 12, L: 12, W: 2.6, H: 3.4, masa: 4.5 }] },
  'por atrás': { env: nada, y: 0, h: [0, 0.12, 0.3], otros: (sp) => [{ id: 7, x: -9, y: 0, z: -0.7, h: 0.05, vx: sp + 9, vz: 0.4, L: 4.4, W: 1.8, H: 1.5, masa: 1 }] },
};
const MANEJA = { soltando: () => [0, 0], acelerando: () => [1, 0], 'contra el golpe': () => [0.6, 0.8], 'saliendo': () => [0.6, -0.8], volantazos: (x) => [0.7, Math.sin(x * 4) > 0 ? 1 : -1] };
let mal = 0, todas = 0;
for (const id of process.argv.slice(2)) {
  const t = { ...CAR_TYPES[id] };
  if (process.env.MAN) t.man = { ...t.man, ...JSON.parse(process.env.MAN) };
  const s = specDe(t, handling(t), null, arma(id, t, { ...valoresDe(claveDe(id, t), t), ...JSON.parse(process.env.FICHA || '{}') })), out = [];
  t.max = s.ficha.max;
  for (const [cn, C] of Object.entries(CASOS)) {
    let n = 0, v = 0, peor = [2], cae = 0;
    for (const h of C.h || [0.08, 0.2, 0.4, 0.7, 1.1]) for (const k of [0.25, 0.45, 0.65, 0.85, 1]) for (const [mn, c] of Object.entries(MANEJA)) {
      const q = new FisicaCarro(R, C.env, s), sp = t.max * k, ot = C.otros && C.otros(sp);
      q.poner(0, C.y, 0, h, Math.cos(h) * sp, Math.sin(h) * sp);
      let up = 1, lado = 0;
      for (let x = 0; x < 5; x += DT) {
        if (ot) q.ponerOtros(ot);
        const [gas, dir, freno = false] = c(x);
        q.paso(DT, { gas, dir, freno, max: t.max, acc: t.acc });
        if (ot) for (const o of ot) { const e = q.otros.get(o.id); if (e.suelto) { const p = e.b.translation(); o.x = p.x; o.z = p.z; o.vx = o.vz = 0; const r = e.b.rotation(); o.h = -2 * Math.atan2(r.y, r.w); } else { o.x += o.vx * DT; o.z += o.vz * DT; } }
        if (C.y && q.pos.y < C.y - 2) { cae++; break; }
        up = Math.min(up, q.up); lado = q.up < 0.5 ? lado + DT : 0;
        if (lado > 0.6) { v++; break; }
      }
      n++; todas++;
      if (up < peor[0]) peor = [up, `${mn}, a ${(sp * 3.6).toFixed(0)} km/h y ${(h * 57.3).toFixed(0)}°`];
    }
    mal += v;
    out.push(`${cn} ${v}/${n}${cae ? ` (${cae} se salen)` : ''}, hasta ${(Math.acos(Math.max(-1, Math.min(1, peor[0]))) * 57.3).toFixed(0)}° (${peor[1]})`);
  }
  console.log(`${id}: ${out.join(' · ')}`);
}
console.log(`${mal} de ${todas}`);
process.exit(mal > todas * 0.002 ? 1 : 0); // un choque de frente a fondo sí puede voltear a uno; que sea rarísimo
