// Capturas de las calles de adentro de las urbanizaciones cerradas de Samborondón (casas sin rejas, sin tiendas de
// barrio; src/cerradas.js), de día y de noche, en computadora y teléfono, desde arriba y en la vista baja. Sauces queda
// de comparación, con sus rejas y sus tiendas. Chromium sin pantalla (WebGL por software).
// Uso: BASE=http://localhost:4173/ node pipeline/shots-cerradas.mjs carpeta prefijo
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
  { key: 'lagunadelsol-dia', q: 'en=1183,-11952&hora=10' },
  { key: 'cortijo-dia', q: 'en=2198,-13349&hora=16' },
  { key: 'lasriveras-dia', q: 'en=2399,-5438&hora=11' },
  { key: 'estribor-dia', q: 'en=4769,-12599&hora=10' },
  { key: 'airesdebatan-noche', q: 'en=1172,-12607&hora=21' },
  { key: 'sauces-dia', q: 'en=-999,-7163&hora=10' },
];
for (const size of sizes) {
  for (const spot of spots) {
    if (spot.only && spot.only !== size.name) continue;
    if (spot.look && prefix === 'antes-') continue; // en main no hay nada de esto que mirar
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
      const dentro = await page.evaluate(() => { const g = window.__gye, p = g.player; return { x: Math.round(p.pos.x), z: Math.round(p.pos.z) }; });
      if (spot.look) {
        // cámara a la altura de la calle, mirando el rótulo de una tienda o a un vendedor
        const ok = await page.evaluate((kind) => {
          const g = window.__gye, b = g.barrio, p = g.player, cam = g.camera;
          if (!b) return false;
          let t;
          if (kind === 'shop') {
            const s = b.nearestShop(p.pos.x, p.pos.z);
            if (!s) return false;
            t = { x: s.x, y: s.y - 1.2, z: s.z, cx: s.x + s.nx * 10 + s.nz * 4, cy: s.y + 0.6, cz: s.z + s.nz * 10 - s.nx * 4 };
          } else {
            const v = (b.sel || [])[0];
            if (!v) return false;
            const ux = Math.cos(v.ry), uz = -Math.sin(v.ry);
            t = { x: v.x + ux, y: v.y + 1.2, z: v.z + uz, cx: v.x + ux * 7 - uz * 4, cy: v.y + 3.2, cz: v.z + uz * 7 + ux * 4 };
          }
          const la = cam.lookAt.bind(cam);
          cam.lookAt = () => { cam.position.set(t.cx, t.cy, t.cz); la(t.x, t.y, t.z); };
          return true;
        }, spot.look);
        if (!ok) throw new Error('nada que mirar de cerca');
        await page.waitForTimeout(2500);
      }
      const info = await page.evaluate(() => {
        const g = window.__gye, r = g.renderer.info;
        return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, programs: (r.programs || []).length, calidad: g.look ? g.look.name : '-', vendedores: g.barrio ? g.barrio.visible : -1 };
      });
      await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}.png`, timeout: 120000 });
      if (!spot.look) {
        // vista baja, detrás del hombro: ahí se arman las plantas bajas en relieve (rejas, toldos) de streetlevel.js
        await page.keyboard.press('v');
        await page.waitForTimeout(5000);
      }
      if (!spot.look) await page.screenshot({ path: `${out}/${prefix}${size.name}-${spot.key}-cerca.png`, timeout: 120000 });
      report.push({ file: `${prefix}${size.name}-${spot.key}`, en: dentro, load_s: Math.round((Date.now() - t0) / 1000), ...info, errors });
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
