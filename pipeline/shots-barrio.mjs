// Capturas de la vida de barrio (rótulos pintados, grafitis, postes con cables, vendedores) de día y de noche,
// en computadora y teléfono, en Chromium sin pantalla (WebGL por software).
// Uso: BASE=http://localhost:4173/ node pipeline/shots-barrio.mjs carpeta prefijo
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
];
const spots = [
  { key: 'sauces-dia', q: 'en=-877,-6561&hora=10' },
  { key: 'sauces-noche', q: 'en=-877,-6561&hora=21' },
  { key: 'guasmo-dia', q: 'en=-2366,7932&hora=11' },
  { key: 'guasmo-noche', q: 'en=-2366,7932&hora=20' },
  { key: 'cristo-dia', q: 'en=-2226,3085&hora=16' },
  { key: 'floresta-dia', q: 'en=-387,6657&hora=9' },
  { key: 'centro-dia', q: 'en=seminario&hora=11' },
  { key: 'kennedy-dia', q: 'en=-1823,-3641&hora=10' },
  { key: 'vendedor-dia', q: 'en=-2366,7932&hora=12', vendor: 1 },
  { key: 'baja-dia', q: 'en=-2366,7932&hora=11', only: 'tel', extra: 'calidad=baja' },
];
for (const size of sizes) {
  for (const spot of spots) {
    if (spot.only && spot.only !== size.name) continue;
    const ctx = await browser.newContext(size);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const t0 = Date.now();
    try {
      await page.goto(`${base}?${spot.q}&${spot.extra || size.q}`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 240000 });
      await page.click('#play');
      await page.waitForTimeout(7000);
      await page.evaluate(() => { const d = window.__gye.daynight; d.update = () => d.apply(); });
      await page.waitForTimeout(1500);
      if (spot.vendor) {
        await page.evaluate(() => {
          const g = window.__gye, b = g.barrio, p = g.player;
          const v = (b.sel || [])[0];
          if (v) { p.pos.x = v.x + Math.cos(v.ry) * 6 + 4; p.pos.z = v.z - Math.sin(v.ry) * 6 + 4; }
        });
        await page.waitForTimeout(2500);
      }
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info;
        return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, programs: (r.programs || []).length, calidad: g.look ? g.look.name : '-', vendedores: g.barrio ? g.barrio.visible : -1 };
      });
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}.png` });
      for (let k = 0; k < 2; k++) { await page.keyboard.press('c'); await page.waitForTimeout(1300); }
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-cerca.png` });
      report.push({ file: `${prefix}${size.name}-${spot.key}`, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
