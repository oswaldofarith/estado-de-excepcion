// Capturas del contingente militar del Malecón frente al edificio del Banco del Litoral (custodia.js) en un Chromium sin
// pantalla (WebGL por software), en tamaño de computadora y de teléfono, de día y de noche: revisa que cargue sin errores,
// cuánto dibuja, cómo se ve (a la altura de la calle y desde lo alto), que estén las camionetas militares de verdad y que
// durante unos segundos ningún carro de la IA pase por el carril cerrado.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-custodia.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  { key: 'dia', q: 'en=bancodellitoral&hora=10&lluvia=no' },
  { key: 'tarde', q: 'en=bancodellitoral&hora=17&lluvia=no' },
  { key: 'noche', q: 'en=bancodellitoral&hora=21&lluvia=no' },
];
const solo = (process.env.SOLO || '').split(',').filter(Boolean);
for (const size of sizes) {
  for (const spot of spots) {
    if (solo.length && !solo.includes(spot.key)) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      await page.goto(`${base}?${spot.q}&${size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      // el tráfico: durante ~12 s, cuántos carros de la IA pasan cerca y cuántos se meten al carril cerrado
      const traffic = await page.evaluate(async () => {
        const g = window.__gye, c = (g.world.closures || [])[0];
        if (!c) return { closure: false };
        const ex = c.bx - c.ax, ez = c.bz - c.az, l2 = ex * ex + ez * ez;
        const dist = (x, z) => { const t = Math.max(0, Math.min(1, ((x - c.ax) * ex + (z - c.az) * ez) / l2)); return Math.hypot(x - c.ax - ex * t, z - c.az - ez * t); };
        const seen = new Set(), inside = new Set();
        for (let k = 0; k < 48; k++) {
          for (const v of g.traffic.vehicles) {
            if (v.driver !== 'ai') continue;
            const d = dist(v.pos.x, v.pos.z);
            if (d < 30) seen.add(v);
            if (d < c.r) inside.add(v);
          }
          await new Promise((r) => setTimeout(r, 250));
        }
        const mil = g.traffic.vehicles.filter((v) => v.type === 'mil_poer' && dist(v.pos.x, v.pos.z) < 8).length;
        return { closure: true, ai_cerca: seen.size, ai_en_el_cierre: inside.size, camionetas_militares: mil };
      });
      if (traffic.closure === false) errors.push('no hay carril cerrado');
      if (traffic.ai_en_el_cierre) errors.push('carros de la IA dentro del carril cerrado: ' + traffic.ai_en_el_cierre);
      if (traffic.camionetas_militares === 0) errors.push('no aparecieron las camionetas militares');
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info, p = g.player.pos;
        return { pos: [p.x, p.y, p.z].map(Math.round), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries };
      });
      await page.screenshot({ path: `${out}/${size.name}-${spot.key}-juego.png` });
      // a la altura de la calle: desde la avenida, unos metros antes del cierre, mirando hacia el edificio
      // y desde lo alto sobre el puesto (la cámara del juego se reemplaza solo para estas capturas)
      for (const [name, cam] of [['calle', 'street'], ['vereda', 'side'], ['alto', 'top']]) {
        await page.evaluate((cam) => {
          const g = window.__gye, C = g.landmarks.north.custodia, r = g.renderer;
          const [ax, az] = C.P(cam === 'street' ? -12 : cam === 'side' ? 50 : 22, cam === 'street' ? 3 : cam === 'side' ? 6 : 14);
          const [lx, lz] = C.P(cam === 'street' ? 18 : cam === 'side' ? 20 : 24, cam === 'street' ? -6 : cam === 'side' ? -7 : -5);
          const y = cam === 'street' ? 3.2 : cam === 'side' ? 4 : 45;
          window.__orig = window.__orig || r.render.bind(r); const orig = window.__orig;
          r.render = (sc, c) => { if (c === g.camera) { c.position.set(ax, y, az); c.lookAt(lx, 1.2, lz); } orig(sc, c); };
        }, cam);
        await page.waitForTimeout(3000);
        await page.screenshot({ path: `${out}/${size.name}-${spot.key}-${name}.png` });
      }
      const file = `${size.name}-${spot.key}`;
      report.push({ file, traffic, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${size.name}-${spot.key}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
