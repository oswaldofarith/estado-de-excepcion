// El antes y el ahora de «más mototaxis» en Chromium sin pantalla: en cada sitio, dos minutos de tráfico de verdad y
// luego cómo se ve el juego (a la altura de la calle y desde arriba), cuántas hay y lo que cuesta dibujarlo.
// Uso (con el juego servido en http://localhost:4173/): PARTE=<pc|tel> node pipeline/shots-mas-mototaxis.mjs capturas
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/', size = process.env.PARTE || 'tel';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const sizes = {
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  tel: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  medio: { viewport: { width: 800, height: 500 }, deviceScaleFactor: 1 }, // manejar en computadora: más chica, que sin tarjeta gráfica va muy despacio
};
async function open(size, q) {
  const ctx = await browser.newContext(sizes[size]);
  // la máquina de pruebas tiene pocos núcleos y el juego la tomaría por un teléfono: aquí va como una computadora normal
  if (size === 'pc') await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '?' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
  await page.click('#play');
  await page.waitForTimeout(3000);
  return { ctx, page, errors };
}
const SITIOS = [['suburbio', -2813, -72], ['guasmo', -1357, 6807], ['bastion', -9090, -9386], ['duran', 4973, -1207], ['pascuales', -5588, -12671], ['trinitaria', -4440, 5164]];
let fails = 0; const res = [];
for (const [id, x, z] of SITIOS) {
  const { ctx, page, errors } = await open(size, `hora=11&en=${x},${z}`);
  // dos minutos de tráfico, al ritmo de un teléfono que va bien (aquí, sin tarjeta gráfica, el juego bajaría la cantidad de carros)
  const r = await page.evaluate(async () => {
    const g = window.__gye, T = g.traffic, p = g.player, r = { n: 0, hay: 0, seVen: 0, conUna: 0 };
    T.adapt = () => {}; T.scale = 1;
    for (let k = 0; k < 3600; k++) {
      T.update(1 / 30, p);
      if (k % 15 === 0) { const M = T.vehicles.filter((v) => v.type === 'mototaxi' && v.driver === 'ai'), c = M.filter((v) => Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 60).length; r.n++; r.hay += M.length; r.seVen += c; if (c) r.conUna++; }
      if (k % 60 === 0) await new Promise((q) => setTimeout(q, 0));
    }
    return { hay: +(r.hay / r.n).toFixed(1), seVen: +(r.seVen / r.n).toFixed(2), conUna: +(r.conUna / r.n).toFixed(2), carros: T.vehicles.filter((v) => v.driver === 'ai').length };
  });
  const mide = () => page.evaluate(async () => {
    const g = window.__gye, T = g.traffic, i = g.renderer.info; let n = 0, calls = 0, tri = 0, run = true, t0 = performance.now();
    const tick = () => { n++; calls += i.render.calls; tri += i.render.triangles; if (run) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); await new Promise((q) => setTimeout(q, 8000)); run = false;
    return { fps: +((n * 1000) / (performance.now() - t0)).toFixed(1), llamadas: Math.round(calls / n), triangulos: Math.round(tri / n), motos: T.vehicles.filter((v) => v.type === 'mototaxi').length, conDetalle: T.vehicles.filter((v) => v.type === 'mototaxi' && v.mesh.userData.body.userData.nivel === 0).length };
  });
  // desde arriba
  await page.waitForTimeout(4000);
  r.arriba = await mide();
  await page.screenshot({ path: `${out}/${id}-${size}-arriba.png`, timeout: 90000 }).catch(() => console.log('sin captura', id));
  // a la altura de la calle, mirando a la mototaxi más cercana (a menos de 70 m) o, si no hay, hacia donde hay más tráfico
  await page.evaluate(async () => {
    const g = window.__gye, T = g.traffic, p = g.player, S = [];
    for (const v of T.vehicles) if (v.driver === 'ai') { const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); if (d < 120) S.push(Math.atan2(v.pos.z - p.pos.z, v.pos.x - p.pos.x)); }
    let m = p.heading, best = -1; for (const a of S) { const n = S.filter((b) => Math.cos(a - b) > 0.8).length; if (n > best) { best = n; m = a; } }
    let md = 70; for (const v of T.vehicles) if (v.type === 'mototaxi') { const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z); if (d < md) { md = d; m = Math.atan2(v.pos.z - p.pos.z, v.pos.x - p.pos.x); } }
    p.heading = m; g.setView(true); for (let i = 0; i < 300 && !(g.lowView > 0.99); i++) await new Promise((q) => setTimeout(q, 100));
  });
  await page.waitForTimeout(4000);
  r.calle = await mide();
  await page.screenshot({ path: `${out}/${id}-${size}-calle.png`, timeout: 90000 }).catch(() => console.log('sin captura', id));
  r.sitio = id; r.errores = errors.length; res.push(r);
  if (errors.length) { fails++; console.log('FALLA', id, errors.slice(0, 3).join(' | ')); }
  console.log(JSON.stringify(r));
  await ctx.close();
}
fs.writeFileSync(`${out}/${size}.json`, JSON.stringify(res));
await browser.close();
process.exit(fails ? 1 : 0);
