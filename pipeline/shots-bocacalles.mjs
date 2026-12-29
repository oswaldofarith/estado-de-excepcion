// Prueba en Chromium sin pantalla de las bocacalles (src/bocacalle.js), con el juego completo (edificios, gente, buses,
// tráileres): el tráfico entra y sale solo de la bocacalle durante dos minutos; se cuenta cuánto tiempo pasan detenidos,
// la fila más larga, cuántos pasan y cuánto trabaja el tráfico por cuadro, y se guardan la escena para el video.
// El «antes» es el mismo script contra una copia compilada de main (no hay interruptor en el juego).
// Uso (con el juego servido en BASE): SITIO=<km17|barrio> SUERTE=<n> MODO=<antes|ahora> EQUIPO=<pc|tel> node pipeline/shots-bocacalles.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas', base = process.env.BASE || 'http://localhost:4173/';
const SITIO = process.env.SITIO || 'km17', SUERTE = +(process.env.SUERTE || 1), MODO = process.env.MODO || 'ahora', EQUIPO = process.env.EQUIPO || 'pc';
const nombre = `${SITIO}-${EQUIPO}-s${SUERTE}-${MODO}`, FILM = `${out}/film-${nombre}`;
fs.mkdirSync(FILM, { recursive: true });
const C = { km17: [-7223, -17079], barrio: [1332.4, -11666.6] }[SITIO];
const report = [];
let fails = 0;
const di = (l) => { console.log(l); report.push(l); };
const check = (n, ok, x = '') => { if (!ok) fails++; di(`${ok ? 'ok  ' : 'FALLA'} ${n} ${x}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(EQUIPO === 'tel' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 540 } });
const page = await ctx.newPage(), errors = [];
page.setDefaultTimeout(600000);
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// el reloj del juego lo mueve la prueba, y el azar se repite
await page.addInitScript((n) => {
  let s = 20261229 + n * 7919;
  Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const raf = window.requestAnimationFrame.bind(window);
  let cola = [], t = 0;
  window.__manual = false;
  window.requestAnimationFrame = (f) => (window.__manual ? cola.push(f) : raf((n) => { t = n; f(n); }));
  window.__paso = (ms) => { t += ms; const c = cola; cola = []; for (const f of c) f(t); };
}, SUERTE);
await page.goto(`${base}?hora=11&en=${C}`, { waitUntil: 'load' });
await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 300000 });
await page.click('#play');
await page.waitForTimeout(4000);
await page.evaluate(() => { window.__manual = true; });
await page.waitForTimeout(1500);

const prep = await page.evaluate(({ C, tel }) => {
  const g = window.__gye, T = g.traffic, P = g.player, [X, Z] = C;
  g.look.__render = g.look.render.bind(g.look); g.look.render = () => {}; // solo se dibuja cuando se captura
  // las calles de alrededor, desde las que ya recorre el tráfico
  const visto = new Set(), cola = T.vehicles.filter((v) => v.ai && v.ai.edge).map((v) => v.ai.edge), nodos = new Set();
  while (cola.length && visto.size < 9000) {
    const e = cola.shift(); if (!e || visto.has(e)) continue; visto.add(e);
    for (const n of [e.a, e.b]) { nodos.add(n); if (Math.hypot(n.x - X, n.z - Z) < 700) for (const o of n.edges) if (!visto.has(o)) cola.push(o); }
  }
  const calles = [...visto].filter((e) => e.drive && !e.steps);
  const borde = (x, z) => { let m = 1e9; for (const e of calles) { const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, u = Math.max(0, Math.min(1, ((x - e.a.x) * dx + (z - e.a.z) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(e.a.x + dx * u - x, e.a.z + dz * u - z) - e.w / 2); } return m; };
  let cruce = null, cd = 1e9;
  for (const n of nodos) { const d = Math.hypot(n.x - X, n.z - Z); if (d < cd && n.edges.filter((e) => e.drive).length > 2) { cd = d; cruce = n; } }
  // quien juega mira desde la vereda, y sus carros no estorban
  let lugar = null, mejor = 1e9;
  for (let r = 10; r < 45; r += 2) for (let a = 0; a < 6.28; a += 0.2) { const x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r, b = borde(x, z); if (b > 1.5 && b < 9 && !T.world.blocked(x, z, 0.5) && r < mejor) { mejor = r; lugar = [x, z]; } }
  if (!lugar) return { error: 'sin lugar en la vereda' };
  if (P.vehicle) { const v = P.vehicle; v.driver = null; P.vehicle = null; }
  P.pos.x = lugar[0]; P.pos.z = lugar[1]; P.heading = Math.atan2(X - lugar[0], Z - lugar[1]);
  if (g.ownCar) { g.ownCar.pos.x = X + 90; g.ownCar.pos.z = Z + 90; for (let k = 0; k < 400 && borde(g.ownCar.pos.x, g.ownCar.pos.z) < 4; k++) { g.ownCar.pos.x = X + 60 + Math.cos(k) * k * 0.3; g.ownCar.pos.z = Z + 60 + Math.sin(k) * k * 0.3; } g.ownCar.sync(); }
  const A = (window.__A = { t: 0, k: 0, ms: [], quietos: 0, estac: 0, total: 0, fila: 0, pasaron: 0, tipos: {}, fuertes: 0, caidos: new Set(), linea: [], quienes: [] });
  // el que espera detrás de un carro estacionado (o detrás de quien lo espera) no es cosa de la bocacalle: se cuenta aparte
  const porEstacionado = (v) => { let o = v.ai.blk; for (let k = 0; k < 10 && o; k++) { if (o.t && o.t.L && !o.ai) return true; o = o.ai && o.ai.blk; } return false; };
  const donde = (o) => `${(o.pos.x - X).toFixed(1)},${(o.pos.z - Z).toFixed(1)}`;
  const ficha = (v) => { const b = v.ai.blk, i = b && b.ai ? T.vehicles.indexOf(b) : -1; return `#${T.vehicles.indexOf(v)} ${v.type} ${donde(v)} h${Math.round(v.heading * 57.3)} ${v.ai.edge.t}${v.ai.esq ? ' rodea' : ''} ${v.ai.stuck.toFixed(0)}s por ${b ? (b === P ? 'quien juega' : i >= 0 ? '#' + i : b.type || (T.peds.includes(b) ? 'peatón' : 'otro')) + (b.pos ? ' ' + donde(b) : '') : 'nadie'}`; };
  const tocado = new WeakSet(), u0 = T.update.bind(T);
  T.update = (dt, p) => {
    const t0 = performance.now(); u0(dt, p); A.ms.push(performance.now() - t0); A.t += dt;
    for (const p of T.peds) if (p.down && Math.hypot(p.pos.x - X, p.pos.z - Z) < 80) A.caidos.add(p);
    if (A.k++ % 4) return;
    let q = 0;
    for (const v of T.vehicles) if (v.driver === 'ai' && v.ai) {
      if (!tocado.has(v)) { tocado.add(v); const b = v.bump; v.bump = function (imp, ...r) { if (imp > 3 && Math.hypot(this.pos.x - X, this.pos.z - Z) < 120) A.fuertes += 0.5; return b.call(this, imp, ...r); }; }
      const d = Math.hypot(v.pos.x - X, v.pos.z - Z);
      if (d < 8 && !v._ya) v._ya = 1; else if (d > 20 && v._ya === 1) { v._ya = 2; A.pasaron++; A.tipos[v.type] = (A.tipos[v.type] || 0) + 1; }
      if (d > 120) continue;
      A.total++; if (v.ai.stuck > 5) { if (porEstacionado(v)) A.estac++; else { q++; A.quietos++; } }
    }
    A.fila = Math.max(A.fila, q); if (A.k % 200 === 1) { A.linea.push(q); if (T.vehicles.some((v) => v.driver === 'ai' && v.ai && v.ai.stuck > 5 && Math.hypot(v.pos.x - X, v.pos.z - Z) < 120)) A.quienes.push(`${A.t.toFixed(0)} s: ` + T.vehicles.filter((v) => v.driver === 'ai' && v.ai && v.ai.stuck > 5 && Math.hypot(v.pos.x - X, v.pos.z - Z) < 120).map(ficha).join(' | ')); }
  };
  if (!tel) T.maxCars = 30; // (sin tarjeta gráfica el juego pone los de un equipo lento)
  // la cámara del video: alta, desde el lado de la vereda
  const cam = g.camera.clone(), l = Math.hypot(lugar[0] - X, lugar[1] - Z), ux = (lugar[0] - X) / l, uz = (lugar[1] - Z) / l, y = P.y || P.pos.y || 0;
  cam.fov = tel ? 62 : 46; cam.near = 1; cam.updateProjectionMatrix();
  cam.position.set(X + ux * 30, y + 48, Z + uz * 30); cam.lookAt(X, y, Z);
  A.foto = () => { g.renderer.render(g.scene, cam); return g.renderer.domElement.toDataURL('image/jpeg', 0.82); };
  return { cruce: cruce && cruce.edges.map((e) => [e.name || e.t, e.w, e.oneway ? 'una vía' : 'doble']), lugar, carros: T.maxCars };
}, { C, tel: EQUIPO === 'tel' });
di(`${nombre}: ${JSON.stringify(prep)}`);
if (prep.error) process.exit(1);

