// Prueba en Node de la física de Rapier (src/rapierfisica.js), sin navegador: reposo, aceleración, frenado, curva,
// choque, vuelco, cuesta, paso a desnivel y cuánto tarda cada paso.  node pipeline/prueba-rapier.mjs [ruta de rapier]
import { pathToFileURL } from 'node:url';
const mod = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : '@dimforge/rapier3d-compat');
const R = mod.default || mod;
await R.init();
const { FisicaCarro, specDe, KG } = await import('../src/rapierfisica.js');
let mal = 0;
const ok = (n, b, t) => { console.log((b ? 'bien  ' : 'MAL   ') + n + ': ' + t); if (!b) mal++; };
const DT = 1 / 60, M = { max: 42, acc: 12 };
const plano = (o = {}) => ({ heightAt: () => 0, muros: () => {}, vias: () => [], ...o });
const c = (gas = 0, dir = 0, freno = false) => ({ gas, dir, freno, muerto: false, ...M });
const kmh = (f) => Math.hypot(f.vel.x, f.vel.z) * 3.6;
const corre = (f, s, k, cada) => { for (let t = 0; t < s; t += DT) { f.paso(DT, typeof k === 'function' ? k(t) : k); if (cada && cada(t) === false) return t; } return s; };
const nuevo = (env, x = 0, y = 0, z = 0, h = 0, v = 0) => { const f = new FisicaCarro(R, env); f.poner(x, y, z, h, Math.cos(h) * v, Math.sin(h) * v); return f; };

{ const f = nuevo(plano()); corre(f, 3, c(0, 0, true));
  ok('quieto', Math.abs(f.pos.y) < 0.02 && kmh(f) < 0.1 && f.up > 0.9999, `y ${f.pos.y.toFixed(3)} m, ruedas ${f.ruedas.map((r) => r.hub.toFixed(3))}, ${kmh(f).toFixed(3)} km/h`); }
{ const f = nuevo(plano(), 0, 0, 0, 0.7); let p = 0; const t = corre(f, 12, c(1), () => { p = Math.max(p, Math.asin(2 * (f.q.w * f.q.z + f.q.x * f.q.y))); return kmh(f) < 100; });
  ok('0 a 100', t > 1.5 && t < 4 && Math.abs(f.heading - 0.7) < 0.02, `${t.toFixed(2)} s, levanta la trompa ${(p * 57.3).toFixed(1)}°`);
  corre(f, 15, c(1)); ok('máxima', kmh(f) > 120 && kmh(f) < 155, `${kmh(f).toFixed(0)} km/h`); }
{ const f = nuevo(plano(), 0, 0, 0, 0, 27.8); corre(f, 0.3, c()); const x = f.pos.x, v = kmh(f); corre(f, 8, c(-1), () => f.vel.x > 0.3);
  ok('freno desde 100', f.pos.x - x > 14 && f.pos.x - x < 34, `${v.toFixed(0)} km/h a 0 en ${(f.pos.x - x).toFixed(1)} m`); }
