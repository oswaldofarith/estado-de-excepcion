// Capturas del agua (oleaje, reflejos, espuma, faroles de noche) y del manglar en un Chromium sin pantalla
// (WebGL por software), en computadora y teléfono, a distintas horas, en el Malecón, el Daule, el Guayas sur y el Estero Salado.
// Uso (con el juego servido en BASE): BASE=http://localhost:4173/ node pipeline/shots-water.mjs carpeta prefijo
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] || 'capturas';
const prefix = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];

const sizes = [
  { name: 'pc', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, q: 'calidad=alta' },
  { name: 'tel', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=media' },
  { name: 'baja', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, q: 'calidad=baja' },
];
const spots = [
  { key: 'malecon-dia', q: 'en=perla&hora=10.5' },
  { key: 'malecon-tarde', q: 'en=perla&hora=17.3' },
  { key: 'malecon-noche', q: 'en=perla&hora=20.5' },
  { key: 'daule-manglar', q: 'en=-277,-9950&hora=11' },
  { key: 'babahoyo', q: 'en=2321,-7846&hora=10' },
  { key: 'estero-salado', q: 'en=estero&hora=15' },
  { key: 'guayas-sur', q: 'en=521,6033&hora=9' },
  { key: 'norte-orilla', q: 'en=772,-2799&hora=16.5' },
];

for (const size of sizes) {
  for (const spot of spots) {
    if (size.name === 'tel' && !['malecon-dia', 'malecon-noche', 'daule-manglar', 'babahoyo', 'estero-salado'].includes(spot.key)) continue;
    if (size.name === 'baja' && !['malecon-dia', 'daule-manglar', 'babahoyo'].includes(spot.key)) continue;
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
        return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, programs: (r.programs || []).length, hour: g.daynight.hour.toFixed(2), calidad: g.look ? g.look.name : '-', lechuguines: g.world.waterFx.drift ? g.world.waterFx.drift.items.filter((it) => it.on).length : -1 };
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
if (prefix !== 'antes-' && report.some((r) => r.failed || r.errors.length)) { console.error('hubo errores'); process.exit(1); }