// dos minutos de juego; se fotografía uno de cada seis cuadros (el video queda cuatro veces más rápido)
const SEG = +(process.env.SEG || 160), DT = 50, DESDE = 25;
let nf = 0;
for (let k = 0; k < (SEG * 1000) / DT; k += 6) {
  const s = (k * DT) / 1000;
  const url = await page.evaluate(({ DT, foto }) => { for (let i = 0; i < 6; i++) window.__paso(DT); return foto ? window.__A.foto() : null; }, { DT, foto: s > DESDE });
  if (url) fs.writeFileSync(`${FILM}/${String(nf++).padStart(4, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
}
const r = await page.evaluate(() => { const A = window.__A, m = A.ms.slice(60).sort((a, b) => a - b); return { t: A.t, q: (100 * A.quietos) / A.total, est: (100 * A.estac) / A.total, fila: A.fila, pasaron: A.pasaron, tipos: A.tipos, fuertes: A.fuertes, caidos: A.caidos.size, linea: A.linea, quienes: A.quienes, medio: m.reduce((x, y) => x + y, 0) / m.length, p99: m[Math.floor(m.length * 0.99)], mal: window.__gye.traffic.vehicles.filter((v) => !Number.isFinite(v.pos.x + v.pos.z + v.heading)).length }; });
di(`${nombre}: en ${r.t.toFixed(0)} s, detenidos ${r.q.toFixed(1)}% del tiempo (y ${r.est.toFixed(1)}% detrás de un carro estacionado), fila de hasta ${r.fila} (cada 10 s: ${r.linea.join(' ')}), pasaron ${r.pasaron}, golpes fuertes ${r.fuertes}, gente en el piso ${r.caidos}; tráfico ${r.medio.toFixed(3)} ms por cuadro (99%: ${r.p99.toFixed(2)}); ${JSON.stringify(r.tipos)}`);
for (const q of r.quienes) di('  ' + q);
if (MODO === 'ahora') {
  check('pasan carros', r.pasaron >= (SITIO === 'km17' ? 5 : 3), r.pasaron); // (por la calle de barrio pasan pocos)
  check('los estacionados no hacen fila', r.est < 30, `${r.est.toFixed(1)}%`);
  check('no quedan trabados', r.q < 6, `${r.q.toFixed(1)}%`);
  check('posiciones válidas', r.mal === 0, r.mal);
}
// la pantalla del juego, tal como se ve
await page.evaluate(() => { const g = window.__gye; g.look.render = g.look.__render; for (let i = 0; i < 4; i++) window.__paso(50); });
try { await page.screenshot({ path: `${out}/pantalla-${nombre}.png`, timeout: 90000 }); } catch (e) { di('sin captura de pantalla ' + String(e).split('\n')[0]); }
check('sin errores en la página', errors.length === 0, errors.slice(0, 4).join(' | ').slice(0, 600));
fs.writeFileSync(`${out}/resumen-${nombre}.txt`, report.join('\n') + '\n');
await browser.close();
process.exit(fails ? 1 : 0);