for (const v of [8, 14, 22, 32]) { const f = nuevo(plano(), 0, 0, 0, 0, v); let roll = 0, lat = 0, sl = 0;
  corre(f, 4, (t) => c(0.35, 1), (t) => { roll = Math.max(roll, Math.acos(Math.min(1, f.up))); if (t > 1) { lat = Math.max(lat, Math.abs(f.yawRate) * kmh(f) / 3.6); sl = Math.max(sl, f.slip); } });
  ok(`curva a fondo a ${(v * 3.6).toFixed(0)}`, f.up > 0.95 && f.enPiso >= 2, `se inclina ${(roll * 57.3).toFixed(1)}°, ${(Math.abs(f.yawRate) * kmh(f) / 3.6 / 9.81).toFixed(2)} g al final, cruzado ${sl.toFixed(1)} m/s, termina a ${kmh(f).toFixed(0)} km/h con giro ${f.yawRate.toFixed(2)}`); }
{ const f = nuevo(plano(), 0, 0, 0, 0, 22); let sl = 0; corre(f, 1.2, c(0, 1, true), () => { sl = Math.max(sl, f.slip); }); const h = f.heading; corre(f, 3, c(0.5, 0));
  ok('freno de mano', sl > 4 && f.up > 0.9, `cruzado ${sl.toFixed(1)} m/s, giró ${(h * 57.3).toFixed(0)}°, después cruzado ${f.slip.toFixed(1)}`); }
{ const muros = (x, z, r, f) => { f(30, -20, 30, 0); f(30, 0, 30, 20); };
  for (const [v, h] of [[14, 0], [30, 0], [42, 0], [20, 0.5]]) { const f = nuevo(plano({ muros }), 0, 0, 0, h, v); let g = 0, mx = 0, hit = false; corre(f, 4, (t) => c(f.golpes.length || hit ? 0 : 0.5), () => { if (f.golpes.length) hit = true; for (const q of f.golpes) g = Math.max(g, q.dv); mx = Math.max(mx, f.pos.x); });
    ok(`pared a ${(v * 3.6).toFixed(0)}${h ? ' en ángulo' : ''}`, mx < 29 && g > 3, `golpe ${(g * 3.6).toFixed(0)} km/h, llegó a ${mx.toFixed(1)} de 30, queda de pie ${f.up.toFixed(2)}`); } }
{ // rampa de un solo lado: el carro se vuelca
  const env = plano({ heightAt: (x, z) => (x > 20 && x < 35 && z > 0 ? Math.min(2.6, (x - 20) * 0.26) : 0) }); const f = nuevo(env, 0, 0, 0.9, 0, 26); let m = 1; corre(f, 6, c(0.3), () => { m = Math.min(m, f.up); });
  console.log(`info  rampa de un lado: lo más ladeado ${(Math.acos(m) * 57.3).toFixed(0)}°, termina ${f.up > 0.7 ? 'de pie' : 'volcado'}`);
  f.enderezar(0); corre(f, 1.5, c(0, 0, true)); ok('enderezar', f.up > 0.99, f.up.toFixed(3)); }
{ // cuesta de 30 %
  const env = plano({ heightAt: (x) => Math.max(0, x) * 0.3 }); const f = nuevo(env, 30, 9, 0, 0); corre(f, 1, c(0, 0, true)); const x0 = f.pos.x; corre(f, 5, c(0, 0, true));
  ok('estacionado en cuesta', Math.abs(f.pos.x - x0) < 0.1, `se corre ${(f.pos.x - x0).toFixed(3)} m en 5 s`);
  corre(f, 3, c(1)); ok('sube la cuesta', f.pos.x > 40, `${kmh(f).toFixed(0)} km/h en 3 s`);
  const g = nuevo(env, 30, 9, 0, Math.PI); corre(g, 3, c()); ok('baja suelto', kmh(g) > 6, `${kmh(g).toFixed(0)} km/h en 3 s sin acelerar`); }
{ // bordillo de 18 cm
  const env = plano({ piso: (x) => (x > 15 ? 0.18 : 0) }); for (const v of [5, 15, 28]) { const f = nuevo(env, 0, 0, 0, 0.3, v); let y = 0; corre(f, 4, c(0.1), () => { y = Math.max(y, f.pos.y); }); ok(`bordillo a ${(v * 3.6).toFixed(0)}`, f.up > 0.99 && Math.abs(f.pos.y - 0.18) < 0.06, `salta hasta ${y.toFixed(2)} m, queda a ${f.pos.y.toFixed(2)}`); } }
{ // puente de 6.5 m con rampas de 55 m, en curva suave
  const S = []; for (let s = 0; s <= 240; s += 3) { const k = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }; const y = 6.5 * Math.min(k(s / 55), k((240 - s) / 55)); S.push({ x: s, y, z: 0, tx: 1, tz: 0, alto: y, col: y > 3 && s % 18 === 0 }); }
  const via = { id: 1, tunel: false, w: 9.8, hw: 5.7, S }; const env = plano({ vias: () => [via], capa: (f) => (f.pos.y > 1.2 ? 'alto' : 'suelo') });
  const f = nuevo(env, -20, 0, 0, 0, 10); let y = 0; corre(f, 30, c(0.4), () => { y = Math.max(y, f.pos.y); return f.pos.x < 255; });
  ok('paso a desnivel', y > 6.4 && y < 7.2 && f.pos.x > 250 && f.pos.y < 0.3, `sube a ${y.toFixed(2)} m y baja a ${f.pos.y.toFixed(2)}`);
  for (const [v, h] of [[17, 0.35], [30, 0.6]]) { const g = nuevo(env, 90, 6.5, 0, h, v); let m = 9; corre(g, 5, c(), () => { m = Math.min(m, g.pos.y); }); console.log(`info  baranda del puente a ${(v * 3.6).toFixed(0)} km/h y ${(h * 57).toFixed(0)}°: ${m < 5 ? 'la salta y cae' : 'lo aguanta'}, de pie ${g.up.toFixed(2)}, z ${g.pos.z.toFixed(1)}`); }
  const g = nuevo(env, 120, 0, -25, Math.PI / 2 + 0.2, 12); corre(g, 4, c(0.3)); console.log(`info  por debajo del puente: z ${g.pos.z.toFixed(1)}, y ${g.pos.y.toFixed(2)}`); }
{ // dos rampas que se juntan: una baja y, encima, empieza a subir otra un poco cruzada
  const via = (id, f, tz) => { const S = []; for (let x = 0; x <= 120; x += 3) S.push({ x, z: (x - 60) * tz, tx: 1, tz, y: f(x), alto: f(x), col: false }); return { id, tunel: false, w: 7, hw: 4.3, S }; };
  const A = via(1, (x) => Math.max(0, 6 - x * 0.06), 0), B = via(2, (x) => Math.max(0, (x - 40) * 0.05), 0.08);
  for (const mia of [1, null]) { const f = nuevo(plano({ vias: () => [A, B], enVia: () => mia && f.pos.x < 119 ? mia : null, capa: () => 'paso' }), 5, 5.7, 0, 0, 14); let g = 0; corre(f, 12, c(0.3), () => { for (const q of f.golpes) g = Math.max(g, q.dv); return f.pos.x < 118; });
    if (mia) ok('rampas que se juntan', f.pos.x > 117 && g < 1.5, `llega a ${f.pos.x.toFixed(0)} de 118, golpe ${g.toFixed(1)}`); else console.log(`info  sin saber cuál es la suya: llega a ${f.pos.x.toFixed(0)}, golpe ${g.toFixed(1)}`); } }
{ // una calle que sale por debajo de una rampa todavía baja y dobla hacia donde llega al suelo
  const S = []; for (let x = 0; x <= 90; x += 3) { const y = Math.max(0, 5 - x / 14); S.push({ x, y, z: 0, tx: 1, tz: 0, alto: y, col: false }); }
  let el = null; const alto = (x) => Math.max(0, 5 - x / 14), env = plano({ vias: () => [{ id: 1, tunel: false, w: 7, hw: 4.3, S }], enVia: () => el,
    capa: (f) => { const h = alto(f.pos.x), en = Math.abs(f.pos.z) < 4.3 && f.pos.x > 0 && f.pos.x < 90 && (el || h < 0.9); el = en ? 1 : null; f.yVia = en ? h : null; return en ? 'paso' : 'suelo'; } });
  const f = nuevo(env, 30, 0, -20, Math.PI / 2, 5); let g = 0; corre(f, 25, () => { const h = f.pos.z < -4 ? Math.PI / 2 : 0; return c(kmh(f) < 20 ? 0.5 : 0, Math.max(-1, Math.min(1, (h - f.heading) * 2))); }, () => { for (const q of f.golpes) g = Math.max(g, q.dv); return f.pos.x < 100; });
  ok('por debajo de una rampa baja', f.pos.x >= 100 && g < 2 && f.pos.y < 0.2, `llega a ${f.pos.x.toFixed(0)}, golpe ${g.toFixed(1)}, y ${f.pos.y.toFixed(2)}`); }
{ // un carro parado y uno que viene
  const o = { id: 7, x: 30, y: 0, z: 0.4, h: 0.3, vx: 0, vz: 0, L: 4.4, W: 1.8, H: 1.5, masa: 1 }; const f = nuevo(plano(), 0, 0, 0, 0, 17); let g = 0;
  corre(f, 5, () => { f.ponerOtros([o]); return c(f.pos.x < 24 ? 0.5 : 0); }, () => { const e = f.otros.get(7); if (e.suelto) { const p = e.b.translation(); o.x = p.x; o.z = p.z; } for (const q of f.golpes) g = Math.max(g, q.dv); });
  ok('choca un carro parado', o.x > 31 && g > 3 && !f.otros.get(7).suelto, `lo empuja ${(o.x - 30).toFixed(1)} m, golpe ${(g * 3.6).toFixed(0)} km/h, el mío queda a ${kmh(f).toFixed(0)}`); }
