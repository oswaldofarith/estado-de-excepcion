// Prueba en Chromium sin pantalla de los carros que rodean a uno parado (src/esquiva.js), con el juego completo (edificios,
// gente, buses). Se deja un carro en el carril, llegan otros por detrás y se cuenta cuántos siguieron, cuánto trabaja el
// tráfico por cuadro y se guarda la escena cuadro a cuadro (para el video de antes y ahora).
// Uso (con el juego servido en http://localhost:4173/): ESCENA=<avenida|barrio|doble|curva|puente> MODO=<antes|ahora> EQUIPO=<pc|tel> node pipeline/shots-esquivar.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', base = process.env.BASE || 'http://localhost:4173/';
const ESCENA = process.env.ESCENA || 'avenida', MODO = process.env.MODO || 'ahora', EQUIPO = process.env.EQUIPO || 'pc';
const nombre = `${ESCENA}-${EQUIPO}-${MODO}`, FILM = `${out}/film-${nombre}`;
fs.mkdirSync(FILM, { recursive: true });
const ESCENAS = {
  avenida: { en: [-2669, -2116], tipo: 'el tuyo' }, // Víctor Emilio Estrada, Urdesa
  barrio: { en: [-5850, -4201], tipo: 'accidentado' }, // Calle 18
  doble: { en: [-3792, -4257], tipo: 'de otra persona' }, // Calle 14, de doble vía
  curva: { en: [-1056, -6385], tipo: 'de otra persona' }, // Pasaje 3 NE
  puente: { en: [-183, -5142], tipo: 'accidentado' }, // Avenida de las Américas
};
const E = ESCENAS[ESCENA], report = [];
let fails = 0;
const di = (l) => { console.log(l); report.push(l); };
const check = (n, ok, x = '') => { if (!ok) fails++; di(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(EQUIPO === 'tel' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 540 } });
const page = await ctx.newPage(), errors = [];
page.setDefaultTimeout(600000);
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// el reloj del juego lo mueve la prueba: cada cuadro dura siempre lo mismo, vaya como vaya la máquina; y el azar se repite
await page.addInitScript(() => {
  let s = 20261229;
  Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [], t = 0;
  window.__manual = false;
  window.requestAnimationFrame = (f) => (window.__manual ? cola.push(f) : raf((n) => { t = n; f(n); }));
  window.__paso = (ms) => { t += ms; const c = cola; cola = []; for (const f of c) f(t); };
});
await page.goto(`${base}?hora=11&en=${E.en}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 300000 });
await page.click('#play');
await page.waitForTimeout(4000);
await page.evaluate(() => { window.__manual = true; });
await page.waitForTimeout(1500);

const prep = await page.evaluate(({ E, MODO }) => {
  const g = window.__gye, T = g.traffic, P = g.player, Car = g.ownCar.constructor;
  T.esquiva.apagada = MODO === 'antes';
  g.look.__render = g.look.render.bind(g.look); g.look.render = () => {}; // solo se dibuja cuando se captura
  const [X, Z] = E.en, ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  // la calle más cercana al punto, desde las que ya recorre el tráfico
  const visto = new Set(), cola = T.vehicles.filter((v) => v.ai && v.ai.edge).map((v) => v.ai.edge);
  let m = null, md = 1e9;
  while (cola.length && visto.size < 9000) {
    const e = cola.shift(); if (!e || visto.has(e)) continue; visto.add(e);
    const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((X - e.a.x) * dx + (Z - e.a.z) * dz) / l2));
    const d = Math.hypot(e.a.x + dx * u - X, e.a.z + dz * u - Z);
    if (e.drive && !e.steps && e.t !== 'service' && d < md) { md = d; m = e; }
    for (const n of [e.a, e.b]) if (Math.hypot(n.x - X, n.z - Z) < 700) for (const o of n.edges) if (!visto.has(o)) cola.push(o);
  }
  if (!m) return { error: 'sin calle' };
  // un tramo derecho de 110 m hacia atrás y 60 hacia adelante
  const une = (n0, n1, e, atras, largo) => {
    const Es = [], Ns = []; let f = n0, t = n1, tot = 0, ed = e;
    while (tot < largo) {
      const din = Math.atan2(t.z - f.z, t.x - f.x); let b = null, bd = 1;
      for (const o of t.edges) { if (o === ed || !o.drive || o.steps || o.t === 'service' || (o.oneway && (atras ? o.b !== t : o.a !== t))) continue; const n = o.a === t ? o.b : o.a, d = Math.abs(ang(din, Math.atan2(n.z - t.z, n.x - t.x))); if (d < bd) { bd = d; b = o; } }
      if (!b) break;
      const n = b.a === t ? b.b : b.a; Es.push(b); Ns.push(n); tot += Math.hypot(n.x - t.x, n.z - t.z); f = t; t = n; ed = b;
    }
    return [Es, Ns];
  };
  const [ea, na] = une(m.b, m.a, m, true, 130), [ed, nd] = une(m.a, m.b, m, false, 130);
  const Es = [...ea.reverse(), m, ...ed], N = [...na.reverse(), m.a, m.b, ...nd], S = [0];
  for (let i = 0; i < Es.length; i++) S.push(S[i] + Math.hypot(N[i + 1].x - N[i].x, N[i + 1].z - N[i].z));
  const lane = (e) => (e.oneway ? 0 : Math.max(1.6, e.w * 0.25));
  const en = (s, lat) => { let i = 0; while (i < Es.length - 1 && s > S[i + 1]) i++; const a = N[i], b = N[i + 1], l = S[i + 1] - S[i] || 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, u = s - S[i], k = lat ?? lane(Es[i]); return { x: a.x + tx * u - tz * k, z: a.z + tz * u + tx * k, h: Math.atan2(tz, tx), i }; };
  const im = Es.indexOf(m), so = S[im] + ((X - m.a.x) * (m.b.x - m.a.x) + (Z - m.a.z) * (m.b.z - m.a.z)) / (S[im + 1] - S[im] || 1), q = en(so);
  const quita = (x, z, r) => { for (const v of [...T.vehicles]) if (v !== P.vehicle && v !== g.ownCar && Math.hypot(v.pos.x - x, v.pos.z - z) < r) T.removeVehicle(v); };
  quita(q.x, q.z, 40);
  // el obstáculo
  let o;
  if (E.tipo === 'el tuyo') { o = g.ownCar; o.pos.x = q.x; o.pos.z = q.z; o.heading = q.h; o.vel.x = o.vel.z = 0; }
  else { o = new Car(T.world, 'sedan', q.x, q.z, q.h + (E.tipo === 'accidentado' ? 0.35 : 0)); T.addVehicle(o); if (E.tipo === 'accidentado') for (const k of [1, 2]) g.damage.apply(o, { imp: 15, x: o.pos.x + Math.cos(o.heading) * 2.2, z: o.pos.z + Math.sin(o.heading) * 2.2, nx: -Math.cos(o.heading), nz: -Math.sin(o.heading) }, true); }
  const adentro = P.vehicle === o; if (!adentro && P.vehicle) { P.vehicle.driver = null; P.vehicle = null; }
  o.own = true; o.driver = adentro ? 'player' : null; o.dead = E.tipo === 'accidentado' || o.dead;
  if (T.world.elev) for (const [p] of T.world.elev.near(q.x, q.z) || []) { const r = T.world.elev.project(p, q.x, q.z); if (r && p.kind === 'o' && Math.abs(r.lat) < 3) o.el = p; }
  o.sync();
  const W = m.w, lado = en(so, W / 2 + 2.6);
  if (!adentro) { P.pos.x = lado.x; P.pos.z = lado.z; }
  P.heading = q.h - Math.PI / 2;
  const TIPOS = ['sedan', 'taxi', 'compact', 'pickup', 'suv', 'sedan', 'taxi'].filter((k) => g.CAR_TYPES[k]);
  const A = (window.__A = { o, q, suyos: [], ms: [], t: 0, sig: 0, pasaron: 0, choques: 0, golpes: [] });
  const u0 = T.update.bind(T);
  // lo que gasta de más rodear: vigilar, mirar la curva y armar la maniobra
  A.esq = 0; for (const k of ['cuadro', 'curva', 'busca']) { const f = T.esquiva[k].bind(T.esquiva); T.esquiva[k] = (...a) => { const t = performance.now(); let x; if (k === 'busca') { const s = T.esquiva.cuenta.planes; x = f(...a); if (T.esquiva.cuenta.planes > s) A.plan = Math.max(A.plan || 0, performance.now() - t); } else x = f(...a); A.esq += performance.now() - t; return x; }; }
  T.update = (dt, p) => {
    if (A.t >= A.sig && A.suyos.length < 7) {
      const s = Math.max(3, so - 105), k = en(s);
      if (!T.vehicles.some((v) => Math.hypot(v.pos.x - k.x, v.pos.z - k.z) < 14)) {
        const v = new Car(T.world, TIPOS[A.suyos.length % TIPOS.length], k.x, k.z, k.h);
        v.driver = 'ai'; v.keep = true; v.ai = { from: N[k.i], to: N[k.i + 1], edge: Es[k.i], lane: lane(Es[k.i]), speed: 7, stuck: 0, cola: Es.slice(k.i + 1) };
        T.pickNext(v); T.addVehicle(v); v.sync(); const b0 = v.bump; v.bump = function (imp, ...r) { if (imp > 0.5 && A.golpes.length < 20) A.golpes.push([A.t.toFixed(1), v.type, +imp.toFixed(1), !!(v.ai && v.ai.esq), Math.round(Math.hypot(v.pos.x - q.x, v.pos.z - q.z))]); return b0.call(this, imp, ...r); };
        A.suyos.push(v); A.sig = A.t + 3.2;
      }
    }
    const t0 = performance.now(); u0(dt, p); A.ms.push(performance.now() - t0); A.t += dt;
    for (const v of A.suyos) if (!v.listo && (v.pos.x - q.x) * Math.cos(q.h) + (v.pos.z - q.z) * Math.sin(q.h) > 12) { v.listo = A.t; A.pasaron++; v.keep = false; }
  };
  // la cámara del video: alta, por detrás y de costado
  const cam = g.camera.clone(), tel = g.renderer.domElement.width < g.renderer.domElement.height;
  const fx = Math.cos(q.h), fz = Math.sin(q.h), y = o.y || 0;
  cam.fov = tel ? 60 : 42; cam.near = 1; cam.updateProjectionMatrix();
  cam.position.set(q.x - fx * 24 + fz * 13, y + 31, q.z - fz * 24 - fx * 13); cam.lookAt(q.x - fx * 3, y, q.z - fz * 3);
  A.foto = () => { g.renderer.render(g.scene, cam); return g.renderer.domElement.toDataURL('image/jpeg', 0.8); };
  return { calle: m.name || '', ancho: W, tramos: Es.length, largo: S[S.length - 1], obstaculo: E.tipo, cars: T.maxCars };
}, { E, MODO });
di(`${nombre}: ${JSON.stringify(prep)}`);
if (prep.error) process.exit(1);

// 48 segundos de juego; se fotografía un cuadro de cada tres desde que llega el primero
const SEG = +process.env.SEG || 48, DT = 50, film = EQUIPO === 'pc' && ['avenida', 'barrio'].includes(ESCENA);
let nf = 0;
for (let k = 0; k < (SEG * 1000) / DT; k += 3) {
  const url = await page.evaluate(({ DT, foto }) => { for (let i = 0; i < 3; i++) window.__paso(DT); return foto ? window.__A.foto() : null; }, { DT, foto: film ? k * DT > 7000 : k % 180 === 0 && k > 0 });
  if (url) fs.writeFileSync(`${FILM}/${String(nf++).padStart(4, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
}
const r = await page.evaluate(() => { const A = window.__A, m = A.ms.slice(60).sort((a, b) => a - b); return { patrullas: window.__gye.traffic.vehicles.filter((v) => v.driver === 'police' && v.mode === 'cruise' && (v.quieto || 0) > 12 && Math.hypot(v.pos.x - A.o.pos.x, v.pos.z - A.o.pos.z) < 35).length, llegaron: A.suyos.length, pasaron: A.pasaron, golpes: A.golpes, esq: A.esq / A.ms.length, plan: A.plan || 0, medio: m.reduce((x, y) => x + y, 0) / m.length, p99: m[Math.floor(m.length * 0.99)], cuenta: window.__gye.traffic.esquiva.cuenta, movido: Math.hypot(A.o.pos.x - A.q.x, A.o.pos.z - A.q.z) }; });
di(`${nombre}: pasaron ${r.pasaron} de ${r.llegaron}; tráfico ${r.medio.toFixed(3)} ms por cuadro (99%: ${r.p99.toFixed(2)}), de eso rodear ${r.esq.toFixed(3)} (la maniobra más cara ${r.plan.toFixed(1)} ms); maniobras ${JSON.stringify(r.cuenta)}; golpes ${JSON.stringify(r.golpes)}; obstáculo movido ${r.movido.toFixed(2)} m`);
di('faltan ' + await page.evaluate(() => { const A = window.__A; return JSON.stringify(A.suyos.filter((v) => !v.listo).map((v) => [v.type, 'x' + Math.round(v.pos.x), 'z' + Math.round(v.pos.z), 'v' + (v.absSpeed || 0).toFixed(1), 'parado ' + (v.ai ? v.ai.stuck : -1).toFixed(0), v.ai && v.ai.blk ? (v.ai.blk.type || 'persona') : 'libre', !!(v.ai && v.ai.esq)])) + ' listos ' + A.suyos.map((v) => v.listo ? v.listo.toFixed(0) : '-').join(' '); }));
if (MODO === 'ahora') {
  check('llegaron carros', r.llegaron >= 4, r.llegaron);
  check('siguen su camino', r.pasaron >= r.llegaron - 2, `${r.pasaron}/${r.llegaron}`);
  // (lejos del obstáculo, en otros cruces, el tráfico de siempre a veces se roza)
  const cerca = r.golpes.filter((g) => g[3] || g[4] < 70);
  check('ninguna patrulla de ronda se queda detrás', r.patrullas === 0, r.patrullas);
  check('sin golpes al rodear', cerca.length === 0, JSON.stringify(cerca));
}
// la pantalla del juego, tal como se ve
await page.evaluate(() => { const g = window.__gye; g.look.render = g.look.__render; for (let i = 0; i < 4; i++) window.__paso(50); });
try { await page.screenshot({ path: `${out}/pantalla-${nombre}.png`, timeout: 90000 }); } catch (e) { di('sin captura de pantalla ' + String(e).split('\n')[0]); }
check('sin errores en la página', errors.length === 0, errors.slice(0, 4).join(' | ').slice(0, 600));
fs.writeFileSync(`${out}/resumen-${nombre}.txt`, report.join('\n') + '\n');
await browser.close();
process.exit(fails ? 1 : 0);
