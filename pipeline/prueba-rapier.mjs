// Prueba en Node de la física de Rapier (src/rapierfisica.js), sin navegador: reposo, aceleración, frenado, curva,
// choque, vuelco, cuesta, paso a desnivel y cuánto tarda cada paso.  node pipeline/prueba-rapier.mjs [ruta de rapier]
import { pathToFileURL } from 'node:url';
const mod = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : '@dimforge/rapier3d-compat');
const R = mod.default || mod;
await R.init();
const { FisicaCarro } = await import('../src/rapierfisica.js');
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
  ok('freno desde 100', f.pos.x - x > 20 && f.pos.x - x < 45, `${v.toFixed(0)} km/h a 0 en ${(f.pos.x - x).toFixed(1)} m`); }
for (const v of [8, 14, 22, 32]) { const f = nuevo(plano(), 0, 0, 0, 0, v); let roll = 0, lat = 0, sl = 0;
  corre(f, 4, (t) => c(0.35, 1), (t) => { roll = Math.max(roll, Math.acos(Math.min(1, f.up))); if (t > 1) { lat = Math.max(lat, Math.abs(f.yawRate) * kmh(f) / 3.6); sl = Math.max(sl, f.slip); } });
  ok(`curva a fondo a ${(v * 3.6).toFixed(0)}`, f.up > 0.95 && f.enPiso >= 2, `se inclina ${(roll * 57.3).toFixed(1)}°, ${(Math.abs(f.yawRate) * kmh(f) / 3.6 / 9.81).toFixed(2)} g al final, cruzado ${sl.toFixed(1)} m/s, termina a ${kmh(f).toFixed(0)} km/h con giro ${f.yawRate.toFixed(2)}`); }
{ const f = nuevo(plano(), 0, 0, 0, 0, 22); let sl = 0; corre(f, 1.2, c(0, 1, true), () => { sl = Math.max(sl, f.slip); }); const h = f.heading; corre(f, 3, c(0.5, 0));
  ok('freno de mano', sl > 4 && f.up > 0.9, `cruzado ${sl.toFixed(1)} m/s, giró ${(h * 57.3).toFixed(0)}°, después cruzado ${f.slip.toFixed(1)}`); }
{ const muros = (x, z, r, f) => { f(30, -20, 30, 0); f(30, 0, 30, 20); };
  for (const [v, h] of [[14, 0], [30, 0], [42, 0], [20, 0.5]]) { const f = nuevo(plano({ muros }), 0, 0, 0, h, v); let g = 0, mx = 0; corre(f, 4, c(), () => { for (const q of f.golpes) g = Math.max(g, q.dv); mx = Math.max(mx, f.pos.x); });
    ok(`pared a ${(v * 3.6).toFixed(0)}${h ? ' en ángulo' : ''}`, mx < 29 && g > 3, `golpe ${(g * 3.6).toFixed(0)} km/h, llegó a ${mx.toFixed(1)} de 30, queda de pie ${f.up.toFixed(2)}`); } }
{ // rampa de un solo lado: el carro se vuelca
  const env = plano({ heightAt: (x, z) => (x > 20 && x < 35 && z > 0 ? Math.min(2.6, (x - 20) * 0.26) : 0) }); const f = nuevo(env, 0, 0, 0.9, 0, 26); let m = 1; corre(f, 6, c(0.3), () => { m = Math.min(m, f.up); });
  console.log(`info  rampa de un lado: lo más ladeado ${(Math.acos(m) * 57.3).toFixed(0)}°, termina ${f.up > 0.7 ? 'de pie' : 'volcado'}`);
  f.enderezar(0); corre(f, 1.5, c(0, 0, true)); ok('enderezar', f.up > 0.99, f.up.toFixed(3)); }
{ // cuesta de 30 %
  const env = plano({ heightAt: (x) => Math.max(0, x) * 0.3 }); const f = nuevo(env, 30, 9, 0, 0); corre(f, 1, c(0, 0, true)); const x0 = f.pos.x; corre(f, 5, c(0, 0, true));
  ok('estacionado en cuesta', Math.abs(f.pos.x - x0) < 0.1, `se corre ${(f.pos.x - x0).toFixed(3)} m en 5 s`);
  corre(f, 3, c(1)); ok('sube la cuesta', f.pos.x > 40, `${kmh(f).toFixed(0)} km/h en 3 s`);
  const g = nuevo(env, 30, 9, 0, Math.PI); corre(g, 3, c()); ok('baja suelto', kmh(g) > 10, `${kmh(g).toFixed(0)} km/h en 3 s sin acelerar`); }
{ // bordillo de 18 cm
  const env = plano({ piso: (x) => (x > 15 ? 0.18 : 0) }); for (const v of [5, 15, 28]) { const f = nuevo(env, 0, 0, 0, 0.3, v); let y = 0; corre(f, 4, c(0.1), () => { y = Math.max(y, f.pos.y); }); ok(`bordillo a ${(v * 3.6).toFixed(0)}`, f.up > 0.99 && Math.abs(f.pos.y - 0.18) < 0.06, `salta hasta ${y.toFixed(2)} m, queda a ${f.pos.y.toFixed(2)}`); } }
{ // puente de 6.5 m con rampas de 55 m, en curva suave
  const S = []; for (let s = 0; s <= 240; s += 3) { const k = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }; const y = 6.5 * Math.min(k(s / 55), k((240 - s) / 55)); S.push({ x: s, y, z: 0, tx: 1, tz: 0, alto: y, col: y > 3 && s % 18 === 0 }); }
  const via = { id: 1, tunel: false, w: 9.8, hw: 5.7, S }; const env = plano({ vias: () => [via], capa: (f) => (f.pos.y > 1.2 ? 'alto' : 'suelo') });
  const f = nuevo(env, -20, 0, 0, 0, 10); let y = 0; corre(f, 30, c(0.4), () => { y = Math.max(y, f.pos.y); return f.pos.x < 255; });
  ok('paso a desnivel', y > 6.4 && y < 7.2 && f.pos.x > 250 && f.pos.y < 0.3, `sube a ${y.toFixed(2)} m y baja a ${f.pos.y.toFixed(2)}`);
  for (const [v, h] of [[17, 0.35], [30, 0.6]]) { const g = nuevo(env, 90, 6.5, 0, h, v); let m = 9; corre(g, 5, c(), () => { m = Math.min(m, g.pos.y); }); console.log(`info  baranda del puente a ${(v * 3.6).toFixed(0)} km/h y ${(h * 57).toFixed(0)}°: ${m < 5 ? 'la salta y cae' : 'lo aguanta'}, de pie ${g.up.toFixed(2)}, z ${g.pos.z.toFixed(1)}`); }
  const g = nuevo(env, 120, 0, -25, Math.PI / 2 + 0.2, 12); corre(g, 4, c(0.3)); console.log(`info  por debajo del puente: z ${g.pos.z.toFixed(1)}, y ${g.pos.y.toFixed(2)}`); }
{ // un carro parado y uno que viene
  const o = { id: 7, x: 30, y: 0, z: 0.4, h: 0.3, vx: 0, vz: 0, L: 4.4, W: 1.8, H: 1.5, masa: 1 }; const f = nuevo(plano(), 0, 0, 0, 0, 17); let g = 0;
  corre(f, 5, () => { f.ponerOtros([o]); return c(); }, () => { const e = f.otros.get(7); if (e.suelto) { const p = e.b.translation(); o.x = p.x; o.z = p.z; } for (const q of f.golpes) g = Math.max(g, q.dv); });
  ok('choca un carro parado', o.x > 31 && g > 3 && !f.otros.get(7).suelto, `lo empuja ${(o.x - 30).toFixed(1)} m, golpe ${(g * 3.6).toFixed(0)} km/h, el mío queda a ${kmh(f).toFixed(0)}`); }
{ // tiempo: 300 paredes, 12 carros
  const mu = []; for (let i = 0; i < 300; i++) { const a = i * 2.4, d = 12 + (i % 60); mu.push([Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * d + 6, Math.sin(a) * d + 2]); }
  const f = nuevo(plano({ muros: (x, z, r, g) => mu.forEach((m) => g(m[0], m[1], m[2], m[3])) })); const os = Array.from({ length: 12 }, (_, i) => ({ id: i, x: 100 + i * 6, y: 0, z: 0, h: 0, vx: 3, vz: 0, L: 4.4, W: 1.8, H: 1.5, masa: 1 }));
  let s = 0, n = 0, mx = 0; corre(f, 10, (t) => { f.ponerOtros(os); return c(0.3, 1); }, (t) => { if (t > 1) { s += f.ms; n++; mx = Math.max(mx, f.ms); } }); console.log(`info  tiempo de física por cuadro: ${(s / n).toFixed(3)} ms de promedio, ${mx.toFixed(2)} el peor, ${f.nCol} piezas`); }
console.log(mal ? `${mal} mal` : 'todo bien'); process.exit(mal ? 1 : 0);