// ---------- cada clase de vehículo, comparada con el manejo de hoy (las mismas cuentas de actors.js en línea recta) ----------
const TIPOS = {
  sedan: { L: 4.4, W: 1.85, H: 1.45, max: 36, acc: 14, grip: 9, turn: 2.3, mass: 1, tall: 1 },
  camioneta: { L: 5.2, W: 1.95, H: 1.75, max: 34, acc: 13, grip: 8.5, turn: 2.1, mass: 1.4, tall: 1.45 },
  bus: { L: 13, W: 2.6, H: 3.5, max: 24, acc: 6, grip: 7, turn: 1.0, mass: 4.5, tall: 1.9 },
  camion: { L: 9.4, W: 2.5, H: 3.4, max: 22, acc: 5, grip: 7, turn: 1.2, mass: 4, tall: 1.9 },
  ambulancia: { L: 5.9, W: 2.1, H: 2.85, max: 34, acc: 11, grip: 8, turn: 1.9, mass: 1.9, tall: 1.9 },
  basura: { L: 9, W: 2.6, H: 3.5, max: 20, acc: 4.5, grip: 7, turn: 1.15, mass: 5.5, tall: 1.9 },
  trailer: { L: 5.2, W: 2.6, H: 3.6, max: 21, acc: 4.2, grip: 7, turn: 1.1, mass: 6, tall: 1.9, art: true, circles: [-1.6, 1.6] },
  moto: { L: 2, W: 0.8, H: 1.2, max: 31, acc: 8.5, grip: 6.5, turn: 2, mass: 0.6, tall: 1 },
};
const manejo = (t) => ({ lat: (t.grip * 2.05) / t.tall ** 0.35 / t.mass ** 0.12, brakeK: 0.72 / (0.6 + 0.4 * t.mass) });
const hoy = (t, h) => ({ // lo que tarda y recorre hoy
  sube(v1) { let v = 0, s = 0; while (v < v1 && s < 40) { v += t.acc * (1 - v / t.max) * (v < 4 ? 1.25 : 1) * DT; s += DT; } return s; },
  para(v, k) { let x = 0; while (v > 0.3 && x < 400) { v -= (k ? 28 * h.brakeK : v * 0.75 + 0.6) * DT; x += v * DT; } return x; },
  radio(v) { return v / Math.min((t.turn * Math.min(1, v / 4)) / (1 + v / 26), (h.lat * 0.9) / v); },
});
for (const [n, t] of Object.entries(TIPOS)) {
  const h = manejo(t), s = specDe(t, h), H = hoy(t, h), k = (gas = 0, dir = 0, freno = false) => ({ gas, dir, freno, max: t.max, acc: t.acc });
  const hace = (v = 0) => { const f = new FisicaCarro(R, plano(), s); f.poner(0, 0, 0, 0, v, 0); return f; };
  const q = hace(); corre(q, 2, k(0, 0, true)); const quieto = Math.abs(q.pos.y) < 0.03 && q.up > 0.9998 && kmh(q) < 0.1;
  const v1 = Math.min(14, t.max * 0.6), a = hace(); const ta = corre(a, 40, k(1), () => a.vel.x < v1);
  const f1 = hace(v1); corre(f1, 9, k(-1), () => f1.vel.x > 0.3); const f2 = hace(v1); corre(f2, 9, k(), () => f2.vel.x > 0.3); const f3 = hace(v1); corre(f3, 9, k(0, 0, true), () => Math.hypot(f3.vel.x, f3.vel.z) > 0.3);
  let up = 1; const rad = {}; for (const v of [5, 10, t.max * 0.85]) { const g = hace(v); let w = 0, m = 0; corre(g, 3.5, () => k(kmh(g) / 3.6 < v ? 1 : 0, 1), (T) => { up = Math.min(up, g.up); if (T > 1.5) { w += Math.abs(g.yawRate); m += kmh(g) / 3.6; } }); rad[Math.round(v)] = [m / w, H.radio(v)]; }
  const e = hace(t.max * 0.9); let ue = 1; corre(e, 4, (T) => k(0.5, Math.sin(T * 4) > 0 ? 1 : -1), () => { ue = Math.min(ue, e.up); });
  const cu = new FisicaCarro(R, plano({ heightAt: (x) => Math.max(0, Math.min(8, (x - 25) * 0.16)) }), s); cu.poner(0, 0, 0, 0); let lento = 99; corre(cu, 25, k(1), (T) => { if (cu.pos.x > 20) lento = Math.min(lento, cu.vel.x); return cu.pos.x < 100; });
  const b = (x) => x.toFixed(1), R1 = f1.pos.x / H.para(v1, true), ok1 = quieto && R1 < 1.5 && R1 > 0.6 && ta / H.sube(v1) < 1.35 && up > 0.94 && ue > 0.9 && cu.pos.x > 95;
  ok(n, ok1, `a ${(v1 * 3.6).toFixed(0)} km/h en ${b(ta)} s (hoy ${b(H.sube(v1))}); frena en ${b(f1.pos.x)} m (hoy ${b(H.para(v1, true))}), suelto ${b(f2.pos.x)} (hoy ${b(H.para(v1, false))}), de mano ${b(f3.pos.x)}; radio de giro ${Object.entries(rad).map(([v, [x, y]]) => `a ${(v * 3.6).toFixed(0)}: ${b(x)}/${b(y)}`).join(', ')}; se ladea ${(Math.acos(up) * 57.3).toFixed(0)}° y zigzagueando ${(Math.acos(Math.max(-1, ue)) * 57.3).toFixed(0)}°; cuesta ${cu.pos.x > 95 ? 'sí' : 'NO'} (mín. ${(lento * 3.6).toFixed(0)}), reposo ${quieto}`);
}
{ // de un sedán a un bus: a cada uno le cambia la velocidad según lo que pesa
  for (const [yo, el] of [['sedan', 'bus'], ['bus', 'sedan'], ['moto', 'sedan']]) { const t = TIPOS[yo], u = TIPOS[el], o = { id: 1, x: 22, y: 0, z: 0, h: 0, vx: 0, vz: 0, L: u.L, W: u.W, H: u.H, masa: u.mass }; const f = new FisicaCarro(R, plano(), specDe(t, manejo(t))); f.poner(0, 0, 0, 0, 14, 0); let e = 0, g = 0;
    corre(f, 1.6, () => { f.ponerOtros([o]); return { gas: 0.3, dir: 0, freno: false, max: t.max, acc: t.acc }; }, () => { const c = f.otros.get(1); e = Math.max(e, c.dv); const p = c.b.translation(); if (c.suelto || c.toque) { o.x = p.x; o.z = p.z; } for (const q of f.golpes) g = Math.max(g, q.dv); });
    const rv = (e * (t.mass + u.mass)) / t.mass / 1.15; ok(`${yo} contra ${el}`, rv > 8 && rv < 17 && f.up > 0.9, `yo pierdo ${(g * 3.6).toFixed(0)} km/h, el otro gana ${(e * 3.6).toFixed(0)}, choque de ${(rv * 3.6).toFixed(0)} km/h`); } }
