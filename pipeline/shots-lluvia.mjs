// Capturas de la lluvia y la noche con vida (lluvia.js, noche.js) en un Chromium sin pantalla (WebGL por
// software), en tamaño de computadora y de teléfono: noche seca y con aguacero, tarde de lluvia, calle mojada
// con letreros, atardecer (sombras), puentes con su fila de faroles y un monumento iluminado.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-lluvia.mjs carpeta prefijo
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=media' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  // vista baja detrás del hombro: los pies junto a un poste, la luna y la calle mojada
  { key: 'baja-noche-seco', q: 'en=seminario&hora=21&lluvia=no&vista=baja', tel: true },
  { key: 'baja-noche-mojado', q: 'en=seminario&hora=21&lluvia=mojado&vista=baja', tel: true },
  { key: 'baja-bares-noche', q: 'en=-287,-314&hora=21&lluvia=no&vista=baja' },
  { key: 'centro-noche-seco', q: 'en=seminario&hora=20.5&lluvia=no', tel: true },
  { key: 'bares-noche-mojado', q: 'en=-287,-314&hora=21&lluvia=mojado' },
  { key: 'puente-5-de-junio', q: 'en=-1700,-640&hora=21&lluvia=no' },
  { key: 'guacamayo-noche', q: 'en=guacamayo&hora=20.5&lluvia=no' },
];

for (const size of sizes) {
  for (const spot of spots) {
    if (size.name === 'tel' && !spot.tel) continue;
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
      // la hora no avanza mientras se toman las capturas
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(2500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info;
        let signs = 0, streaks = 0;
        g.scene.traverse((o) => {
          if (o.material === g.noche.neonMat && o.geometry.index) signs += o.geometry.index.count / 6;
          if (o.material === g.noche.streakMat) streaks += o.geometry.instanceCount;
        });
        return { calls: r.render.calls, triangles: r.render.triangles, programs: (r.programs || []).length, hour: g.daynight.hour.toFixed(2), calidad: g.look ? g.look.name : '-', clima: g.lluvia.label, lluvia: +g.lluvia.rain.toFixed(2), mojado: +g.lluvia.wet.toFixed(2), letreros: signs, reflejosAgua: streaks, postesPiso: g.noche.lampList ? g.noche.lampList.length / 7 : 0, postesCerca: g.noche.lampN || 0, distPiso: Math.round(g.noche.lampNear || 0) };
      });
      const file = `${prefix}${size.name}-${spot.key}.png`;
      await page.screenshot({ path: `${out}/${file}` });
      for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1300); }
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-cerca.png` });
      report.push({ file, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
    } catch (e) {
      report.push({ file: `${prefix}${size.name}-${spot.key}`, failed: String(e), errors });
    }
    console.log(JSON.stringify(report[report.length - 1]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/${prefix}resumen.json`, JSON.stringify(report, null, 2));
if (report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
