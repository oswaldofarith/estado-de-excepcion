// Capturas del Guasmo Sur y el puerto en un Chromium sin pantalla (WebGL por software), en tamaño de
// computadora y de teléfono: revisa que cada lugar nuevo cargue sin errores y cómo se ve.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-guasmo.mjs carpeta
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
];
const spots = [
  { key: 'puerto', q: 'en=puerto&hora=10', tel: true },
  { key: 'andec', q: 'en=andec&hora=10' },
  { key: 'planetario', q: 'en=planetario&hora=16' },
  { key: 'basenaval', q: 'en=basenaval&hora=9' },
  { key: 'hospital', q: 'en=hospitalguasmo&hora=11' },
  { key: 'maternidad', q: 'en=maternidad&hora=11' },
  { key: 'monasterio', q: 'en=monasterio&hora=17' },
  { key: 'cartonera', q: 'en=cartonera&hora=10' },
  { key: 'playita', q: 'en=playita&hora=12', tel: true },
  { key: 'mercado', q: 'en=mercadoplayita&hora=19' },
  { key: 'plazita', q: 'en=plazita&hora=20', tel: true },
  { key: 'pedregal', q: 'en=pedregal&hora=10' },
  { key: 'fertisa', q: 'en=fertisa&hora=10' },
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
      await page.waitForTimeout(1500);
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info;
        return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, programs: (r.programs || []).length, hour: g.daynight.hour.toFixed(2), calidad: g.look ? g.look.name : '-' };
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