// ---------- manejo propio de un modelo (`man` en su fila de carmodels.js; lo explica specDe) ----------
{
  const T = { L: 3.6, W: 1.6, H: 1.4, max: 32, acc: 12.5, grip: 10, turn: 2.6, mass: 0.8, tall: 1 };
  const espec = (o) => { const t = { ...T, ...o }, p = t.man || {}, h = manejo({ ...t, grip: t.grip * (p.agarre ?? 1) }); h.brakeK *= p.freno ?? 1; return [t, specDe(t, h)]; };
  // lo que se siente al manejarlo: arranque, frenada, curva, vuelta en U, cuánto se ladea y cuánto se cruza
  const mide = (o) => {
    const [t, s] = espec(o), f = (v = 0) => { const q = new FisicaCarro(R, plano(), s); q.poner(0, 0, 0, 0, v, 0); return q; }, k = (gas = 0, dir = 0, freno = false) => ({ gas, dir, freno, max: t.max, acc: t.acc });
    const a = f(), a60 = corre(a, 20, k(1), () => kmh(a) < 60); corre(a, 25, k(1)); const max = kmh(a);
    const b = f(14); corre(b, 9, k(-1), () => b.vel.x > 0.3);
    const u = f(4); let uz = 0; corre(u, 9, () => k(kmh(u) < 14 ? 0.5 : 0, 1), () => { uz = Math.max(uz, Math.abs(u.pos.z)); return Math.abs(u.yawRate) < 0.01 || u.pos.x > -50; });
    const e = f(18); let g = 0, lad = 0, cru = 0, up = 1; corre(e, 4, () => k(kmh(e) < 65 ? 0.6 : 0, 1), (q) => { up = Math.min(up, e.up); if (q > 1.5) { g = Math.max(g, (Math.abs(e.yawRate) * kmh(e)) / 3.6 / 9.81); lad = Math.max(lad, Math.acos(Math.min(1, e.up)) * 57.3); cru = Math.max(cru, Math.atan2(e.slip, Math.max(1, Math.abs(kmh(e) / 3.6))) * 57.3); } });
    const c1 = f(14); let entra = 9; corre(c1, 1.5, k(0.2, 1), (q) => { if (entra > 8 && Math.abs(c1.yawRate) > 0.5) entra = q; });
    const z = f(t.max * 0.85); let zu = 1; corre(z, 5, (q) => k(0.6, Math.sin(q * 4) > 0 ? 1 : -1), () => { zu = Math.min(zu, z.up); });
    const m = f(16); let mano = 0; corre(m, 1.2, k(0, 1, true), () => { mano = Math.max(mano, m.slip); });
    const q = f(); corre(q, 2, k(0, 0, true));
    return { a60, max, frena: b.pos.x, uz, g, lad, cru, entra, up: Math.min(up, zu), mano, quieto: Math.abs(q.pos.y) < 0.03 && q.up > 0.9995 && kmh(q) < 0.1 };
  };
  const cuenta = (n, m) => console.log(`info  ${n}: 0 a 60 en ${m.a60.toFixed(1)} s, máxima ${m.max.toFixed(0)}, frena de 50 en ${m.frena.toFixed(1)} m, vuelta en U de ${m.uz.toFixed(1)} m, curva ${m.g.toFixed(2)} g, se ladea ${m.lad.toFixed(1)}°, cruzado ${m.cru.toFixed(1)}°, entra a la curva en ${m.entra.toFixed(2)} s, de mano ${m.mano.toFixed(1)} m/s, lo más ladeado ${(Math.acos(m.up) * 57.3).toFixed(0)}°`);
  const base = mide({}), igual = mide({ man: {} }), claves = Object.keys(base);
  cuenta('hatchback de siempre', base);
  ok('sin valores propios maneja igual', claves.every((k) => base[k] === igual[k]), JSON.stringify(espec({})[1]) === JSON.stringify(espec({ man: {} })[1]) ? 'la misma física' : 'cambia');
  const mas = (n, man, f) => { const m = mide({ man }); ok(`propio: ${n}`, m.quieto && m.up > 0.8 && f(m), `curva ${m.g.toFixed(2)} g (${base.g.toFixed(2)}), ladea ${m.lad.toFixed(1)}° (${base.lad.toFixed(1)}), cruzado ${m.cru.toFixed(1)}° (${base.cru.toFixed(1)}), U ${m.uz.toFixed(1)} m (${base.uz.toFixed(1)}), frena ${m.frena.toFixed(1)} m (${base.frena.toFixed(1)}), entra ${m.entra.toFixed(2)} (${base.entra.toFixed(2)})`); };
  mas('agarre', { agarre: 0.75 }, (m) => m.g < base.g * 0.9);
  mas('giro', { giro: 1.3 }, (m) => m.uz < base.uz * 0.9);
  mas('freno', { freno: 0.7 }, (m) => m.frena > base.frena * 1.15);
  mas('rolido', { rolido: 2 }, (m) => m.lad > base.lad * 1.15);
  mas('de cola', { atras: 0.85, delante: 1.05, estab: 0.3, peso: -0.15, traccion: 0 }, (m) => m.cru > base.cru + 2);
  mas('alto y blando', { r: 0.45, bajo: 0.55, resorte: 0.6, subida: 0.28, cg: 0.65, rolido: 1.5, agarre: 0.7 }, (m) => m.lad > base.lad * 1.3);
  // los dos Forsa (carmodels.js): el de fábrica y el tuneado
  const FORSA = { L: 3.585, W: 1.545, H: 1.35, max: 27, acc: 10.5, mass: 0.52, man: { agarre: 0.8, giro: 1.25, volante: 1.3, inercia: 0.7, rolido: 1.8, resorte: 0.8, traccion: 1.4, peso: 0.1, cg: 0.46, r: 0.27 } };
  const TUNEADO = { L: 3.585, W: 1.6, H: 1.29, max: 41, acc: 17, mass: 0.55, man: { agarre: 1.12, giro: 1.12, volante: 1.35, inercia: 0.7, freno: 1.15, rolido: 0.5, resorte: 1.6, comprime: 1.3, rebota: 1.3, subida: 0.09, traccion: 1.3, peso: 0.08, cg: 0.32, r: 0.285, bajo: 0.22 } };
  const o = mide(FORSA), t = mide(TUNEADO); cuenta('Forsa 1', o); cuenta('Forsa 1 tuneado', t);
  ok('Forsa 1: liviano y ágil, con poca velocidad final', o.quieto && o.up > 0.9 && o.max < base.max - 12 && o.uz < base.uz * 0.9 && o.lad > base.lad, `${o.max.toFixed(0)} km/h, U de ${o.uz.toFixed(1)} m`);
  ok('Forsa 1 tuneado: rápido y pegado al piso', t.quieto && t.up > 0.95 && t.max > base.max + 15 && t.a60 < base.a60 && t.g > o.g * 1.2 && t.lad < o.lad * 0.6 && t.frena < o.frena, `${t.max.toFixed(0)} km/h, ${t.g.toFixed(2)} g, se ladea ${t.lad.toFixed(1)}°`);
}
// ---------- los dos Vitara (carmodels.js): el de calle y el 4x4 extremo, corto, alto y con llantas de 37 pulgadas ----------
{
  const ej = (x, z) => [[x, z], [x, -z], [-x, z], [-x, -z]];
  const VITARA = { L: 3.62, W: 1.63, H: 1.665, max: 31, acc: 11, grip: 9, mass: 0.72, tall: 1.2, ruedas: ej(1.1, 0.7),
    man: { agarre: 0.75, giro: 1.12, volante: 1.1, inercia: 0.8, freno: 0.9, rolido: 2.2, resorte: 0.75, rebota: 0.8, subida: 0.2, traccion: 0.5, peso: 0.06, cg: 0.38, r: 0.344, bajo: 0.34 } };
  const EXTREMO = { L: 3.74, W: 1.82, H: 1.93, max: 26, acc: 12.5, grip: 9, mass: 1.02, tall: 1.2, ruedas: ej(1.1, 0.77),
    man: { agarre: 0.6, giro: 0.94, volante: 0.72, inercia: 1.05, freno: 0.62, rolido: 4, resorte: 0.38, comprime: 0.75, rebota: 0.75, subida: 0.34, traccion: 1, peso: -0.04, cg: 0.48, r: 0.47, bajo: 0.6 } };
  const arma = (t) => { const p = t.man, h = manejo({ ...t, grip: t.grip * p.agarre }); h.brakeK *= p.freno; return specDe(t, h, t.ruedas); };
  const res = {};
  for (const [n, t] of [['Vitara', VITARA], ['Vitara extremo', EXTREMO]]) {
    const s = arma(t), k = (gas = 0, dir = 0, freno = false) => ({ gas, dir, freno, max: t.max, acc: t.acc });
    const en = (env, x = 0, y = 0, z = 0, h = 0, v = 0) => { const f = new FisicaCarro(R, env, s); f.poner(x, y, z, h, Math.cos(h) * v, Math.sin(h) * v); return f; };
    const lad = (f) => Math.acos(Math.max(-1, Math.min(1, f.up))) * 57.3;
    const q = en(plano()); corre(q, 3, k(0, 0, true)); ok(`${n}: quieto`, Math.abs(q.pos.y) < 0.03 && q.up > 0.9995 && kmh(q) < 0.1, `y ${q.pos.y.toFixed(3)}, ruedas a ${q.ruedas[0].hub.toFixed(3)} y ${q.ruedas[2].hub.toFixed(3)}, radio ${s.r}`);
    const a = en(plano()); const a60 = corre(a, 20, k(1), () => kmh(a) < 60); corre(a, 25, k(1));
    const b = en(plano(), 0, 0, 0, 0, 14); corre(b, 9, k(-1), () => b.vel.x > 0.3);
    const u = en(plano(), 0, 0, 0, 0, 4); let uz = 0; corre(u, 9, () => k(kmh(u) < 14 ? 0.5 : 0, 1), () => { uz = Math.max(uz, Math.abs(u.pos.z)); });
    const e = en(plano(), 0, 0, 0, 0, 14); let g = 0, la = 0; corre(e, 4, () => k(kmh(e) < 50 ? 0.6 : 0, 1), (T) => { la = Math.max(la, lad(e)); if (T > 1.5) g = Math.max(g, (Math.abs(e.yawRate) * kmh(e)) / 3.6 / 9.81); });
    res[n] = { a60, max: kmh(a), frena: b.pos.x, uz, g, la };
    console.log(`info  ${n}: 0 a 60 en ${a60.toFixed(1)} s, máxima ${kmh(a).toFixed(0)}, frena de 50 en ${b.pos.x.toFixed(1)} m, vuelta en U de ${uz.toFixed(1)} m, curva ${g.toFixed(2)} g, se ladea ${la.toFixed(1)}°`);
    // no se vuelca solo: a fondo a toda velocidad, zigzagueando a varios ritmos, con freno de mano y frenando en curva
    let peor = 0, cual = ''; const ve = (f, c) => { if (lad(f) > peor) { peor = lad(f); cual = c; } };
    for (const v of [8, 14, 20, t.max]) { const f = en(plano(), 0, 0, 0, 0, v); corre(f, 5, k(1, 1), () => ve(f, `a fondo a ${(v * 3.6).toFixed(0)}`)); }
    for (const w of [1.5, 2.5, 4, 6]) { const f = en(plano(), 0, 0, 0, 0, t.max * 0.95); corre(f, 8, (T) => k(1, Math.sin(T * w) > 0 ? 1 : -1), () => ve(f, `zigzag ${w}`)); }
    for (const v of [12, 20, t.max]) { const f = en(plano(), 0, 0, 0, 0, v); corre(f, 4, (T) => k(0, T < 2 ? 1 : -1, true), () => ve(f, 'freno de mano')); const j = en(plano(), 0, 0, 0, 0, v); corre(j, 4, k(-1, 1), () => ve(j, 'frenando en curva')); }
    { let r = 7; const az = () => ((r = (r * 16807) % 2147483647) / 2147483647); let G1 = 1, D1 = 0, M1 = false, tt = 0; const f = en(plano()); corre(f, 240, (T) => { if (T > tt) { tt = T + 0.15 + az() * 1.2; G1 = az() < 0.65 ? 1 : az() < 0.6 ? -1 : 0; D1 = Math.round(az() * 2 - 1 + (az() - 0.5)); D1 = Math.max(-1, Math.min(1, D1)); M1 = az() < 0.12; } return k(G1, D1, M1); }, () => ve(f, 'cuatro minutos al azar')); }
    ok(`${n}: no se vuelca solo`, peor < 25, `lo más ladeado ${peor.toFixed(0)}° (${cual})`);
    // bordillo de 18 cm de frente y sesgado, y doblando sobre él
    let ob = true, tx = ''; for (const [v, h] of [[5, 0.3], [15, 0.3], [t.max, 0.3], [12, 1.1], [20, 1.1]]) { const f = en(plano({ piso: (x) => (x > 15 ? 0.18 : 0) }), 0, 0, 0, h, v); let m = 0; corre(f, 6, k(0.4, 0), () => { m = Math.max(m, lad(f)); }); const bien = m < 25 && f.up > 0.99 && f.pos.x > 15 && Math.abs(f.pos.y - 0.18) < 0.07; ob = ob && bien; tx += ` ${(v * 3.6).toFixed(0)}/${(h * 57).toFixed(0)}°:${m.toFixed(0)}°`; }
    ok(`${n}: bordillos`, ob, `lo más ladeado${tx}`);
    // terreno con lomas de lado y lado (llantas cruzadas), ladera de 25°, cuesta de 45 %
    const lom = plano({ heightAt: (x, z) => (x > 10 ? 0.35 * Math.sin(x * 0.7) * Math.sin(z * 0.35 + 0.8) : 0) }), lo = en(lom, 0, 0, 0, 0, 7); let ml = 0; corre(lo, 12, () => k(kmh(lo) < 32 ? 0.7 : 0), () => { ml = Math.max(ml, lad(lo)); }); ok(`${n}: lomas`, ml < 40 && lo.up > 0.85 && lo.pos.x > 60, `avanza ${lo.pos.x.toFixed(0)} m, lo más ladeado ${ml.toFixed(0)}°`);
    const ld = plano({ heightAt: (x, z) => Math.max(0, Math.min(1, x / 30)) * z * Math.tan(25 / 57.3) }), l = en(ld, 0, 0, 0, 0, 8); corre(l, 8, () => k(kmh(l) < 30 ? 0.5 : 0, Math.max(-1, Math.min(1, -l.heading * 3)))); ok(`${n}: ladera de 25°`, l.up > 0.85 && l.pos.x > 35, `de lado ${lad(l).toFixed(0)}°`);
    const cu = en(plano({ heightAt: (x) => Math.max(0, Math.min(25, (x - 10) * 0.45)) })); corre(cu, 20, k(1), () => cu.pos.x < 60); ok(`${n}: cuesta de 45 %`, cu.pos.x >= 60 && cu.pos.y > 20, `llega a ${cu.pos.x.toFixed(0)} m, ${kmh(cu).toFixed(0)} km/h`);
    // caída de 1,5 m desde una plataforma: cae sobre las llantas y se queda de pie
    const ca = en(plano({ heightAt: (x) => (x < 20 ? 1.5 : x < 25 ? 1.5 - (x - 20) * 0.3 : 0) }), 0, 1.5, 0, 0, 17); let mc = 0; corre(ca, 5, k(0.2), () => { mc = Math.max(mc, lad(ca)); }); ok(`${n}: salto`, ca.up > 0.99 && mc < 50, `lo más ladeado ${mc.toFixed(0)}°`);
    // rampa y puente
    const S = []; for (let x = 0; x <= 240; x += 3) { const kk = (w) => { w = Math.max(0, Math.min(1, w)); return w * w * (3 - 2 * w); }; const y = 6.5 * Math.min(kk(x / 55), kk((240 - x) / 55)); S.push({ x, y, z: 0, tx: 1, tz: 0, alto: y, col: false }); }
    const f = en(plano({ vias: () => [{ id: 1, tunel: false, w: 9.8, hw: 5.7, S }], capa: (f) => (f.pos.y > 1.2 ? 'alto' : 'suelo') }), -20, 0, 0, 0, 10); let y = 0; corre(f, 30, k(0.5), () => { y = Math.max(y, f.pos.y); return f.pos.x < 255; }); ok(`${n}: puente`, y > 6.4 && y < 7.3 && f.pos.x > 250 && f.pos.y < 0.3, `sube a ${y.toFixed(2)} y baja a ${f.pos.y.toFixed(2)}`);
    // pared
    const pa = en(plano({ muros: (x, z, r, f) => { f(30, -20, 30, 0); f(30, 0, 30, 20); } }), 0, 0, 0, 0.3, 20); let mx = 0; corre(pa, 4, k(0.2), () => { mx = Math.max(mx, pa.pos.x); }); ok(`${n}: pared`, mx < 29.2 && pa.up > 0.9, `llega a ${mx.toFixed(1)} de 30, de pie ${pa.up.toFixed(2)}`);
  }
  const v = res.Vitara, x = res['Vitara extremo'];
  ok('los dos Vitara manejan distinto', x.la > v.la * 1.2 && x.g < v.g * 0.95 && x.max < v.max - 10 && x.frena > v.frena * 1.1 && x.uz > v.uz * 1.05, `se ladea ${v.la.toFixed(1)}° y ${x.la.toFixed(1)}°, ${v.g.toFixed(2)} y ${x.g.toFixed(2)} g, U de ${v.uz.toFixed(1)} y ${x.uz.toFixed(1)} m`);
}
{ // tiempo: 300 paredes, 12 carros
  const mu = []; for (let i = 0; i < 300; i++) { const a = i * 2.4, d = 12 + (i % 60); mu.push([Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * d + 6, Math.sin(a) * d + 2]); }
  const f = nuevo(plano({ muros: (x, z, r, g) => mu.forEach((m) => g(m[0], m[1], m[2], m[3])) })); const os = Array.from({ length: 12 }, (_, i) => ({ id: i, x: 100 + i * 6, y: 0, z: 0, h: 0, vx: 3, vz: 0, L: 4.4, W: 1.8, H: 1.5, masa: 1 }));
  let s = 0, n = 0, mx = 0; corre(f, 10, (t) => { f.ponerOtros(os); return c(0.3, 1); }, (t) => { if (t > 1) { s += f.ms; n++; mx = Math.max(mx, f.ms); } }); console.log(`info  tiempo de física por cuadro: ${(s / n).toFixed(3)} ms de promedio, ${mx.toFixed(2)} el peor, ${f.nCol} piezas`); }
console.log(mal ? `${mal} mal` : 'todo bien'); process.exit(mal ? 1 : 0);
